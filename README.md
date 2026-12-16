# Macintosh Wallpaper Studio

**简体中文** · [English](README.en.md)

用像素图标、点阵字和渐变色，做一张会动的 Macintosh 风格壁纸。可以在浏览器里全屏播放，也可以导入 Mac 作为系统屏保。

[打开壁纸工坊](https://macintosh.mirato66.cloud/) · [全屏巡游示例](https://macintosh.mirato66.cloud/Macintosh-Live.html) · [像素字样张](https://macintosh.mirato66.cloud/Macintosh-Type.html) · [使用指南](docs/guide.md)

[![鸢尾紫的经典图标、天空蓝的欢迎窗口和向日黄的复古时钟](docs/preview.png)](https://macintosh.mirato66.cloud/)

## 单幕预设与轮播编排

在「单幕预设 → 互动」里单独播放图标、音量、文稿、桌面、画板和时钟。点「六幕示例」打开 120 秒轮播，也可以用「加入编排」从当前画面开始。添加自己的单幕收藏，拖动时长滑块，用前移、后移调整顺序。按 **← / →** 切幕，按 **T** 编辑当前幕。

在「播放」里调节逐字输入、框选、模拟指针和音量图案，选择「操作场景」试试拖音量、框选文字或在画板上写字。自动演示可导出为网页、视频和屏保。[原版录屏分析和实现说明](docs/macintosh-motion.md)

## 试着做一张

1. 从 12 套预设中选「你好，Mac」，把欢迎语改成自己的名字。点 **Aa** 切换经典或等宽像素字，拖动滑块调整字号。
2. 试试「经典图标」，按 **T** 进入顶视编辑。拖动图案调整位置，或在 32 × 32 画板上画一个新图标。「可添加」和「仅替换」标签会提示每个场景能改什么。
3. 返回预览，打开「播放」，选择「消散重组」或「波浪扫过」。在「鼠标互动」里选「拨散像素」，按 **F** 全屏试试。用 `[` 和 `]` 在 0.25× 到 4× 之间调速。

## 保存作品

| 想要的效果 | 导出格式 |
| --- | --- |
| 设置电脑或手机桌面 | PNG 或 JPG，最长边可选 5120 像素 |
| 离线互动、换台设备接着编辑 | 动态网页，图案和播放器都在一个 HTML 文件里 |
| 在视频里循环播放 | 30 帧/秒的 MP4 或 WebM，取决于浏览器编码能力 |
| 让 Mac 空闲时自动播放 | Mac 屏保包，包含插件、命名后的动态网页和安装说明 |

图像处理、渲染和导出都在本机完成。草稿与收藏只保存在当前浏览器。换设备或清理浏览器数据前，请先导出动态网页，再从「我的收藏 → 导入动态网页」恢复。

## 在 Mac 上切换多份屏保

在「导出壁纸 → Mac 屏保」里填写作品名称，例如「月光电台」。解压后安装 `Macintosh-Studio.saver`，在系统设置中选中 Macintosh Studio，打开屏保选项，导入 `月光电台.html`。

以后只需导出「动态网页」。可一次导入多份文件，在「当前作品」里按名称切换。不同作品重名时会自动编号。[查看安装步骤与容量限制](docs/guide.md#在-mac-上使用)

插件面向 macOS 13 及以上版本，支持 Apple 芯片和 Intel。预编译版本使用本地签名，未经 Apple 公证，系统可能阻止安装。遇到这种情况，或想持续体验鼠标互动，可以直接打开动态网页，按 **F** 全屏。移动鼠标会退出系统屏保。

## 本地开发

使用 Node.js 和 npm，在仓库根目录运行以下命令。

```sh
npm ci
npm run dev -- --port 5184
```

打开 [本地工坊](http://127.0.0.1:5184/)。运行 `npm test` 执行单元测试，运行 `npm run build` 生成可离线使用的 `dist/index.html`、播放器和字形样张。

在安装了 Xcode Command Line Tools 的 Mac 上，构建还会编译和校验双架构屏保插件，并把它嵌入工坊。要在开发服务器中测试 Mac 导出，先运行一次构建。在其他平台上，没有预编译插件时仍可使用图片、网页和视频导出。

网页使用 React、TypeScript 和 Vite，优先用 WebGL 渲染，另有 Canvas 2D 实现。Mac 插件使用 Objective-C、ScreenSaver 和 WebKit。更多测试方法见[开发说明](docs/guide.md#本地开发)。

## 设计来源

灵感来自 macOS 的 Macintosh 屏保，视觉参考了 [Basic Apple Guy 整理的画面](https://basicappleguy.com/haberdashery/macintoshwallpapers)。图标、窗口、点阵字与动效由项目代码绘制。本项目独立开发，与 Apple 无隶属关系。
