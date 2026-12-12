// Copyright (C) 2026 Saaim Sohail
// SPDX-License-Identifier: GPL-3.0-only
// One worker per image. Terminating the worker releases the entire WASM heap.
self.onmessage = async ({ data }) => {
  try {
    importScripts("./tesseract-core-lstm.js");
    const response = await fetch("./eng.traineddata");
    if (!response.ok) throw new Error("The bundled English model could not be opened.");
    const core = await TesseractCore({ locateFile: name => new URL(name, self.location.href).href });
    core.FS.writeFile("/eng.traineddata", new Uint8Array(await response.arrayBuffer()));
    core.FS.writeFile("/input", new Uint8Array(data));
    const api = new core.TessBaseAPI();
    if (api.Init("/", "eng", 1) !== 0 || api.SetImageFile(1, 0) !== 0) throw new Error("Could not read the image.");
    api.SetVariable("tessedit_pageseg_mode", "3");
    api.Recognize(null);
    self.postMessage({ text: api.GetUTF8Text().trim() });
  } catch (error) {
    self.postMessage({ error: error.message || "Text recognition failed." });
  }
};
