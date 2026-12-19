# Kuzuha Desktop Pet

个人使用的葛葉同人桌宠，2.5 头身 Chibi，四套换装，静音运行。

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

`assets/motion-atlas.png`、`sleep-atlas.png` 和 `gaming-atlas.png` 为透明动作图集。`scripts/build-gifs.py` 使用 Pillow 重新编码十六个 GIF/WebP 动画、四张静态备用素材，并同步动作点击区域至素材配置。

## 后续开发

- 更多逐帧动作和窗口边缘互动。
- 开播提醒、前台游戏应用状态识别和多屏适配测试。
- GitHub Actions 构建 Windows 安装包及签名程序自动更新，在线素材版本同步。

原型采用 Electron（JavaScript）以便在现有 Mac 环境直接验证，并为 Windows 共用行为与动画代码。尚未进行 Windows 真机测试。
