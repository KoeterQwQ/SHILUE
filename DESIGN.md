# 拾略 · 设计与实现说明

## 1. 方向

拾略是本地优先的 Android 游戏攻略图册：奶油纸编辑感、墨绿/青柠/珊瑚的日常界面，攻略册内页则是浅暖燕麦图片画布 + 更亮奶白圆角编辑面板。动效只服务空间关系与操作反馈，不靠夸张位移；图片永不非等比拉伸。

当前正式版 **v1.7.3**：用户决定取消主页滑屏，三个主页仅由底部导航切换；保留 v1.7.2 的原创奶油纸×叶绿×森林攻略册图标，并修正 Android 启动器裁切与开屏黑边：自适应前景直接烘焙透明安全区，启动画面改用全不透明奶油底专用图。

---

## 2. 分页、滑屏、暗色与图标实现

### 2.1 图片窗口与主动释放

**问题**：长列表让几百张缩略图同时保留 DOM、Blob URL 与解码结果；`loading=lazy` 只延迟请求，不负责在离开后释放。攻略册横向 scroll-snap 也需要更细的窗口策略。

**「所有攻略图」分页窗口**

- 常量 `GALLERY_PAGE_SIZE = 24`；`state.galleryPage` 只存当前页。`galleryPageInfo(results)` 计算总页数、当前页切片、相邻页数组。
- `#all-grid` 只渲染当前页；当前页 `img loading="eager"`，确保本页全部解码，不因视口外懒加载造成空洞。
- `galleryUrls`：活动缩略图 Blob URL；`galleryPreloads`：不在 DOM 的相邻页 `Image` 对象。`prepareGalleryWindow(info)`：
  1. 计算窗口页 `page-1, page, page+1` 对应的 ID；
  2. 对窗口外 ID 调 `releaseGalleryImage`：清空预载 `src`、解绑事件、删除 Map 引用、`URL.revokeObjectURL`；
  3. 相邻非当前页建立/保留 `Image` 预载，共用同一个 Blob URL；
  4. 成为当前页的 ID 移除重复 holder，由 DOM `<img>` 接管。
- 离开图片页 `render()` 开头调用 `releaseGalleryWindow()`；清空/无图时也释放。分页切换只换当前页网格与分页器，不重绘搜索框与筛选 chips。
- 55 张测试数据：页 0 活动 [0,1]=48 URL；页 1 [0,1,2]=55（总数据只有55）；页 2 [1,2]=31。远页 ID 不出现在活动/预载表，返回书架两组为空。
- 分页条：上一页 / 大号当前页 / 总页数 / 下一页 + 内存策略说明。搜索、切筛选、清空重置到页0；批量选择全选只覆盖当前页，避免删除看不见的其它页。
- 搜索/筛选变化调用 `updateAllResults()`，重算 `galleryPageInfo + prepareGalleryWindow`，再替换网格与分页器。

**攻略册帖子 ±1 窗口**

- DOM 仍为每张图保留轻量 `.post-slide`（原生横向滚动、scroll-snap 距离必须正确）；`postUrls` 仅保存当前索引±1 的 Blob URL。
- 首次 `renderBook()` 只给当前±1 `<img>` 写 `src`；其余无 `src`、无 alt、`aria-hidden`，CSS `img:not([src]){visibility:hidden}` 避免破图。
- `syncPostView()` → `syncPostSlideWindow()`：当前索引变化时给新进入窗口的 img 挂 URL，移出者移除 `src`，随后 revoke 已离开的 `postUrls`。`handlePostScroll()` 在滑动到新索引时触发，箭头与程序滚动同样。
- `render()` 离开帖子、`renderBook()` 重新构建时 `releasePostWindow()` 清空整组 URL。看图器仍只拥有当前缩略图 + 空闲升级的原图。

**观察接口**：`window.__shilue.getImageWindow()` 返回 page/pageSize/pageCount/activePages/activeIds/preloadIds/preloadsReady/domCards/domImagesWithSrc/domImagesReady 以及 postActiveIds/postDomWithSrc/postDomTotal，供验收与调试，不参与 UI。

### 2.2 主页三栏切换：v1.7.3 已完整回档滑屏

- **最终行为**：书架、图片、我的三个主页只通过底部 dock 按钮切换，横向拖动不再换页。`navigate()` 只接受 view/bookId/postIndex/historyMode，所有主页面切换恢复统一240ms无拉伸淡出/入场。
- **已删除**：`mainSwipe`、`suppressSwipeClickUntil`、`clearMainSwipeVisual`、整个 `bindMainPageSwipes()`（pointerdown/move/up、速度样本、rAF合并拖动、方向性提交与回弹）、`playSwipeEnter`、`pageMotion.enteringAnimation`、`beginScreenLeave` 的 swipe 分支。
- **CSS清理**：主页面不再有 `touch-action:pan-y`、常驻 `will-change:transform`、`translateZ(0)`、`backface-visibility:hidden`；筛选条不再有滑屏专用的 `touch-action:pan-x`。页面不保留拖动内联 transform。
- **保留**：攻略册内横向翻图、图片墙筛选条原生横向滚动、全屏看图缩放/切换、长按批量选择与所有原有无拉伸转场。验收在三页各横向拖动，断言视图不变、无滑屏源码/样式残留、dock三按钮正常。

### 2.3 暗色模式降低黄度与荧光感

| token | 旧 | 新 |
| --- | --- | --- |
| `--ink` 主文字 | `#f3eee2` 偏黄 | `#e4e8e0` 低黄度中性象牙 |
| `--ink-soft` | `#bcc7bd` | `#aab9b0` |
| `--ink-muted` | `#95a398` | `#829489` |
| `--lime` 强调 | `#d3f36b` 荧光黄绿 | `#a9d687` 柔和叶绿 |
| `--lime-strong` | `#e2ff85` | `#bfe59d` |
| `--btn-primary-bg / ink` | 亮黄绿 / 深绿 | `#a9d687` / `#101c16` |
| `--toast-bg / ink` | `#f1ecde` 淡黄 | `#e6e9e0` 中性亮灰绿 |
| `--paper / --surface` | `#0e1511 / #18231c` | `#0f1512 / #18221c`（更中性、不刺眼） |

- **空态 `.marker`**：浅字叠青柠高亮会失读，空书架标题暗色局部文字改深墨 `#111c15`，高亮柔和叶绿降透明至0.92。
- **v1.7.1 有册首页问候**：`.home-intro h1` 整句（“你的攻略，都好好收着。”两行含逗号、句号）在暗色统一 `#f2e5aa` 柔和淡黄；`.home-intro h1 .marker {color:inherit}`，该句 `.marker::after {display:none}` 去掉青柠底。对页面底 `#0f1512` 对比约13.8:1；仅这一句暖黄，其它正文仍中性象牙。
- **品牌标记**：软件界面 `brandMark()` 恢复 v1.7.0 前的墨绿圆角底+青柠丝带+深色星三路径 SVG；暗色由既有 CSS 调整丝带/星对比。外部图标只用于启动/加载，不再参与界面标志。
- **活动状态**：暗色 `.dock__item.is-active`、`.filter-chip.is-active` 不再用反相后的亮 `--ink` 做整块底，而是低饱和叶绿 `#294637` + 象牙字 `#eef1e9` + 柔和青柠图标/计数；轮廓/内描边保持可辨。
- 自动检查：正文对底 ≥12、对卡片 ≥10；主按钮文字 ≥7；柔和青柠对卡片 ≥5；空态 marker 对高亮 ≥7；有册首页整句淡黄对底 ≥12且高亮底 display:none；活动导航文字与图标高于阈值；顶栏品牌是3路径SVG且无 img。

### 2.4 原创矢量图标：奶油纸 × 叶绿 × 森林攻略册（v1.7.2重绘，v1.7.3修正Android留白与开屏）

**决策**：用户允许按其所给透明图的风格重画。v1.7.1 的用户图处理链已废弃；根 `icon.png` 保留只作原始素材，不再读取。新图标与拾略的“游戏攻略图册”语义更贴合，全部自绘，无外部素材版权/透明边问题。

**母稿** `tools/icon-art.svg`（512 viewBox，单文件无外部依赖）：

- 背景：`#FFF9E2 → #F2F0C9 → #C9E29B` 奶油黄到柔和叶绿渐变圆角方形，外轮廓 x40..472（432px，占84%画布），半径116；透明画布四角之外不绘制任何东西。右上淡白弧线/圆点、右下柔绿形状、桃珊瑚小太阳与两颗纸星平衡留白。
- 主体：微倾 -5° 的森林绿精装书（`#2B684D → #123C2D`），feDropShadow 轻投影 + 地面模糊接触影；打开的两页暖奶油纸（`#FFF9E5 → #E9D9A9` / `#FFFDF0 → #EDDDB3`），深绿描边与书脊。
- 左页：圆角“游戏截图”——浅绿天空渐变、奶油太阳、两三层深绿山影；下方深绿/灰绿文字线、叶绿小圆点。
- 右页：点状弧形通关路线（圆头虚线），青柠起点与珊瑚 `#F5A177` 星形终点；上方青柠渐变书签 `#E4F58D → #B6D95C` 带深绿五角星。
- 设计气质延续用户图的浅奶油/嫩绿/深绿温柔插画感，但图形、路线、星标、截图均重新绘制。

**渲染** `tools/build-icons.mjs`：读母稿 → Playwright分别输出三类资源。同一母稿原样复制 `app/assets/icons/icon.svg`，无嵌入位图。

- **Web/PWA透明图标**：192/512透明视口直接栅格化，`omitBackground:true` 输出RGBA；四角alpha0、中心255，可见半透明边缘为浅奶油/浅绿叶缘。
- **Android自适应前景（v1.7.3）**：`drawable-nodpi/ic_launcher_foreground.png` 432×432 RGBA透明画布；把母稿只渲染到中央256×256，圆角底实际占216×216px。按自适应层108dp映射：画布432px=108dp、可见图216px=54dp，四周约108px透明安全边已经烘焙进像素。Pillow实测alpha bbox `(107,107)-(325,325)`，居中，四角全透明。旧的 `drawable/ic_launcher_foreground.xml` layer-list已删除，避免桌面忽略item dp尺寸而把图放大到切书角。
- **Android启动专用图（v1.7.3）**：`drawable-xxxhdpi/ic_splash_art.png` 1152×1152 RGB（无alpha）全不透明；整张填 `#F5F0E6` 奶油底，插画渲染在中央600×600区域。四角像素均 `(245,240,230,255)`，与窗口背景完全相同；系统如何遮罩/缩放都只有奶油色外沿，不可能从透明边缘产生黑圈。
- `drawable-nodpi/ic_shilue_art.png` 仍保留512全图透明栅格作母稿预览/工具用，不参与启动器缩放。

**接入点**：

- Web favicon、apple-touch-icon、manifest 的192/512（purpose any；移除 maskable）。
- Web 启动 `.boot` 用 `<img class="boot__icon" src="./assets/icons/icon-192.png" width=96 height=96>`，CSS 96px、object-fit contain，**无 filter/drop-shadow**，避免透明图周围出现暗影黑圈。
- **软件界面标志保持上一版**：`brandMark()` 三路径墨绿书签/青柠丝带/深色星SVG用于首页顶栏、我的、收藏卡、错误页；不引用外部icon或新插画。旧 `.brand-mark--image` 规则已删除。
- Android v26/v33 方形/圆形 adaptive-icon 共用 `@drawable/ic_launcher_foreground`，直接解析到432px已烘焙留白的PNG；`ic_launcher_background=#00000000` 透明，桌面自行遮罩但图形始终落在安全区。
- v33 删除 monochrome 引用与旧 `ic_launcher_monochrome.xml`，避免主题图标显示旧攻略册。
- API26–30 `ic_splash.xml` layer-list直接显示不透明奶油底专用图；API31+ `windowSplashScreenAnimatedIcon=@drawable/ic_splash_art`（不再用透明adaptive），并保留 `windowSplashScreenIconBackgroundColor=@color/cream` 双重保证同色。
- 构建验证检查母稿/发布SVG一致、透明Web PNG、432×432 RGBA前景PNG存在且旧XML不存在、1152×1152 RGB启动图存在、主题直接引用与奶油遮罩底、无monochrome；专项测试用canvas读alpha/bbox/四角RGB，阻断app.js验证真实boot图片。

---

## 3. 保留的 v1.6 版式与 v1.5 动效

### 3.1 图片语境配色

- `--photo-bg:#e9dfd0`（燕麦画布，RGB233/223/208）用于 `.post-screen/.post-media/.viewer-surface/.viewer__stage`。
- `--photo-surface:#fbf6ee`（奶白纸面，RGB251/246/238）用于 `.post-panel`、图片加载底。
- `.post-panel` 局部重设 `--ink/#30261f`、次级暖灰、棕主按钮/珊瑚危险色，固定浅色，不受墨夜主题影响；28px 上圆角 + 顶缘高光 + 轻上投影。
- `.post-slide` 上 64px+安全顶、左右18px+安全侧、下36px；10px 圆角、暖棕投影 `0 18px 32px -18px`，阴影不到达面板圆角；`.viewer__img` 同样10px。

### 3.2 不拉伸的页面/看图转场

- 禁止 `.book-flight`、`createViewerFlight`、`viewerTargetRect` 等跨宽高比 `scale(sx,sy)` 图片层。
- 进出攻略册：旧页克隆 `.screen-leaving` 240ms 等比 `scale(1→.986)`+淡出；新页 `.post-slides`420ms `scale(.94→1)`+淡入，顶栏/面板分别延迟90/120ms落位。全部 scale 只一个参数。
- 看图：`.viewer-surface`280ms `scale(.975→1)`+opacity，图片 `scale(.94→1)`；关闭整层等比 `.985` 淡出。原图升级延到空闲回调，与入场/手势解耦。

### 3.3 原生系统栏

- JS `syncNativeOverlayBars()`：顶层 search→theme；sheet→软键盘?dim:sheet；viewer→paper；其余弹层 dim；主界面 theme；攻略册 paper。
- 原生 `paper`：无论应用主题，状态栏与导航栏都用深色图标，因为照片界面固定浅暖纸。`theme/sheet/dim` 遵循明暗与遮罩。

### 3.4 书架、安全区、选择

- 顶栏唯一加号新建；首页目录直接列出全部攻略册；空态保留插画/大标题/信任行，无多余大按钮。
- `.post-top` padding-top `10px+--safe-top`，`.post-panel` padding-bottom `12px+--safe-bottom`，选择圆点 `76px+--safe-top`；390×844 2:1 分割562.7/281.3px。
- 长按460ms书架/图片页多选：移动>9px取消；带勾选样式与 aria-pressed；全选/取消全选/取消/删除；书架整批删册级联图片不可撤销，图片批量删可6.5s撤销。暗色下批量栏使用新表面与危险色。

---

## 4. 数据与验证

- IndexedDB v1：`books/images/originals`，无 v2 或装备节点仓库。导入复制独立 Blob 至 `originals` 并逐张提交，再保存图片元数据；删除源文件不影响。
- 自动验收：`npm test` = `node tests/e2e.mjs`（17项原功能） + `node tests/v17-features.mjs`（5组：分页窗口释放、滑屏回档、暗色对比、原创图标/Android烘焙前景/不透明启动图、全流程错误）。最新结果分别 `ALL 17 CHECKS PASSED`、`ALL 5 V1.7 FEATURE CHECKS PASSED`，零 console/page error。
- 55张窗口、滑屏源码/样式彻底移除且三页拖动不切页、原创矢量母稿与RGBA输出、432px前景alpha bbox/安全区、1152px启动图全不透明与四角奶油同色、Web boot图片、旧SVG品牌、暗色淡黄整句均由真实Chromium测试；APK `9,210,937 bytes`，versionCode12/1.7.3，签名、zipalign、26 assets一致。
- **装备版测试取消**：工作区无 gearNodes/renderGear/gear 测试脚本；已取消测试包不在dist，`backups/拾略-app-v1.7.0-test.zip` 仅历史留档。

**真机未验**：不同桌面遮罩下烘焙54dp可见图的前景实际观感、Android8–11/12+不透明奶油底启动画面是否完全无黑边、Blob GC实际时机、Photo Picker/物理多点触控。桌面Chromium验证像素与资源引用，不等同于真机桌面/系统启动渲染验收。

---

## 5. 参考

- [emilkowalski/skills](https://github.com/emilkowalski/skills)：克制动效、只动画 transform/opacity、避免图片拉伸与重活抢帧。
- [OrderG-X/dsh-design-studio](https://github.com/OrderG-X/dsh-design-studio)：层次、留白、色彩对比与原生交互。
- [chris-skills · de-ai-ui](https://github.com/tinydesign-wq/chris-skills)：克制文案。
- 字体与 OFL 许可随 `app/assets/fonts/`；v1.7.2应用图标为拾略原创矢量`tools/icon-art.svg`，仅生成桌面/加载/启动产物，软件内标志保持上一版矢量图；用户`icon.png`未修改且不再参与生成。
