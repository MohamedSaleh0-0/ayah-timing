const { contextBridge, ipcRenderer, webUtils } = require("electron");

contextBridge.exposeInMainWorld("timingDesktop", {
  surah: number => ipcRenderer.invoke("timing:surah", number),
  runQrt: (file, decodedWave) => ipcRenderer.invoke("timing:qrt", webUtils.getPathForFile(file), file.size, decodedWave)
});
