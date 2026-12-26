# Macintosh Wallpaper Studio

[简体中文](README.md) · **English**

Make animated Macintosh-style wallpapers with pixel icons, bitmap lettering, and color gradients. Play them full screen in your browser or use them as a screen saver on your Mac.

[Open the studio](https://macintosh.mirato66.cloud/) · [Watch the screen saver tour](https://macintosh.mirato66.cloud/Macintosh-Live.html) · [Try the pixel fonts](https://macintosh.mirato66.cloud/Macintosh-Type.html) · [User guide in Chinese](docs/guide.md)

[![Three presets showing classic icons in violet, a welcome window in sky blue, and a retro clock in golden yellow](docs/preview.png)](https://macintosh.mirato66.cloud/)

## Make your first wallpaper

The editor and Mac plug-in use Simplified Chinese. The labels below match what you’ll see on screen.

1. **Personalize the greeting.** Choose **你好，Mac** (Hello, Mac) from the 12 presets and type your name. Click **Aa** to switch between classic and monospaced pixel fonts. Drag the slider to change the font size.
2. **Arrange the icons.** Try **经典图标** (Classic Icons) and press **T** for a top-down view. Drag icons into place or draw a new one on the 32 × 32 grid. Presets marked **可添加** let you add icons. In **仅替换** presets, you can swap the icons in the existing slots.
3. **Set the wallpaper in motion.** Press **T** to return to the preview. Under **特效** (Effects), choose **消散重组** (Dissolve and Reassemble) or **波浪扫过** (Wave). For an interactive effect, select **鼠标互动 → 拨散像素** and move the pointer to scatter the pixels. Press **F** for full screen and use `[` and `]` to adjust playback from 0.25× to 4×.

## Build a playlist

Open **单幕预设 → 互动** to play any of the six interactive scenes separately. **六幕示例** loads a two-minute example. **加入编排** adds the current design to your playlist. In **轮播编排**, add presets or saved single scenes, reorder them, and adjust each duration. The arrow keys jump between scenes.

Use **动作** for typing, selection, pointer gestures, and animated speaker patterns. The speaker follows an animation cycle without sampling audio. HTML retains live interaction. Video renders the automatic choreography.

**One-click triple.** Open **互动 → 一键三连** for a Bilibili-inspired pixel animation. The windows tilt 18° and scroll toward the upper right, with a new window entering from the lower left every twelve seconds. Adjust direction, spacing and speed in the camera panel. Hold Like for one second to light all three icons, or click Like, Coin and Favorite separately. These interactions stay inside the wallpaper. The offline demo is in `dist/Macintosh-Triple.html`.

**Reuse an animation.** Press **B** and drag a box across camera, speed, effect and pointer tracks. Shift-click to toggle individual marks. Choose **选整段** to include an entire pointer path with its clicks and drags. Drag the selection to retime it or Option/Alt-drag to duplicate it. Copy and paste at the playhead with **⌘C / ⌘V** (Ctrl on Windows). The arrow next to **粘贴** lets you paste at a preset’s start using original timing or **适配时长** to fit its duration. Click the selection count to loop the result.

**Pointer paths and timed clicks.** In the single-scene inspector, choose **互动 → 打开鼠标示例** for a 30-second editable example. The offline build includes the same demo in `dist/Macintosh-Mouse.html`. Select a **鼠标互动** (Pointer) clip and click **添加鼠标路径**. Drag A and B in the paused preview. Seek and click the image for additional waypoints. **点击与拖动** lets you add single clicks, double clicks and drags. Move the round markers independently of the diamond position keys. Drag the bar to shift a gesture or edit its press and release times to 0.01 seconds. Press **C** during playback to add a click at the playhead.

Use **录制鼠标** to perform the movement in a local preview. Space ends the take and plays it back. **使用录制** replaces only the recorded interval. Scene templates can draw a check mark, select text, adjust the volume or drag a file into the trash. These actions run inside the artwork and are included in video, HTML and the 2.0 screensaver. Trimming a preset preserves the timeline scale. Click **适配** to fit the new duration.

On desktop, the preview and timeline share the left side and the inspector uses the full height on the right. Open **工作区** (Workspace) to swap sides, choose a full-width timeline or a full-height preview, or condense the inspector and tracks independently. Drag a divider to resize a pane or double-click it to reset. Each layout remembers its dimensions in this browser. A wider inspector arranges settings in two columns.

Drag a number up to increase it or down to decrease it. Hold **Shift** for larger changes or **Option / Alt** for fine control. Press **Esc** to cancel. A single Undo reverts the entire drag. Click a numeric field to type a value, or step through values with the arrow keys. You can also drag the preview speed, top-view zoom percentage and sequence timecode vertically.

Open **跨幕示例** (Cross-scene example) to try a one-minute edit. The camera move from 7 to 34 seconds crosses three scenes. Select one of its six diamonds and drag the image in the preview, or use **循环选段** to loop the move.

Drag camera, speed, effects and pointer clips across scenes. Drag the edges to retime all keys together. Shift-drag to copy or hold Option to ignore snapping. Overlapping material on the same track is overwritten and can be restored with Undo. Press **K** inside a clip to add or remove a keyframe. Drag a diamond to retime it. The inspector edits framing, speed, sweep progress or pointer mode at that instant. Once edited, each track keeps its global timing when you reorder presets.

The timeline spans the entire sequence. Drag a preset to reorder it or drag its right edge to set its duration from 1 to 600 seconds. Drag the transition icon to adjust the overlap around a cut. Select a clip to open its settings in the inspector. Use the ruler and **分割** (Split) to edit individual clips for camera movement, speed, effects, and pointer interaction. Drag boundaries to retime clips. Open **场景动作** (Scene Action) to customize text, draw a path for replay, or set volume and drag targets.

## Save your work

Open **导出壁纸** (Export Wallpaper) and choose a format.

| What you want to do | Export option |
| --- | --- |
| Set a desktop or phone background | **静态图片** — PNG or JPG, up to 5,120 pixels on the long edge |
| Play offline or keep editing on another device | **动态网页** — a single HTML file containing the design and its interactive player |
| Loop the animation in a video | **循环视频** — MP4 or WebM at 30 fps, depending on browser support |
| Play the animation when your Mac is idle | **Mac 屏保** — a ZIP file containing the plug-in, your named HTML file, and installation instructions |

Image processing, rendering, and export happen on your device. Drafts and favorites stay in the current browser. Before switching devices or clearing browser data, export an HTML file. To resume editing, choose **我的收藏 → 导入动态网页** (Favorites → Import HTML).

## Use multiple designs on your Mac

1. Choose **导出壁纸 → Mac 屏保** and enter a name under **作品名称**, such as `Moonlight Radio`.
2. Unzip the download and double-click `Macintosh-Studio.saver` to install it. Select **Macintosh Studio** in your Mac’s screen saver settings.
3. Open the screen saver options, click **选择动态网页…** (Choose HTML Files), and select `Moonlight Radio.html`. Click **导入** (Import), then **保存** (Save).

For each new design, export just the HTML file. You can import several files at once. To switch designs, choose one under **当前作品** (Current Design) and click **保存**. The plug-in numbers different designs that share a name. It stores up to 32 designs with a combined limit of 1.5 MiB of design data. Each imported HTML file can be up to 5 MiB.

The plug-in targets macOS 13 or later on Apple silicon and Intel Macs. The prebuilt plug-in uses an ad hoc signature and has not been notarized by Apple. macOS may block installation. If that happens, open the HTML file in a browser and press **F** for full screen. Use the browser for mouse interactions, too. Moving the mouse exits the macOS screen saver.

## Run locally

With Node.js and npm installed, run these commands from the repository root.

```sh
npm ci
npm run dev -- --port 5184
```

Open the [local studio](http://127.0.0.1:5184/). Run `npm test` for unit tests and `npm run build` to generate the offline editor at `dist/index.html`, the standalone player, and the font sampler.

On a Mac with Xcode Command Line Tools installed, the build also compiles and verifies the universal screen saver plug-in and embeds it in the editor. Run the build once before testing Mac exports on the development server. On other platforms, image, HTML, and video exports work without a prebuilt plug-in.

The editor uses React, TypeScript, and Vite. It renders with WebGL and falls back to Canvas 2D. The Mac plug-in uses Objective-C, ScreenSaver, and WebKit. The [development notes in Chinese](docs/guide.md#本地开发) cover additional browser tests.

## Inspiration

The Macintosh screen saver in macOS inspired this project. [Basic Apple Guy’s collection of screenshots](https://basicappleguy.com/haberdashery/macintoshwallpapers) served as a visual reference. The project draws the icons, windows, bitmap lettering, and animations in code. This independent project is unaffiliated with Apple.
