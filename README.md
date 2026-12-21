# 拾略 SHILUE

只存本机的 Android 游戏攻略图册。把游戏攻略截图收进自己的攻略册；相册里删了，APP 里的副本还在。

![拾略 v1.7.3 · 核心界面](<preview/overview.jpg>)

---

## 当前版本：v1.7.3（versionCode 12）

**v1.7.3：滑屏功能已按你的要求完整回档，三个主页只通过底部导航切换；保留原创攻略册插画，但 Android 自适应前景改为已烘焙透明安全区的专用位图，可见图形约54dp，不再依赖启动器执行 dp 容器尺寸；Android 启动画面改用整张不透明奶油底专用图，彻底消除透明图可能出现的黑边。**

- 正式安装包：[GitHub Releases · 拾略 v1.7.3](https://github.com/KoeterQwQ/SHILUE/releases/latest)，APK 为 **9,210,937 bytes（8.78 MiB）**，Android 8.0+（`minSdk 26` / `targetSdk 34`）。
- SHA-256：`97f72a2926697e7bbc0b025e8156bdf3a2ff377c1c9925b642d12da2a399a06a`；Release 同时附 APK 与 `.sha256` 校验文件。
- 同一 debug 签名；v1.0.0–v1.7.2 可直接覆盖，资料保留。若装过已取消的 `v1.7.0-test`（versionCode 8），也可直接覆盖，恢复纯相册版。
- 当前正式版源码在 `main` 分支，Git 历史与 Release 版本对应；旧 APK、构建缓存和本地签名材料不纳入公开仓库。

## v1.7.3 本次调整

### A. 滑屏完整回档：只保留底部导航

- 已删除 `bindMainPageSwipes`、全部 `pointerdown/move/up` 滑屏状态机、速度样本、rAF 拖动位移、`mainSwipe/suppressSwipeClickUntil`、方向性 `playSwipeEnter` 与 `enteringAnimation`。`navigate()` 恢复为只接受普通导航，统一使用原来的240ms等比淡出/新页入场，不再有水平推进分支。
- 已删除主页面为滑屏添加的 `touch-action: pan-y`、`will-change: transform`、`translateZ(0)`、`backface-visibility:hidden` 以及筛选条 `touch-action:pan-x`。页面不再为拖动手势常驻合成层或保留内联位移。
- 三个主页现在只通过底部「书架 / 图片 / 我的」按钮切换。横向拖动不会换页；竖向滚动、攻略册内横向翻图、筛选条横滑、看图缩放与长按批量选择全部保留原功能。
- 自动化新增回档断言：源码不含任何滑屏函数/状态/方向动画；运行时在书架、图片、我的三页分别横向拖动后视图不变，底部三按钮仍可正常切换。

### B. 桌面图标：安全留白直接烘焙进前景位图

- 上一版用 layer-list 的 `64dp` 容器来缩小前景；部分桌面会忽略该 item 尺寸，把原始插画直接按108dp满幅渲染，结果可见图形接近91dp，圆角外沿被裁、书本四角看起来被遮住。v1.7.3 不再依赖启动器解释尺寸。
- `tools/build-icons.mjs` 现在额外渲染 Android 专用 **`drawable-nodpi/ic_launcher_foreground.png`：432×432 RGBA**（按108dp画布、4px/dp）。插画只占中央 **256×256px**，因此可见圆角方形约 **216px = 54dp**，四周已烘焙约108px透明安全边。无论桌面把它当满幅前景还是做圆形/圆角遮罩，中间书本都在安全区内，不再被放大切角。
- 原 `drawable/ic_launcher_foreground.xml` layer-list 已删除；adaptive-icon 仍引用同名 `@drawable/ic_launcher_foreground`，现在直接解析到这张带留白的位图。背景仍 `#00000000` 透明，旧 monochrome 单色层仍移除。
- 实测前景 alpha 边界 `(107,107)-(325,325)`，宽高约218px（抗锯齿边缘），居中且四角全透明。相比上一版未烘焙时可能显示约91dp，现在可见尺寸约54dp，明显更接近正常桌面图标比例。

### C. 开屏黑边：启动画面使用不透明奶油底专用图

- 不再让 Android 12+ 启动画面加载透明 adaptive-icon，避免系统遮罩/缩放透明边缘时出现暗圈；`windowSplashScreenAnimatedIcon` 直接改为 `@drawable/ic_splash_art`，并继续显式设置 `windowSplashScreenIconBackgroundColor=@color/cream`。
- 新增 **`drawable-xxxhdpi/ic_splash_art.png`：1152×1152 RGB 不透明 PNG**（288dp @4x）。整张画布填满与启动窗口完全相同的 `#F5F0E6`（RGB 245/240/230），插画居中显示；四角逐像素都是不透明奶油色，没有透明像素、没有 alpha、没有阴影/描边。即使系统应用圆形遮罩，遮罩外也是同一奶油色，不会出现黑边。
- Android 8–11 的 `ic_splash.xml` 也改用这张不透明专用图；Web 启动页仍使用透明 `icon-192.png`，无 `drop-shadow`，在页面底色上不会生成暗圈。favicon/PWA/Android 自适应/两套启动画面都来自同一个原创矢量母稿，但按透明与不透明场景分别输出。

## v1.7.2 的上一轮调整（滑屏部分已在 v1.7.3 回档）

### A. 拖动掉帧：把工作移出每一帧的临界路径

旧实现有三个性能隐患：`will-change:transform` 到第一次横移才设置，浏览器恰好在手指已经移动时才创建大图层并栅格化；每个 `pointermove` 都读取 `screen.offsetWidth`（布局读取）并立即写一次样式，触控采样率高于屏幕刷新率时同一帧做多次无效写入；位移用小数插值。现在：

1. **手势前已合成**：`.screen--home/.screen--images/.screen--settings` 常驻 `will-change:transform; transform:translateZ(0); backface-visibility:hidden`。手指落下前页面已在独立合成层，拖动不再临时提升/栅格化。非主页面仍不常驻。
2. **尺寸只读一次**：`pointerdown` 时缓存 `swipe.width = screen.offsetWidth`；整个拖动、速度计算和松手行程都用缓存值，`pointermove` 内没有布局读取。
3. **每帧最多一次样式写入**：指针事件只更新轻量状态与最近6个速度样本；用 `requestAnimationFrame` 合并，在下一帧取最新位置写 `translate3d(Math.round(travel)px,0,0)`。实测同一任务内连续注入 **28 个 pointermove 只调度 1 次 rAF/位移写入**，而不是28次样式更新。取消/松手会取消尚未执行的 rAF，避免旧位置回写。
4. **只改 compositor 属性**：拖动、提交、回弹都只动整数像素 `transform`；不改宽高、不读 scroll/offset、不切换 class、不创建 DOM、不触发 opacity/filter。主页面没有 backdrop-filter；`will-change` 不再逐帧增删。
5. 上版的方向性续滑与速度自适应保持：拖动1:1、提交从当前 travel 连续滑出/滑入、170–300ms、未提交阻尼回弹。

桌面无真机 GPU，不能把无头浏览器数值等同实体机帧率；本次从每帧工作量与图层生命周期消除已知的强制同步/重复写入来源，验收也直接断言“28事件→1次rAF”。真机仍建议实滑确认。

### B. 原创重绘图标：不再使用 icon.png

- **设计方向**：沿用你提供的奶油纸底、浅叶绿渐变、深森林绿主形、青柠亮色的温柔插画气质，但重新画了与拾略更贴合的主体：一本微微倾斜的**深绿精装攻略册**，打开的两页是暖奶油纸；左页贴着一张小攻略截图（浅绿天空、奶油太阳、层叠山影），右页是从青柠起点到珊瑚星标的点状通关路线；书脊上方垂一条青柠书签，印着深绿小星。底图是奶油黄到柔和叶绿的圆角方形，散落纸星、圆点与淡淡的路线弧线，整体轻、亮、有手账感。
- **独立矢量母稿**：[tools/icon-art.svg](<tools/icon-art.svg>)，512×512 viewBox，无外部字体/位图/链接，所有渐变、阴影、书页、路线、星标均为自绘路径。`tools/build-icons.mjs` 直接由这份母稿渲染，不再读取根 `icon.png`（你的原图保留不动）。
- **产物**：`app/assets/icons/icon.svg` 直接发布同一矢量；Chromium 以透明背景渲染 RGBA `icon-192.png`、`icon-512.png`；Android `drawable-nodpi/ic_shilue_art.png` 复制512前景。四角全透明，透明边缘为浅奶油/浅叶绿，无旧图暗色杂边。
- **桌面图标比例**：圆角插画在512画布中占432px（约84%），Android 自适应前景容器设为 **64dp**，实际可见图形约54dp；既不会像最初72dp原图那样撑满，也不会过小。背景层仍透明，旧 monochrome 单色层仍移除。
- **加载/启动画面全部换新图**：Web `.boot__icon` 使用新的 `icon-192.png`（96px、无阴影无黑圈）；Android 8–11 `ic_splash` 直接使用新插画；Android 12+ `windowSplashScreenAnimatedIcon` 使用新自适应图标，并保留奶油色 `windowSplashScreenIconBackgroundColor` 防系统深底黑圈。favicon、apple-touch-icon、PWA manifest 同步新图。
- **软件内仍是原来的标志**：`brandMark()` 不改，首页、我的、收藏卡等仍用上一版墨绿书签/青柠丝带/深色星矢量；只有桌面图标与加载/启动画面换新插画。
- 对比预览：[preview/icon-redraw-preview.png](<preview/icon-redraw-preview.png>)，在奶油与深色底上展示48/64/96/160px等尺寸。

## v1.7.1 的上一轮调整（v1.7.2 沿用）

### A. 滑屏：从“拖动预览 + 缩放淡出”改为连贯的方向性翻页

- **拖动阶段**：有相邻页时，当前页面直接按指尖位移 **1:1** 平移，不再只移动 36% 后又变淡；只有到达最左/最右边界继续外拉时，才用 0.16 倍阻尼、最多 28px 的橡皮筋反馈。
- **提交阶段**：从松手时的实际位置继续，不再跳回中心做 `scale+fade`。旧页沿手势方向滑出屏外，新页紧贴旧页另一侧同步滑入。例：390px 宽，向左拖 210px 松手，旧页从 `-210px → -390px`，新页从 `+180px → 0`，两页位移量一致、没有空隙。
- **速度自适应**：根据最近约 100ms 的指针速度与剩余距离计算时长，范围 **170–300ms**；快速轻甩更短，慢拖释放更从容。使用 `cubic-bezier(0.22, 0.82, 0.24, 1)`，两页同一条曲线、同一个时长，视觉上像同一张纸连续移动。
- **只动合成层**：提交与回弹的 Web Animations 关键帧只有 `transform`，不做 opacity 淡出、不缩放、不改图片宽高比、不触发布局重排；v1.7.2 进一步把手势前的图层提升、尺寸缓存和每帧合并做到位（见上）。
- **取消也自然**：未达到 `max(54px, 页面宽度15%)` 且非快速轻甩时，从当前阻尼/拖动位置回弹到 0，150–270ms；竖向滚动、筛选条横滑、输入/弹层/dock/批量态仍不抢手势；拖动后的合成点击继续抑制。
- 手机按页面实际宽度计算行程，桌面预览按居中的 480px 手机画幅计算，不会按整个桌面窗口滑出过远。以上参考 Emil Kowalski 的“直接操控、从手势位置连续、短时且仅合成属性”与 DSH Design Studio 的克制方向性转场原则。

### B. 图标：v1.7.1 曾修正透明原图（v1.7.2 已改为原创重绘）

- 你更新后的 `icon.png` 已是 **1254×1254 RGBA**：alpha 0–255、四角全透明、外部透明像素约38.2万。生成器现在检测到源图已有 alpha 时**原样保留**，不再执行第二次抠图。
- 重新生成 192/512 Web 图标与 Android 前景；缩放只对预乘 alpha 的可见颜色采样，清掉 alpha<16 的舍入杂点。校验结果：Web 192/512 与 Android 512 可见半透明边缘最低亮度分别约 **157.7 / 158.7 / 158.7**（0–255），不再有黑色或暗绿杂边。
- **启动器比例**：Android 自适应前景容器由 72dp 缩到 **56dp**，原图自带约5%透明边距，实际可见图形约50dp，整体比上一版小约22%，不再是放大到挤满图标的样子。Web icon-192/512 仍为透明画布中的标准占比。
- **加载页黑圈**：Web `.boot__icon` 去掉暗色 `drop-shadow`，只保留透明新图本体；Android 12+ 主题新增 `windowSplashScreenIconBackgroundColor=@color/cream`，透明图标在系统启动遮罩下显式使用与背景一致的奶油色，不再露出默认深底/黑圈；Android 8–11 仍直接显示透明前景于奶油底上。
- **仅用于应用图标/加载画面**：favicon、apple-touch-icon、PWA manifest、Web `.boot__icon`、Android 自适应图标与系统启动画面使用 `icon.png` 的透明产物。
- **软件界面标志恢复上一版**：`brandMark()` 还原为 v1.7.0 之前的墨绿圆角书签、青柠丝带、深色星三路径 SVG；首页顶栏、我的、收藏卡、错误页等应用内标识不再使用外部图标。`backups/拾略-app-v1.7.0.zip` 与 `dist/archive/` 的旧 APK 保留，可随时回退。

### C. 暗色首页问候：整句淡黄色，含逗号与句号

- 有攻略册时首页的 `你的攻略，` 与 `都好好收着。` 两行统一使用柔和淡黄色 **`#f2e5aa`**，标点同色继承；该句对深色页面底对比约 13.8:1，清晰但不荧光。
- 仅这一句隐藏 `.marker::after` 的青柠高亮底，避免再次出现“淡黄字压亮绿”的叠色；暗色其它正文仍保持中性象牙色，空书架状态的深字马克笔与叶绿活动胶囊等 v1.7.0 修正保持不变。

## v1.7.0 的基础改动（v1.7.1 沿用并修订）

### 1. 图片分页窗口：只保留当前页 + 前后相邻页，其余释放

**「所有攻略图」**

- 每页固定 **24 张**。`#all-grid` DOM 中只渲染当前页，当前页图片使用 `loading="eager"`，打开这一页后全部解码，不再因 `loading="lazy"` 让本页底部图片悬空。
- 当前页的上一页、下一页通过独立 `Image` 预载对象保留相同缩略图 Blob URL，共最多 **3 页**在内存。相邻页只预载、不进入 DOM，不占额外卡片节点。
- 离窗口的图片被释放：预载对象清空 `src`、`onload` 引用并移出 Map，对应 `URL.revokeObjectURL()`；离开「所有攻略图」页面时整组清空。当前页 DOM 移除后也不再持有旧 URL。
- 实测 55 张、每页 24：
  - 第 1 页：2 页在窗口（第 1、2 页），48 个活动 URL，24 张当前页 DOM + 24 张下一页预载，第 3 页未创建 URL。
  - 第 2 页：3 页在窗口，合计 55 个活动 URL，24 张当前页 DOM + 前后 31 张预载。
  - 第 3 页（7 张）：第 1 页 URL 全部释放；31 个活动 URL、24 张上一页预载、7 张当前页 DOM。
  - 返回书架后活动 URL 与预载对象均归零。
- 底部新增分页器：上一页 / `当前页 / 总页数` / 下一页，附「已载入 N / M 页 · 仅当前页及相邻页 · 其余已释放」状态。搜索、切换游戏筛选会回到第一页并立即重算窗口。
- 图片页长按批量选择的「全选」只作用于**当前分页**，不会选中不可见的其他页，避免误删。

**攻略册帖子**

- 横向滚动所需的轻量 `.post-slide` 占位仍保留（保证原生 scroll-snap 与滑动距离正确），但只有当前索引及前后各 1 张有 `src`；离窗图片移除 `src` 并隐藏占位，同时释放该册的 `postUrls`。滑到新索引时再挂载新进入窗口的缩略图并回收移出的。
- 返回书架 / 进入其它页面时整组攻略册窗口 URL 清空。全屏看图器仍只保留自己的当前缩略图/升级原图，不受相册窗口影响。
- `window.__shilue.getImageWindow()` 可在调试/验收中查看分页号、活动页、活动 URL 数、预载数、DOM 有 `src` 的图片数与帖子窗口状态。

### 2. 三个主页左右滑屏切换

- 底部三页顺序固定：**书架（左） ↔ 所有攻略图（中） ↔ 我的拾略（右）**。向左滑去右页，向右滑回左页；动画实现见上方 v1.7.1-A。
- 竖向滚动优先；拖过10px锁轴；输入框、弹层、dock、搜索框、筛选 chips、批量态不参与切页；拖动后的合成 click 被抑制。攻略册详情、看图器等非三个主页不变。

### 3. 暗色模式柔和配色，首页问候按指定用淡黄

- 正文由偏黄 `#f3eee2` 改为低黄度中性象牙 `#e4e8e0`，次级文字 `#aab9b0`、弱文字 `#829489`，整体更平静，减少黄光感。
- 强调色由荧光黄绿 `#d3f36b` 降饱和为更柔和的叶绿 `#a9d687`（高亮 `#bfe59d`）；主按钮、重点色块仍保留清晰层级，但不再刺眼。
- **重叠处重点修正**：
  - 空书架大标题里的青柠马克笔 `.marker` 在暗色下改用深墨字 `#111c15`，不再让浅字压在青柠高亮上看不清；有攻略册的首页问候按 v1.7.1-C 统一淡黄并隐藏该高亮底。
  - 顶部与收藏卡品牌标识恢复上一版矢量标志：墨绿圆角底、青柠丝带、深色星（见 v1.7.1-B）。
  - 底部当前导航与图片页激活筛选用低饱和叶绿胶囊 `#294637` + 象牙字，图标用柔和青柠；不再整块泛黄，也避免淡字/亮绿叠色。
- 自动对比度验收（WCAG 相对亮度）：暗色正文对页面底 ≥12:1、对卡片 ≥10:1、主按钮文字 ≥7:1、柔和青柠在卡片上 ≥5:1、空态马克笔深字对青柠 ≥7:1、淡黄首页问候对底 ≥12:1、活动导航文字与图标均达标。

### 4. 应用图标与加载画面

- v1.7.0 首次把用户 icon.png 接入；v1.7.1 清理透明边缘与黑圈；**v1.7.2 起已完全改为自绘矢量母稿 `tools/icon-art.svg`**，不再读取 `icon.png`，根目录用户原图保留不动。Web/PWA 图标、Android 自适应前景与系统启动图均来自同一原创矢量，保留26个网页资源。
- Web favicon / apple-touch-icon / manifest（purpose any，无 maskable）与 `.boot__icon` 使用透明新插画；Android 自适应背景透明、无旧 monochrome，前景为已烘焙安全留白的432px位图（v1.7.3）；API26–30 与 API31+ 启动画面改用1152px不透明奶油底专用图。
- 重新生成图标运行 `node tools/build-icons.mjs`。

### 5. 已取消：装备版测试通道

- 按你的决定，装备版（树节点、独立测试库、`gearNodes`、测试路由、测试专用脚本与测试 APK）已从当前工作区和 `dist/` 移除。
- `app/` 已恢复自 v1.6.0 稳定基线再叠加本轮四项改动；正式库仍为 IndexedDB v1 的 `books/images/originals`，没有任何装备测试仓库或版本升级。
- `backups/拾略-app-v1.7.0-test.zip` 仅作为历史快照保留，不会被打包或安装；未来若重新考虑可再评估。

## 版本、发布与本地材料

- GitHub 上的 `main` 是公开源码主线；正式 APK 通过 GitHub Releases 发布，不把二进制塞进 Git 历史。
- 开发者本地可保留旧 APK、源码快照、`.tooling`、`node_modules` 与调试签名材料；这些都在 `.gitignore` 中，不随公开仓库分发。
- 应用是个人自用 debug 签名构建。公开源码不等于官方商店签名；需要正式分发请配置自己的 release keystore。
- 本项目采用 [MIT License](LICENSE)。字体遵循各自 OFL 许可（`app/assets/fonts/`）；示例截图与原创矢量图标均为项目自绘或虚构。

## 安装 / 更新

1. 已装 v1.0.0–v1.7.2：从 [Releases](https://github.com/KoeterQwQ/SHILUE/releases/latest) 下载 v1.7.3 APK 直接覆盖安装，不用卸载，资料保留。装过已取消 `v1.7.0-test` 也可直接覆盖。
2. 若系统提示签名不一致（以前装过别的预览包），先卸载旧包再安装；卸载会清空本机收藏。
3. 首次打开是空书架：点右上角青柠加号新建攻略册，或从「我的 → 载入示例攻略册」体验 3 本示例、10 张图。
4. 这是个人自用 debug 签名 APK，不是商店发布包；分发给别人请换自己的 release keystore。

## 在电脑上预览

```powershell
npm run preview
# 打开 http://127.0.0.1:4173/
```

- 桌面居中手机画幅（最大 480px）；用 DevTools 手机模式验证完整交互。
- 长按可用鼠标按住约半秒模拟；右键/`Shift+Enter` 可进入批量选择；三主页也可用鼠标横向拖动。
- 浏览器 IndexedDB 与手机 APK 数据互不相通；需要较新的 Chrome / Edge。

---

## 功能一览

| 需求 | 现在的做法 |
| --- | --- |
| 新建攻略与命名 | 首页右上角唯一青柠加号 → 游戏名、封面颜色 → 创建后进入该册。 |
| 书架 | 大标题 + 已收好数量 + 2 列攻略册目录 + 最近整理信息；长按可多选；底部提示可左右滑到图片/我的。 |
| 进入 / 离开攻略册 | 旧页静态克隆等比缩小淡出，新页顶栏/说明区错峰落位、攻略图等比淡入，全程不拉伸照片。 |
| 添加攻略图 | 攻略册内添加，系统 Photo Picker / 文档选择器，一次最多 100 张；原图字节复制为独立 Blob 存 IndexedDB，相册删源不影响。 |
| 导入命名与后续编辑 | 导入后统一命名；帖子下半区可编辑名称/备注或来源链接、设为封面、删除；支持搜索与排序。 |
| 攻略册帖子 | 固定一屏，上 2/3 图片、下 1/3 名称与备注；浅暖燕麦画布 + 更亮奶白 28px 圆角面板；10px 圆角攻略图、柔和阴影、底部 36px 留白；每张仅当前±1张加载。 |
| 翻图与看图 | 帖子左右滑/箭头翻页；全屏原图、等比缩放淡入、滚轮/双指缩放、平移、左右切换、下滑关闭；双击 1×↔约2.45×；轻点隐藏工具栏并 `inert`，图片尺寸/位置不变。 |
| 所有攻略图 | 独立页；按册筛选、名称/备注/游戏搜索、时间倒序；每页 24 张、只载入当前+相邻页、其余释放；Masonry 图片墙与分页器。 |
| 图片页筛选/搜索 | 横向游戏 chips；搜索或切筛选回到第 1 页并重算 3 页窗口；长按/右键/Shift 可批量选择，全选仅当前页。 |
| 批量删除 | 书架长按多选可整批删册（级联图片，确认后不可撤销）；图片批量删除有确认与 6.5 秒撤销，恢复原图/名称/备注/封面/顺序。 |
| 主页切换 | v1.7.3 已移除滑屏：书架、图片、我的只通过底部导航按钮切换；横向拖动不换页。保留原有无拉伸淡入淡出转场与所有页面内交互。 |
| 主题与暗色 | 奶油纸/墨夜两套；暗色为中性象牙字 + 柔和叶绿，高亮马克笔用深字，导航/筛选激活态为叶绿胶囊；圆形 View Transition 切换且零位移；尊重系统/应用内减少动效。 |
| 全面屏与原生 | 透明系统栏、真实 insets → `--safe-*`；`paper` 让攻略册/看图器始终使用深色系统栏图标；软键盘弹出上移抽屉；`theme/sheet/dim` 保持其它页面/弹层语义。 |
| 图标与启动 | 自绘奶油纸×叶绿×森林攻略册矢量插画。透明RGBA用于favicon/PWA/Web加载；Android自适应前景432px内烘焙216px可见图（54dp）；启动画面为1152px不透明RGB奶油底专用图，无alpha黑边。软件界面仍是上一版墨绿书签矢量标志。 |
| 示例 | 3 本虚构示例册带标记，可从设置单独移除或重新载入；并发载入幂等。 |

**目前未做/边界：** 分页固定每页 24 张，不提供可调页大小；相邻页为保切换速度会预载，最多同时 3 页（上限 72 个缩略图引用）；全屏看图的超大原图升级仍采用空闲解码。未做本机备份导出、端侧 OCR、系统分享面板收图。卸载或清除应用数据会丢失收藏。

---

## 数据、内存与权限

1. **原图与缩略图**：`books` 保存名称/颜色/封面/时间/示例标记；`images` 保存所属册/名称/备注/尺寸/顺序/缩略图 Blob/时间/示例标记；`originals` 以 id 存原图 Blob。导入先用 `file.arrayBuffer()` 复制独立 Blob，逐张写原图，再核对缩略图与原图 SHA-256；删除源文件后刷新仍可解码。
2. **缩略图 URL 分级**：`thumbUrls` 只服务首页书封、搜索小结果与看图器当前图；`galleryUrls` 服务所有攻略图当前±1页；`galleryPreloads` 只持相邻页 Image；`postUrls` 只服务当前攻略册索引±1。后三组均主动释放并 `revokeObjectURL`。
3. **删除**：单张/批量从 `images` 与 `originals` 移除并生成 6.5s 撤销快照；删到封面自动切到剩余首图；整本/清空二次确认。清空会清三仓。
4. **权限**：仅 `INTERNET`（WebView 本地 https assets 前置）与 androidx.core 自动注入的 signature 自卫权限；无网络状态/相册/存储/相机权限。页面资源由 `shouldInterceptRequest` + `WebViewAssetLoader` 本地返回，其它 http(s) 子资源 404；来源链接才交给系统浏览器。

---

## 项目地图

```text
存攻略图用APP/
├─ icon.png                       用户曾提供的透明图标原稿（保留不动，自v1.7.2起不参与生成）
├─ dist/                          本地构建产物（.gitignore；APK发布到Releases）
├─ backups/                       本地历史快照（.gitignore；不公开上传）
├─ app/
│  ├─ index.html                  外壳、SVG 图标库、新 boot__icon、批量条挂载点
│  ├─ styles.css                  主题（新暗色对比）、图片主题、分页器；已清除滑屏专用规则
│  ├─ js/app.js                   书架/帖子/看图/主题/导入、分页窗口、图片释放；仅底部导航切页
│  ├─ js/db.js                    IndexedDB v1：books / images / originals
│  ├─ js/util.js / icons.js / boot.js
│  ├─ manifest.webmanifest        透明图标，无 maskable
│  └─ assets/icons/               自绘图标产物 icon-192.png / icon-512.png / icon.svg（原创矢量）
├─ android/                       Java WebView 壳、透明自适应图标/新启动徽标、构建说明
├─ tests/e2e.mjs                 17 项原功能回归
├─ tests/v17-features.mjs        5 组专项：内存窗口/滑屏回档/暗色对比/原创图标与启动画面
├─ tools/icon-art.svg             拾略自绘图标矢量母稿：奶油纸×叶绿×森林攻略册×路线星标
├─ tools/build-icons.mjs          渲染Web透明图标、Android烘焙安全区前景、全不透明奶油底启动图
├─ tools/build-overview.py        生成五屏 overview.jpg
├─ preview/
│  ├─ overview.jpg                v1.7.3 五屏总览
│  ├─ icon-redraw-preview.png     新图标在奶油/深色底上48/64/96/160px等比预览
│  ├─ screenshots/                38 张验收截图（33 稳定流程 + 5 张窗口/暗色证据）
│  ├─ test-run.log                ALL 17 CHECKS PASSED
│  ├─ v17-feature-test.log        ALL 5 V1.7 FEATURE CHECKS PASSED
│  └─ …
├─ scripts/android/build.ps1      构建、aapt2/apksigner/zipalign/assets 与代码防回归校验
├─ DESIGN.md · README.md
└─ 问题图片.png / 新增功能演示.xlsx  用户历史素材，只读保留
```

---

## 自动化验收

```powershell
npm run preview
# 另一终端：
npm test
# 等价于 npm run test:stable + npm run test:features
```

### 17 项原有回归（`tests/e2e.mjs`）

覆盖：新建与导入逐字节一致、源文件删除后刷新仍看原图、帖子 2:1 固定一屏、无拉伸页面转场、看图层 280ms 等比淡入与工具栏隐藏不改图片盒、编辑/封面/删除/撤销/排序、批量删册删图、搜索直达、主题切换零位移、32/24px 原生安全区与系统栏模式、示例幂等清理。最近 [preview/test-run.log](<preview/test-run.log>)：`ALL 17 CHECKS PASSED`。

### 5 组 v1.7 专项（`tests/v17-features.mjs`）

最近 [preview/v17-feature-test.log](<preview/v17-feature-test.log>)：`ALL 5 V1.7 FEATURE CHECKS PASSED`，零 console/page error。

1. **分页窗口/释放**：在 10 张示例基础上写入 45 条共享缩略图的元数据→55 张 3 页。逐页断言分页号、当前 DOM 卡数、有 src/已解码数、活动 URL 数、预载数、相邻页身份、远页未创建 URL、翻远释放旧页、返回书架归零、搜索重置第 1 页。再打开 1 本多图攻略册，验证仅首两张挂 src、翻页扩为 3、滑到较远 index 只留 `index-1..index+1` 且旧 URL 释放、返回书架清空。
2. **滑屏已回档**：读取源码确认不含 `bindMainPageSwipes/playSwipeEnter/mainSwipe/enteringAnimation/screen-leaving--swipe`，CSS不含滑屏专用`pan-y`或主页面常驻合成层。真实指针在书架、图片、我的分别横向拖动后视图均不变；计算样式 `will-change:auto`、无内联位移。底部三按钮仍能依次切换 home→images→settings→home。
3. **暗色对比**：象牙正文对底≥12、对卡≥10、主按钮≥7、柔和青柠在卡≥5；空态marker深字对青柠≥7；有册首页问候实际文本为“你的攻略，都好好收着。”，两行及标点均 `rgb(242,229,170)`、高亮底display:none、对底≥12；活动导航/筛选胶囊达标；顶部品牌容器内仍是3路径SVG且无img。
4. **自绘图标与无黑边启动**：发布`icon.svg`与`tools/icon-art.svg`逐字符一致；Web192/512为RGBA透明、无暗边；Android自适应前景432×432 RGBA，alpha bbox约218px居中（54dp可见图），约108px透明安全区已烘焙，layer-list前景XML已删除；启动专用图1152×1152全不透明RGB，四角`(245,240,230,255)`与奶油窗口同色、透明/半透明像素均为0；API31主题直接使用`@drawable/ic_splash_art`且遮罩底奶油色；manifest/favicon/boot/旧系统启动徽标全部换新，阻断app.js验证真实`.boot__icon`96px naturalWidth192 filter:none；软件内仍旧SVG标志。
5. 全部专项流程结束汇总零 console/page error。

分页器使用三列自适应网格（左右按钮 + 中间页码），`v17-gallery-window-*` 为 390×844 下的实际页面截图；真机窄屏与字体放大场景仍建议复查。

---

## 重建

```powershell
# 从原创矢量母稿重新生成 Web 透明图标 + Android 安全区前景 + 不透明奶油底启动图
node tools\build-icons.mjs

# 离线重建并校验 APK
pwsh -NoProfile -ExecutionPolicy Bypass -File scripts\android\build.ps1 -Offline -Clean
```

本次构建：**9,210,937 bytes / 8.78 MiB**，versionCode 12 / versionName 1.7.3，v2 签名、`aapt2`、`zipalign`、26 个 assets 逐字节校验全部通过；`build-info.txt` 记录 `channel=official`。脚本断言：无装备测试代码；无滑屏代码/CSS；分页/释放存在；暗色首页问候淡黄无高亮底；原创母稿与发布SVG一致；Android前景432×432 RGBA且无layer-list XML；启动图1152×1152 RGB全不透明且主题直接引用；软件界面品牌为旧SVG。

总览重生成：

```powershell
python tools\build-overview.py
```

---

## 真机验证状态

本机没有 Android 设备或可用模拟器。

**已验证：** v1.7.3 APK 构建与 v2 签名通过（与旧正式包同证书）、包名/versionCode 12/versionName 1.7.3/权限正确；26 个网页 assets 哈希一致；Chromium 手机视口 17 项回归 + 5 组专项全部通过，零 error；滑屏代码彻底移除且三页拖动不切页；Android前景尺寸/透明bbox、启动图RGB全不透明与四角同色、主题引用、暗色淡黄标题、Android资源编译检查通过。

**仍需真机确认：**
1. 实际触屏横向滑动的跟手感/帧率、系统边缘返回手势是否冲突；桌面已验证每帧工作量、位移和时长，但无头浏览器不等于真机GPU；
2. 真机低内存时 Blob URL 释放后的 GC 时机与 WebView 解码缓存回收（已逻辑释放，系统实际回收由内核决定）；
3. 不同品牌桌面（圆形/圆角方形/主题图标）下，烘焙了54dp可见图的自适应前景实际观感；Android 8–11与12+的不透明奶油底启动画面是否完全消除黑边；
4. 系统 Photo Picker、返回键、冷启动 IndexedDB、物理双指缩放。

---

## 参考与许可

- [emilkowalski/skills](https://github.com/emilkowalski/skills)：只动画 `opacity/transform`、不拉伸照片、动效与交互反馈克制。
- [OrderG-X/dsh-design-studio](https://github.com/OrderG-X/dsh-design-studio)：编辑感层次、主题对比与原生感交互参考。
- [chris-skills · de-ai-ui](https://github.com/tinydesign-wq/chris-skills)：文案净化。
- 字体：[ZCOOL XiaoWei](https://fonts.google.com/specimen/ZCOOL+XiaoWei) 与 [Space Grotesk](https://fonts.google.com/specimen/Space+Grotesk)，SIL OFL 1.1，许可随 `app/assets/fonts/`。
- 应用图标：自 v1.7.2 起为拾略原创矢量插画 `tools/icon-art.svg`（参考用户所提供透明图的奶油纸/浅叶绿配色气质，图形独立重绘，不使用其像素）；示例截图/示例数据均为项目自绘或虚构。

## 更新记录

- **v1.7.3（versionCode 12，2026-12-21，正式）**：按用户要求完整回档滑屏——删除手势状态机、跟手位移、方向性推进/回退、专用CSS与测试，三主页只通过底部导航切换；保留无拉伸淡入淡出与页内交互。原创攻略册图标继续使用，但Android自适应前景改为432×432 RGBA位图，已烘焙透明安全区，可见图约216px=54dp，不再依赖layer-list尺寸；Android 8–11与12+启动画面改用1152×1152全不透明RGB奶油底专用图并显式同色遮罩底，消除透明边缘黑圈。APK 9,210,937 bytes，SHA-256 `97f72a29…399a06a`。
- **v1.7.2（versionCode 11，2026-12-21，正式）**：滑屏拖动前即常驻合成层、pointerdown缓存宽度、pointermove零布局读取、rAF每帧最多一次整数transform写入（28事件→1次），保持方向性续滑/回退；不再使用用户 icon.png，按奶油纸×叶绿×森林绿风格原创重绘攻略册矢量插画（左页攻略截图、右页通关路线、青柠星标书签），重生成 Web192/512/Android前景并统一替换桌面图标、Web加载页与Android启动画面，前景64dp可见约54dp；软件内旧矢量标志与暗色淡黄问候保持。APK 8,963,429 bytes，SHA-256 `e9dd4d82…416cffd`。
- **v1.7.1（versionCode 10，2026-12-21，正式）**：三主页滑屏改为1:1跟手、从松手位置连续的方向性推进/回退，170–300ms速度自适应、仅transform；Android自适应图标前景72dp→56dp；生成器保留用户新透明原图alpha并清理暗边，Web加载页去暗影、Android12+启动遮罩底用奶油色；软件界面标志恢复上一版墨绿书签矢量SVG；暗色首页问候整句含标点改淡黄`#f2e5aa`并隐藏该句高亮底。APK 9,529,261 bytes，SHA-256 `2d34e7c5…0df69b3`。
- **v1.7.0（versionCode 9，2026-12-21，正式）**：所有攻略图分页窗口（24/页，仅当前+相邻页，远页撤销 URL/释放预载），攻略册图片 ±1 窗口；三主页左右滑屏；暗色改低黄度象牙字+柔和叶绿并修 marker/品牌/激活导航/筛选叠色；全链路使用用户 icon.png 去除外部白底后的透明图标（Web/PWA/加载页、应用内品牌标识、Android 自适应与启动画面）。取消并移除装备测试通道。APK 9,524,733 bytes，SHA-256 `3e8bb934…01839c1`。
- **v1.6.0（versionCode 7，正式）**：圆角编辑面板与图片画布拆成两级浅色（`#e9dfd0`×`#fbf6ee`），图片底部留 36px 并收短投影，面板加高光/轻投；圆角真正清晰。
- **v1.5.0（versionCode 6，正式）**：图片 10px 小圆角、浅色画布、原生 `paper` 系统栏模式、无拉伸整页等比转场。
- **v1.4.0（versionCode 5）**：长按多选/全选/批量删除；其深棕与共享图片飞行被 v1.5 替换。
- **v1.3.0（versionCode 4）**：书架只留加号、主题零位移、安全区、隐藏看图界面不缩放、独立 Blob 原图持久化。
- **v1.2.0（versionCode 3）**：恢复奶油纸编辑感首页与帖子页、精简文案。
- **v1.1.0（versionCode 2）**：极简改版，已被取代。
- **v1.0.0（versionCode 1）**：首个可用版本。
