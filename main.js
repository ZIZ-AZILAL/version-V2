const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');

// Start the Express / SQLite Backend Server with a persistent path
const startServer = require('./server.js');

// Ensure the data directory exists
const userDataPath = app.getPath('userData');
const dbPath = path.join(userDataPath, 'gestion_ziz.db');

// Start backend
startServer(dbPath);

function createWindow() {
    const win = new BrowserWindow({
        width: 1200,
        height: 800,
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
        },
        title: "Station ZIZ - Management Dashboard",
        icon: path.join(__dirname, 'icon.ico')
    });

    win.loadURL('http://localhost:3000/index.html');

    win.webContents.setWindowOpenHandler(({ url }) => {
        if (url.startsWith('https://wa.me')) {
            require('electron').shell.openExternal(url);
            return { action: 'deny' };
        }
        return { action: 'allow' };
    });
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.quit();
    }
});

app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
        createWindow();
    }
});
