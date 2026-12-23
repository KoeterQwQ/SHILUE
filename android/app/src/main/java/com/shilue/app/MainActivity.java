package com.shilue.app;

import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ApplicationInfo;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.MediaStore;
import android.util.Log;
import android.view.HapticFeedbackConstants;
import android.view.ViewGroup;
import android.view.ViewParent;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.MimeTypeMap;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import androidx.activity.ComponentActivity;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.PickVisualMediaRequest;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import androidx.webkit.WebViewAssetLoader;

import java.io.ByteArrayInputStream;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Locale;

/**
 * 「拾略」Android 原生外壳。
 *
 * <p>离线网页资源来自 APK 的 assets 根目录（构建时直接映射项目根 app/），通过
 * WebViewAssetLoader 在 {@code shouldInterceptRequest} 中本地返回（地址为
 * {@code https://appassets.androidplatform.net/assets/}），不需要 file:// 访问。点击检查更新时允许访问固定的 GitHub 接口。
 * 清单仍声明 INTERNET 权限，因为 Android WebView 对任何 http(s) 地址都要求该权限，即使响应来自本地拦截。</p>
 *
 * <p>页面契约：</p>
 * <ul>
 *     <li>{@code window.__handleBack()}：同步返回布尔值。仅当明确返回 {@code true} 时视为页面已处理
 *     返回键，其余情况（false / 未定义 / 异常 / 超时）由外壳结束 Activity。</li>
 *     <li>{@code window.ShilueNative.setTheme("light" | "dark")}：切换系统栏配色。</li>
 *     <li>{@code window.ShilueNative.haptic()}：轻触觉反馈，失败静默。</li>
 *     <li>{@code window.ShilueNative.openExternal(url)}：仅 http/https 交由系统浏览器打开。</li>
 * </ul>
 */
public class MainActivity extends ComponentActivity {

    private static final String TAG = "Shilue";

    private static final String LATEST_RELEASE = "https://api.github.com/repos/KoeterQwQ/SHILUE/releases/latest";
    private final ImportSources importSources = new ImportSources();

    private static final String ASSET_HOST = "appassets.androidplatform.net";
    private static final String ASSET_BASE_URL = "https://appassets.androidplatform.net/assets/";
    private static final String START_URL = ASSET_BASE_URL + "index.html";

    /** 页面 file input 最多回传 100 个 Uri。 */
    static final int MAX_PICK_ITEMS = 100;

    /** 等待 window.__handleBack() 回值的上限；超时按“未处理”结束 Activity。 */
    private static final long BACK_JS_TIMEOUT_MS = 1500L;

    /**
     * 只认布尔 true 为“已处理”。若页面未定义、抛异常或返回 Promise 等其它值，结果不是 true，
     * 外壳会结束 Activity。
     */
    private static final String BACK_SCRIPT =
            "(function(){try{if(typeof window.__handleBack==='function'){return window.__handleBack()===true;}}catch(e){}return false;})()";

    private static final String PREFS_NAME = "shilue_shell";
    private static final String KEY_BAR_THEME = "bar_theme";
    private static final String BAR_THEME_LIGHT = "light";
    private static final String BAR_THEME_DARK = "dark";

    @Nullable
    private WebView webView;
    private WebViewAssetLoader assetLoader;

    @Nullable
    private ValueCallback<Uri[]> pendingFileCallback;

    private ActivityResultLauncher<Intent> albumLauncher;
    private ActivityResultLauncher<PickVisualMediaRequest> pickSingleLauncher;
    private ActivityResultLauncher<PickVisualMediaRequest> pickMultipleLauncher;
    private ActivityResultLauncher<String[]> openDocumentLauncher;
    private ActivityResultLauncher<String[]> openMultipleDocumentsLauncher;

    private OnBackPressedCallback backCallback;
    private boolean backInFlight;
    private boolean finishingFromBack;
    private boolean appDarkTheme;
    /** "theme" | "sheet" | "dim" | "paper" — tells API 30+ which system-bar icons to use. */
    private String overlayBarMode = "theme";
    @Nullable
    private float[] pendingInsetCss;
    private boolean pageReadyForInsets;

    private final Handler mainHandler = new Handler(Looper.getMainLooper());

    private final Runnable backTimeout = new Runnable() {
        @Override
        public void run() {
            if (!backInFlight) {
                return;
            }
            Log.w(TAG, "window.__handleBack() timed out; finishing.");
            backInFlight = false;
            finishFromBack();
        }
    };

    @Override
    protected void onCreate(@Nullable Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // 仅调试构建允许 WebView 远程调试（chrome://inspect）；release 不开启。
        if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0) {
            WebView.setWebContentsDebuggingEnabled(true);
        }

        registerFileChooserLaunchers();
        importSources.register(this);

        // 先按上次页面选择的主题铺系统栏，避免冷启动时状态栏闪烁；随后页面启动时还会再调 setTheme。
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        applySystemBars(BAR_THEME_DARK.equals(prefs.getString(KEY_BAR_THEME, BAR_THEME_LIGHT)));

        setContentView(R.layout.activity_main);

        assetLoader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();

        webView = findViewById(R.id.web_view);
        configureWebView(webView);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            // Edge-to-edge (API 30+): feed live system-bar / cutout / IME insets into
            // CSS variables so headers, the dock, sheets and the viewer all stay clear
            // of notches and gesture bars while the cream/dark paper paints behind them.
            webView.setOnApplyWindowInsetsListener((view, insets) -> {
                Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                Insets ime = insets.getInsets(WindowInsets.Type.ime());
                float density = Math.max(1f, getResources().getDisplayMetrics().density);
                pendingInsetCss = new float[]{
                        bars.left / density,
                        bars.top / density,
                        bars.right / density,
                        bars.bottom / density,
                        ime.bottom / density
                };
                injectInsetsIfReady();
                return insets;
            });
            webView.requestApplyInsets();
        }

        // 返回键统一走 OnBackPressedDispatcher；只有回调为“已启用”且非 in-flight 时才会进页面。
        backCallback = new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                handleBackPressed();
            }
        };
        getOnBackPressedDispatcher().addCallback(this, backCallback);

        webView.loadUrl(START_URL);
    }

    private void configureWebView(@NonNull WebView view) {
        view.setBackgroundColor(getColor(R.color.cream));

        WebSettings settings = view.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);

        // 离线资源全部经 WebViewAssetLoader 提供，无需也不开放 file://；content:// 供文件选择回传读取。
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);

        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setSupportMultipleWindows(false);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setMediaPlaybackRequiresUserGesture(true);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);

        view.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageStarted(WebView webView, String url, Bitmap favicon) {
                importSources.clear();
                // A fresh document starts in the light app chrome, never in viewer mode.
                overlayBarMode = "theme";
                pageReadyForInsets = false;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    applySystemBars(appDarkTheme);
                }
            }

            @Override
            public void onPageCommitVisible(WebView webView, String url) {
                // The document root exists before the module script finishes; set the CSS
                // variables directly here to avoid an initial notch-overlap flash.
                pageReadyForInsets = true;
                injectInsetsIfReady();
            }

            @Override
            public void onPageFinished(WebView webView, String url) {
                pageReadyForInsets = true;
                injectInsetsIfReady();
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(@NonNull WebView webView, @NonNull WebResourceRequest request) {
                Uri uri = request.getUrl();
                WebResourceResponse local = assetLoader.shouldInterceptRequest(uri);
                if (local != null) {
                    return local;
                }
                // Only the anonymous GET for a user-initiated version check can leave the WebView.
                if (!request.isForMainFrame() && "GET".equals(request.getMethod())
                        && LATEST_RELEASE.equals(uri.toString())) {
                    return null;
                }
                String scheme = uri.getScheme();
                if ("http".equalsIgnoreCase(scheme) || "https".equalsIgnoreCase(scheme)) {
                    Log.w(TAG, "Blocked unexpected network subresource: " + uri);
                    return new WebResourceResponse(
                            "text/plain",
                            "utf-8",
                            404,
                            "Blocked",
                            Collections.emptyMap(),
                            new ByteArrayInputStream(new byte[0]));
                }
                return null;
            }

            @Override
            public boolean shouldOverrideUrlLoading(@NonNull WebView webView, @NonNull WebResourceRequest request) {
                return interceptNavigation(request.getUrl(), request.isForMainFrame());
            }
        });

        view.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView webView,
                                             ValueCallback<Uri[]> filePathCallback,
                                             FileChooserParams fileChooserParams) {
                return handleShowFileChooser(filePathCallback, fileChooserParams);
            }

            @Override
            public boolean onConsoleMessage(@NonNull ConsoleMessage consoleMessage) {
                Log.d(TAG, "console: " + consoleMessage.message()
                        + " @ " + consoleMessage.sourceId() + ":" + consoleMessage.lineNumber());
                return true;
            }
        });

        // 只暴露最小桥接对象；方法均在 JavaBridge 线程回调，内部切回主线程执行。
        view.addJavascriptInterface(new ShilueBridge(), "ShilueNative");
    }

    /** Pushes the latest system-bar/cutout/IME inset values into the page's CSS variables. */
    private void injectInsetsIfReady() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R || !pageReadyForInsets || webView == null || pendingInsetCss == null) {
            return;
        }
        final float[] inset = pendingInsetCss;
        final String left = String.format(Locale.US, "%.2f", inset[0]);
        final String top = String.format(Locale.US, "%.2f", inset[1]);
        final String right = String.format(Locale.US, "%.2f", inset[2]);
        final String bottom = String.format(Locale.US, "%.2f", inset[3]);
        final String ime = String.format(Locale.US, "%.2f", inset[4]);
        final String script = "(function(){var d=document.documentElement;if(!d)return;var s=d.style;"
                + "s.setProperty('--safe-left','" + left + "px');"
                + "s.setProperty('--safe-top','" + top + "px');"
                + "s.setProperty('--safe-right','" + right + "px');"
                + "s.setProperty('--safe-bottom','" + bottom + "px');"
                + "s.setProperty('--ime-bottom','" + ime + "px');"
                + "d.classList.toggle('keyboard-open'," + (inset[4] > 0.5f) + ");"
                + "if(typeof window.__setNativeInsets==='function'){window.__setNativeInsets({"
                + "left:" + left + ",top:" + top + ",right:" + right + ",bottom:" + bottom + ",imeBottom:" + ime
                + "});}})()";
        webView.evaluateJavascript(script, null);
    }

    // ---------------------------------------------------------------------------------------------
    // 导航：离线资源留在 WebView；外部 http/https 一律交给系统浏览器；其它 scheme 拦截。
    // ---------------------------------------------------------------------------------------------

    private boolean interceptNavigation(@NonNull Uri uri, boolean forMainFrame) {
        String scheme = uri.getScheme();
        String host = uri.getHost();

        if ("https".equalsIgnoreCase(scheme) && ASSET_HOST.equalsIgnoreCase(host)) {
            // 离线资源域名：交给 WebViewAssetLoader 处理。
            return false;
        }
        if ("http".equalsIgnoreCase(scheme) || "https".equalsIgnoreCase(scheme)) {
            if (forMainFrame) {
                launchExternalBrowser(uri);
            }
            // 无论主框架还是子框架，都不允许在 WebView 内加载外部站点。
            return true;
        }
        if ("about".equalsIgnoreCase(scheme) || "javascript".equalsIgnoreCase(scheme)
                || "data".equalsIgnoreCase(scheme) || "blob".equalsIgnoreCase(scheme)) {
            return false;
        }
        // intent:、file:、content: 等其它 scheme 一律拦截，不外跳。
        return true;
    }

    private void launchExternalBrowser(@NonNull Uri uri) {
        Intent intent = new Intent(Intent.ACTION_VIEW, uri);
        intent.addCategory(Intent.CATEGORY_BROWSABLE);
        try {
            startActivity(intent);
        } catch (RuntimeException e) {
            Log.w(TAG, "No browser available for " + uri, e);
            Toast.makeText(this, R.string.no_browser, Toast.LENGTH_SHORT).show();
        }
    }

    // ---------------------------------------------------------------------------------------------
    // 本机相册保留 MediaStore 原始 URI，未授权时也可用系统文件选择器导入。
    // ---------------------------------------------------------------------------------------------

    @SuppressWarnings("deprecation")
    private void registerFileChooserLaunchers() {
        albumLauncher = registerForActivityResult(
                new ActivityResultContracts.StartActivityForResult(), reply -> {
                    if (pendingFileCallback == null) return;
                    if (reply.getResultCode() == AlbumActivity.OPEN_FILES) {
                        launchDocuments(true, new String[]{"image/*"});
                    } else if (reply.getResultCode() == RESULT_OK && reply.getData() != null) {
                        deliverPickedUris(reply.getData().getParcelableArrayListExtra(AlbumActivity.PHOTOS));
                    } else {
                        deliverFileResult(null);
                    }
                });
        pickSingleLauncher = registerForActivityResult(
                new ActivityResultContracts.PickVisualMedia(),
                uri -> deliverFileResult(uri == null ? null : new Uri[]{uri}));

        // 系统 Photo Picker 有各自的单次可选上限（通常为 100），取二者较小值，避免超限崩溃。
        pickMultipleLauncher = registerForActivityResult(
                new ActivityResultContracts.PickMultipleVisualMedia(resolveMaxPickItems()),
                this::deliverPickedUris);

        openDocumentLauncher = registerForActivityResult(
                new ActivityResultContracts.OpenDocument(),
                uri -> deliverFileResult(uri == null ? null : new Uri[]{uri}));

        openMultipleDocumentsLauncher = registerForActivityResult(
                new ActivityResultContracts.OpenMultipleDocuments(),
                this::deliverPickedUris);
    }

    /**
     * PickMultipleVisualMedia 构造时会校验 maxItems &gt; 1；系统选择器可用时还会校验
     * maxItems &lt;= MediaStore.getPickImagesMaxLimit()。这里在 API 33+ 动态收窄到设备上限，
     * 其余情况使用需求约定的 100。
     */
    private static int resolveMaxPickItems() {
        int max = MAX_PICK_ITEMS;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            try {
                int limit = MediaStore.getPickImagesMaxLimit();
                if (limit > 1) {
                    max = Math.min(max, limit);
                }
            } catch (Throwable ignored) {
                // 个别 ROM 的实现异常时退回 100，launch 失败还会再回退文档选择器。
            }
        }
        return Math.max(2, max);
    }

    private boolean handleShowFileChooser(@Nullable ValueCallback<Uri[]> callback,
                                          @Nullable WebChromeClient.FileChooserParams params) {
        if (callback == null) {
            return false;
        }
        // 若上一次选择没有正常回传（极少见），先以取消结案，避免旧回调悬空。
        if (pendingFileCallback != null) {
            deliverFileResult(null);
        }
        importSources.clear();
        pendingFileCallback = callback;

        boolean multiple = params != null
                && params.getMode() == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE;
        String[] acceptTypes = params != null ? params.getAcceptTypes() : null;
        List<String> mimeTypes = normalizeMimeTypes(acceptTypes);

        // Some WebViews omit acceptTypes for the same multiple-image input.
        if (Build.VERSION.SDK_INT >= 30 && multiple && (mimeTypes.isEmpty() || mimeTypes.contains("image/*"))) {
            try {
                albumLauncher.launch(new Intent(this, AlbumActivity.class).putExtra("dark", appDarkTheme));
                return true;
            } catch (RuntimeException unavailable) {
                Log.w(TAG, "Album unavailable, using document picker.", unavailable);
            }
        }
        String[] types = mimeTypes.isEmpty() ? new String[]{"*/*"} : mimeTypes.toArray(new String[0]);
        launchDocuments(multiple, types);
        return true;
    }

    private void launchDocuments(boolean multiple, String[] types) {
        try {
            if (multiple) {
                openMultipleDocumentsLauncher.launch(types);
            } else {
                openDocumentLauncher.launch(types);
            }
        } catch (RuntimeException unavailable) {
            try {
                PickVisualMediaRequest request = new PickVisualMediaRequest.Builder()
                        .setMediaType(ActivityResultContracts.PickVisualMedia.ImageOnly.INSTANCE)
                        .build();
                if (multiple) {
                    pickMultipleLauncher.launch(request);
                } else {
                    pickSingleLauncher.launch(request);
                }
            } catch (RuntimeException failure) {
                deliverFileResult(null);
                Toast.makeText(this, "无法打开系统选图器", Toast.LENGTH_SHORT).show();
            }
        }
    }

    /**
     * 把 HTML accept 属性整理成 MIME 列表。空列表表示“未限定/任意类型”；
     * 无法识别的扩展名也按任意类型处理。支持逗号分隔及通配符。
     */
    @NonNull
    private static List<String> normalizeMimeTypes(@Nullable String[] acceptTypes) {
        List<String> result = new ArrayList<>();
        if (acceptTypes == null) {
            return result;
        }
        MimeTypeMap map = MimeTypeMap.getSingleton();
        for (String acceptType : acceptTypes) {
            if (acceptType == null) {
                continue;
            }
            for (String raw : acceptType.trim().split("[,\\s]+")) {
                String token = raw.trim().toLowerCase(Locale.US);
                if (token.isEmpty()) {
                    continue;
                }
                if ("*/*".equals(token) || "*".equals(token)) {
                    return new ArrayList<>();
                }
                String mime;
                if (token.startsWith(".")) {
                    mime = map.getMimeTypeFromExtension(token.substring(1));
                } else if (token.contains("/")) {
                    mime = token;
                } else {
                    mime = map.getMimeTypeFromExtension(token);
                }
                if (mime == null || mime.isEmpty()) {
                    return new ArrayList<>();
                }
                if (!result.contains(mime)) {
                    result.add(mime);
                }
            }
        }
        return result;
    }

    /** 多选结果统一入口：空列表按取消回传 null，并硬性截断到 100 项上限。 */
    private void deliverPickedUris(@Nullable List<Uri> uris) {
        if (uris == null || uris.isEmpty()) {
            deliverFileResult(null);
            return;
        }
        Uri[] array = uris.toArray(new Uri[0]);
        if (array.length > MAX_PICK_ITEMS) {
            array = Arrays.copyOf(array, MAX_PICK_ITEMS);
        }
        deliverFileResult(array);
    }

    /** 每个 onShowFileChooser 回调只回传一次；回调引用立刻清空，避免重复回调或泄漏。 */
    private void deliverFileResult(@Nullable Uri[] uris) {
        ValueCallback<Uri[]> callback = pendingFileCallback;
        pendingFileCallback = null;
        if (callback == null) {
            return;
        }
        try {
            importSources.remember(uris);
            callback.onReceiveValue(uris != null && uris.length > 0 ? uris : null);
        } catch (RuntimeException e) {
            importSources.clear();
            Log.w(TAG, "File chooser callback failed.", e);
        }
    }

    // ---------------------------------------------------------------------------------------------
    // 返回键：window.__handleBack() === true 才算页面已处理；否则结束 Activity。
    // ---------------------------------------------------------------------------------------------

    private void handleBackPressed() {
        if (backInFlight || finishingFromBack || isFinishing() || isDestroyed()) {
            return;
        }
        final WebView target = webView;
        if (target == null) {
            finishFromBack();
            return;
        }

        backInFlight = true;
        mainHandler.postDelayed(backTimeout, BACK_JS_TIMEOUT_MS);
        try {
            target.evaluateJavascript(BACK_SCRIPT, value -> {
                // 超时已经决定结束、或 Activity 已进入结束流程时，迟到的回值一律忽略。
                if (!backInFlight || finishingFromBack || isFinishing() || isDestroyed()) {
                    return;
                }
                mainHandler.removeCallbacks(backTimeout);
                backInFlight = false;
                if (value != null && "true".equals(value.trim())) {
                    Log.d(TAG, "Back handled by page.");
                    return;
                }
                finishFromBack();
            });
        } catch (RuntimeException e) {
            Log.w(TAG, "evaluateJavascript for back failed; finishing.", e);
            mainHandler.removeCallbacks(backTimeout);
            backInFlight = false;
            finishFromBack();
        }
    }

    /** 唯一的结束入口：先置位、停用返回回调，再调用一次 finish()。 */
    private void finishFromBack() {
        if (finishingFromBack || isFinishing() || isDestroyed()) {
            return;
        }
        finishingFromBack = true;
        backInFlight = false;
        mainHandler.removeCallbacks(backTimeout);
        if (backCallback != null) {
            backCallback.setEnabled(false);
        }
        finish();
    }

    // ---------------------------------------------------------------------------------------------
    // JS 桥：ShilueNative.setTheme / setOverlayBars / haptic / openExternal
    // ---------------------------------------------------------------------------------------------

    private final class ShilueBridge {

        @JavascriptInterface
        public void setTheme(final String theme) {
            final boolean dark;
            if (BAR_THEME_DARK.equals(theme)) {
                dark = true;
            } else if (BAR_THEME_LIGHT.equals(theme)) {
                dark = false;
            } else {
                return;
            }
            runOnUiThread(() -> {
                if (isFinishing() || isDestroyed()) {
                    return;
                }
                getSharedPreferences(PREFS_NAME, MODE_PRIVATE).edit()
                        .putString(KEY_BAR_THEME, dark ? BAR_THEME_DARK : BAR_THEME_LIGHT)
                        .apply();
                applySystemBars(dark);
            });
        }

        @JavascriptInterface
        public void setOverlayBars(final String mode) {
            final String normalized = "sheet".equals(mode) || "dim".equals(mode) || "paper".equals(mode) ? mode : "theme";
            runOnUiThread(() -> {
                if (isFinishing() || isDestroyed()) {
                    return;
                }
                overlayBarMode = normalized;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    applySystemBars(appDarkTheme);
                }
            });
        }

        @JavascriptInterface
        public void haptic() {
            runOnUiThread(() -> {
                WebView view = webView;
                if (view == null || isFinishing() || isDestroyed()) {
                    return;
                }
                try {
                    view.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK);
                } catch (RuntimeException e) {
                    Log.d(TAG, "haptic feedback ignored.", e);
                }
            });
        }

        @JavascriptInterface
        public String importBatch() {
            return importSources.batch();
        }

        // The page sends selection indexes and digests, never paths or URIs.
        @JavascriptInterface
        public void finishImport(String batch, String saved) {
            runOnUiThread(() -> {
                if (isFinishing() || isDestroyed() || webView == null) return;
                importSources.finish(MainActivity.this, batch, saved, (id, count) -> {
                    if (webView == null || isFinishing() || isDestroyed()) return;
                    webView.evaluateJavascript("window.__importResult?.(" + id + "," + count + ")", null);
                });
            });
        }

        @JavascriptInterface
        public void openExternal(final String url) {
            if (url == null) {
                return;
            }
            String raw = url.trim();
            if (raw.isEmpty()) {
                return;
            }
            final Uri uri;
            try {
                uri = Uri.parse(raw);
            } catch (RuntimeException e) {
                return;
            }
            if (uri == null) {
                return;
            }
            String scheme = uri.getScheme();
            if (scheme == null) {
                return;
            }
            scheme = scheme.toLowerCase(Locale.US);
            if (!"http".equals(scheme) && !"https".equals(scheme)) {
                // 只允许 http/https，其余 scheme（javascript:、intent:、file: 等）静默拒绝。
                return;
            }
            if (uri.getHost() == null || uri.getHost().isEmpty()) {
                return;
            }
            runOnUiThread(() -> {
                if (isFinishing() || isDestroyed()) {
                    return;
                }
                launchExternalBrowser(uri);
            });
        }
    }

    /**
     * 系统栏：
     * <ul>
     *     <li>API 30+：内容全面屏铺到状态栏/导航栏/挖孔后面（decorFitsSystemWindows=false，透明系统栏），
     *     安全区和软键盘高度由 {@link #injectInsetsIfReady()} 写入网页 CSS 变量；系统栏图标颜色按
     *     应用主题与最上层画面决定（theme 跟随应用；sheet 仅状态栏用亮色图标；dim 用于确认框等暗遮罩，
     *     两条栏都用亮色；paper 用于始终浅暖纸底的攻略册/看图器，两条栏都强制使用深色图标）。</li>
     *     <li>API 26–29：保持传统非全面屏布局与实色系统栏（API 26 导航栏不支持深色图标，浅色主题下用墨绿底亮图标）。</li>
     * </ul>
     */
    private void applySystemBars(boolean dark) {
        appDarkTheme = dark;
        Window window = getWindow();
        WindowInsetsControllerCompat controller =
                WindowCompat.getInsetsController(window, window.getDecorView());

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            WindowCompat.setDecorFitsSystemWindows(window, false);
            WindowManager.LayoutParams attributes = window.getAttributes();
            attributes.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            window.setAttributes(attributes);
            window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
            window.clearFlags(WindowManager.LayoutParams.FLAG_TRANSLUCENT_STATUS
                    | WindowManager.LayoutParams.FLAG_TRANSLUCENT_NAVIGATION);
            window.setStatusBarColor(Color.TRANSPARENT);
            window.setNavigationBarColor(Color.TRANSPARENT);
            window.setStatusBarContrastEnforced(false);
            window.setNavigationBarContrastEnforced(false);
            // paper = the page itself is a fixed light warm canvas even in dark app theme,
            // so both bars must use dark icons. sheet/dim continue to use light icons over
            // their dark scrims; theme keeps following the app theme.
            boolean paperBars = "paper".equals(overlayBarMode);
            boolean lightStatusIcons = !paperBars && (dark || !"theme".equals(overlayBarMode));
            boolean lightNavigationIcons = !paperBars && (dark || "dim".equals(overlayBarMode));
            controller.setAppearanceLightStatusBars(!lightStatusIcons);
            controller.setAppearanceLightNavigationBars(!lightNavigationIcons);
            return;
        }

        WindowCompat.setDecorFitsSystemWindows(window, true);
        boolean paperBars = "paper".equals(overlayBarMode);
        boolean darkBars = dark && !paperBars;
        int barColor = getColor(darkBars ? R.color.bar_dark : R.color.cream);

        window.setStatusBarColor(barColor);
        controller.setAppearanceLightStatusBars(!darkBars);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            window.setNavigationBarColor(barColor);
            controller.setAppearanceLightNavigationBars(!darkBars);
        } else {
            window.setNavigationBarColor(getColor(R.color.ink));
            controller.setAppearanceLightNavigationBars(false);
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            window.setStatusBarContrastEnforced(false);
            window.setNavigationBarContrastEnforced(false);
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            window.setNavigationBarDividerColor(barColor);
        }
    }

    // ---------------------------------------------------------------------------------------------
    // 生命周期
    // ---------------------------------------------------------------------------------------------

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) {
            webView.onResume();
        }
    }

    @Override
    protected void onPause() {
        if (webView != null) {
            webView.onPause();
        }
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        mainHandler.removeCallbacks(backTimeout);
        backInFlight = false;
        // 销毁前把未完成的文件选择回调以取消结案，避免 WebView / 页面挂起。
        deliverFileResult(null);

        WebView view = webView;
        webView = null;
        if (view != null) {
            ViewParent parent = view.getParent();
            if (parent instanceof ViewGroup) {
                ((ViewGroup) parent).removeView(view);
            }
            view.stopLoading();
            view.setWebChromeClient(null);
            view.destroy();
        }
        importSources.close();
        super.onDestroy();
    }
}
