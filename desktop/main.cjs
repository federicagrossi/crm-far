const { app, BrowserWindow, shell } = require("electron");
const path = require("node:path");
const { fileURLToPath } = require("node:url");

const INDEX_FILE = path.join(__dirname, "..", "app", "index.html");

function openExternal(url) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      shell.openExternal(parsed.toString());
    }
  } catch {
    // Ignora URL non validi o schemi non consentiti.
  }
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 960,
    minWidth: 1024,
    minHeight: 700,
    show: false,
    autoHideMenuBar: true,
    title: "CRM Fondazione Ampioraggio",
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false
    }
  });

  win.once("ready-to-show", () => win.show());

  win.webContents.setWindowOpenHandler(({ url }) => {
    openExternal(url);
    return { action: "deny" };
  });

  win.webContents.on("will-navigate", (event, url) => {
    let destination;
    try {
      destination = new URL(url);
    } catch {
      event.preventDefault();
      return;
    }

    const isAppDocument =
      destination.protocol === "file:" &&
      path.resolve(fileURLToPath(destination)) === path.resolve(INDEX_FILE);

    if (!isAppDocument) {
      event.preventDefault();
      openExternal(url);
    }
  });

  win.loadFile(INDEX_FILE);
}

app.whenReady().then(() => {
  createWindow();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
