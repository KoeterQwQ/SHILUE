# 开发与构建

[项目首页](../README.md) · [实现说明](../DESIGN.md) · [版本记录](../CHANGELOG.md)

拾略使用 Java 编写的 Android 外壳加载 [app/](../app) 中的 HTML、CSS 和 JavaScript。资源直接打进 APK，无需为 Android 构建启动 Node.js 服务。

| 项目 | 配置 |
| --- | --- |
| 包名 | `com.shilue.app` |
| 最低系统 | Android 8.0，API 26 |
| 编译与目标 SDK | API 34 |
| 构建工具 | JDK 17、Gradle 8.7、Build Tools 34.0.0 |
| 版本与依赖 | [app/build.gradle](app/build.gradle) |

## 在电脑上预览

从仓库根目录运行。预览服务只依赖 Node.js 内置模块。

```powershell
npm run preview
```

访问 [本地预览](http://127.0.0.1:4173/)。浏览器使用自己的存储空间，与手机图库相互独立。切换主机名、端口或浏览器用户配置后，看到的图库也会改变。

### 自动化测试

保留预览服务，在另一个终端运行以下命令。测试使用 Node.js 18 或更高版本、Playwright Core 和安装于 `C:\Program Files\Google\Chrome\Application\chrome.exe` 的 Chrome。

```powershell
npm ci
npm test
```

- `npm run test:stable` 覆盖导入、原图比对、排序、撤销、搜索与布局。
- `npm run test:features` 覆盖置顶与取消、分页、横滑、主题、图标、启动时序、示例清理、事务回滚、导入删除选项和手动检查更新。导入测试覆盖触屏点击方框、文字和整行，以及编辑名称时的操作。测试使用模拟的 Android 回调，不删除设备文件。
- 截图默认写入 `preview/screenshots/`。可通过 `PREVIEW_URL` 和 `TEST_OUTPUT` 指定预览地址与测试输出根目录。

用 JDK 17 单独验证原图摘要比对。测试只使用内存里的样本。

```powershell
javac -encoding UTF-8 -d .tooling/tmp/java20 android/app/src/main/java/com/shilue/app/SourceDigest.java tests/SourceDigestTest.java
java -cp .tooling/tmp/java20 com.shilue.app.SourceDigestTest
```

移动视口测试无法替代真机验证。请用临时测试图片检查确认、取消及不支持删除的来源。发版前建议在手机上检查系统选图、手势返回、桌面图标裁切、旧版覆盖安装和大图库滑动。

## 构建 APK

在 Windows 上安装 JDK 17，设置 `JAVA_HOME` 或用 `-JdkHome` 指定 JDK 路径。以下命令在项目根目录、PowerShell 7 中运行。

```powershell
pwsh -NoProfile -File scripts/android/build.ps1
```

第一次构建需要网络。[工具链脚本](../scripts/android/setup-toolchain.ps1) 会下载缺失的 Gradle 和 Android SDK 工具，并自动接受 Android SDK 许可。请在运行前确认许可条款。工具链、依赖与缓存保存在 `.tooling/`。

工具链和依赖就绪后，可离线构建。

```powershell
pwsh -NoProfile -File scripts/android/build.ps1 -Offline
```

[构建脚本](../scripts/android/build.ps1) 调用 `assembleDebug`，检查包名、版本、权限、签名和 ZIP 对齐，再逐个比对 APK 内网页资源的 SHA-256。通过后在 `dist/` 生成 APK、同名校验文件和 `build-info.txt`。如果缺少 `app/index.html`，原生外壳会退回占位页，发布前请确认构建信息指向 `app/`。

### 签名与升级

首次构建会在 `android/keystore/debug.keystore` 生成本机调试密钥。自行构建的 APK 通常与 GitHub 上的 APK 签名不同，不能直接覆盖安装。请用独立设备或模拟器测试，避免丢失原有收藏。密钥和构建输出不应提交到 Git。

## 代码入口

| 文件 | 职责 |
| --- | --- |
| [MainActivity.java](app/src/main/java/com/shilue/app/MainActivity.java) | 本地资源加载、选图、系统栏、安全区、返回键与外部链接 |
| [AlbumActivity.java](app/src/main/java/com/shilue/app/AlbumActivity.java) 和 [AlbumGrid.java](app/src/main/java/com/shilue/app/AlbumGrid.java) | 相册读取授权、相册筛选、缩略图和有序多选 |
| [app/js/app.js](../app/js/app.js) | 导航、导入、搜索、看图和撤销 |
| [app/js/db.js](../app/js/db.js) | IndexedDB 数据仓库与事务 |
| [app/styles.css](../app/styles.css) | 主题、排版和动效 |
| [tools/build-icons.mjs](../tools/build-icons.mjs) | 从矢量母稿生成 Android 和 Web 图标 |
| [示例图制作](../tools/demo-guides/README.md) | 生成内置示例和检查预览图 |

## 原生与网页的接口

- `WebViewAssetLoader` 把 `https://appassets.androidplatform.net/assets/` 映射到 APK 内资源。外部网页交给系统浏览器，检查更新时仅放行对本项目 GitHub Releases 最新版接口的 GET 请求。
- `window.ShilueNative` 提供主题、系统栏、触觉反馈和打开外部链接的接口。原生层通过 `__setNativeInsets` 更新安全区，通过 `__handleBack` 让网页先处理弹层和返回操作。
- Android 11 及以上首次添加图片时申请相册读取权限。Android 11 和 12 使用 `READ_EXTERNAL_STORAGE`，Android 13 起使用 `READ_MEDIA_IMAGES`，Android 14 起同时请求 `READ_MEDIA_VISUAL_USER_SELECTED`，支持仅访问部分照片。用户可在「管理可见照片」中调整授权范围。每次返回选图页都会重新查询可见图片。
- Android 8 至 10 或选择「从文件导入」时使用系统文档选择器。浏览器和只读来源可以导入，原图保留。
- [ImportSources](app/src/main/java/com/shilue/app/ImportSources.java) 在内存中记录本次选择的 URI。页面只提交一次性批次号、序号和已保存副本的摘要。原生层用 [SourceDigest](app/src/main/java/com/shilue/app/SourceDigest.java) 逐项核对。相册图片合并为一次 `MediaStore.createDeleteRequest` 请求，交给系统确认并永久删除。可删除的本地文档经用户确认后再校验一次，才调用 `DocumentsContract.deleteDocument`。同一次导入最多弹出一个删除确认框，不再要求重选，也不根据文件名推算原图路径。
