import { cp, mkdir, readdir, readFile, rm, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const appDirectory = path.dirname(fileURLToPath(import.meta.url));
const projectDirectory = path.resolve(appDirectory, "../..");
const benchmarkDirectory = path.join(projectDirectory, "recitations-benchmarks", "ayah-mapper-model-trials-2026-11-23");
const venvDirectory = path.join(benchmarkDirectory, "venv");
const venvPackages = path.join(venvDirectory, "Lib", "site-packages");
const modelSource = path.join(benchmarkDirectory, "models", "quranrecitetotext");
const vendorSource = path.join(projectDirectory, ".scratch", "mushaf-al-imam", "timing-engineering-course", "vendor", "QuranReciteToText");
const buildDirectory = path.resolve(appDirectory, "build");
const qrtDirectory = path.resolve(buildDirectory, "qrt");
if (!qrtDirectory.startsWith(`${buildDirectory}${path.sep}`)) throw new Error("QuranReciteToText staging path escaped the build directory.");

async function exists(target) {
  try { await stat(target); return true; }
  catch { return false; }
}

const venvConfig = await readFile(path.join(venvDirectory, "pyvenv.cfg"), "utf8");
const pythonHome = process.env.MUSHAF_QRT_PYTHON_HOME || venvConfig.match(/^home\s*=\s*(.+)$/mi)?.[1]?.trim();
if (!pythonHome || !await exists(path.join(pythonHome, "python.exe"))) {
  throw new Error("Could not find the installed Python 3.11 runtime used by the local QuranReciteToText environment.");
}
for (const requiredPath of [venvPackages, modelSource, vendorSource, path.join(vendorSource, "config.py"), path.join(vendorSource, "src", "__init__.py")]) {
  if (!await exists(requiredPath)) throw new Error(`Required local QuranReciteToText input is missing: ${requiredPath}`);
}

await rm(qrtDirectory, { recursive: true, force: true });
const runtimeDirectory = path.join(qrtDirectory, "runtime");
const sitePackagesTarget = path.join(runtimeDirectory, "Lib", "site-packages");
const vendorTarget = path.join(qrtDirectory, "vendor", "QuranReciteToText");
const modelTarget = path.join(qrtDirectory, "model");
await mkdir(sitePackagesTarget, { recursive: true });
await mkdir(path.dirname(vendorTarget), { recursive: true });
await mkdir(modelTarget, { recursive: true });

await cp(pythonHome, runtimeDirectory, {
  recursive: true,
  filter(sourcePath) {
    const relative = path.relative(pythonHome, sourcePath).replaceAll(path.sep, "/");
    if (!relative) return true;
    return !/^(?:Lib\/site-packages|Doc|Tools|include|libs|share|tcl|Scripts)(?:\/|$)/i.test(relative)
      && !/(?:^|\/)__pycache__(?:\/|$)/i.test(relative)
      && !/\.py[co]$/i.test(relative);
  }
});

async function copyPackage(sourceDirectory, targetDirectory, packageName) {
  const entries = await readdir(sourceDirectory, { withFileTypes: true });
  const selected = entries.filter((entry) => entry.name === packageName
    || entry.name === `${packageName}.py`
    || entry.name === `${packageName}.libs`
    || (entry.name.startsWith(packageName) && /\.(?:pyd|dll)$/i.test(entry.name))
    || (entry.name.startsWith(`${packageName}-`) && (entry.name.endsWith(".dist-info") || entry.name.endsWith(".egg-info"))));
  for (const entry of selected) {
    const source = path.join(sourceDirectory, entry.name);
    const target = path.join(targetDirectory, entry.name);
    await cp(source, target, { recursive: true, force: true, filter: (filePath) => !/(?:^|\/)__pycache__(?:\/|$)/i.test(filePath) && !/\.py[co]$/i.test(filePath) });
  }
  return selected.length > 0;
}

const pythonSitePackages = path.join(pythonHome, "Lib", "site-packages");
const userSitePackages = path.join(process.env.APPDATA || path.join(process.env.USERPROFILE || "", "AppData", "Roaming"), "Python", "Python311", "site-packages");
const runtimePackages = [
  [[venvPackages], "onnxruntime"],
  [[venvPackages], "flatbuffers"],
  [[venvPackages], "miniaudio"],
  [[venvPackages], "_miniaudio"],
  [[venvPackages], "rapidfuzz"],
  [[pythonSitePackages], "numpy"],
  [[pythonSitePackages], "scipy"],
  [[pythonSitePackages], "numba"],
  [[pythonSitePackages], "llvmlite"],
  [[pythonSitePackages], "cffi"],
  [[pythonSitePackages], "_cffi_backend"],
  [[pythonSitePackages], "pycparser"],
  [[pythonSitePackages, userSitePackages], "packaging"],
  [[pythonSitePackages, venvPackages], "typing_extensions"]
];
for (const [sources, packageName] of runtimePackages) {
  let copied = false;
  for (const source of sources) {
    if (await exists(source) && await copyPackage(source, sitePackagesTarget, packageName)) copied = true;
  }
  if (!copied) {
    throw new Error(`The local Python environment is missing the required ${packageName} package.`);
  }
}

await cp(path.join(vendorSource, "src"), path.join(vendorTarget, "src"), {
  recursive: true,
  filter: (sourcePath) => !/(?:^|\/)__pycache__(?:\/|$)/i.test(sourcePath) && !/\.py[co]$/i.test(sourcePath)
});
await cp(path.join(vendorSource, "data"), path.join(vendorTarget, "data"), {
  recursive: true,
  filter: (sourcePath) => !/(?:^|\/)__pycache__(?:\/|$)/i.test(sourcePath) && !/\.py[co]$/i.test(sourcePath)
});
await cp(path.join(vendorSource, "config.py"), path.join(vendorTarget, "config.py"));

for (const name of ["zipformer_p_arabic_v3.int8.onnx", "silero_vad_half.onnx", "tokens.txt"]) {
  await cp(path.join(modelSource, name), path.join(modelTarget, name));
}

const pythonSize = (await (async function sizeTree(directory) {
  let size = 0;
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const item = path.join(directory, entry.name);
    if (entry.isDirectory()) size += await sizeTree(item);
    else size += (await stat(item)).size;
  }
  return size;
})(qrtDirectory));
process.stdout.write(`Prepared self-contained QuranReciteToText runtime: ${(pythonSize / 1024 / 1024).toFixed(1)} MiB\n`);
