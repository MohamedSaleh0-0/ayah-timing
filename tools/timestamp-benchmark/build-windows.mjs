import { spawnSync } from "node:child_process";
import { copyFile, cp, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const project = path.resolve(root, "../..");
const desktop = path.join(project, "desktop", "mushaf-desktop");
const output = path.resolve(process.argv[2] || path.join(project, ".scratch", "ayah-timing-release"));
const license = path.resolve(process.argv[3] || path.join(output, "Quran-Lab-NPL-1.3.txt"));
await mkdir(output, { recursive: true });
const stage = await mkdtemp(path.join(output, "stage-"));
const folder = "Ayah Timing";
const bundle = path.join(stage, folder);
const resources = path.join(bundle, "resources");
const appDirectory = path.join(resources, "app");
const qrt = path.join(resources, "qrt");

try {
  const runtime = path.join(desktop, "build", "qrt");
  const electron = path.join(desktop, "node_modules", "electron", "dist");
  await cp(electron, bundle, { recursive: true, filter: file => path.basename(file) !== "default_app.asar" && path.basename(file) !== "electron.exe" });
  await copyFile(path.join(electron, "electron.exe"), path.join(bundle, "Ayah Timing.exe"));
  await mkdir(appDirectory, { recursive: true });
  await mkdir(path.join(qrt, "model"), { recursive: true });
  const sources = new Map([
    ...["index.html", "app.js", "styles.css", "portable-main.mjs", "portable-preload.cjs"].map(name => [path.join(root, name), name]),
    ...["qrt-engine.mjs", "qrt-adapter.py"].map(name => [path.join(desktop, name), name]),
    ...["tanzil-uthmani-v1.1.txt", "TANZIL-LICENSE.txt"].map(name => [path.join(project, "prototype", "mushaf-reader-prototype", "data", name), name])
  ]);
  await Promise.all([
    ...[...sources].map(([source, name]) => copyFile(source, path.join(appDirectory, name))),
    ...["runtime", "vendor"].map(name => cp(path.join(runtime, name), path.join(qrt, name), {
      recursive: true, filter: file => !/(?:^|[\\/])__pycache__(?:[\\/]|$)|\.py[co]$/i.test(file)
    })),
    ...["zipformer_p_arabic_v3.int8.onnx", "silero_vad_half.onnx", "tokens.txt"].map(name =>
      copyFile(path.join(runtime, "model", name), path.join(qrt, "model", name))),
    copyFile(license, path.join(qrt, "model", "LICENSE.txt")),
    copyFile(path.join(root, "SILERO-LICENSE.txt"), path.join(qrt, "model", "SILERO-LICENSE.txt")),
    copyFile(path.join(project, ".scratch", "mushaf-al-imam", "timing-engineering-course", "vendor", "QuranReciteToText", "README.md"),
      path.join(qrt, "QuranReciteToText-README.md")),
    copyFile(path.join(root, "SHARE-README.txt"), path.join(bundle, "READ ME.txt")),
    copyFile(path.join(root, "Open Ayah Timing.bat"), path.join(bundle, "Open Ayah Timing.bat")),
    writeFile(path.join(appDirectory, "package.json"), JSON.stringify({ name: "ayah-timing", version: "1.0.0", main: "portable-main.mjs" }))
  ]);

  const archive = path.join(stage, "Ayah-Timing-Windows-x64.zip");
  for (const args of [["-a", "-cf", archive, "-C", stage, folder], ["-tf", archive]]) {
    const result = spawnSync("tar.exe", args, { windowsHide: true, stdio: ["ignore", "ignore", "inherit"] });
    if (result.status !== 0) throw result.error || new Error("Windows tar could not write or read the ZIP.");
  }
  const destination = path.join(output, path.basename(archive));
  await copyFile(archive, destination);
  console.log(destination);
} finally {
  // The absolute stage is created directly beneath the explicitly selected output.
  if (path.dirname(stage) === output && path.basename(stage).startsWith("stage-")) {
    await rm(stage, { recursive: true, force: true });
  }
}
