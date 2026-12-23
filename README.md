<p align="center">
  <img src="app/assets/icons/icon-192.png" width="96" height="96" alt="拾略图标">
</p>

<h1 align="center">拾略 · SHILUE</h1>

<p align="center">把游戏攻略、旅行路线和食谱截图收进一本本图册，离线也能翻。</p>

<p align="center">
  <strong><a href="https://github.com/KoeterQwQ/SHILUE/releases/download/v2.0.2/Shilue-v2.0.2-debug.apk">下载 Android APK · v2.0.2</a></strong>
  &nbsp; · &nbsp; <a href="https://github.com/KoeterQwQ/SHILUE/releases">所有版本</a>
  &nbsp; · &nbsp; <a href="CHANGELOG.md">更新日志</a>
  &nbsp; · &nbsp; <a href="https://github.com/KoeterQwQ/SHILUE/issues">反馈问题</a>
</p>

<p align="center">Android 8.0 及以上 · 8.48 MiB · 无需账号</p>

![拾略的书架、攻略册详情与深色模式图片页，展示内置示例](docs/images/overview.png)

## 从第一张截图开始

1. 在 **书架** 点「新建攻略册」，给它起个名字，比如「云南旅行」。
2. 点 **添加图片**，一次选入地图、车次和住宿截图。为每张图加上名称或备注，再按行程排序。
3. 需要时左右翻页，点开图片后双指放大。也可以在 **图片** 页搜索「车站」，直接找到对应的截图。

想先试一试？在 **我的 → 载入示例攻略册** 里打开 3 本示例。移除示例时，自己添加的图片会保留。

<details>
<summary>查看空书架和自动生成的封面</summary>

每本空册会用册名首字和你选的颜色生成封面。导入图片后，可以把任意一张设为封面。

![空书架、彩色册封与一册尚未添加图片的露营食谱](docs/images/covers.png)

</details>

## 导入后要不要保留相册原图？

默认保留。想清理相册时，在「已保存」面板勾选「删除相册中的原图」，点「完成」，再确认删除。点「跳过」、返回或取消确认都会保留原图。只有内容与本次导入副本一致且经过确认的文件才会被删除。

Android 11 及以上可以直接从拾略的选图页导入本机照片。多张图片合并为一次系统删除确认，无需重选。确认后原图将永久删除，不进入回收站。只读来源仍可导入，原图保留。

在 **我的 → 数据管理 → 导入后删除相册原图** 可以更改默认勾选状态。即使开启，每次导入也可以取消勾选。

![拾略 v2.0.2 的书架、单次导入选项和关于拾略](docs/images/import-v2.png)

## 整理与查找

| 想做什么 | 操作 |
| --- | --- |
| 置顶攻略册 | 打开攻略册，点右上角「⋯」→「置顶攻略册」。可以置顶多本，最近置顶的排在最前。再次打开菜单即可取消。 |
| 快速找图 | 按攻略册筛选，或搜索册名、图片名称和备注。不识别截图中的文字。 |
| 记录出处 | 编辑图片备注，粘贴来源链接，之后可用系统浏览器打开。 |
| 切换视图 | 左右滑动切换「书架」「图片」「我的」。书架可选网格或列表，图片可选标准或紧凑布局。 |
| 批量整理 | 长按进入多选。图片删除后可短暂撤销，整册删除无法撤销。 |
| 调整显示 | 在「我的」切换深色模式或减少动态效果。 |

## 安装与更新

在 **我的 → 关于拾略 → 检查更新** 查看是否有新版本，也可以从 [GitHub Releases](https://github.com/KoeterQwQ/SHILUE/releases/latest) 的 **Assets** 下载以 `.apk` 结尾的文件。仓库提供的是调试签名构建，`Source code` 压缩包用于开发。

已安装本仓库的 v1.7.3、v1.9.1、v1.9.2、v2.0 或 v2.0.1 时，直接打开新 APK 覆盖安装。如果系统提示签名不一致，请保留旧版并核对安装包来源。

> [!IMPORTANT]
> 导入成功后，拾略会在应用内保存独立副本。删除相册里的源图不会移除这份副本。**卸载拾略或清除应用数据会删除收藏。** 目前没有云同步和整库导出功能，请为重要原图另留备份。

<details>
<summary>校验下载的 APK</summary>

下载与 APK 同名的 [SHA-256 校验文件](https://github.com/KoeterQwQ/SHILUE/releases/download/v2.0.2/Shilue-v2.0.2-debug.apk.sha256)。在下载目录中运行下列命令，将结果与文件中的第一列逐位比对。

```powershell
Get-FileHash .\Shilue-v2.0.2-debug.apk -Algorithm SHA256
```

</details>

## 数据与权限

- Android 8 至 10 使用系统文件选择器。Android 11 及以上首次添加图片时申请相册读取权限，仅列出授权范围内的图片。拒绝授权后仍可从文件导入。每次最多选择 100 张，单张上限 40 MiB。
- 图片和备注保存在本机的 IndexedDB 中。导入副本和缩略图会占用额外空间。
- 界面资源随 APK 安装。点「检查更新」时才会请求 GitHub 的最新发布信息，不发送照片或备注。项目链接和备注中的网页用系统浏览器打开。

## 开发与许可

[本地预览、测试与 Android 构建](android/README.md) · [设计与实现](DESIGN.md) · [示例图制作](tools/demo-guides/README.md)

开发者 **Kurovsky**。项目采用 [MIT 许可](LICENSE)。内置字体 [站酷小薇体](app/assets/fonts/OFL-ZCOOLXiaoWei.txt) 和 [Space Grotesk](app/assets/fonts/OFL-SpaceGrotesk.txt) 各自遵循 SIL Open Font License。
