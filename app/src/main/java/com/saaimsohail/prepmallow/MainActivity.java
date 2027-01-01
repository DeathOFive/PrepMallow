/* Copyright (C) 2026 Saaim Sohail
 * SPDX-License-Identifier: GPL-3.0-only
 */
package com.saaimsohail.prepmallow;

import android.animation.ValueAnimator;
import android.content.ClipData;
import android.content.ClipDescription;
import android.content.ClipboardManager;
import android.content.ContentResolver;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Color;
import android.graphics.Rect;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PersistableBundle;
import android.provider.DocumentsContract;
import android.util.Base64;
import android.view.Gravity;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import androidx.activity.ComponentActivity;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResult;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.IntentSenderRequest;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebMessageCompat;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import com.google.mlkit.vision.common.InputImage;
import com.google.mlkit.vision.documentscanner.GmsDocumentScannerOptions;
import com.google.mlkit.vision.documentscanner.GmsDocumentScanning;
import com.google.mlkit.vision.documentscanner.GmsDocumentScanningResult;
import com.google.mlkit.vision.text.Text;
import com.google.mlkit.vision.text.TextRecognition;
import com.google.mlkit.vision.text.TextRecognizer;
import com.google.mlkit.vision.text.latin.TextRecognizerOptions;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.FileInputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public final class MainActivity extends ComponentActivity {
    private static final int BACKGROUND = Color.rgb(13, 13, 22);
    private static final int MIN_WEBVIEW_MAJOR = 110;
    private static final int MAX_OCR_BASE64_CHARS = 22_000_000;

    private final ExecutorService io = Executors.newSingleThreadExecutor();
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private FrameLayout frame;
    private WebView web;
    private FileImports imports;
    private FileExports exports;
    private volatile JavaScriptReplyProxy replyProxy;
    private boolean ready;
    private Intent pendingShare;
    private volatile boolean systemDialogOpen;
    private volatile boolean finishingExport;
    private FileExports.Output pendingSave;
    private String pendingSaveReplyId;
    private String pendingScanReplyId;
    private String pendingBackId;
    private Runnable pendingBackTimeout;
    private JSONObject latestInsets = new JSONObject();
    private PiePack pack;
    private volatile boolean playIntro;
    private TextRecognizer textRecognizer;

    private ActivityResultLauncher<Intent> pickFilesLauncher;
    private ActivityResultLauncher<Intent> pickFolderLauncher;
    private ActivityResultLauncher<Intent> saveFileLauncher;
    private ActivityResultLauncher<IntentSenderRequest> documentScanLauncher;

    @Override
    protected void onCreate(Bundle state) {
        registerLaunchers();
        super.onCreate(state);
        playIntro = state == null
            && Intent.ACTION_MAIN.equals(getIntent().getAction())
            && ValueAnimator.areAnimatorsEnabled();
        pack = new PiePack(getNoBackupFilesDir(), this::packEvent);
        imports = new FileImports(this, getPackageName() + ".exports");
        exports = new FileExports(this);
        if (state != null && FileExports.validId(state.getString("save-id"))) {
            String action = state.getString("save-action", "saveAs");
            pendingSave = new FileExports.Output(
                state.getString("save-id"),
                state.getString("save-name"),
                state.getString("save-mime"),
                action
            );
            systemDialogOpen = true;
        }
        String keepId = pendingSave == null ? null : pendingSave.id;
        io.execute(() -> exports.prune(keepId));

        frame = new FrameLayout(this);
        frame.setBackgroundColor(BACKGROUND);
        setContentView(frame);
        applySystemBars();

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                handleBack();
            }
        });

        if (state == null) rememberShare(getIntent());
        else pendingShare = readSavedIntent(state, "pending-share");

        if (!modernWebView() || !WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            showMessage("Update Android System WebView",
                "PrepMallow requires Android System WebView version 110 or later. Update it on this device, then reopen PrepMallow.");
            return;
        }
        try {
            openWorkspace(state);
        } catch (RuntimeException unavailable) {
            showMessage("Could not open PrepMallow",
                "Check that Android System WebView is enabled, then reopen PrepMallow.");
        }
    }

    private void registerLaunchers() {
        pickFilesLauncher = registerForActivityResult(
            new ActivityResultContracts.StartActivityForResult(),
            result -> handlePickerResult(false, result)
        );
        pickFolderLauncher = registerForActivityResult(
            new ActivityResultContracts.StartActivityForResult(),
            result -> handlePickerResult(true, result)
        );
        saveFileLauncher = registerForActivityResult(
            new ActivityResultContracts.StartActivityForResult(),
            this::handleSaveResult
        );
        documentScanLauncher = registerForActivityResult(
            new ActivityResultContracts.StartIntentSenderForResult(),
            this::handleDocumentScanResult
        );
    }

    @SuppressWarnings("deprecation")
    private static Intent readSavedIntent(Bundle state, String key) {
        if (Build.VERSION.SDK_INT >= 33) {
            return state.getParcelable(key, Intent.class);
        }
        return state.getParcelable(key);
    }

    private void openWorkspace(Bundle state) {
        WebView.setWebContentsDebuggingEnabled((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0);
        web = new WebView(this);
        web.setBackgroundColor(BACKGROUND);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setVerticalScrollBarEnabled(false);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setBlockNetworkLoads(true);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        web.setWebViewClient(new LocalWorkspace(this, imports) {
            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                if (view == web) {
                    closeWorkspace();
                    showMessage("PrepMallow needs to reopen",
                        "The workspace stopped. Reopen it and try processing fewer or smaller files.");
                }
                return true;
            }
        });
        WebViewCompat.addWebMessageListener(
            web,
            "PrepMallowBridge",
            Collections.singleton(LocalWorkspace.ORIGIN),
            this::onWebMessage
        );
        frame.addView(web, new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT
        ));
        String route = state == null ? null : state.getString("route");
        web.loadUrl(LocalWorkspace.HOME + (route == null ? "" : route));
    }

    private boolean modernWebView() {
        PackageInfo provider = WebView.getCurrentWebViewPackage();
        if (provider == null || provider.versionName == null) return false;
        String major = provider.versionName.split("\\.", 2)[0];
        try { return Integer.parseInt(major) >= MIN_WEBVIEW_MAJOR; }
        catch (NumberFormatException unknownVersion) { return true; }
    }

    private void applySystemBars() {
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(getWindow(), frame);
        controller.setAppearanceLightStatusBars(false);
        controller.setAppearanceLightNavigationBars(false);

        ViewCompat.setOnApplyWindowInsetsListener(frame, (view, windowInsets) -> {
            Insets bars = windowInsets.getInsets(
                WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout()
            );
            Insets ime = windowInsets.getInsets(WindowInsetsCompat.Type.ime());
            boolean keyboardOpen = windowInsets.isVisible(WindowInsetsCompat.Type.ime()) && ime.bottom > bars.bottom;
            float density = Math.max(1f, getResources().getDisplayMetrics().density);
            int top = Math.round(bars.top / density);
            int right = Math.round(bars.right / density);
            int bottom = Math.round(bars.bottom / density);
            int left = Math.round(bars.left / density);
            int imeBottom = Math.round(ime.bottom / density);
            int keyboardLift = Math.max(0, imeBottom - bottom);

            try {
                JSONObject next = new JSONObject()
                    .put("top", top)
                    .put("right", right)
                    .put("bottom", bottom)
                    .put("left", left)
                    .put("imeBottom", imeBottom)
                    .put("keyboardLift", keyboardLift)
                    .put("keyboardOpen", keyboardOpen);
                latestInsets = next;
                postBridgeMessage(new JSONObject().put("type", "insets").put("insets", next));
            } catch (JSONException ignored) { }

            view.setPadding(0, 0, 0, 0);
            return WindowInsetsCompat.CONSUMED;
        });
        ViewCompat.requestApplyInsets(frame);
    }

    private void onWebMessage(
        WebView view,
        WebMessageCompat message,
        Uri sourceOrigin,
        boolean isMainFrame,
        JavaScriptReplyProxy proxy
    ) {
        if (!isMainFrame || sourceOrigin == null || !LocalWorkspace.ORIGIN.equals(sourceOrigin.toString())) {
            return;
        }
        String raw = message.getData();
        if (raw == null || raw.isEmpty()) return;
        this.replyProxy = proxy;

        JSONObject req;
        try {
            req = new JSONObject(raw);
        } catch (JSONException malformed) {
            return;
        }

        String id = req.optString("id", "");
        String type = req.optString("type", "");
        try {
            switch (type) {
                case "handshake": {
                    JSONObject caps = new JSONObject()
                        .put("documentScanner", true)
                        .put("mlkitOcr", true)
                        .put("mediaStore", true)
                        .put("haptics", true);
                    postBridgeMessage(new JSONObject()
                        .put("type", "init")
                        .put("id", id)
                        .put("playIntro", takeIntro())
                        .put("piePackState", piePackState())
                        .put("piePackMessage", pack != null ? pack.message() : "")
                        .put("insets", latestInsets)
                        .put("capabilities", caps));
                    break;
                }
                case "ready": {
                    if (web != null && !isDestroyed()) {
                        ready = true;
                        postBridgeMessage(new JSONObject().put("type", "insets").put("insets", latestInsets));
                        processShare();
                    }
                    replyOk(id);
                    break;
                }
                case "backReply": {
                    if (!id.isEmpty() && id.equals(pendingBackId)) {
                        clearBackTimeout();
                        if (!req.optBoolean("handled", false)) {
                            finish();
                        }
                    }
                    break;
                }
                case "haptic": {
                    performHaptic(req.optString("kind", "tick"));
                    break;
                }
                case "copy": {
                    String text = req.optString("text", "");
                    boolean ok = copyText(text);
                    postBridgeMessage(new JSONObject().put("type", "reply").put("id", id).put("ok", ok));
                    break;
                }
                case "pick": {
                    String kind = req.optString("kind", "any");
                    boolean multiple = req.optBoolean("multiple", false);
                    boolean folder = req.optBoolean("folder", false);
                    pickFiles(kind, multiple, folder);
                    replyOk(id);
                    break;
                }
                case "beginExport": {
                    String action = req.optString("action", "save");
                    String name = req.optString("name", "PrepMallow-file");
                    String mime = req.optString("mime", "application/octet-stream");
                    long size = req.optLong("size", -1L);
                    String exportId = (systemDialogOpen || finishingExport)
                        ? ""
                        : exports.begin(action, name, mime, size);
                    postBridgeMessage(new JSONObject()
                        .put("type", "reply")
                        .put("id", id)
                        .put("exportId", exportId));
                    break;
                }
                case "appendExport": {
                    String exportId = req.optString("exportId", "");
                    String chunk = req.optString("chunk", "");
                    boolean ok = exports.append(exportId, chunk);
                    postBridgeMessage(new JSONObject().put("type", "reply").put("id", id).put("ok", ok));
                    break;
                }
                case "finishExport": {
                    String exportId = req.optString("exportId", "");
                    FileExports.Output output = exports.finish(exportId);
                    if (output == null) {
                        postBridgeMessage(new JSONObject()
                            .put("type", "reply")
                            .put("id", id)
                            .put("ok", false)
                            .put("error", "Could not finalize the export payload."));
                    } else {
                        finishingExport = true;
                        launchExport(output, id);
                    }
                    break;
                }
                case "cancelExport": {
                    exports.cancel(req.optString("exportId", ""));
                    replyOk(id);
                    break;
                }
                case "startDocumentScan": {
                    int pageLimit = Math.max(1, Math.min(40, req.optInt("pageLimit", 20)));
                    boolean allowGallery = req.optBoolean("allowGallery", true);
                    startDocumentScan(id, pageLimit, allowGallery);
                    break;
                }
                case "recognizeText": {
                    String base64 = req.optString("imageBase64", "");
                    recognizeTextOnDevice(id, base64);
                    break;
                }
                case "installPiePack": {
                    if (PieModel.NEON && pack != null) pack.download();
                    replyOk(id);
                    break;
                }
                case "stopPiePack": {
                    if (pack != null) pack.stop();
                    replyOk(id);
                    break;
                }
                case "clearPieContext": {
                    if (pack != null) pack.forget();
                    replyOk(id);
                    break;
                }
                case "askLocalPie": {
                    askLocalPie(
                        req.optString("requestId", id),
                        req.optString("question", null),
                        req.optString("facts", null),
                        req.optString("history", null)
                    );
                    replyOk(id);
                    break;
                }
                default:
                    break;
            }
        } catch (JSONException ignored) { }
    }

    private synchronized boolean takeIntro() {
        boolean show = playIntro;
        playIntro = false;
        return show;
    }

    private String piePackState() {
        return (PieModel.NEON && pack != null) ? pack.state() : "unsupported";
    }

    private void askLocalPie(String requestId, String q, String facts, String history) {
        if (!"ready".equals(piePackState()) || q == null || facts == null || history == null
            || q.length() > 360 || facts.length() > 550 || history.length() > 6000) {
            packEvent(requestId, "error", "PIE isn’t ready yet. Try again in a moment.");
            return;
        }
        try {
            JSONArray previous = new JSONArray(history);
            int count = Math.min(3, previous.length());
            String[][] turns = new String[count][2];
            for (int i = 0; i < count; i++) {
                JSONObject turn = previous.getJSONObject(previous.length() - count + i);
                turns[i][0] = turn.getString("question");
                turns[i][1] = turn.getString("answer");
            }
            pack.ask(requestId, q, facts, turns);
        } catch (JSONException invalid) {
            packEvent(requestId, "error", "Could not read this conversation. Clear chat and try again.");
        }
    }

    private void performHaptic(String kind) {
        if (web == null) return;
        int constant;
        if ("confirm".equals(kind) && Build.VERSION.SDK_INT >= 30) {
            constant = HapticFeedbackConstants.CONFIRM;
        } else if ("reject".equals(kind) && Build.VERSION.SDK_INT >= 30) {
            constant = HapticFeedbackConstants.REJECT;
        } else {
            constant = HapticFeedbackConstants.CLOCK_TICK;
        }
        web.performHapticFeedback(constant);
    }

    private boolean copyText(String text) {
        if (text == null || text.isEmpty() || text.length() > 200_000) return false;
        ClipData clip = ClipData.newPlainText("PrepMallow text", text);
        if (Build.VERSION.SDK_INT >= 33) {
            PersistableBundle options = new PersistableBundle();
            options.putBoolean(ClipDescription.EXTRA_IS_SENSITIVE, true);
            clip.getDescription().setExtras(options);
        }
        ClipboardManager clipboard = getSystemService(ClipboardManager.class);
        if (clipboard == null) return false;
        clipboard.setPrimaryClip(clip);
        return true;
    }

    private void startDocumentScan(String replyId, int pageLimit, boolean allowGallery) {
        if (systemDialogOpen || finishingExport) {
            replyError(replyId, "Finish the current file action first.");
            return;
        }
        GmsDocumentScannerOptions options = new GmsDocumentScannerOptions.Builder()
            .setGalleryImportAllowed(allowGallery)
            .setPageLimit(pageLimit)
            .setResultFormats(
                GmsDocumentScannerOptions.RESULT_FORMAT_JPEG,
                GmsDocumentScannerOptions.RESULT_FORMAT_PDF
            )
            .setScannerMode(GmsDocumentScannerOptions.SCANNER_MODE_FULL)
            .build();

        systemDialogOpen = true;
        pendingScanReplyId = replyId;
        GmsDocumentScanning.getClient(options)
            .getStartScanIntent(this)
            .addOnSuccessListener(intentSender -> {
                if (isFinishing() || isDestroyed()) {
                    systemDialogOpen = false;
                    pendingScanReplyId = null;
                    return;
                }
                try {
                    documentScanLauncher.launch(new IntentSenderRequest.Builder(intentSender).build());
                } catch (RuntimeException unavailable) {
                    systemDialogOpen = false;
                    String id = pendingScanReplyId;
                    pendingScanReplyId = null;
                    replyFallback(id, "Scanner UI could not launch on this device.");
                }
            })
            .addOnFailureListener(error -> {
                systemDialogOpen = false;
                String id = pendingScanReplyId;
                pendingScanReplyId = null;
                replyFallback(id, "On-device Play Services scanner is unavailable; using built-in local scanner.");
            });
    }

    private void handleDocumentScanResult(ActivityResult result) {
        systemDialogOpen = false;
        String replyId = pendingScanReplyId;
        pendingScanReplyId = null;
        if (replyId == null) return;

        if (result.getResultCode() != RESULT_OK || result.getData() == null) {
            try {
                postBridgeMessage(new JSONObject()
                    .put("type", "reply")
                    .put("id", replyId)
                    .put("cancelled", true));
            } catch (JSONException ignored) { }
            return;
        }

        GmsDocumentScanningResult scanResult = GmsDocumentScanningResult.fromActivityResultIntent(result.getData());
        if (scanResult == null) {
            replyError(replyId, "No scanned pages were returned.");
            return;
        }
        List<Uri> pageUris = new ArrayList<>();
        if (scanResult.getPages() != null) {
            for (GmsDocumentScanningResult.Page page : scanResult.getPages()) {
                if (page != null && page.getImageUri() != null) {
                    pageUris.add(page.getImageUri());
                }
            }
        }
        Uri pdfUri = scanResult.getPdf() != null ? scanResult.getPdf().getUri() : null;
        io.execute(() -> {
            JSONObject imported = imports.fromScanResult(pageUris, pdfUri);
            try {
                postBridgeMessage(new JSONObject()
                    .put("type", "reply")
                    .put("id", replyId)
                    .put("ok", true)
                    .put("scan", imported));
            } catch (JSONException ignored) { }
        });
    }

    private synchronized TextRecognizer getOrCreateRecognizer() {
        if (textRecognizer == null) {
            textRecognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS);
        }
        return textRecognizer;
    }

    private void recognizeTextOnDevice(String replyId, String imageBase64) {
        if (imageBase64 == null || imageBase64.isEmpty() || imageBase64.length() > MAX_OCR_BASE64_CHARS) {
            replyFallback(replyId, "Image payload unsuitable for native OCR bridge.");
            return;
        }
        io.execute(() -> {
            Bitmap bitmap = null;
            try {
                byte[] decoded = Base64.decode(imageBase64, Base64.DEFAULT);
                bitmap = BitmapFactory.decodeByteArray(decoded, 0, decoded.length);
                if (bitmap == null) {
                    replyFallback(replyId, "Could not decode image for native OCR.");
                    return;
                }
                final int width = Math.max(1, bitmap.getWidth());
                final int height = Math.max(1, bitmap.getHeight());
                final Bitmap captured = bitmap;
                bitmap = null;
                InputImage inputImage = InputImage.fromBitmap(captured, 0);
                getOrCreateRecognizer()
                    .process(inputImage)
                    .addOnSuccessListener(visionText -> {
                        captured.recycle();
                        try {
                            JSONArray blocks = new JSONArray();
                            for (Text.TextBlock block : visionText.getTextBlocks()) {
                                Rect box = block.getBoundingBox();
                                JSONObject item = new JSONObject()
                                    .put("text", block.getText());
                                if (box != null) {
                                    item.put("left", Math.max(0.0, (double) box.left / width))
                                        .put("top", Math.max(0.0, (double) box.top / height))
                                        .put("right", Math.min(1.0, (double) box.right / width))
                                        .put("bottom", Math.min(1.0, (double) box.bottom / height));
                                }
                                blocks.put(item);
                            }
                            JSONObject ocr = new JSONObject()
                                .put("text", visionText.getText())
                                .put("width", width)
                                .put("height", height)
                                .put("blocks", blocks);
                            postBridgeMessage(new JSONObject()
                                .put("type", "reply")
                                .put("id", replyId)
                                .put("ok", true)
                                .put("ocr", ocr));
                        } catch (JSONException ignored) { }
                    })
                    .addOnFailureListener(failure -> {
                        captured.recycle();
                        replyFallback(replyId, "Native ML Kit OCR unavailable; using bundled local OCR.");
                    });
            } catch (IllegalArgumentException | OutOfMemoryError problem) {
                if (bitmap != null) bitmap.recycle();
                replyFallback(replyId, "Native OCR memory limit reached; using local worker fallback.");
            }
        });
    }

    private void replyOk(String id) {
        if (id == null || id.isEmpty()) return;
        try {
            postBridgeMessage(new JSONObject().put("type", "reply").put("id", id).put("ok", true));
        } catch (JSONException ignored) { }
    }

    private void replyError(String id, String error) {
        if (id == null || id.isEmpty()) return;
        try {
            postBridgeMessage(new JSONObject()
                .put("type", "reply")
                .put("id", id)
                .put("ok", false)
                .put("error", error));
        } catch (JSONException ignored) { }
    }

    private void replyFallback(String id, String reason) {
        if (id == null || id.isEmpty()) return;
        try {
            postBridgeMessage(new JSONObject()
                .put("type", "reply")
                .put("id", id)
                .put("ok", false)
                .put("fallback", true)
                .put("error", reason));
        } catch (JSONException ignored) { }
    }

    private void postBridgeMessage(JSONObject message) {
        runOnUiThread(() -> {
            JavaScriptReplyProxy proxy = replyProxy;
            if (proxy != null && web != null && !isDestroyed()) {
                proxy.postMessage(message.toString());
            }
        });
    }

    private void showMessage(String title, String message) {
        frame.removeAllViews();
        LinearLayout content = new LinearLayout(this);
        content.setOrientation(LinearLayout.VERTICAL);
        content.setGravity(Gravity.CENTER);
        int padding = (int) (24 * getResources().getDisplayMetrics().density);
        content.setPadding(padding, padding, padding, padding);
        TextView heading = new TextView(this);
        heading.setText(title);
        heading.setTextSize(22);
        heading.setTextColor(Color.WHITE);
        heading.setGravity(Gravity.CENTER);
        TextView body = new TextView(this);
        body.setText(message);
        body.setTextSize(16);
        body.setTextColor(Color.rgb(195, 191, 214));
        body.setGravity(Gravity.CENTER);
        body.setPadding(0, padding / 2, 0, padding);
        Button retry = new Button(this);
        retry.setText("Reopen");
        retry.setOnClickListener(view -> recreate());
        content.addView(heading);
        content.addView(body);
        content.addView(retry);
        frame.addView(content, new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT
        ));
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        rememberShare(intent);
        processShare();
    }

    private void rememberShare(Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        if (Intent.ACTION_SEND.equals(action) || Intent.ACTION_SEND_MULTIPLE.equals(action)) {
            pendingShare = intent;
        }
    }

    private void processShare() {
        if (!ready || pendingShare == null) return;
        Intent incoming = pendingShare;
        pendingShare = null;
        io.execute(() -> publishImport(imports.fromIntent("share", incoming)));
    }

    private void pickFiles(String kind, boolean multiple, boolean folder) {
        if (systemDialogOpen || finishingExport) {
            publishImport(FileImports.warning("picker", "Finish the current file action first."));
            return;
        }
        Intent intent;
        if (folder) {
            intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        } else {
            intent = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE);
            switch (kind) {
                case "image": intent.setType("image/*"); break;
                case "pdf": intent.setType("application/pdf"); break;
                case "visual":
                    intent.setType("*/*").putExtra(Intent.EXTRA_MIME_TYPES, new String[] { "image/*", "application/pdf" });
                    break;
                default: intent.setType("*/*");
            }
            intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, multiple);
        }
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        systemDialogOpen = true;
        try {
            if (folder) pickFolderLauncher.launch(intent);
            else pickFilesLauncher.launch(intent);
        } catch (RuntimeException unavailable) {
            systemDialogOpen = false;
            publishImport(FileImports.warning("picker", "No Android file picker is available."));
        }
    }

    private void handlePickerResult(boolean folder, ActivityResult activityResult) {
        systemDialogOpen = false;
        Intent data = activityResult.getData();
        if (activityResult.getResultCode() != RESULT_OK || data == null) {
            publishImport(FileImports.warning("picker", null));
        } else {
            io.execute(() -> publishImport(folder
                ? imports.fromTree(data.getData())
                : imports.fromIntent("picker", data)));
        }
    }

    private void handleSaveResult(ActivityResult activityResult) {
        systemDialogOpen = false;
        FileExports.Output output = pendingSave;
        String replyId = pendingSaveReplyId;
        pendingSave = null;
        pendingSaveReplyId = null;
        if (output == null) return;
        Intent data = activityResult.getData();
        if (activityResult.getResultCode() == RESULT_OK && data != null && data.getData() != null) {
            io.execute(() -> saveToUri(output, data.getData(), replyId));
        } else {
            FileExports.remove(this, output.id);
            finishingExport = false;
            replyOk(replyId);
        }
    }

    private void publishImport(JSONObject notice) {
        try {
            postBridgeMessage(new JSONObject().put("type", "import").put("detail", notice));
        } catch (JSONException ignored) { }
    }

    private void launchExport(FileExports.Output output, String replyId) {
        if (isFinishing() || isDestroyed() || systemDialogOpen) {
            FileExports.remove(this, output.id);
            finishingExport = false;
            toast("Could not start the export. Try again.");
            replyError(replyId, "Could not start the export. Try again.");
            return;
        }
        if ("save".equals(output.action)) {
            io.execute(() -> {
                try {
                    String savedLocation = exports.saveToMediaStore(output);
                    FileExports.remove(this, output.id);
                    finishingExport = false;
                    toast("Saved to " + savedLocation);
                    postBridgeMessage(new JSONObject()
                        .put("type", "reply")
                        .put("id", replyId)
                        .put("ok", true)
                        .put("savedLocation", savedLocation));
                } catch (IOException | JSONException fallbackNeeded) {
                    runOnUiThread(() -> launchCreateDocument(output, replyId));
                }
            });
            return;
        }
        if (output.share) {
            try {
                Uri uri = output.uri(getPackageName());
                Intent send = new Intent(Intent.ACTION_SEND)
                    .setType(output.mime)
                    .putExtra(Intent.EXTRA_STREAM, uri)
                    .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                send.setClipData(ClipData.newRawUri(output.name, uri));
                startActivity(Intent.createChooser(send, "Share file"));
                finishingExport = false;
                replyOk(replyId);
            } catch (RuntimeException unavailable) {
                FileExports.remove(this, output.id);
                finishingExport = false;
                toast("Android could not open the share sheet.");
                replyError(replyId, "Android could not open the share sheet.");
            }
            return;
        }
        launchCreateDocument(output, replyId);
    }

    private void launchCreateDocument(FileExports.Output output, String replyId) {
        try {
            Intent create = new Intent(Intent.ACTION_CREATE_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE)
                .setType(output.mime)
                .putExtra(Intent.EXTRA_TITLE, output.name)
                .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION);
            pendingSave = output;
            pendingSaveReplyId = replyId;
            systemDialogOpen = true;
            saveFileLauncher.launch(create);
        } catch (RuntimeException unavailable) {
            FileExports.remove(this, output.id);
            pendingSave = null;
            pendingSaveReplyId = null;
            systemDialogOpen = false;
            finishingExport = false;
            toast("Android could not open the export.");
            replyError(replyId, "Android could not open the export.");
        }
    }

    private void saveToUri(FileExports.Output output, Uri uri, String replyId) {
        try {
            if (!ContentResolver.SCHEME_CONTENT.equals(uri.getScheme())) throw new IOException("Invalid destination");
            try (FileInputStream source = new FileInputStream(FileExports.file(this, output.id));
                 OutputStream target = getContentResolver().openOutputStream(uri, "w")) {
                if (target == null) throw new IOException("Destination unavailable");
                byte[] buffer = new byte[64 * 1024];
                for (int count; (count = source.read(buffer)) != -1;) target.write(buffer, 0, count);
            }
            toast("File saved");
            replyOk(replyId);
        } catch (IOException | RuntimeException error) {
            try { DocumentsContract.deleteDocument(getContentResolver(), uri); }
            catch (Exception ignored) { }
            toast("Could not save the file. Try another folder.");
            replyError(replyId, "Could not save the file. Try another folder.");
        } finally {
            FileExports.remove(this, output.id);
            finishingExport = false;
        }
    }

    private void toast(String message) {
        runOnUiThread(() -> Toast.makeText(getApplicationContext(), message, Toast.LENGTH_SHORT).show());
    }

    private void clearBackTimeout() {
        pendingBackId = null;
        if (pendingBackTimeout != null) {
            mainHandler.removeCallbacks(pendingBackTimeout);
            pendingBackTimeout = null;
        }
    }

    private void handleBack() {
        if (web == null || !ready || replyProxy == null) {
            finish();
            return;
        }
        clearBackTimeout();
        String id = UUID.randomUUID().toString();
        pendingBackId = id;
        pendingBackTimeout = () -> {
            if (id.equals(pendingBackId)) {
                pendingBackId = null;
                if (web != null && web.canGoBack()) web.goBack();
                else finish();
            }
        };
        mainHandler.postDelayed(pendingBackTimeout, 450);
        try {
            postBridgeMessage(new JSONObject().put("type", "backRequest").put("id", id));
        } catch (JSONException fallback) {
            clearBackTimeout();
            finish();
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        if (pendingShare != null) state.putParcelable("pending-share", pendingShare);
        String url = web == null ? null : web.getUrl();
        if (url != null && url.startsWith(LocalWorkspace.HOME + "#")) {
            String route = url.substring(LocalWorkspace.HOME.length());
            if (route.matches("#/[a-zA-Z0-9/_-]{0,70}")) state.putString("route", route);
        }
        if (pendingSave != null) {
            state.putString("save-id", pendingSave.id);
            state.putString("save-name", pendingSave.name);
            state.putString("save-mime", pendingSave.mime);
            state.putString("save-action", pendingSave.action);
        }
    }

    private void closeWorkspace() {
        ready = false;
        replyProxy = null;
        clearBackTimeout();
        if (web == null) return;
        WebViewCompat.removeWebMessageListener(web, "PrepMallowBridge");
        frame.removeView(web);
        web.destroy();
        web = null;
        imports.clear();
        exports.close();
    }

    @Override
    protected void onStop() {
        if (pack != null && !"busy".equals(pack.state())) pack.stop();
        super.onStop();
    }

    @Override
    protected void onDestroy() {
        closeWorkspace();
        synchronized (this) {
            if (textRecognizer != null) {
                textRecognizer.close();
                textRecognizer = null;
            }
        }
        io.shutdown();
        if (pack != null) pack.close();
        super.onDestroy();
    }

    private void packEvent(String id, String type, String text) {
        try {
            JSONObject detail = new JSONObject()
                .put("id", id)
                .put("type", type)
                .put("text", text)
                .put("state", piePackState());
            postBridgeMessage(new JSONObject().put("type", "pie-pack").put("detail", detail));
        } catch (JSONException ignored) { }
    }
}
