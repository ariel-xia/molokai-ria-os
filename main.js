const { app, BrowserWindow, ipcMain, Menu } = require('electron');
const isDev = require('electron-is-dev');
const path = require('path');

// Set up auto-updates
require('update-electron-app')({
  repo: 'ariel-xia/molokai-ria-os',
  updateInterval: '1 hour', // Check for updates every hour
  notifyUser: true, // Notify user about updates
  onError: (error) => {
    console.error('Error while updating:', error);
  },
  onUpdateAvailable: () => {
    console.log('Update available');
  },
  onUpdateDownloaded: () => {
    console.log('Update downloaded');
  },
});

// Handle creating/removing shortcuts on Windows when installing/uninstalling.
if (require('electron-squirrel-startup')) {
  app.quit();
}

let mainWindow;
let launcherWindow;
let activeAppWindow;

const createLauncherWindow = () => {
  launcherWindow = new BrowserWindow({
    width: 800,
    height: 600,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      enableRemoteModule: false,
      sandbox: true,
    },
  });

  const launcherPath = isDev
    ? 'http://localhost:3001'
    : `file://${path.join(__dirname, 'launcher', 'index.html')}`;

  launcherWindow.loadURL(launcherPath);

  if (isDev) {
    launcherWindow.webContents.openDevTools();
  }

  launcherWindow.on('closed', () => {
    launcherWindow = null;
  });
};

const createAppWindow = (appType) => {
  // Close launcher window when app is launched
  if (launcherWindow) {
    launcherWindow.close();
  }

  activeAppWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      enableRemoteModule: false,
      sandbox: true,
    },
  });

  let appUrl;
  if (isDev) {
    appUrl = appType === 'client-portal' ? 'http://localhost:3001' : 'http://localhost:3000';
  } else {
    // In production, serve from built Next.js apps
    appUrl = `file://${path.join(__dirname, appType, 'out', 'index.html')}`;
  }

  activeAppWindow.loadURL(appUrl);

  if (isDev) {
    activeAppWindow.webContents.openDevTools();
  }

  activeAppWindow.on('closed', () => {
    activeAppWindow = null;
    // Return to launcher
    createLauncherWindow();
  });
};

// Handle IPC messages from renderer
ipcMain.on('launch-app', (event, appType) => {
  createAppWindow(appType);
});

ipcMain.on('return-to-launcher', (event) => {
  if (activeAppWindow) {
    activeAppWindow.close();
  }
  createLauncherWindow();
});

ipcMain.on('app-close', (event) => {
  if (activeAppWindow) {
    activeAppWindow.close();
  }
});

const createWindow = () => {
  mainWindow = new BrowserWindow({
    width: 800,
    height: 600,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      nodeIntegration: false,
      contextIsolation: true,
      enableRemoteModule: false,
      sandbox: true,
    },
  });

  // Always start with launcher
  createLauncherWindow();

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
};

app.on('ready', createWindow);

app.on('window-all-closed', () => {
  // On macOS it is common for applications and their menu bar
  // to stay active until the user quits explicitly with Cmd + Q
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('activate', () => {
  // On macOS it's common to re-create a window in the app when the
  // dock icon is clicked and there are no other windows open.
  if (mainWindow === null) {
    createWindow();
  }
});

// Create application menu
const template = [
  {
    label: 'File',
    submenu: [
      {
        label: 'Exit',
        accelerator: 'CmdOrCtrl+Q',
        click: () => {
          app.quit();
        },
      },
    ],
  },
  {
    label: 'Edit',
    submenu: [
      { role: 'undo' },
      { role: 'redo' },
      { type: 'separator' },
      { role: 'cut' },
      { role: 'copy' },
      { role: 'paste' },
    ],
  },
  {
    label: 'Help',
    submenu: [
      {
        label: 'About',
        click: () => {
          // Could open an about dialog here
        },
      },
    ],
  },
];

if (isDev) {
  template.push({
    label: 'Dev',
    submenu: [
      { role: 'reload' },
      { role: 'forceReload' },
      { role: 'toggleDevTools' },
    ],
  });
}

const menu = Menu.buildFromTemplate(template);
Menu.setApplicationMenu(menu);
