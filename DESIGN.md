# 拾略的界面与本地存储

[返回首页](README.md) · [开发与构建](android/README.md)

## 从书架到原图

书架上的置顶册按置顶时间倒序排列，其余按最近更新排列。网格适合按封面找图，列表为长册名留出更多空间。图片页提供标准和紧凑两种布局。两个页面分别保存偏好。

![空书架、自动生成的封面与空册](docs/images/covers.png)

空册以所选颜色和册名首字生成书封，编号对应当前书架顺序。搜索结果和列表里的缩略图省略编号。书封由 SVG 和 CSS 绘制，不写入图库。导入第一张图后，图片会替代生成的书封。

攻略册上方约三分之二用于显示图片，下方显示名称、备注和操作。原图保持宽高比。点开看图器时先显示缩略图，再在空闲时解码原图。隐藏工具栏不会改变图片尺寸。

## 导航与内存

[页面逻辑](app/js/app.js) 与 [样式](app/styles.css) 共同控制滚动和资源生命周期。

| 场景 | 实现 |
| --- | --- |
| 切换主页 | CSS Scroll Snap 处理水平吸附，各页独立纵向滚动。滚动停止后同步底栏、地址和预载窗口。 |
| 手势冲突 | 筛选条独立横滚。弹层和批量选择期间锁定主页横滑。非活动页使用 `inert` 和 `aria-hidden`。 |
| 图片列表 | 每页 24 张，页面只渲染当前页。相邻页预载缩略图，移出窗口后撤销对应的 Blob URL。离开图片页时释放相邻页预载。 |
| 攻略册内翻页 | 保留各页的占位元素，只给当前图片及前后一张设置图片地址。离开攻略册时释放这一组 URL。 |

窗口限制的是图片地址和预载对象。浏览器仍可自行缓存解码结果，实际内存占用取决于系统和 WebView。

## 数据一致性

[存储层](app/js/db.js) 使用 IndexedDB 数据库 `shilue-local-library`。`books` 存册名、颜色与封面引用，`images` 存图片信息和缩略图，`originals` 存独立原图。

- 置顶仅写入攻略册的 `pinnedAt`，取消时清空该字段。旧册缺少此字段时按普通册处理。置顶和取消都保留原来的 `updatedAt`。
- 批量导入逐张处理。每张原图、图片记录和相关封面更新在同一事务中提交。
- 默认保留相册原图。只有用户勾选并点「完成」后，才会按本次选择的序号重新读取已提交的副本，计算 SHA-256。原生层先逐项校验本地来源和内容摘要，再请用户确认一次。Android 11 及以上从本机相册选择的图片通过系统批量删除。取消、只读、核对失败时保留原图，不要求重选。
- 删除图片时先读取撤销所需的数据，在同一事务中删除并更新封面。撤销也使用单个事务。整册删除没有撤销入口。
- 移除示例时，仅清理示例图片。含个人图片的示例册会变成普通册，保留个人图片及其原图。之后可以重新载入示例。
- 应用没有云端副本。卸载或清除数据会移除本机收藏。

## 图标、字体与动效

- [矢量母稿](tools/icon-art.svg) 经 [生成脚本](tools/build-icons.mjs) 输出 Web 图标和 Android 自适应前景。亮黄背景由启动器独立裁切。
- 标题和书封使用站酷小薇体，正文搭配 Space Grotesk 和系统中文无衬线字体。两套自带字体均从本地读取。
- Android 启动窗口只铺底色。Android 12 及以上显式指定透明占位图，防止系统回退到桌面图标。
- WebView 播放一次开场动效，同时读取图库。图标展开和应用名显现占 660 毫秒，淡出占 140 毫秒，共 0.8 秒。读取较慢时，动效结束后只显示进度条。系统或应用开启减少动态效果时跳过开场。
- 日常界面有深浅主题。图片画布固定使用浅色，原生层配合切换系统栏图标。

## 设计参考

[Material 3 Expressive](https://design.google/library/expressive-material-design-google-research) · [WL-Design.md](https://github.com/XDEV-CPP/WL-Design.md) · [Emil Kowalski](https://github.com/emilkowalski/skills) · [DSH Design Studio](https://github.com/OrderG-X/dsh-design-studio) · [material-skill](https://github.com/gdlbo/material-skill) · [de-ai-ui](https://github.com/tinydesign-wq/chris-skills)
