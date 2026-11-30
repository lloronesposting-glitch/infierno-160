const { app, BrowserWindow, protocol, net, globalShortcut } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'app',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

const DIST_DIR = path.resolve(__dirname, '..', 'dist');
let mainWindow = null;

function resolveDistPath(urlPathname) {
  let cleanPath = decodeURIComponent(urlPathname || '/');
  if (cleanPath === '/' || cleanPath === '') {
    cleanPath = '/index.html';
  }
  const relative = cleanPath.replace(/^\/+/, '');
  const resolved = path.resolve(DIST_DIR, relative);
  if (!resolved.startsWith(DIST_DIR + path.sep) && resolved !== DIST_DIR) {
    return path.join(DIST_DIR, 'index.html');
  }
  if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
    return resolved;
  }
  return path.join(DIST_DIR, 'index.html');
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 840,
    minWidth: 960,
    minHeight: 600,
    title: 'INFERNO 160',
    backgroundColor: '#090808',
    autoHideMenuBar: true,
    useContentSize: true,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.setMenuBarVisibility(false);

  if (process.env.ELECTRON_DEV === '1') {
    mainWindow.loadURL('http://localhost:3000');
  } else {
    mainWindow.loadURL('app://inferno160/index.html');
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(() => {
    protocol.handle('app', (request) => {
      try {
        const url = new URL(request.url);
        const filePath = resolveDistPath(url.pathname);
        return net.fetch(pathToFileURL(filePath).toString());
      } catch {
        return net.fetch(pathToFileURL(path.join(DIST_DIR, 'index.html')).toString());
      }
    });

    createWindow();

    globalShortcut.register('F11', () => {
      if (mainWindow && mainWindow.isFocused()) {
        mainWindow.setFullScreen(!mainWindow.isFullScreen());
      }
    });

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
      }
    });
  });

  app.on('will-quit', () => {
    globalShortcut.unregisterAll();
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
