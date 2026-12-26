const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');

function createWindow() {
  const win = new BrowserWindow({
    width: 640,
    height: 950,
    useContentSize: true,
    autoHideMenuBar: true,
    backgroundColor: '#1f2a44',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  // Packaged app places dist-offline/ inside www/; dev runs read ../dist-offline/.
  const packagedIndex = path.join(__dirname, 'www', 'index.html');
  const devIndex = path.join(__dirname, '..', 'dist-offline', 'index.html');
  win.loadFile(fs.existsSync(packagedIndex) ? packagedIndex : devIndex);
}
const packagedIcon = path.join(__dirname, 'www', 'assets', 'icon', 'Megu_icon_256x256.png');
  const devIcon = path.join(__dirname, '..', 'dist-offline', 'assets', 'icon', 'Megu_icon_256x256.png');

  const win = new BrowserWindow({
    width: 640,
    height: 950,
    useContentSize: true,
    autoHideMenuBar: true,
    icon: fs.existsSync(packagedIcon) ? packagedIcon : devIcon,
    backgroundColor: '#1f2a44',
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false
    }
  });
app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});