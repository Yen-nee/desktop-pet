# Kuzuha Desktop Pet

个人制作的非官方、非商业葛葉同人桌宠，2.5 头身 Chibi，四套换装，静音运行。角色相关权利归相应权利人所有。本项目与葛葉、NIJISANJI 或 ANYCOLOR 无官方关联。发布和使用时请遵守 [ANYCOLOR 二次创作指南](https://event.nijisanji.app/guidelines/)。

## 在 Mac 上测试

在此目录双击 `启动 Kuzuha.command`，或者从终端运行：

```sh
npm ci
npm start
```

首次运行需要联网下载 Electron。已安装依赖后可离线使用。Windows 也可在 Node.js 22.12+ 中执行相同命令启动开发版。

右键角色或点击系统托盘（Mac 菜单栏）图标打开控制菜单。支持四个皮肤、自由活动/屏幕底部/固定位置、尺寸、中日双语台词和气泡。单击会触发气泡与弹跳，拖动可以移动桌宠。闲置一段时间后显示睡眠状态。

## 素材热更新

`assets/pet.json` 配置皮肤、台词及动作。四套皮肤各有透明循环 `idle.gif`（待机）、`walk.webp`（走路）、`sleep.gif`（睡觉）、`gaming.webp`（打游戏），文件名带皮肤前缀。行走时自动切换动作，转向时镜像播放，停下时恢复待机。电脑闲置后进入睡眠，活动中会偶尔坐下打游戏，也可从右键菜单直接触发四种动作。程序每 2.5 秒检查 JSON 和素材文件；保存后会重新加载，无需重启。

`assets/motion-atlas.png`、`sleep-atlas.png` 和 `gaming-atlas.png` 为透明动作图集。`scripts/build-gifs.py` 使用 Pillow 重新编码十六个基础 GIF/WebP 动画、二十个互动 GIF、四张静态备用素材，并同步动作点击区域至素材配置。

## 后续开发

- 未来计划加入五条悟桌宠，探索跨角色互动。

- 更多逐帧动作和窗口边缘互动。
- 前台游戏应用状态识别和多屏适配测试。
- 在线素材版本同步。

## 发布和在线更新

在线更新从 [GitHub Releases](https://github.com/Yen-nee/desktop-pet/releases) 读取正式版本。安装发布版后，每隔 30 天自动检查一次，有新版本时自动下载并提醒。托盘菜单可以查看当前版本、立即检查更新或选择「安装更新并重启」。

将代码推送到 `main` 分支即可自动发布 Windows 版本。GitHub Actions 会采用显式提升的新版本号，或递增补丁版本号、构建并校验安装包，随后提交版本号、创建对应标签及发布更新清单。实际构建记录的标题会显示对应的版本号（例如 `Release Windows v0.3.3`），也可以在 Actions 中手动运行 `Prepare Windows release` 重试发布。

macOS 自动安装更新需要有效的 Apple 代码签名。本公开仓库的发布版无需个人 GitHub Token。

原型采用 Electron（JavaScript）以便在现有 Mac 环境直接验证，并为 Windows 共用行为与动画代码。尚未进行 Windows 真机测试。

## v0.3.2 逐帧互动素材

- 四套服装新增伸懒腰、探头、打哈欠、开心跳跃与开播庆祝透明 GIF，每个动作由不同的手臂、表情和身体姿势组成。日常互动和时间感知会调用对应的动画，开播庆祝也会使用新素材。
- 四张 `*-interactions-atlas.png` 保存原始透明动作图集；可使用 `python3 scripts/build-gifs.py --interactions-only` 重新编码 GIF 并更新点击区域。

## v0.3.1 修正

- 直播庆祝时角色独立跳动，LIVE 标签和闪光保持在桌宠窗口内，气泡位置抬高以避免遮挡头部。
- YouTube 菜单新增 LIVE 显示模式，可选择「开播时提醒一次」或「直播期间持续显示 LIVE」（默认）。持续模式会在直播结束后自动隐藏标签。两种模式均只播放一次开播庆祝动画，菜单预览仍为短暂动画。

## v0.3.0 新功能

- 随机互动默认开启，在活跃时每隔约 1–2.5 分钟触发伸懒腰、探头、弹跳或打哈欠，并搭配中日双语台词。四套服装均可使用这些短动作；右键「Interaction / 日常互动」可关闭随机互动或预览动作。
- 时间感知使用电脑的本地时间，早晨（5–11 时）、白天（11–18 时）、傍晚（18–23 时）和深夜（23–5 时）各有对应问候。深夜更容易打哈欠，闲置 40 秒后睡觉，并减少打游戏。可在日常互动菜单关闭时间感知。
- 检测到新的直播时触发约 4.2 秒的庆祝跳跃、红色 LIVE 标记与闪光效果。隐藏、拖动或菜单打开时，动画延迟到桌宠可以互动时播放。开播通知依然跨重启去重；在 YouTube 菜单可预览动画，无需等待真实开播。
- 单独关闭文字气泡后，动作仍然播放。系统启用减少动态效果时，新增的庆祝及日常互动使用静态显示。

## v0.2.0 新功能

- 待机、走路、睡觉、打游戏和拖动动作切换时，先载入新动画再进行 120–220 毫秒淡入淡出过渡。系统启用减少动态效果时跳过淡入淡出。
- YouTube 开播提醒默认开启，每两分钟检查一次葛葉官方频道的直播列表。检测到新的直播 ID 后发出静音系统通知及桌宠文字气泡，点击通知或者右键菜单中的直播标题可打开直播。同一场直播跨重启只提醒一次。预约和已结束的直播不会触发提醒。网络异常时会自动重试。
- 如果 YouTube 公共页面访问受限，可在启动环境设置 `KUZUHA_YOUTUBE_API_KEY`，改用官方 YouTube Data API；此模式每 16 分钟检查一次以控制默认配额。需先在 Google Cloud 启用 YouTube Data API v3。系统通知还需在操作系统允许桌宠显示通知。
- 发布版每隔 30 天检查 GitHub Releases 并提醒新版本。发现新版本后自动下载。右键菜单显示当前版本号，可关闭每月检查及自动下载，并手动选择安装重启。应用发布版包含最新版素材，开发版继续支持本地素材热更新。

## 打包和发布在线更新

[公开发布页 · Releases](https://github.com/Yen-nee/desktop-pet/releases/latest)。朋友下载并安装发布版即可检查更新，无需 GitHub 账号或 Token。Windows 使用 `.exe` 安装程序，macOS 使用 `.dmg` 安装程序。

每次向 `main` 推送代码时，GitHub Actions 会优先使用尚未发布的显式新版本（例如 `v0.3.0`），否则根据现有标签递增补丁版本，构建 Windows x64 NSIS 安装程序，并发布 `.exe`、`.blockmap` 和 `latest.yml`。版本号会自动写回 `package.json` 和 `package-lock.json`，本地继续开发前请先执行 `git pull --rebase`。快速连续推送会合并为最新代码的发布；失败的发布可以在 Actions 页面重新运行。macOS 安装包可在 Mac 上使用 `npm run dist -- --mac --universal` 单独构建。下载安装首个发布版后才能接收后续在线更新。

macOS 自动更新需要有效的 Apple Developer ID Application 签名及公证。在 GitHub Actions Secrets 中设置 `MAC_CSC_LINK`、`MAC_CSC_KEY_PASSWORD`、`APPLE_ID`、`APPLE_APP_SPECIFIC_PASSWORD` 和 `APPLE_TEAM_ID`。Windows 签名可配置 `WIN_CSC_LINK` 和 `WIN_CSC_KEY_PASSWORD`。本地已有 GitHub 仓库地址时可执行 `npm run dist` 构建安装包。开发版菜单会提示在线更新需要安装发布版。

macOS 签名凭据需由仓库维护者配置，签名及公证完成后即可通过发布版验证自动安装。

## 同人作品及权利声明

- 本项目为粉丝个人兴趣制作，免费供个人使用，没有商业销售、广告、订阅或其他收费安排。
- 本项目与葛葉（Kuzuha）、NIJISANJI（にじさんじ）及 ANYCOLOR Inc. 无官方关联，也未获得其赞助或背书。
- 葛葉角色、相关官方设计、名称及其他第三方知识产权归各自权利人所有。本作品不授予任何官方角色或第三方素材的额外授权。
- 本项目遵循 [ANYCOLOR 二次创作指南](https://event.nijisanji.app/guidelines/)。请尊重原作者和粉丝社群，勿冒充官方作品或将本桌宠用于商业销售、收费分发。
- 本仓库未提供通用开源许可。软件使用的第三方开源组件仍适用各自的许可，各权利人的权利均予以保留。
- 如有权利问题，可通过本仓库的 Issues 联系维护者，以便核查和处理。

This is a free, unofficial, non-commercial, independently created fan desktop companion. It is not affiliated with, sponsored by or endorsed by Kuzuha, NIJISANJI or ANYCOLOR Inc. Character and third-party intellectual property rights belong to their respective owners. See the [official derivative creation guidelines](https://event.nijisanji.app/guidelines/en/).
