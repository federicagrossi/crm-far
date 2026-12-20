const { app, BrowserWindow, shell, dialog } = require("electron");
const { autoUpdater } = require("electron-updater");
const path = require("node:path");
const { fileURLToPath } = require("node:url");

const INDEX_FILE = path.join(__dirname, "..", "app", "index.html");
let updateCheckStarted = false;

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

function configureUpdates() {
  if (!app.isPackaged || updateCheckStarted) return;
  updateCheckStarted = true;

  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on("update-available", async (info) => {
    const choice = await dialog.showMessageBox({
      type: "info",
      title: "Aggiornamento disponibile",
      message: `È disponibile la versione ${info.version} di CRM Fondazione Ampioraggio.`,
      detail: "Vuoi scaricare l'aggiornamento adesso? Il programma resterà utilizzabile durante il download.",
      buttons: ["Scarica aggiornamento", "Più tardi"],
      defaultId: 0,
      cancelId: 1
    });

    if (choice.response === 0) {
      try {
        await autoUpdater.downloadUpdate();
      } catch {
        dialog.showMessageBox({
          type: "error",
          title: "Download non riuscito",
          message: "Non è stato possibile scaricare l'aggiornamento. Puoi riprovare al prossimo avvio."
        });
      }
    }
  });

  autoUpdater.on("update-downloaded", async (info) => {
    const choice = await dialog.showMessageBox({
      type: "info",
      title: "Aggiornamento pronto",
      message: `La versione ${info.version} è stata scaricata.`,
      detail: "Per completare l'aggiornamento, il CRM deve essere riavviato.",
      buttons: ["Riavvia e aggiorna", "Più tardi"],
      defaultId: 0,
      cancelId: 1
    });

    if (choice.response === 0) autoUpdater.quitAndInstall();
  });

  autoUpdater.on("error", (error) => {
    // Gli errori di verifica non devono impedire l'apertura o l'uso del CRM.
    console.error("Verifica aggiornamenti non riuscita:", error.message);
  });

  const check = () => autoUpdater.checkForUpdates().catch((error) => {
    console.error("Controllo aggiornamenti non riuscito:", error.message);
  });

  setTimeout(check, 5000);
  setInterval(check, 6 * 60 * 60 * 1000);
}

app.whenReady().then(() => {
  createWindow();
  configureUpdates();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
