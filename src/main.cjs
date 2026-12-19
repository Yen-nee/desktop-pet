const { app, BrowserWindow, Tray, Menu, nativeImage, screen, ipcMain, powerMonitor } = require('electron');
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const assets = path.join(__dirname, '..', 'assets');
const defaults = { skin: 'a', mode: 'edge', language: 'both', size: 180, bubbles: true };
let settings = { ...defaults };
let pet, tray, manifest, timer, pollTimer, settingsFile, assetKey;
let dragging = false, dragOffset = null, direction = -1, walking = false;
let nextAction = Infinity, walkUntil = 0, manualWalkUntil = 0, lastPhrase = 0, asleep = false, shown = true;
let ignore = false, menuOpen = false, hitArea, motionHitAreas = {}, currentMotion = 'idle';
let timedActivity = null, activityUntil = 0, nextGamingAt = Infinity;

function loadSettings() {
  settingsFile = path.join(app.getPath('userData'), 'settings.json');
  try { settings = { ...defaults, ...JSON.parse(fs.readFileSync(settingsFile, 'utf8')) }; } catch {}
  delete settings.passthrough;
  if (!['edge', 'free', 'fixed'].includes(settings.mode)) settings.mode = defaults.mode;
  if (![120, 150, 180, 220, 260].includes(settings.size)) settings.size = defaults.size;
  if (!['ja', 'zh', 'both'].includes(settings.language)) settings.language = defaults.language;
}

function saveSettings() {
  try { fs.writeFileSync(settingsFile, JSON.stringify(settings, null, 2)); } catch (error) { console.error('Settings:', error.message); }
}

function readAssets() {
  try {
    const next = JSON.parse(fs.readFileSync(path.join(assets, 'pet.json'), 'utf8'));
    if (!Array.isArray(next.skins) || !next.skins.length || !Array.isArray(next.phrases) || !next.phrases.length) throw new Error('Invalid asset manifest');
    const files = next.skins.flatMap(skin => {
      if (!/^[\w-]+$/.test(skin.id)) throw new Error('Invalid skin ID');
      return [skin.file, ...Object.values(skin.animations || {})].map(file => {
        if (typeof file !== 'string' || !/^[\w.-]+\.(png|gif|webp|apng)$/i.test(file)) throw new Error('Invalid skin path');
        return fs.statSync(path.join(assets, file)).mtimeMs;
      });
    });
    const key = JSON.stringify(next) + files.join(',');
    if (key === assetKey) return;
    manifest = next;
    assetKey = key;
    if (!manifest.skins.some(s => s.id === settings.skin)) settings.skin = manifest.skins[0].id;
    sendSkin();
    if (tray) refreshMenu();
  } catch (error) {
    if (!manifest) throw error;
    console.error('Asset update ignored:', error.message);
  }
}

function send(channel, value) {
  if (pet && !pet.isDestroyed()) pet.webContents.send(channel, value);
}
function sendSkin() {
  if (!manifest) return;
  const skin = manifest.skins.find(s => s.id === settings.skin);
  const urlFor = name => {
    const file = path.join(assets, name);
    return pathToFileURL(file).href + '?v=' + fs.statSync(file).mtimeMs;
  };
  const animations = Object.fromEntries(Object.entries(skin.animations || {}).map(([state, file]) => [state, urlFor(file)]));
  updateHitArea(path.join(assets, skin.file));
  motionHitAreas = {};
  const { width = 320, height = 492 } = hitArea || {};
  for (const [state, area] of Object.entries(skin.hitAreas || {})) {
    if (!Array.isArray(area) || area.length !== 4 || !area.every(Number.isFinite)) continue;
    const [left, top, right, bottom] = area;
    if (left < 0 || top < 0 || right > width || bottom > height || right <= left || bottom <= top) continue;
    motionHitAreas[state] = { width, height, left, top, right, bottom };
  }
  send('skin', { url: urlFor(skin.file), animations, size: settings.size });
}

function updateHitArea(file) {
  const image = nativeImage.createFromPath(file);
  const { width, height } = image.getSize();
  if (!width || !height) { hitArea = null; return; }
  const pixels = image.toBitmap();
  let left = width, right = 0, top = height, bottom = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (pixels[(y * width + x) * 4 + 3] < 48) continue;
      left = Math.min(left, x); right = Math.max(right, x + 1);
      top = Math.min(top, y); bottom = Math.max(bottom, y + 1);
    }
  }
  hitArea = right > left && bottom > top ? { width, height, left, right, top, bottom } : null;
}

function cursorOverPet(cursor, bounds) {
  const area = motionHitAreas[currentMotion] || hitArea || { width: 320, height: 492, left: 0, right: 320, top: 0, bottom: 492 };
  const scale = Math.min(settings.size / area.height, bounds.width / area.width);
  const left = direction < 0 ? area.width - area.right : area.left;
  const right = direction < 0 ? area.width - area.left : area.right;
  const x = bounds.x + (bounds.width - area.width * scale) / 2;
  const y = bounds.y + bounds.height - (settings.size + area.height * scale) / 2;
  const padding = 8;
  return cursor.x >= x + left * scale - padding && cursor.x <= x + right * scale + padding &&
    cursor.y >= y + area.top * scale - padding && cursor.y <= y + area.bottom * scale + padding;
}
function setIgnore(value) {
  if (!pet || pet.isDestroyed() || ignore === value) return;
  ignore = value;
  pet.setIgnoreMouseEvents(value, value ? { forward: true } : undefined);
}
function setMotion(state) { currentMotion = state; send('motion', { state, direction }); }
function phrase() {
  if (!settings.bubbles || !manifest || !manifest.phrases.length) return;
  const line = manifest.phrases[Math.floor(Math.random() * manifest.phrases.length)];
  send('phrase', settings.language === 'both' ? `${line.ja}\n${line.zh}` : line[settings.language]);
  lastPhrase = Date.now();
}
function boundsForSize() { return { width: Math.max(200, Math.ceil(settings.size * 0.9)), height: settings.size + 83 }; }
function workArea() { return screen.getDisplayMatching(pet.getBounds()).workArea; }
function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }
function floorY(area, b) { return area.y + area.height - b.height + 5; }
function fitToScreen(edge = false) {
  const area = workArea(), b = pet.getBounds();
  pet.setPosition(clamp(b.x, area.x, area.x + area.width - b.width), edge ? floorY(area, b) : clamp(b.y, area.y, area.y + area.height - b.height));
}

function change(key, value) {
  settings[key] = value;
  if (key === 'size') { const size = boundsForSize(); pet.setSize(size.width, size.height); fitToScreen(settings.mode === 'edge'); sendSkin(); }
  if (key === 'skin') sendSkin();
  if (key === 'mode') {
    stopActivity(); nextAction = Date.now() + 1200; setMotion('idle');
    if (value === 'edge') fitToScreen(true);
  }
  saveSettings(); refreshMenu();
}
function radio(key, value, label) { return { label, type: 'radio', checked: settings[key] === value, click: () => change(key, value) }; }
function stopActivity() {
  walking = false;
  asleep = false;
  timedActivity = null;
  activityUntil = 0;
  manualWalkUntil = 0;
}
function startActivity(state, duration) {
  stopActivity();
  timedActivity = state;
  activityUntil = Date.now() + duration;
  if (state === 'gaming') nextGamingAt = activityUntil + 55000 + Math.random() * 35000;
  setMotion(state);
}
function startWalk(manual = false) {
  stopActivity();
  walking = true;
  walkUntil = Date.now() + 1700 + Math.random() * 3500;
  manualWalkUntil = manual ? walkUntil : 0;
  direction = Math.random() > 0.5 ? 1 : -1;
  setMotion('walk');
}
function menuTemplate() {
  return [
    { label: '葛葉 · Kuzuha', enabled: false },
    { type: 'separator' },
    { label: 'Outfit / 服装', submenu: manifest.skins.map(s => radio('skin', s.id, `${s.name} · ${s.zh}`)) },
    { label: 'Movement / 活动模式', submenu: [radio('mode', 'free', '自由活动 · Roam'), radio('mode', 'edge', '屏幕底部 · Edge'), radio('mode', 'fixed', '固定位置 · Stay')] },
    { label: 'Size / 大小', submenu: [120, 150, 180, 220, 260].map(n => radio('size', n, `${n}px`)) },
    { label: 'Language / 台词', submenu: [radio('language','ja','日本語'),radio('language','zh','中文'),radio('language','both','日本語 + 中文')] },
    { label: 'Text bubbles / 文字气泡', type: 'checkbox', checked: settings.bubbles, click: item => change('bubbles', item.checked) },
    { label: 'Say something / 说句话', click: phrase },
    { label: 'Idle now / 待机', click: () => startActivity('idle', 10000) },
    { label: 'Walk now / 立即走动', enabled: settings.mode !== 'fixed', click: () => startWalk(true) },
    { label: 'Sleep now / 睡觉', click: () => startActivity('sleep', 25000) },
    { label: 'Play a game / 打游戏', click: () => startActivity('gaming', 20000) },
    { label: 'Reload assets / 刷新素材', click: () => { assetKey = null; readAssets(); } },
    { type: 'separator' },
    { label: shown ? 'Hide pet / 隐藏' : 'Show pet / 显示', click: toggleVisibility },
    { label: 'Quit / 退出', click: () => app.quit() }
  ];
}
function refreshMenu() { if (tray) tray.setContextMenu(Menu.buildFromTemplate(menuTemplate())); }
function showPetMenu() {
  if (!pet || pet.isDestroyed() || menuOpen) return;
  menuOpen = true;
  stopActivity(); dragging = false; dragOffset = null;
  setIgnore(false); setMotion('idle');
  pet.focus();
  Menu.buildFromTemplate(menuTemplate()).popup({ window: pet, callback: () => {
    menuOpen = false;
    nextAction = Date.now() + 1600;
  } });
}
function toggleVisibility() {
  shown = !shown;
  if (shown) pet.showInactive(); else pet.hide();
  refreshMenu();
}

function tick() {
  if (!pet || !shown || menuOpen) return;
  const cursor = screen.getCursorScreenPoint(), b = pet.getBounds();
  if (dragging) {
    if (dragOffset) pet.setPosition(Math.round(cursor.x - dragOffset.x), Math.round(cursor.y - dragOffset.y));
    return;
  }
  const now = Date.now();
  const hovered = cursorOverPet(cursor, b);
  setIgnore(!hovered);
  if (timedActivity) {
    if (now < activityUntil) return;
    timedActivity = null;
    nextAction = now + 3000;
    setMotion('idle');
  }
  const idle = now >= manualWalkUntil && powerMonitor.getSystemIdleTime() > 75;
  if (idle !== asleep) { asleep = idle; walking = false; setMotion(asleep ? 'sleep' : 'idle'); nextAction = now + 3000; }
  if (asleep) return;
  if (settings.bubbles && now - lastPhrase > 45000 && Math.random() < 0.006) phrase();
  if (hovered && now >= manualWalkUntil) {
    if (walking) { walking = false; setMotion('idle'); }
    nextAction = now + 1600;
    return;
  }
  if (!walking && now >= nextGamingAt) {
    startActivity('gaming', 12000 + Math.random() * 8000);
    return;
  }
  if (settings.mode === 'fixed') return;
  if (!walking && now > nextAction) startWalk();
  if (!walking) return;
  const area = workArea();
  let x = b.x + direction * 2;
  if (x < area.x || x > area.x + area.width - b.width) { direction *= -1; x = clamp(x, area.x, area.x + area.width - b.width); setMotion('walk'); }
  let y = settings.mode === 'edge' ? floorY(area, b) : b.y;
  if (settings.mode === 'free' && Math.random() < 0.3) y += direction;
  pet.setPosition(Math.round(x), Math.round(clamp(y, area.y, area.y + area.height - b.height + 5)));
  if (now > walkUntil) { walking = false; nextAction = now + 4500 + Math.random() * 6000; setMotion('idle'); }
}

function createPet() {
  const area = screen.getPrimaryDisplay().workArea, size = boundsForSize();
  pet = new BrowserWindow({ ...size, x: area.x + area.width - size.width - 60, y: area.y + area.height - size.height + 5,
    frame: false, transparent: true, backgroundColor: '#00000000', hasShadow: false,
    alwaysOnTop: true, skipTaskbar: true, resizable: false, minimizable: false, maximizable: false,
    show: false, acceptFirstMouse: true, webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true } });
  pet.setAlwaysOnTop(true, 'floating');
  if (process.platform === 'darwin') pet.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: false });
  pet.loadFile(path.join(__dirname, 'pet.html'));
  pet.webContents.on('context-menu', showPetMenu);
  pet.webContents.once('did-finish-load', () => { sendSkin(); pet.showInactive(); setMotion('idle'); nextAction = Date.now() + 2500; nextGamingAt = Date.now() + 45000; lastPhrase = Date.now(); });
  pet.on('close', () => { if (timer) clearInterval(timer); });
  const icon = nativeImage.createFromPath(path.join(assets, 'a.png')).resize({ width: 18, height: 18 });
  tray = new Tray(icon); tray.setToolTip('Kuzuha Desktop Pet');
  if (process.platform === 'darwin') tray.setTitle(' Kuzuha');
  tray.on('click', () => { if (!shown) toggleVisibility(); tray.popUpContextMenu(); });
  refreshMenu();
  timer = setInterval(tick, 45);
  pollTimer = setInterval(readAssets, 2500);
}

const trusted = event => pet && event.sender === pet.webContents;
ipcMain.on('drag-start', event => {
  if (!trusted(event) || menuOpen) return;
  const cursor = screen.getCursorScreenPoint(), b = pet.getBounds();
  stopActivity(); dragging = true; dragOffset = { x: cursor.x - b.x, y: cursor.y - b.y }; setIgnore(false); setMotion('drag');
});
ipcMain.on('drag-end', (event, moved) => {
  if (!trusted(event) || !dragging) return;
  dragging = false; dragOffset = null; fitToScreen(settings.mode === 'edge' && moved); nextAction = Date.now() + 2000;
  setMotion(moved ? 'idle' : 'react');
  if (!moved) phrase();
  setTimeout(() => { if (!dragging && !walking && !asleep && !timedActivity && !menuOpen) setMotion('idle'); }, 850);
});
ipcMain.on('pet-menu', event => { if (trusted(event)) showPetMenu(); });

app.whenReady().then(() => {
  if (process.platform === 'darwin') app.dock.hide();
  loadSettings(); readAssets(); createPet();
});
app.on('before-quit', () => { clearInterval(timer); clearInterval(pollTimer); });
app.on('window-all-closed', () => app.quit());
