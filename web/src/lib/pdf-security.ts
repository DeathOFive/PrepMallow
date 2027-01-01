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

// ISO 32000-1 Table 22: Standard 32-byte PDF encryption padding string
const PDF_PADDING = new Uint8Array([
  0x28, 0xbf, 0x4e, 0x5e, 0x4e, 0x75, 0x8a, 0x41,
  0x64, 0x00, 0x4e, 0x56, 0xff, 0xfa, 0x01, 0x08,
  0x2e, 0x2e, 0x00, 0xb6, 0xd0, 0x68, 0x3e, 0x80,
  0x2f, 0x0c, 0xa9, 0xfe, 0x64, 0x53, 0x69, 0x7a,
]);

// Compact RFC 1321 MD5 implementation (required by ISO 32000-1 Standard Security Handler V=2/R=3)
const MD5_K = new Uint32Array(64);
const MD5_S = [
  7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
  5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
  4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
  6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
];
for (let i = 0; i < 64; i++) {
  MD5_K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) >>> 0;
}

export function md5(input: Uint8Array): Uint8Array {
  const bitLen = input.length * 8;
  const padLen = (((56 - ((input.length + 1) % 64)) + 64) % 64);
  const buf = new Uint8Array(input.length + 1 + padLen + 8);
  buf.set(input);
  buf[input.length] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(buf.length - 8, bitLen >>> 0, true);
  view.setUint32(buf.length - 4, Math.floor(bitLen / 0x100000000) >>> 0, true);

  let a0 = 0x67452301 >>> 0;
  let b0 = 0xefcdab89 >>> 0;
  let c0 = 0x98badcfe >>> 0;
  let d0 = 0x10325476 >>> 0;

  const M = new Uint32Array(16);
  for (let offset = 0; offset < buf.length; offset += 64) {
    for (let j = 0; j < 16; j++) M[j] = view.getUint32(offset + j * 4, true);
    let A = a0, B = b0, C = c0, D = d0;
    for (let i = 0; i < 64; i++) {
      let F: number, g: number;
      if (i < 16) {
        F = (B & C) | (~B & D);
        g = i;
      } else if (i < 32) {
        F = (D & B) | (~D & C);
        g = (5 * i + 1) % 16;
      } else if (i < 48) {
        F = B ^ C ^ D;
        g = (3 * i + 5) % 16;
      } else {
        F = C ^ (B | ~D);
        g = (7 * i) % 16;
      }
      const sum = (A + F + MD5_K[i] + M[g]) >>> 0;
      const s = MD5_S[i];
      const rot = ((sum << s) | (sum >>> (32 - s))) >>> 0;
      A = D;
      D = C;
      C = B;
      B = (B + rot) >>> 0;
    }
    a0 = (a0 + A) >>> 0;
    b0 = (b0 + B) >>> 0;
    c0 = (c0 + C) >>> 0;
    d0 = (d0 + D) >>> 0;
  }

  const out = new Uint8Array(16);
  const outView = new DataView(out.buffer);
  outView.setUint32(0, a0, true);
  outView.setUint32(4, b0, true);
  outView.setUint32(8, c0, true);
  outView.setUint32(12, d0, true);
  return out;
}

export function rc4(key: Uint8Array, data: Uint8Array): Uint8Array {
  const S = new Uint8Array(256);
  for (let i = 0; i < 256; i++) S[i] = i;
  let j = 0;
  const kLen = key.length;
  for (let i = 0; i < 256; i++) {
    j = (j + S[i] + key[i % kLen]) & 0xff;
    const tmp = S[i]; S[i] = S[j]; S[j] = tmp;
  }
  const out = new Uint8Array(data.length);
  let i = 0;
  j = 0;
  for (let n = 0; n < data.length; n++) {
    i = (i + 1) & 0xff;
    j = (j + S[i]) & 0xff;
    const tmp = S[i]; S[i] = S[j]; S[j] = tmp;
    out[n] = data[n] ^ S[(S[i] + S[j]) & 0xff];
  }
  return out;
}

function toHex(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i++) s += bytes[i].toString(16).padStart(2, "0");
  return s.toUpperCase();
}

function concatBytes(...arrays: Uint8Array[]): Uint8Array {
  const len = arrays.reduce((s, a) => s + a.length, 0);
  const out = new Uint8Array(len);
  let pos = 0;
  for (const arr of arrays) {
    out.set(arr, pos);
    pos += arr.length;
  }
  return out;
}

function padPdfPassword(password: string): Uint8Array {
  const bytes = new Uint8Array(32);
  const raw: number[] = [];
  for (let i = 0; i < password.length && raw.length < 32; i++) {
    raw.push(password.charCodeAt(i) & 0xff);
  }
  bytes.set(raw, 0);
  if (raw.length < 32) {
    bytes.set(PDF_PADDING.subarray(0, 32 - raw.length), raw.length);
  }
  return bytes;
}

function xorKey(key: Uint8Array, iter: number): Uint8Array {
  const out = new Uint8Array(key.length);
  for (let i = 0; i < key.length; i++) out[i] = key[i] ^ iter;
  return out;
}

function computeOwnerValue(userPw: string, ownerPw: string): Uint8Array {
  let digest = md5(padPdfPassword(ownerPw || userPw));
  for (let i = 0; i < 50; i++) digest = md5(digest);
  const ownerKey = digest.subarray(0, 16);
  let encrypted = padPdfPassword(userPw);
  for (let i = 0; i < 20; i++) {
    encrypted = rc4(xorKey(ownerKey, i), encrypted);
  }
  return encrypted;
}

function computeEncryptionKey(userPw: string, ownerValue: Uint8Array, permissions: number, fileId: Uint8Array): Uint8Array {
  const pBytes = new Uint8Array(4);
  new DataView(pBytes.buffer).setInt32(0, permissions, true);
  let digest = md5(concatBytes(padPdfPassword(userPw), ownerValue, pBytes, fileId));
  for (let i = 0; i < 50; i++) {
    digest = md5(digest.subarray(0, 16));
  }
  return digest.subarray(0, 16);
}

function computeUserValue(encKey: Uint8Array, fileId: Uint8Array): Uint8Array {
  let encrypted = md5(concatBytes(PDF_PADDING, fileId));
  for (let i = 0; i < 20; i++) {
    encrypted = rc4(xorKey(encKey, i), encrypted);
  }
  const out = new Uint8Array(32);
  out.set(encrypted, 0);
  return out;
}

function objectKeyFor(encKey: Uint8Array, ref: PDFRef): Uint8Array {
  const suffix = new Uint8Array(5);
  const objNum = ref.objectNumber;
  const genNum = ref.generationNumber;
  suffix[0] = objNum & 0xff;
  suffix[1] = (objNum >>> 8) & 0xff;
  suffix[2] = (objNum >>> 16) & 0xff;
  suffix[3] = genNum & 0xff;
  suffix[4] = (genNum >>> 8) & 0xff;
  return md5(concatBytes(encKey, suffix)).subarray(0, 16);
}

function encryptPdfNode(node: PDFObject, objKey: Uint8Array): PDFObject {
  if (node instanceof PDFString) {
    const plain = node.asBytes();
    return PDFHexString.of(toHex(rc4(objKey, plain)));
  }
  if (node instanceof PDFHexString) {
    const plain = node.asBytes();
    return PDFHexString.of(toHex(rc4(objKey, plain)));
  }
  if (node instanceof PDFRawStream) {
    node.contents = rc4(objKey, node.contents);
    encryptPdfDict(node.dict, objKey);
    return node;
  }
  if (node instanceof PDFDict) {
    encryptPdfDict(node, objKey);
    return node;
  }
  if (node instanceof PDFArray) {
    const arr = node.asArray();
    for (let i = 0; i < arr.length; i++) {
      const item = arr[i];
      if (!(item instanceof PDFRef)) {
        const replaced = encryptPdfNode(item, objKey);
        if (replaced !== item) node.set(i, replaced);
      }
    }
    return node;
  }
  return node;
}

function encryptPdfDict(dict: PDFDict, objKey: Uint8Array) {
  for (const [key, val] of dict.entries()) {
    if (val instanceof PDFRef) continue;
    const replaced = encryptPdfNode(val, objKey);
    if (replaced !== val) dict.set(key, replaced);
  }
}

/**
 * Encrypts a PDF locally on-device with 128-bit Standard Security Handler (V=2, R=3)
 * without any external dependencies or cloud requests.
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

  // Normalize indirect streams and object numbers without object streams
  const normalizedBytes = await initialDoc.save({ useObjectStreams: false });
  signal.throwIfAborted();
  const pdf = await PDFDocument.load(normalizedBytes, { updateMetadata: false });

  progress("Encrypting PDF streams on your device…");
  const fileId = new Uint8Array(16);
  globalThis.crypto.getRandomValues(fileId);

  // ISO 32000-1 permissions bitmask: allow printing optionally, require password to open
  const permissions = settings.lockAllowPrint !== false ? -1852 : -3904;
  const ownerValue = computeOwnerValue(password, password);
  const encKey = computeEncryptionKey(password, ownerValue, permissions, fileId);
  const userValue = computeUserValue(encKey, fileId);

  const objects = pdf.context.enumerateIndirectObjects();
  for (let i = 0; i < objects.length; i++) {
    if (i % 64 === 0) signal.throwIfAborted();
    const [ref, obj] = objects[i];
    const objKey = objectKeyFor(encKey, ref);
    const replaced = encryptPdfNode(obj, objKey);
    if (replaced !== obj) {
      pdf.context.assign(ref, replaced);
    }
  }

  const encryptDict = pdf.context.obj({
    Filter: PDFName.of("Standard"),
    V: 2,
    R: 3,
    Length: 128,
    P: permissions,
    O: PDFHexString.of(toHex(ownerValue)),
    U: PDFHexString.of(toHex(userValue)),
  });
  const encryptRef = pdf.context.register(encryptDict);
  const idHex = PDFHexString.of(toHex(fileId));
  pdf.context.trailerInfo.Encrypt = encryptRef;
  pdf.context.trailerInfo.ID = pdf.context.obj([idHex, idHex]);

  signal.throwIfAborted();
  const outBytes = await pdf.save({ useObjectStreams: false });
  const blob = new Blob([outBytes as Uint8Array<ArrayBuffer>], { type: "application/pdf" });
  const outName = safeName(settings.filename.trim().replace(/\.pdf$/i, ""), stemOf(file) + "-locked") + ".pdf";

  return {
    name: outName,
    blob,
    originalBytes: file.size,
    detail: `${pdf.getPageCount()} encrypted ${pdf.getPageCount() === 1 ? "page" : "pages"} · 128-bit password lock`,
    warning: "Store your password safely. PrepMallow encrypts locally and cannot recover forgotten passwords.",
  };
}
