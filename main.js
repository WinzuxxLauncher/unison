const { app, BrowserWindow, ipcMain, shell } = require('electron');
const path = require('path');
const { autoUpdater } = require('electron-updater');

function createWindow() {
  const w = new BrowserWindow({
    width: 1000, height: 700, minWidth: 820, minHeight: 560,
    backgroundColor: '#000000', title: 'Унисон', autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false }
  });
  w.loadFile(path.join(__dirname, 'renderer', 'index.html'));
}

app.whenReady().then(() => {
  createWindow();
  if (app.isPackaged) {
    // Фоновая проверка: нашли новую версию, скачали, установили, перезапустили
    autoUpdater.on('update-downloaded', () => autoUpdater.quitAndInstall(true, true));
    autoUpdater.checkForUpdates().catch(() => {});
  }
});

ipcMain.handle('open', (_e, url) => {
  if (typeof url === 'string' && /^https:\/\//.test(url)) shell.openExternal(url);
});
app.on('window-all-closed', () => app.quit());
