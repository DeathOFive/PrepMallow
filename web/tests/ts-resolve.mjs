// SPDX-License-Identifier: GPL-3.0-or-later
// Test-only resolver: esbuild resolves extensionless relative imports ("./catalog"),
// Node does not. This hook retries such specifiers with ".ts", ".tsx" and ".js".
import { registerHooks } from "node:module";

const candidates = [".ts", ".tsx", ".js"];

registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (error) {
      const relative = specifier.startsWith("./") || specifier.startsWith("../");
      if (!relative || error?.code !== "ERR_MODULE_NOT_FOUND" || /\.[cm]?[jt]sx?$/.test(specifier)) throw error;
      for (const extension of candidates) {
        try {
          return nextResolve(specifier + extension, context);
        } catch {
          // try next extension
        }
      }
      throw error;
    }
  },
});
