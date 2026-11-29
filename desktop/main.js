const { app, BrowserWindow } = require('electron');
const path = require('path');

// جلوگیری از اجرای چندباره
const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1280,
    height: 800,
    minWidth: 480,
    minHeight: 640,
    backgroundColor: '#05010f',
    autoHideMenuBar: true,
    title: 'نُوا پلیر',
    icon: path.join(__dirname, 'icon.ico'),
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false
    }
  });

  win.maximize();
  win.show();
  win.loadFile(path.join(__dirname, 'index.html'));

  // اپ محلی است؛ باز شدن پنجره/ناوبری خارجی مسدود می‌شود
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('file://')) event.preventDefault();
  });

  // کلیدهای مدیا (کیبورد/ریموت/دکمه‌های لپ‌تاپ) → دستور به JS
  win.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F11') {
      win.setFullScreen(!win.isFullScreen());
      event.preventDefault();
    } else if (input.key === 'MediaPlayPause') {
      win.webContents.executeJavaScript("window.__nativeAction && window.__nativeAction('playpause')");
      event.preventDefault();
    } else if (input.key === 'MediaNextTrack') {
      win.webContents.executeJavaScript("window.__nativeAction && window.__nativeAction('next')");
      event.preventDefault();
    } else if (input.key === 'MediaPreviousTrack') {
      win.webContents.executeJavaScript("window.__nativeAction && window.__nativeAction('prev')");
      event.preventDefault();
    } else if (input.key === 'MediaStop') {
      win.webContents.executeJavaScript("window.__nativeAction && window.__nativeAction('stop')");
      event.preventDefault();
    }
  });

  return win;
}

let mainWindow = null;

app.on('second-instance', () => {
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  }
});

app.whenReady().then(() => {
  mainWindow = createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) mainWindow = createWindow();
  });
});

app.on('window-all-closed', () => {
  // در macOS اپ تا خروج صریح باز می‌ماند
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
