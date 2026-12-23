import { app, BrowserWindow, ipcMain } from "electron";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const page = path.join(root, "index.html");
const qrt = path.join(process.resourcesPath, "qrt");
const runtimeDirectory = path.join(qrt, "runtime");
const installation = {
  available: true,
  decodeAudioBytes: true,
  projectRoot: qrt,
  runtimeDirectory,
  pythonPath: path.join(runtimeDirectory, "python.exe"),
  adapterPath: path.join(root, "qrt-adapter.py"),
  vendorDirectory: path.join(qrt, "vendor", "QuranReciteToText"),
  modelDirectory: path.join(qrt, "model")
};

let activeRun;
let window;
let closing = false;
let quranText;

function requireEditor(event) {
  if (event.sender !== window?.webContents || event.senderFrame?.url !== pathToFileURL(page).href) {
    throw new Error("Request must come from the timing editor.");
  }
}

ipcMain.handle("timing:surah", async (event, surah) => {
  requireEditor(event);
  if (!Number.isInteger(surah) || surah < 1 || surah > 114) throw new Error("Invalid Surah.");
  quranText ??= await readFile(path.join(root, "tanzil-uthmani-v1.1.txt"), "utf8");
  const verses = quranText.split(/\r?\n/u).filter(line => line.startsWith(surah + "|")).map(line => {
    const [, ayah, ...text] = line.split("|");
    return { ayahNumber: Number(ayah), text: text.join("|") };
  });
  return { verses };
});

ipcMain.handle("timing:qrt", async (event, source, expectedSize, decodedWave) => {
  requireEditor(event);
  if (activeRun || closing) throw new Error("QRT is already processing a recording.");
  if (typeof source !== "string" || !path.isAbsolute(source)) throw new Error("اختر ملفًا من جهازك.");
  const controller = new AbortController();
  activeRun = controller;
  let workDirectory;
  try {
    const details = await stat(source);
    if (!details.isFile() || details.size !== expectedSize) throw new Error("تغير ملف التسجيل. أرفقه من جديد.");
    const { runQrtMapping } = await import("./qrt-engine.mjs");
    workDirectory = await mkdtemp(path.join(app.getPath("temp"), "ayah-timing-qrt-"));
    let audioPath = source;
    if (decodedWave instanceof Uint8Array) {
      audioPath = path.join(workDirectory, "recitation.wav");
      await writeFile(audioPath, decodedWave);
    }
    const result = await runQrtMapping({ installation, audioPath, workDirectory, signal: controller.signal });
    return {
      model: result.model,
      matches: result.mapping.matches.map(({ verseKey, startMs, endMs }) => ({ verseKey, startMs, endMs }))
    };
  } finally {
    try {
      if (workDirectory) await rm(workDirectory, { recursive: true, force: true });
    } finally {
      activeRun = undefined;
      if (closing) app.quit();
    }
  }
});

app.setName("Ayah Timing");
app.commandLine.appendSwitch("disable-background-networking");
app.setPath("userData", path.join(app.getPath("appData"), "AyahTiming"));
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => {
    if (window?.isMinimized()) window.restore();
    window?.focus();
  });
  app.whenReady().then(() => {
    window = new BrowserWindow({
      title: "Ayah Timing",
      width: 1260,
      height: 900,
      autoHideMenuBar: true,
      backgroundColor: "#111411",
      webPreferences: { preload: path.join(root, "portable-preload.cjs"), sandbox: true, contextIsolation: true }
    });
    window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    window.webContents.session.webRequest.onBeforeRequest({ urls: ["http://*/*", "https://*/*", "ws://*/*", "wss://*/*"] },
      (_details, callback) => callback({ cancel: true }));
    window.webContents.on("will-navigate", event => event.preventDefault());
    return window.loadFile(page);
  }).catch(error => {
    console.error("Could not open Ayah Timing:", error);
    app.exit(1);
  });
  app.on("window-all-closed", () => {
    closing = true;
    if (activeRun) activeRun.abort();
    else app.quit();
  });
}
