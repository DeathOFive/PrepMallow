/* Copyright (C) 2026 Saaim Sohail
 * SPDX-License-Identifier: GPL-3.0-only
 */
import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFObject,
  PDFRawStream,
  PDFRef,
  PDFString,
} from "pdf-lib";
import { safeName, stemOf, type Output } from "./file-utils";
import type { Settings } from "./settings";

/*
 * AES-256 PDF encryption (ISO 32000-2 Standard Security Handler, V=5 / R=6, crypt filter AESV3).
 * Everything runs on-device with the platform WebCrypto implementation (Android System WebView).
 */

type Bytes = Uint8Array<ArrayBuffer>;

const subtle = () => {
  const api = globalThis.crypto?.subtle;
  if (!api) throw new Error("Secure encryption is not available on this device.");
  return api;
};

const ZERO_IV = new Uint8Array(16);

function randomBytes(length: number): Bytes {
  const out = new Uint8Array(length);
  globalThis.crypto.getRandomValues(out);
  return out;
}

function concatBytes(...arrays: Uint8Array[]): Bytes {
  const out = new Uint8Array(arrays.reduce((sum, item) => sum + item.length, 0));
  let pos = 0;
  for (const item of arrays) {
    out.set(item, pos);
    pos += item.length;
  }
  return out;
}

function toHex(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i++) s += bytes[i].toString(16).padStart(2, "0");
  return s.toUpperCase();
}

async function digest(algorithm: "SHA-256" | "SHA-384" | "SHA-512", data: Uint8Array): Promise<Bytes> {
  return new Uint8Array(await subtle().digest(algorithm, data as Bytes));
}

/** AES-CBC without padding. Input must be a multiple of 16 bytes; WebCrypto's PKCS#7 block is dropped. */
async function aesCbcNoPad(key: Uint8Array, iv: Uint8Array, data: Uint8Array): Promise<Bytes> {
  if (data.length % 16 !== 0) throw new Error("AES block alignment error.");
  const cryptoKey = await subtle().importKey("raw", key as Bytes, { name: "AES-CBC" }, false, ["encrypt"]);
  const padded = new Uint8Array(await subtle().encrypt({ name: "AES-CBC", iv: iv as Bytes }, cryptoKey, data as Bytes));
  return padded.subarray(0, data.length);
}

/** UTF-8 password bytes, normalised (SASLprep approximation via NFKC) and capped at 127 bytes per ISO 32000-2. */
export function passwordBytes(password: string): Bytes {
  return new TextEncoder().encode(password.normalize("NFKC")).slice(0, 127);
}

/** ISO 32000-2 §7.6.4.3.4 Algorithm 2.B — hardened hash for revision 6. */
export async function hardenedHash(password: Uint8Array, salt: Uint8Array, userData: Uint8Array = new Uint8Array(0)): Promise<Bytes> {
  let k: Bytes = await digest("SHA-256", concatBytes(password, salt, userData));
  let e: Bytes = new Uint8Array(0);
  for (let round = 0; round < 64 || e[e.length - 1] > round - 32; round++) {
    const block = concatBytes(password, k, userData);
    const k1 = new Uint8Array(block.length * 64);
    for (let i = 0; i < 64; i++) k1.set(block, i * block.length);
    e = await aesCbcNoPad(k.subarray(0, 16), k.subarray(16, 32), k1);
    let sum = 0;
    for (let i = 0; i < 16; i++) sum += e[i];
    const algorithm = (["SHA-256", "SHA-384", "SHA-512"] as const)[sum % 3];
    k = await digest(algorithm, e);
  }
  return k.slice(0, 32);
}

export interface Aes256SecurityValues {
  fileKey: Bytes;
  U: Bytes;
  UE: Bytes;
  O: Bytes;
  OE: Bytes;
  Perms: Bytes;
}

/** Algorithms 8, 9 and 10 of ISO 32000-2: build U/UE, O/OE and Perms for a fresh random file key. */
export async function buildAes256Security(userPassword: string, ownerPassword: string, permissions: number): Promise<Aes256SecurityValues> {
  const fileKey = randomBytes(32);
  const user = passwordBytes(userPassword);
  const owner = passwordBytes(ownerPassword);

  const userValidationSalt = randomBytes(8);
  const userKeySalt = randomBytes(8);
  const U = concatBytes(await hardenedHash(user, userValidationSalt), userValidationSalt, userKeySalt);
  const UE = await aesCbcNoPad(await hardenedHash(user, userKeySalt), ZERO_IV, fileKey);

  const ownerValidationSalt = randomBytes(8);
  const ownerKeySalt = randomBytes(8);
  const O = concatBytes(await hardenedHash(owner, ownerValidationSalt, U), ownerValidationSalt, ownerKeySalt);
  const OE = await aesCbcNoPad(await hardenedHash(owner, ownerKeySalt, U), ZERO_IV, fileKey);

  const perms = new Uint8Array(16);
  new DataView(perms.buffer).setInt32(0, permissions, true);
  perms.set([0xff, 0xff, 0xff, 0xff], 4);
  perms.set([0x54 /* T: metadata encrypted */, 0x61, 0x64, 0x62], 8);
  perms.set(randomBytes(4), 12);
  const Perms = await aesCbcNoPad(fileKey, ZERO_IV, perms); // single block == AES-256-ECB

  return { fileKey, U, UE, O, OE, Perms };
}

/** AESV3 object encryption: random 16-byte IV prefix + AES-256-CBC with PKCS#7 padding. */
async function encryptBytes(key: CryptoKey, plain: Uint8Array): Promise<Bytes> {
  const iv = randomBytes(16);
  const cipher = new Uint8Array(await subtle().encrypt({ name: "AES-CBC", iv }, key, plain as Bytes));
  return concatBytes(iv, cipher);
}

async function encryptPdfNode(node: PDFObject, key: CryptoKey): Promise<PDFObject> {
  if (node instanceof PDFString || node instanceof PDFHexString) {
    return PDFHexString.of(toHex(await encryptBytes(key, node.asBytes())));
  }
  if (node instanceof PDFRawStream) {
    await encryptPdfDict(node.dict, key);
    return PDFRawStream.of(node.dict, await encryptBytes(key, node.contents));
  }
  if (node instanceof PDFDict) {
    await encryptPdfDict(node, key);
    return node;
  }
  if (node instanceof PDFArray) {
    const items = node.asArray();
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item instanceof PDFRef) continue;
      const replaced = await encryptPdfNode(item, key);
      if (replaced !== item) node.set(i, replaced);
    }
    return node;
  }
  return node;
}

async function encryptPdfDict(dict: PDFDict, key: CryptoKey) {
  for (const [name, value] of dict.entries()) {
    if (value instanceof PDFRef) continue;
    const replaced = await encryptPdfNode(value, key);
    if (replaced !== value) dict.set(name, replaced);
  }
}

/**
 * Encrypts a PDF locally on-device with AES-256 (PDF 2.0 Standard Security Handler, V=5 / R=6).
 * No external dependencies or network requests.
 */
export async function lockPdfWithPassword(
  file: File,
  settings: Settings,
  progress: (message: string) => void,
  signal: AbortSignal
): Promise<Output> {
  const password = (settings.lockPassword || settings.password || "").trim();
  if (!password) throw new Error("Enter a password to encrypt this PDF.");
  if (password.length < 4) throw new Error("Use a password of at least 4 characters.");
  if (settings.lockConfirm && settings.lockConfirm !== settings.lockPassword) {
    throw new Error("The confirmation password does not match.");
  }

  signal.throwIfAborted();
  progress("Reading PDF objects…");
  let initialDoc: PDFDocument;
  try {
    initialDoc = await PDFDocument.load(await file.arrayBuffer(), { updateMetadata: false });
  } catch {
    throw new Error(`Could not open ${file.name}. If it already has a password, unlock it first.`);
  }

  // Flatten object streams so every string and stream is an encryptable top-level object.
  const normalizedBytes = await initialDoc.save({ useObjectStreams: false });
  signal.throwIfAborted();
  const pdf = await PDFDocument.load(normalizedBytes, { updateMetadata: false });

  progress("Encrypting with AES-256 on your device…");
  // ISO 32000-2 Table 22. Reserved bits 7-8 and 13-32 set; bit 10 (accessibility) always allowed.
  // Print (bit 3) + high-quality print (bit 12) follow the user's choice; copy, edit, annotate, forms, assemble denied.
  const permissions = settings.lockAllowPrint !== false ? (0xfffffac4 | 0) : (0xfffff2c0 | 0);
  // A random owner password keeps the print/copy restrictions meaningful for recipients.
  const ownerPassword = toHex(randomBytes(24));
  const security = await buildAes256Security(password, ownerPassword, permissions);
  const key = await subtle().importKey("raw", security.fileKey, { name: "AES-CBC" }, false, ["encrypt"]);

  const objects = pdf.context.enumerateIndirectObjects();
  for (let i = 0; i < objects.length; i++) {
    if (i % 32 === 0) signal.throwIfAborted();
    const [ref, obj] = objects[i];
    const replaced = await encryptPdfNode(obj, key);
    if (replaced !== obj) pdf.context.assign(ref, replaced);
  }

  const stdCF = pdf.context.obj({ AuthEvent: PDFName.of("DocOpen"), CFM: PDFName.of("AESV3"), Length: 32 });
  const encryptDict = pdf.context.obj({
    Filter: PDFName.of("Standard"),
    V: 5,
    R: 6,
    Length: 256,
    CF: pdf.context.obj({ StdCF: stdCF }),
    StmF: PDFName.of("StdCF"),
    StrF: PDFName.of("StdCF"),
    P: permissions,
    O: PDFHexString.of(toHex(security.O)),
    U: PDFHexString.of(toHex(security.U)),
    OE: PDFHexString.of(toHex(security.OE)),
    UE: PDFHexString.of(toHex(security.UE)),
    Perms: PDFHexString.of(toHex(security.Perms)),
    EncryptMetadata: true,
  });
  const encryptRef = pdf.context.register(encryptDict);
  const idHex = PDFHexString.of(toHex(randomBytes(16)));
  pdf.context.trailerInfo.Encrypt = encryptRef;
  pdf.context.trailerInfo.ID = pdf.context.obj([idHex, idHex]);

  signal.throwIfAborted();
  const outBytes = await pdf.save({ useObjectStreams: false });
  const blob = new Blob([outBytes as Bytes], { type: "application/pdf" });
  const outName = safeName(settings.filename.trim().replace(/\.pdf$/i, ""), stemOf(file) + "-locked") + ".pdf";
  const pages = pdf.getPageCount();

  return {
    name: outName,
    blob,
    originalBytes: file.size,
    detail: `${pages} encrypted ${pages === 1 ? "page" : "pages"} · AES-256 password lock`,
    warning: "Store your password safely. PrepMallow encrypts locally and cannot recover forgotten passwords.",
  };
}
