const { app } = require('electron');
const DAY = 24 * 60 * 60 * 1000;
const UPDATE_INTERVAL = 30 * DAY;

function createUpdates({ enabled, lastCheckedAt, onChecked, onStatus, notify }) {
  if (!app.isPackaged) {
    onStatus('开发版 · 在线更新需安装发布版');
    return { check() {}, setEnabled() {}, install() {} };
  }
  const { autoUpdater } = require('electron-updater');
  let busy = false, downloaded = false, manualRequested = false;
  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = false;
  autoUpdater.allowPrerelease = false;
  autoUpdater.on('checking-for-update', () => onStatus('正在检查更新…'));
  autoUpdater.on('update-available', info => onStatus(`发现新版本 v${info.version}`));
  autoUpdater.on('update-not-available', () => onStatus('已是最新版本'));
  autoUpdater.on('download-progress', progress => onStatus(`下载更新 ${Math.floor(progress.percent)}%`));
  autoUpdater.on('update-downloaded', info => {
    downloaded = true;
    onStatus(`v${info.version} 已下载`, true);
    notify('桌宠更新已准备好', `v${info.version}，可从菜单安装更新并重启。`);
  });
  autoUpdater.on('error', error => {
    console.warn('Update:', error.message);
    onStatus('更新检查或下载失败，稍后重试', downloaded);
  });
  async function check(manual = true) {
    if (downloaded) return;
    if (manual) manualRequested = true;
    if (busy) return;
    busy = true;
    try {
      onChecked(Date.now());
      const result = await autoUpdater.checkForUpdates();
      if (!result?.isUpdateAvailable) return;
      if (manualRequested) {
        onStatus(`正在下载 v${result.updateInfo.version}…`);
        await autoUpdater.downloadUpdate();
      } else {
        notify('桌宠有新版本', `v${result.updateInfo.version}，请从菜单检查更新以下载。`);
      }
    }
    catch { /* The updater emits the error event. */ }
    finally { busy = false; manualRequested = false; }
  }
  function checkIfDue() {
    if (enabled() && Date.now() - lastCheckedAt() >= UPDATE_INTERVAL) check(false);
  }
  function setEnabled() {
    checkIfDue();
  }
  function install() { if (downloaded) autoUpdater.quitAndInstall(); }
  const timer = setInterval(checkIfDue, DAY);
  const startup = setTimeout(checkIfDue, 5000);
  app.once('before-quit', () => { clearInterval(timer); clearTimeout(startup); });
  onStatus(`当前版本 v${app.getVersion()}`);
  return { check, setEnabled, install };
}

module.exports = { createUpdates };
