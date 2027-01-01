/* Copyright (C) 2026 Saaim Sohail
 * SPDX-License-Identifier: GPL-3.0-only
 */
package com.saaimsohail.prepmallow;

import android.content.Context;
import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.webkit.WebViewAssetLoader;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Map;

class LocalWorkspace extends WebViewClient {
    static final String HOST = "appassets.androidplatform.net";
    static final String ORIGIN = "https://" + HOST;
    private static final String ENTRY = "/workspace/index.html";
    static final String HOME = ORIGIN + ENTRY;

    private final WebViewAssetLoader assetLoader;

    LocalWorkspace(Context context, FileImports imports) {
        WebViewAssetLoader.AssetsPathHandler assetsHandler = new WebViewAssetLoader.AssetsPathHandler(context);
        this.assetLoader = new WebViewAssetLoader.Builder()
            .setDomain(HOST)
            .addPathHandler("/workspace/", path -> {
                String fullPath = "/workspace/" + path;
                if (!validAssetPath(fullPath)) return missing(403, "Forbidden");
                WebResourceResponse asset = assetsHandler.handle("workspace/" + path);
                if (asset == null || asset.getData() == null) return missing(404, "Not Found");
                String type = mime(fullPath, asset.getMimeType());
                String encoding = type.startsWith("text/") ? "UTF-8" : null;
                return withSecurityHeaders(type, encoding, 200, "OK", asset.getData());
            })
            .addPathHandler("/import/", path -> {
                if (path == null || !path.matches("[a-f0-9-]{36}")) return missing(404, "Not Found");
                try {
                    InputStream stream = imports.open(path);
                    if (stream != null) {
                        return withSecurityHeaders("application/octet-stream", null, 200, "OK", stream);
                    }
                } catch (IOException | RuntimeException unavailable) {
                    return missing(404, "Not Found");
                }
                return missing(404, "Not Found");
            })
            .build();
    }

    @Override
    public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
        return !request.isForMainFrame() || !trusted(request.getUrl()) || !ENTRY.equals(request.getUrl().getPath());
    }

    @Override
    public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
        Uri url = request.getUrl();
        String path = url.getPath();
        if (!trusted(url) || !"GET".equals(request.getMethod()) || path == null) {
            return missing(403, "Forbidden");
        }
        if (request.isForMainFrame() && !ENTRY.equals(path)) {
            return missing(403, "Forbidden");
        }
        WebResourceResponse intercepted = assetLoader.shouldInterceptRequest(url);
        return intercepted != null ? intercepted : missing(404, "Not Found");
    }

    static boolean trusted(Uri uri) {
        return uri != null
            && "https".equals(uri.getScheme())
            && HOST.equals(uri.getEncodedAuthority())
            && uri.getEncodedQuery() == null;
    }

    private static boolean validAssetPath(String path) {
        if (!path.startsWith("/workspace/") || !path.matches("[a-zA-Z0-9_./-]+")) return false;
        for (String part : path.substring(1).split("/", -1)) {
            if (part.isEmpty() || part.equals(".") || part.equals("..")) return false;
        }
        return true;
    }

    private static String mime(String path, String fallback) {
        if (path.endsWith(".html")) return "text/html";
        if (path.endsWith(".js") || path.endsWith(".mjs")) return "text/javascript";
        if (path.endsWith(".css")) return "text/css";
        if (path.endsWith(".png")) return "image/png";
        if (path.endsWith(".woff2")) return "font/woff2";
        if (path.endsWith(".wasm")) return "application/wasm";
        if (path.endsWith(".ttf")) return "font/ttf";
        if (path.endsWith(".txt")) return "text/plain";
        return fallback != null && !fallback.isEmpty() ? fallback : "application/octet-stream";
    }

    private static WebResourceResponse missing(int status, String reason) {
        return withSecurityHeaders("text/plain", "UTF-8", status, reason, new ByteArrayInputStream(new byte[0]));
    }

    private static WebResourceResponse withSecurityHeaders(String mime, String encoding, int status, String reason, InputStream stream) {
        Map<String, String> headers = new HashMap<>();
        headers.put("Cache-Control", "no-store");
        headers.put("X-Content-Type-Options", "nosniff");
        return new WebResourceResponse(mime, encoding, status, reason, headers, stream);
    }
}
