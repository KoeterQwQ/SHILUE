# 拾略 · Android 原生外壳与项目内构建环境

本目录是「拾略」的 Android 原生外壳（Java + WebView）。项目根 [app/](../app) 是离线网页资源，
构建时**直接作为 APK 的 assets 源目录**（不复制、不修改）。所有 Android 工具链、下载和缓存都在项目
`.tooling/` 内，不使用用户目录缓存；JDK 复用本机已有 JDK 17，不下载 JDK。

| 项目 | 值 |
| --- | --- |
| 应用名 | 拾略 |
| applicationId / namespace | `com.shilue.app` |
| versionName / versionCode | `1.2.0` / `3` |
| minSdk / targetSdk / compileSdk | `26` / `34` / `34` |
| 外壳语言 | Java 17（无 Kotlin 源码，无 Kotlin Gradle 插件） |
| 交付 APK | `dist/拾略-v1.2.0-debug.apk` |
| 入口 URL | `https://appassets.androidplatform.net/assets/index.html` |

> 每次构建的 SHA256、体积、时间、打进来的 assets 文件数都写在 `dist/build-info.txt`；
> 同名 `.sha256` 文件可直接用于校验。**以该文件和实际产物为准**，本文不硬编码易变的哈希。

---

## 1. 一键构建（日常只需要这一条）

在项目根（路径含中文也可以，本机已实测）：

```powershell
pwsh -NoProfile -File scripts\android\build.ps1
```

或者：

```bat
scripts\android\build.cmd
```

也可以从任意目录调用（脚本内部用 `$PSScriptRoot` 定位项目根）。Windows PowerShell 5.1 可用：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\android\build.ps1
```

常用参数：

| 参数 | 作用 |
| --- | --- |
| `-Offline` | 给 Gradle 加 `--offline`，完全离线构建（首次在线构建把依赖缓存进 `.tooling/gradle-home` 后可用；已实测 `-Offline -Clean` 全量构建成功） |
| `-Clean` | 先 `clean` 再 `assembleDebug` |
| `-SkipVerify` | 跳过下面的产物校验（默认不跳过） |
| `-JdkHome <目录>` | 指定 JDK 17；默认依次用 `JAVA_HOME`、本机已有的 `%LOCALAPPDATA%\Programs\Microsoft\jdk-17.0.15.6-hotspot` |

脚本会：

1. 设置完整环境变量（见第 3 节），必要时自动运行 `scripts/android/setup-toolchain.ps1` 安装缺失工具链；
2. 若 `android/keystore/debug.keystore` 不存在，用 JDK `keytool` 生成**项目内**调试签名；
3. 运行 Gradle `printWebAssetSource` + `assembleDebug`（`printWebAssetSource` 会打印 `WEB_ASSET_SOURCE=...` / `WEB_ASSET_INTEGRATED=true|false`）；
4. 先对 Gradle 构建输出做校验（见第 7 节）；**全部通过后**才复制为 `dist/拾略-v1.2.0-debug.apk`（校验失败不会用未验证的 APK 覆盖 dist 里上一份成功产物，也不会更新指纹）；
5. 写 `dist/拾略-v1.2.0-debug.apk.sha256`、`dist/build-info.txt`。

> 如果构建期间正好在改 `app/`，可能出现 “assets 在 APK 内与源文件内容不一致”——这说明文件在打包快照之后又被改了。
> 等文件写完重跑脚本即可（Gradle 会增量重打）。

**网页资源是自动选择的**：只要项目根 `app/index.html` 存在，就打包整个 `app/`；否则打包外壳占位页
`android/app/placeholder-assets/index.html`，并在输出里用黄字警告。`app/` 写完后直接重跑脚本即可切换，不需要改配置。
`dist/build-info.txt` 的 `webAssets=` 记录本次是 `app/ (integrated)` 还是 `android/app/placeholder-assets (placeholder)`。

### 首次安装工具链（一般不用手动跑）

`build.ps1` 发现缺失会自动调用；也可单独执行：

```powershell
pwsh -NoProfile -File scripts\android\setup-toolchain.ps1
```

它只写入 `.tooling/`，可重复运行（已存在的部分跳过）：

- 下载 Gradle 8.7：`https://mirrors.cloud.tencent.com/gradle/gradle-8.7-bin.zip` → `.tooling/gradle/gradle-8.7/`
- 下载 Android command-line tools 11076708：`https://dl.google.com/android/repository/commandlinetools-win-11076708_latest.zip` → `.tooling/android-sdk/cmdline-tools/latest/`
- `sdkmanager` 接受许可并安装 `platforms;android-34`、`build-tools;34.0.0`、`platform-tools`
- 原始 zip 留在 `.tooling/downloads/`（约 275 MB；不需要重装时可自行删除）

工具链缺失时的下载需要网络；装好并完成一次在线构建后，`build.ps1 -Offline` 即可断网重建。

---

## 2. 目录与关键文件

```
.tooling/                         全部由脚本生成，不属于源码
  gradle/gradle-8.7/              Gradle 8.7 发行版
  android-sdk/
    cmdline-tools/latest/
    platforms/android-34/
    build-tools/34.0.0/           aapt / aapt2 / apksigner / zipalign
    platform-tools/               adb（真机安装时可选使用，构建本身不需要）
  gradle-home/                    GRADLE_USER_HOME：AGP 8.5.2、androidx 依赖、转换/构建缓存
  android-user/                   ANDROID_USER_HOME（Android 工具的用户配置位置）
  home/                           JAVA_TOOL_OPTIONS 重定向后的 user.home（含 .android/analytics.settings）
  tmp/                            TEMP/TMP：Gradle/AAPT2/Java 临时文件
  downloads/                      下载的 zip

android/
  settings.gradle                 仓库：google()、mavenCentral()；包含 :app
  build.gradle                    AGP 8.5.2（Gradle 8.7 配套）
  gradle.properties               JVM 参数、AndroidX、android.overridePathCheck=true（见第 7 节）
  app/build.gradle                namespace/SDK/签名/依赖/assets 源目录选择
  app/src/main/AndroidManifest.xml
  app/src/main/java/com/shilue/app/MainActivity.java   全部外壳逻辑（单文件）
  app/src/main/res/layout/activity_main.xml             全屏 WebView
  app/src/main/res/values*/…                            主题、颜色、字符串
  app/src/main/res/drawable*/…、mipmap-anydpi-v26/v33/… 图标与启动画面
  app/placeholder-assets/index.html                     app/ 就绪前的占位页
  keystore/debug.keystore         项目内调试签名（由 build.ps1 在缺失时生成）

scripts/android/
  build.ps1 / build.cmd           一键构建 + 校验
  setup-toolchain.ps1             在 .tooling/ 安装工具链

dist/
  拾略-v1.2.0-debug.apk
  拾略-v1.2.0-debug.apk.sha256   “<sha256>  <文件名>” 格式
  build-info.txt                  本次构建元信息（纯文本 key=value）
```

Gradle 自身的 `android/.gradle/`、`android/app/build/` 等中间产物都留在 `android/` 内。

---

## 3. `build.ps1` 显式设置的环境变量

| 变量 | 值 / 说明 |
| --- | --- |
| `JAVA_HOME` | 已有 JDK 17（默认 `%LOCALAPPDATA%\Programs\Microsoft\jdk-17.0.15.6-hotspot`，可 `-JdkHome`/`JAVA_HOME` 覆盖）。**不下载 JDK** |
| `ANDROID_HOME`、`ANDROID_SDK_ROOT` | `<项目>/.tooling/android-sdk` |
| `ANDROID_USER_HOME` | `<项目>/.tooling/android-user`。**故意不设**已弃用的 `ANDROID_PREFS_ROOT`：两者同时存在时 AGP 8.5 会报 “Several environment variables … contain different paths” 并失败 |
| `GRADLE_USER_HOME` | `<项目>/.tooling/gradle-home`（Gradle 发行版缓存、依赖、守护进程日志都在这里） |
| `TEMP`、`TMP` | `<项目>/.tooling/tmp`（Java `hsperfdata_*`、AAPT2 临时文件等） |
| `GRADLE_OPTS` | `-Duser.home=<项目>/.tooling/home -Djava.io.tmpdir=<项目>/.tooling/tmp -Dfile.encoding=UTF-8` |
| `JAVA_TOOL_OPTIONS` | `-Duser.home=<项目>/.tooling/home`：让 **Gradle 守护进程**的 `user.home` 也落在项目内，AGP 的 `analytics.settings` 才不会写到 `%USERPROFILE%\.android`。启动时会打印一行 `Picked up JAVA_TOOL_OPTIONS: …`，属正常现象 |

补充：

- 构建脚本不会调用 `gradlew`/Gradle Wrapper，直接把 `.tooling/gradle/gradle-8.7/bin/gradle.bat` 传 `-p android` 调用。
- 调试签名是项目内的 `android/keystore/debug.keystore`（`signingConfigs.debug` 指向它），不依赖 `~/.android/debug.keystore`。
- 构建过程中**没有**任何缓存被写到 `%USERPROFILE%\.gradle` 或 `%USERPROFILE%\.android`（已核对；`.android` 里仍是原有的 `adbkey`、`adbkey.pub` 两项）。早先一次试构建因 AGP 按 `user.home` 写入了 `%USERPROFILE%\.android\analytics.settings`，该文件已删除，随后通过 `JAVA_TOOL_OPTIONS` 修复；现在它生成在 `.tooling/home/.android/analytics.settings`。

---

## 4. 网页资源如何进入 APK

`android/app/build.gradle` 中：

```groovy
def webAppDir = file('../../app')                       // 相对 android/app → 项目根/app
def hasWebApp = new File(webAppDir, 'index.html').isFile()
...
sourceSets {
    main {
        assets.srcDirs = [hasWebApp ? webAppDir : placeholderAssetsDir]
    }
}
```

- **不复制、不修改** `app/`；AAPT2 直接把 `app/` 的内容打进 APK 的 `assets/` 根。
- `WebViewAssetLoader` 的 `AssetsPathHandler` 挂在 `/assets/`：`assets/index.html` → `https://appassets.androidplatform.net/assets/index.html`；
  页面里的相对路径（`./js/app.js`、`./styles.css`、`./assets/...`）保持原样即可。
- `app/` 下除 AAPT 默认忽略项（隐藏文件/目录、`CVS`、`thumbs.db`、`picasa.ini`、`*.scc`、`*~`）外的**所有文件**都会进 APK，请勿把
  `node_modules/`、构建缓存、草稿等开发文件放进去。
- 构建后校验会枚举源目录所有文件，与 APK 内 `assets/` **逐文件 SHA256 比对**；缺失或内容不一致会让构建失败（不会出现“以为集成、实际旧文件”的假成功）。`index.html` 缺失则直接失败。
- 资源不走真实网络：`MainActivity` 在 `WebViewClient.shouldInterceptRequest` 中调用 `assetLoader.shouldInterceptRequest(uri)` 本地返回；其它 `http(s)` 子资源一律返回 404，防止意外联网。清单**必须**声明 `android.permission.INTERNET`：Android WebView 对任何 `https://…` 地址（即使响应由本地拦截）都要求该权限，缺少权限时 WebView 会直接报 `net::ERR_CACHE_MISS`，根本不会进入拦截回调。这是首次真机反馈后修复的关键点。

---

## 5. 原生外壳行为（`MainActivity.java`）

### 5.1 WebView

- `activity_main.xml`：整屏一个 `WebView`（ID `web_view`），背景奶油色 `#F5F0E6`，隐藏滚动条、去过度滚动；`windowSoftInputMode=adjustResize`，软键盘弹出时页面 resize；`configChanges` 覆盖旋转/尺寸/深色模式变化，避免 Activity 重建丢状态。
- `WebSettings`：`javaScriptEnabled=true`、`domStorageEnabled=true`、`databaseEnabled=true`；`allowFileAccess=false`、`allowContentAccess=true`（`content://` 用于文件选择回传，`file://` 不需要且不开放）；`allowFileAccessFromFileURLs=false`、`allowUniversalAccessFromFileURLs=false`；`mixedContentMode=NEVER_ALLOW`；`supportMultipleWindows=false`、`javaScriptCanOpenWindowsAutomatically=false`；关闭缩放（`supportZoom=false`、`builtInZoomControls=false`、`displayZoomControls=false`），`useWideViewPort=true`、`loadWithOverviewMode=true`；`mediaPlaybackRequiresUserGesture=true`。
- 仅当 `ApplicationInfo.FLAG_DEBUGGABLE` 置位（即 debug 构建）时调用 `WebView.setWebContentsDebuggingEnabled(true)`；release 不开启。
- `WebChromeClient.onConsoleMessage` 把页面 console 转到 logcat（tag `Shilue`）。
- 生命周期：`onResume/onPause` 转发给 WebView；`onDestroy` 先清返回键超时与挂起的文件回调，再 `stopLoading → removeView → setWebChromeClient(null) → destroy()`。

### 5.2 URL 策略（`shouldOverrideUrlLoading`）

| 目标 | 行为 |
| --- | --- |
| `https://appassets.androidplatform.net/…` | 不拦截，交给 `WebViewAssetLoader`（离线资源） |
| 其它 `http` / `https` | **主框架**：`Intent.ACTION_VIEW + CATEGORY_BROWSABLE` 交系统浏览器；子框架：直接拦截。两种情况都不在 WebView 内加载外部站 |
| `about:`、`javascript:`、`data:`、`blob:` | 放行给 WebView 自身 |
| `file:`、`content:`、`intent:` 等其它 scheme | 一律拦截，不外跳 |

`WebViewClient` 同时覆写 `shouldInterceptRequest(WebView, WebResourceRequest)`：先调用 `assetLoader.shouldInterceptRequest(uri)` 把 `/assets/**` 从 APK 内直接回传；其余 `http(s)` 子资源返回 404 并写 warning 日志，不走网络。**漏掉这次调用是首个预览 APK 在真机上打开就报 `ERR_CACHE_MISS` 的直接原因**（当时只创建了 `WebViewAssetLoader`，`WebView` 仍把它当成真实域名去请求，加上清单一度没有 `INTERNET` 权限，于是加载失败）。`build.ps1` 已加入防回归断言：源码必须存在 `shouldInterceptRequest → assetLoader.shouldInterceptRequest` 接线，且清单必须有 `INTERNET`。

没有可用浏览器时 Toast「没有可用的浏览器」（`R.string.no_browser`），不会崩溃。

### 5.3 JS 桥：`window.ShilueNative`

`webView.addJavascriptInterface(new ShilueBridge(), "ShilueNative")`；`@JavascriptInterface` 方法在 JavaBridge 线程回调，内部都切回主线程。只暴露以下 4 个 void 方法：

| 方法 | 行为 |
| --- | --- |
| `setTheme("light" \| "dark")` | 记录应用主题并用 `WindowInsetsControllerCompat` 调整系统栏图标明暗；结果写入 SharedPreferences（`shilue_shell/bar_theme`），**下次冷启动在 `setContentView` 前先恢复**。只接受这两个精确字符串，其它值忽略。API 30+ 见下方全面屏说明；API 26–29 仍是奶油/墨绿实色系统栏 |
| `setOverlayBars("theme" \| "sheet" \| "dim")` | API 30+ 的系统栏图标对比模式：`theme` 沿用应用主题；`sheet` 仅状态栏用亮色图标（深色遮罩上）、导航栏沿用主题（浅色抽屉纸面）；`dim` 状态栏和导航栏都用亮色图标（看图/确认框/键盘上方的抽屉）。JS 的 `syncNativeOverlayBars()` 在弹层栈变化和 IME 出现/收起时调用；API 26–29 无效果 |
| `haptic()` | `webView.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK)`，轻触觉反馈；失败/被系统禁用时静默忽略 |
| `openExternal(url)` | 仅当 scheme 为 `http`/`https`（大小写不敏感）且 host 非空才 `ACTION_VIEW` 交系统浏览器；`javascript:`、`intent:`、`file:`、`content:` 等一律静默拒绝。调用失败 Toast |

**API 26 注意**：Android 8.0 的系统不支持导航栏深色图标。所以浅色主题在 API 26 的导航栏保留 `#18231C` 墨绿底 + 亮色图标（避免白图标压在奶油底上看不见）；**API 27+** 才能得到奶油底 + 深色图标。状态栏在 API 26 就是奶油底 + 深色图标。`dark` 主题在 API 26+ 都是 `#0F1612` + 亮色图标。

页面调用示例（当前 `app/js/app.js` 已在用）：

```js
window.ShilueNative && window.ShilueNative.setTheme('light'); // 或 'dark'
window.ShilueNative && window.ShilueNative.setOverlayBars('dim'); // theme | sheet | dim
window.ShilueNative && window.ShilueNative.haptic();
window.ShilueNative && window.ShilueNative.openExternal('https://example.com/guide');
```

### 5.3.1 全面屏 / 安全区 / 软键盘（API 30+）

- `applySystemBars()` 在 API 30+ 调用 `WindowCompat.setDecorFitsSystemWindows(window,false)`、`WindowInsetsControllerCompat`，系统状态栏与导航栏设为 `Color.TRANSPARENT`，关闭 system bar contrast；`layoutInDisplayCutoutMode=SHORT_EDGES`，内容绘制到状态栏/导航栏/挖孔后面。API 26–29 保持 `decorFitsSystemWindows=true` 与原主题色系统栏，避免旧系统兼容风险（API 26 导航栏仍是墨绿底亮图标）。
- `webView.setOnApplyWindowInsetsListener` 读取 `systemBars | displayCutout` 与 `ime` 的真实 insets，按 `density` 换算成 CSS px，注入：
  `window.__setNativeInsets({ left, top, right, bottom, imeBottom })`。
  页面 CSS 变量 `--safe-top/right/bottom/left`、`--ime-bottom` 控制所有 header、底部 dock、操作栏、底部抽屉、看图工具与图片取景；`html.keyboard-open` 在 IME 可见时给底部抽屉加底部让位，让它浮在键盘上方。
- 首帧防刘海遮挡：`onPageCommitVisible` 与 `onPageFinished` 都用直接写 `document.documentElement.style` 的脚本 + `__setNativeInsets` 二次注入；inset 变化（旋转、键盘）会再次注入。
- **看图 / 弹层系统栏图标**：页面 `syncNativeOverlayBars()` 根据最上层弹层类型调用 `setOverlayBars(mode)`；`onPageStarted` 会把模式重置为 `theme`，避免刷新后残留。
- **全面屏运行仍需真机确认**（本机无设备）：键盘高度变化、切后台再回来、3 键导航/手势导航、挖孔/圆角屏的观感；只做了源码/构建校验和 Web 侧 `__setNativeInsets` 的变量测试。

`openExternal` 如果不存在（普通浏览器打开网页时），链接仍可用 `target="_blank"` 或普通跳转——外壳的
`shouldOverrideUrlLoading` 同样会把 http/https 交系统浏览器。外部链接请用带 `http(s)://` 的绝对地址。

### 5.4 系统返回键契约

```js
// 页面需定义同步函数；只认严格的布尔 true
window.__handleBack = function () {
  if (state.dialogOpen) { closeDialog(); return true; }  // 页面已处理 → 外壳不退出
  return false;                                          // 未处理 → 外壳结束 Activity
};
```

外壳实现（`handleBackPressed` / `finishFromBack`）：

- 用 `OnBackPressedDispatcher` 接管返回键（manifest 里 `android:enableOnBackInvokedCallback="false"`，走传统返回路径；targetSdk 34 下默认也是关）。
- 每次返回执行：`evaluateJavascript("(function(){try{if(typeof window.__handleBack==='function'){return window.__handleBack()===true;}}catch(e){}return false;})()", …)`。
- **只有回值恰好是 `true`**（JSON 布尔）才视为页面已处理；`false`、`undefined`、异常、返回 Promise、没有该函数都按未处理。
- `__handleBack()` 必须是**同步**返回布尔值的普通函数；异步 Promise 不会等待（会被当成未处理）。
- 竞态安全：`backInFlight` 保证一次返回只发一次 JS 调用；处理中再次按返回会被忽略；`finishingFromBack` + 禁用 `OnBackPressedCallback` 保证 `finish()` 只调用一次；JS 回调若在决策之后才到达（超时后/已开始结束）会被忽略。
- 兜底：1500 ms 内没有回调（WebView 卡死等）按未处理结束；`evaluateJavascript` 抛异常也结束。页面正常返回 `true` 时立即清掉超时计时器。
- 结束后再次返回不会触发二次 `finish`。

> 当前 `app/js/app.js` 末尾已定义同步的 `window.__handleBack`：有弹层/查看器先关层，书库/图片/设置页返回首页，首页返回 `false`（交给外壳退出）。如果后续改动页面路由，请保持“已处理返回 `true`、首页返回 `false`”的约定。

### 5.5 文件选择（`onShowFileChooser`）

全部通过 Activity Result API，**不申请**相册/存储/媒体权限，也没有 `READ_MEDIA_IMAGES`、`READ_EXTERNAL_STORAGE` 等：

| 页面 `<input type=file>` 的情况 | 行为 |
| --- | --- |
| `accept` 为空 / `*/*` / 只含图片类型（如 `image/*`），且设备有 Photo Picker | `multiple` → `PickMultipleVisualMedia`（多选，最多 100 张）；单选框 → `PickVisualMedia`（单选）。`PickVisualMediaRequest.mediaType = ImageOnly` |
| 同上但设备没有 Photo Picker（API 26–29 未带照片选择器、或没有 Play 服务/系统回退），或 Photo Picker 启动抛异常 | 回退 `OpenMultipleDocuments` / `OpenDocument`，MIME 用页面 accept；accept 为空时用 `*/*` |
| `accept` 含非图片类型（如 `application/pdf`、`.zip`） | 直接用系统文档选择器 `OpenMultipleDocuments` / `OpenDocument`，`EXTRA_MIME_TYPES` 用解析后的 MIME 列表 |
| 页面 `multiple` 属性 | 决定多选/单选（`FileChooserParams.getMode()==MODE_OPEN_MULTIPLE`）；多选结果硬性截断为最多 100 个 Uri |

实现细节：

- `resolveMaxPickItems()`：API 33+ 取 `min(100, MediaStore.getPickImagesMaxLimit())`，避免个别设备上限低于 100 时 `PickMultipleVisualMedia` 内部 `require(maxItems <= getPickImagesMaxLimit())` 抛异常；API 33 以下按需求传 100。即便启动异常也会回退文档选择器。
- `accept` 解析支持逗号/空白分隔、`image/*` 通配、MIME、`.jpg` 等扩展名（`MimeTypeMap` 转换）；无法识别时按“任意类型”处理。
- Photo Picker 可用性用 `ActivityResultContracts.PickVisualMedia.isPhotoPickerAvailable(context)` 判断（包含系统选择器、系统回退选择器和 GMS 回退选择器）。
- 每个 `onShowFileChooser` 的 `ValueCallback<Uri[]>` 只回传一次；`pendingFileCallback` 在回传前立即清空；新的选择到来时若上一个仍未回传，先以 `null` 取消旧的；取消选择回传 `null`；`onDestroy` 时再以 `null` 结案，避免 WebView 悬挂/泄漏。
- 不主动 `takePersistableUriPermission`：Photo Picker/文档选择器给本次应用的临时读取授权，WebView 在页面内读取选中文件（`content://`）由系统授权覆盖；如将来页面需要长期保留原图 URI 再另行处理。

---

## 6. 主题、图标与启动画面

### 6.1 颜色

`res/values/colors.xml`：

| 名称 | 值 | 用途 |
| --- | --- | --- |
| `cream` | `#F5F0E6` | 奶油纸底：启动背景、浅色系统栏、图标封面 |
| `ink` | `#18231C` | 墨绿：图标背景、书签线条、API 26 浅色导航栏 |
| `bar_dark` | `#0F1612` | 深色主题系统栏 |
| `lime` | `#C9E76B` | 青柠书签丝带 |
| `ic_launcher_background` | `#18231C` | 自适应图标底色 |

`res/values/themes.xml` 定义 `Theme.Shilue.Base`（`android:Theme.Material.Light.NoActionBar`，奶油色窗口背景、状态栏奶油底 + 深色图标、无 ActionBar）与 `Theme.Shilue`；`values-v27/themes.xml` 把导航栏改为奶油底 + 深色图标；`values-v31/themes.xml` 增加 Android 12+ 系统启动画面属性（`windowSplashScreenBackground=@color/cream`、`windowSplashScreenAnimatedIcon=@mipmap/ic_launcher`）。运行时 `applySystemBars()` 会按页面选择的主题再覆盖系统栏颜色/图标（页面设置优先）。

### 6.2 当前图标（可替换）与替换方式

墨绿底 + 奶油色攻略册 + 青柠书签丝带 + 墨绿装订线/文字线，全部是矢量，无位图：

| 资源 | 路径 | 说明 |
| --- | --- | --- |
| 自适应图标前景（108dp 画布） | `android/app/src/main/res/drawable/ic_launcher_foreground.xml` | 换图标改这个（或换成同名 drawable）；关键图形保持在中心安全区（约 66dp）内 |
| 单色主题图标（Android 13+） | `android/app/src/main/res/drawable/ic_launcher_monochrome.xml` | 系统按主题着色；改前景时同步换 |
| 启动徽标（API 26–30 启动窗口背景用） | `android/app/src/main/res/drawable/ic_splash.xml` | 圆形墨绿底 + 同款攻略册；单独的资源 |
| 启动窗口背景 | `android/app/src/main/res/drawable/launch_background.xml` | 奶油底 + 居中 132dp 的 `ic_splash` |
| 图标背景色 | `android/app/src/main/res/values/colors.xml` → `ic_launcher_background` | 当前 `#18231C` |
| 自适应图标入口 | `android/app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml`、`ic_launcher_round.xml`；`mipmap-anydpi-v33/…`（多一个 `<monochrome>`） | 引用上面的前景 + 背景色；加位图 mipmap 或改引用都行 |
| 应用名 | `res/values/strings.xml` → `app_name` = `拾略` | manifest 的 label/roundIcon 都用它 |

替换后重跑 `scripts/android/build.ps1`（必要时 `-Clean`）即可。若换成 PNG/WebP 位图：把文件放进 `res/mipmap-*/` 并让
`ic_launcher.xml` 的 `<foreground android:drawable="@mipmap/…"/>` 指向新资源，或直接把 `android:icon/@mipmap` 换成普通位图（注意各密度与自适应图标规范）。
应用内网页自己的 favicon/logo 属于 `app/`，由网页负责人维护，与原生 launcher 图标无关。

---

## 7. 校验（`build.ps1` 默认全部执行，任一项失败则退出码非 0）

1. **`aapt2 dump badging`**（build-tools 34.0.0）断言：
   - `package: name='com.shilue.app' versionCode='3' versionName='1.2.0'`
   - `sdkVersion:'26'`、`targetSdkVersion:'34'`
   - `application-label:'拾略'`
   - `launchable-activity: name='com.shilue.app.MainActivity'`
   - `application-icon-…` 存在
   - 权限只允许两条：`android.permission.INTERNET`（Android WebView 加载本地 `https://appassets…` 资源所必需的普通权限，安装不弹窗；实际所有资源都在 `shouldInterceptRequest` 本地返回，其它 `http(s)` 子资源被 404 拦掉）与 `com.shilue.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`（`androidx.core` 合并带入的 signature 级权限，保护非导出广播接收器）。禁止 `ACCESS_NETWORK_STATE`、`READ_EXTERNAL_STORAGE`、`WRITE_EXTERNAL_STORAGE`、`READ_MEDIA_IMAGES`、`READ_MEDIA_VIDEO`、`READ_MEDIA_VISUAL_USER_SELECTED`、`CAMERA`。
2. **`apksigner verify --verbose --print-certs`**：必须 `Verifies`、退出码 0；显示签名方案（当前 debug 产物 v2 为 true，v1/v3 为 false）与证书 `CN=Android Debug, O=Android, C=US`。签名是项目内 debug keystore（storepass/keypass 均为 `android`，alias `androiddebugkey`）——**仅调试用，不能当发布签名**。
3. **`zipalign -c -v 4`**：退出码 0。
4. **assets 完整性**：用 .NET `ZipFile` 打开 APK，枚举 `assets/` 下所有文件，与本次源目录（`app/` 或占位目录）**逐文件 SHA256 比对**；缺文件/内容不一致/没有 `assets/index.html` 都会失败；并打印文件数量。
5. **`index.html` 本地引用提示（只警告、不阻断）**：检查 `index.html` 里 `href`/`src` 指向的本地文件是否都在源目录（跳过 `#`、`data:`、`http(s):` 等）。如果还缺 `styles.css`、图标之类会打黄字警告，提醒网页源文件可能还没写齐；这不影响 APK 的结构与签名校验。
6. **WebView 接线与全面屏防回归**：扫描 `MainActivity.java`，断言存在 `WebResourceResponse shouldInterceptRequest(...WebResourceRequest...)`、`assetLoader.shouldInterceptRequest(`、`setOnApplyWindowInsetsListener`、`__setNativeInsets`、`setOverlayBars`；断言 `AndroidManifest.xml` 含 `android.permission.INTERNET`；断言 `styles.css` 含 `--safe-top`、`var(--safe-bottom)`、`--ime-bottom`。缺任一项直接构建失败。
7. 生成 `dist/…sha256` 与 `dist/build-info.txt`。

补充说明：

- 校验用的是 **`aapt2 dump badging`**，不是老的 `aapt.exe`：旧 `aapt.exe` 在含中文的路径下会 `Illegal byte sequence` 打不开 APK（本机实测）；`aapt2` 是 build-tools 34 的官方工具，信息等价且完整。`aapt.exe` 仍随 SDK 安装，仅作备用。
- 如果手动想用其他工具检查同一文件：`aapt2 dump badging dist\拾略-v1.2.0-debug.apk`、`apksigner verify --verbose dist\拾略-v1.2.0-debug.apk`（需设 `JAVA_HOME`）、`zipalign -c -v 4 …`。工具在 `.tooling/android-sdk/build-tools/34.0.0/`。
- 合并后的 manifest（`apkanalyzer manifest print` 可看）：`MainActivity` exported=true 且仅 MAIN/LAUNCHER；`allowBackup=false`、`usesCleartextTraffic=false`、`debuggable=true`（debug）；androidx 的 `InitializationProvider`/`ProfileInstallerInitializer`/`ProfileInstallReceiver`（`android:permission=android.permission.DUMP`）是 `androidx.activity` 传递依赖 `androidx.profileinstaller` 的标准组件。
- `-Offline -Clean` 已在缓存准备好后实测成功（35 个任务，19 个来自构建缓存）。

---

## 8. 构建过程中踩到的坑与当前配置原因（改配置前请先看）

1. **项目路径含中文**：AGP 8.5 默认会 `StopExecutionException: Your project path contains non-ASCII characters`。`android/gradle.properties` 里加了官方提示的
   `android.overridePathCheck=true`（会有 “experimental” 警告），本机实测 `assembleDebug`、R 资源处理、DEX、打包、签名全部成功。若项目挪到纯 ASCII 路径，可删掉该行。
2. **`ANDROID_PREFS_ROOT` 与 `ANDROID_USER_HOME` 同时设置**：AGP 8.5.2 的 `AndroidLocationsException: Several environment variables and/or system properties contain different paths…`。现在只设 `ANDROID_USER_HOME`。
3. **Kotlin stdlib 重复类**：`androidx.activity:1.9.3` / `androidx.webkit:1.12.1` 的传递依赖里 `kotlin-stdlib 1.8.22` 与 `kotlin-stdlib-jdk7/jdk8 1.6.21` 冲突（`checkDebugDuplicateClasses` 失败）。已在 `android/app/build.gradle` 加 `implementation platform('org.jetbrains.kotlin:kotlin-bom:1.8.22')` 对齐全部 Kotlin 模块。若升级依赖，请保留/调整这个 BOM。
4. **AGP analytics 写到用户目录**：AGP 按 `user.home` 写 `<user.home>/.android/analytics.settings`，不认 `ANDROID_USER_HOME`。`build.ps1` 用 `JAVA_TOOL_OPTIONS=-Duser.home=<项目>/.tooling/home` 让 Gradle 客户端与守护进程都改到项目内。若你在别处直接运行 `.tooling/gradle/gradle-8.7/bin/gradle.bat` 而不带这些环境变量，AGP 可能又在 `%USERPROFILE%\.android` 写一个 `analytics.settings` 并新建 `%USERPROFILE%\.gradle`——**请始终用 `build.ps1`**。
5. **`aapt.exe` 非 Unicode 路径**：见第 7 节，用 `aapt2`。`apksigner.bat` / `zipalign.exe` / `apkanalyzer.bat` 对中文路径工作正常。
6. **Gradle 守护进程环境**：脚本启动的 daemon 都带项目内 `user.home`、`GRADLE_USER_HOME`、`TEMP`。如果手动改过环境后出现奇怪缓存位置，先 `…gradle.bat --stop` 再重跑 `build.ps1`（脚本会清理/重建需要的配置）。**注意不要在环境里再 export `ANDROID_PREFS_ROOT`**。
7. **磁盘占用**：交付时 `.tooling/` 约 1.2 GB —— android-sdk 约 395 MB、downloads 约 275 MB、gradle 约 142 MB、gradle-home 约 383 MB（AGP/androidx 依赖与转换缓存）、android-user 约 4 MB；其中 `.tooling/npm-cache`（约 20 MB）是网页工作流共用的，不属于 Android 工具链。`dist/` 约 8.7 MB。全部在项目文件夹内。重装工具链时可删除 `.tooling/downloads` 的 zip，但之后 `setup-toolchain.ps1` 需要重新下载。

---

## 9. 已知限制与未验证项（请勿当作已真机验证）

本机没有 Android SDK 模拟器镜像、没有可用的虚拟化，也没有连接 adb 设备，因此 **只做了构建期与静态校验**：

- **用户手机实测反馈（2026-12-20）**：首个预览包安装后打开报 `net::ERR_CACHE_MISS`。经排查是原生壳漏接 `shouldInterceptRequest` + 清单缺少 `INTERNET`；已修复、重打包并加了构建期防回归断言。修复后的包仍**未**在本机真机上重新验证，需要安装新包复测。
- **未在真机/模拟器上安装或启动过 APK**。启动白屏/闪屏、WebView 加载离线资源、字体显示、返回键、Photo Picker/文档选择器交互、
  页面读取选中图片、外部浏览器打开、主题切换、触觉反馈、键盘 adjustResize 等运行时行为都**没有实际点按验证**，需要真机确认。
- **全面屏/安全区/软键盘/系统栏图标切换（API 30+）** 只做了 Java 编译、构建期源码断言、Web 侧 `__setNativeInsets` 变量测试与浏览器模拟；真实刘海屏、3 键/手势导航、软键盘的实际 insets 数值与观感需要真机确认。Android 8–9 走旧式实体系统栏布局，无全面屏延伸。
- 图标/启动画面只做了资源编译与 APK 内存在性、badging 检查，**未目视确认**各 launcher 下的裁切效果。
- API 26 导航栏深色图标不可用，浅色主题那里是墨绿底亮图标（有意为之，见 5.3）。
- 若设备的 Photo Picker 上限低于 100，最多可选数是该设备上限（API 33+ 动态收窄）；文档选择器回退路径的 100 上限由外壳截断（系统 UI 本身不限制）。
- WebView 的 `shouldOverrideUrlLoading` 对 `target=_blank` 的行为依赖系统 WebView 版本；页面优先调用 `ShilueNative.openExternal()` 最稳。`setSupportMultipleWindows(false)` 下若不支持多窗口，`target=_blank` 通常在同一个 WebView 触发导航，仍会被拦截到系统浏览器。
- debug APK 每次重打的 SHA256 可能因签名/打包时间戳而变化（正常）；请以同次生成的 `.sha256` 为准。
- release 构建没有正式签名/混淆配置，不在交付范围；交付物是 debug 签名 APK。

如需真机验证，插上设备并开启 USB 调试后，可用 `.tooling/android-sdk/platform-tools/adb.exe install -r "dist\拾略-v1.2.0-debug.apk"`（adb 随 `setup-toolchain.ps1` 安装；本机当前无设备）。

---

## 10. 本次交付快照（2026-12-20，v1.2.0 恢复上一版样式 + 帖子式攻略册）

- `app/` 共 **26 个文件**（index.html、styles.css、manifest.webmanifest、js/5 个、assets/icons/3 个、assets/fonts/4 个（含 2 个 OFL 文本）、assets/demo/manifest.json + 10 张 jpg），构建前后逐文件哈希核对**未发生变化**。
- 执行：`pwsh -NoProfile -File scripts\android\build.ps1 -Offline -Clean`（完全离线，先 clean）。
- 产物：`dist/拾略-v1.2.0-debug.apk`，**8,699,705 bytes（8.30 MiB）**（恢复 v1.0.0 奶油纸/墨青柠编辑感首页、所有攻略图与设置；保留帖子式固定一屏攻略册；仅精简英文口号与长说明；`versionCode=3`，`builtAt=2026-12-20T20:45:50+08:00`）。
- SHA256：`48eecd74ad7041621d24cf33395338e7abfa8e08ee6971d8d704700ecf479f3e`（与同次 `dist/拾略-v1.2.0-debug.apk.sha256`、`dist/build-info.txt` 一致）。
- APK 内 `assets/` **26 个文件**与 `app/` 逐文件 SHA256 一致；重点核对：`styles.css` 97,076 B、`app.js` 164,253 B、`assets/icons/icon-192.png` 17,898 B、`assets/icons/icon-512.png` 72,247 B、`assets/demo/tundra-03.jpg` 294,906 B、`assets/demo/manifest.json` 3,318 B；`index.html` 的本地 href/src 引用全部存在。
- 打包后的 `assets/js/app.js` 中确认含 `window.__handleBack = function handleBack`、`ShilueNative.setTheme`、`ShilueNative.haptic`、`ShilueNative.openExternal` 调用。
- `aapt2 dump badging`：`com.shilue.app` / versionCode 3 / versionName 1.2.0 / minSdk 26 / targetSdk 34 / label 拾略 / launchable `com.shilue.app.MainActivity`；权限只有 `android.permission.INTERNET` 与 androidx.core 自动合并的 signature 级 `com.shilue.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`，无网络状态、相册、存储、相机权限。WebView 接线与 INTERNET 权限已通过 `build.ps1` 的防回归检查。
- `apksigner verify --verbose --print-certs`：`Verifies`，v2 = true，证书 `CN=Android Debug, O=Android, C=US`（项目内 debug keystore）；证书 SHA-256 与 v1.0.0 / v1.1.0 相同（`6a242072...8dfb6a3d`），可在已安装 v1.0.0 或 v1.1.0 的设备上直接覆盖升级，数据保留。
- `zipalign -c -v 4`：通过。
- 构建后复核：`%USERPROFILE%\.gradle` 不存在；`%USERPROFILE%\.android` 仍只有原有的 `adbkey`、`adbkey.pub`；AGP 的 `analytics.settings` 位于 `.tooling/home/.android/`。
- 网页端 v1.2.0：从 Gradle 构建缓存找回最终 v1.0.0 产物（26 个文件完整）；以此为基底恢复奶油纸/墨青柠编辑感首页、所有攻略图页、我的拾略、底部三栏与弹层；攻略册仍为小红书帖子式上 2/3 图片、下 1/3 名称与备注固定一屏，批量选择在帖子内；仅清除英文 eyebrow、口号、落款、长承诺与操作说明。Android 启动/系统栏配色同步恢复为 `#F5F0E6` / `#18231C` / `#0F1612`。`node tests/e2e.mjs` 的 16 项回归（含富首页、2:1 固定帖子、双击/沉浸看图、`__setNativeInsets` 变量测试）全部通过，29 张新验收截图。历史版本存档见 `backups/` 与 `dist/archive/`。
- **仍未做真机/模拟器运行验证**（见第 9 节）；以上均为构建期、APK 静态、内容校验与 Chromium 手机视口测试结果。
