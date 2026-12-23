import { spawn } from "node:child_process";
import { access, cp, mkdir, readFile, rm } from "node:fs/promises";
import path from "node:path";
import { StringDecoder } from "node:string_decoder";
import { fileURLToPath } from "node:url";

const benchmarkDirectory = path.join("recitations-benchmarks", "ayah-mapper-model-trials-2026-11-23");
const appDirectory = path.dirname(fileURLToPath(import.meta.url));
const expectedModelRevision = "b52d5d9146e88dadf913342a99ec8d1187329ef5";
const expectedWeightHash = "6a5ddafa9c5e5c01260d30264031b341785bdc152e9ef1d569b41c8c278508eb";
const expectedVadHash = "1e0b195ad4806595ef4466f419d16fca7e4afcfc6669b8c0b5f76ea87547c769";

export function resolveUnpackedAppDirectory(directory) {
  if (path.basename(directory).toLowerCase() !== "app.asar") return directory;
  return path.join(path.dirname(directory), "app.asar.unpacked");
}

export function resolveQrtSearchDirectories({
  projectRoot = process.env.MUSHAF_QRT_PROJECT_ROOT,
  portableExecutableDirectory = process.env.PORTABLE_EXECUTABLE_DIR,
  workingDirectory = process.cwd(),
  searchRoots = []
} = {}) {
  return ancestorDirectories([
    projectRoot,
    portableExecutableDirectory,
    workingDirectory,
    ...searchRoots
  ]);
}

async function fileExists(filePath) {
  try {
    await access(filePath);
    return true;
  } catch {
    return false;
  }
}

function ancestorDirectories(roots) {
  const directories = [];
  const seen = new Set();
  for (const root of roots.filter(Boolean)) {
    let directory = path.resolve(root);
    while (!seen.has(directory)) {
      seen.add(directory);
      directories.push(directory);
      const parent = path.dirname(directory);
      if (parent === directory) break;
      directory = parent;
    }
  }
  return directories;
}

export async function findQrtInstallation(searchRoots = []) {
  const roots = resolveQrtSearchDirectories({ searchRoots });
  const packagedRoot = process.resourcesPath ? path.join(process.resourcesPath, "qrt") : "";
  const packagedCandidate = packagedRoot ? {
    projectRoot: packagedRoot,
    benchmarkRoot: packagedRoot,
    runtimeDirectory: path.join(packagedRoot, "runtime"),
    adapterPath: path.join(resolveUnpackedAppDirectory(appDirectory), "qrt-adapter.py"),
    pythonPath: path.join(packagedRoot, "runtime", "python.exe"),
    modelDirectory: path.join(packagedRoot, "model"),
    vendorDirectory: path.join(packagedRoot, "vendor", "QuranReciteToText")
  } : null;
  const candidates = [...(packagedCandidate ? [packagedCandidate] : []), ...roots.map((projectRoot) => {
    const benchmarkRoot = path.join(projectRoot, benchmarkDirectory);
    const unpackedAppDirectory = resolveUnpackedAppDirectory(appDirectory);
    return {
      projectRoot,
      benchmarkRoot,
      adapterPath: process.env.MUSHAF_QRT_ADAPTER || path.join(unpackedAppDirectory, "qrt-adapter.py"),
      pythonPath: process.env.MUSHAF_QRT_PYTHON || path.join(benchmarkRoot, "venv", "Scripts", "python.exe"),
      modelDirectory: path.join(benchmarkRoot, "models", "quranrecitetotext"),
      vendorDirectory: path.join(projectRoot, ".scratch", "mushaf-al-imam", "timing-engineering-course", "vendor", "QuranReciteToText")
    };
  })];

  for (const candidate of candidates) {
    const requiredFiles = [
      candidate.adapterPath,
      candidate.pythonPath,
      path.join(candidate.vendorDirectory, "src", "__init__.py"),
      path.join(candidate.modelDirectory, "zipformer_p_arabic_v3.int8.onnx"),
      path.join(candidate.modelDirectory, "silero_vad_half.onnx"),
      path.join(candidate.modelDirectory, "tokens.txt")
    ];
    if (await Promise.all(requiredFiles.map(fileExists)).then((results) => results.every(Boolean))) {
      return { available: true, ...candidate };
    }
  }

  return {
    available: false,
    reason: "لم أجد QuranReciteToText مع Python 3.11 وملفات النموذج المحلية. أعد إعداد اعتماديات المحرك أو شغّل التطبيق من مجلد المشروع."
  };
}

function createAbortError() {
  const error = new Error("توقفت معالجة هذا التسجيل مؤقتًا.");
  error.name = "AbortError";
  return error;
}

function terminateProcessTree(child) {
  if (process.platform !== "win32" || !child.pid) {
    child.kill();
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    const killer = spawn("taskkill.exe", ["/pid", String(child.pid), "/t", "/f"], {
      windowsHide: true,
      stdio: "ignore"
    });
    killer.once("error", () => {
      child.kill();
      resolve();
    });
    killer.once("close", () => {
      child.kill();
      resolve();
    });
  });
}

async function stageEvidenceArtifacts(sourceDirectory, dataDirectory, recordingId, queueItemId) {
  const parent = path.join(dataDirectory, "mapping-evidence");
  const target = path.join(parent, recordingId);
  const stage = path.join(parent, `.${recordingId}.${queueItemId}.staging`);
  const backup = path.join(parent, `.${recordingId}.${queueItemId}.previous`);
  await mkdir(parent, { recursive: true });
  await rm(stage, { recursive: true, force: true });
  await rm(backup, { recursive: true, force: true });
  await cp(sourceDirectory, stage, { recursive: true });

  const hadPrevious = await fileExists(target);
  if (hadPrevious) await cp(target, backup, { recursive: true });
  try {
    await rm(target, { recursive: true, force: true });
    await cp(stage, target, { recursive: true });
  } catch (error) {
    if (hadPrevious) await cp(backup, target, { recursive: true }).catch(() => {});
    throw error;
  }

  return {
    relativePath: path.relative(dataDirectory, target),
    async commit() {
      await rm(backup, { recursive: true, force: true });
      await rm(stage, { recursive: true, force: true });
    },
    async rollback() {
      await rm(target, { recursive: true, force: true });
      if (hadPrevious) await cp(backup, target, { recursive: true });
      await rm(backup, { recursive: true, force: true });
      await rm(stage, { recursive: true, force: true });
    }
  };
}

function validateMappingResult(result) {
  if (!result || !Array.isArray(result.mapping?.matches)) throw new Error("لم يُرجع QuranReciteToText نتيجة ربط مفهومة.");
  if (result.model?.revision !== expectedModelRevision) throw new Error("إصدار نموذج QuranReciteToText لا يطابق النسخة المثبتة.");
  if (result.model?.weightSha256 !== expectedWeightHash || result.model?.vadSha256 !== expectedVadHash) {
    throw new Error("ملفات أوزان QuranReciteToText لا تطابق النسخة المثبتة.");
  }
  const durationMs = Number(result.source?.durationMs);
  if (!Number.isFinite(durationMs) || durationMs <= 0) throw new Error("نتيجة المحرك لا تحتوي مدة تسجيل صالحة.");

  for (const [index, match] of result.mapping.matches.entries()) {
    const verse = String(match.verseKey || "").match(/^(\d{1,3}):(\d{1,3})$/);
    const startMs = Number(match.startMs);
    const endMs = Number(match.endMs);
    if (!verse || Number(verse[1]) < 1 || Number(verse[1]) > 114 || Number(verse[2]) < 1 || !Number.isFinite(startMs) || !Number.isFinite(endMs) || startMs < 0 || endMs <= startMs || endMs > durationMs) {
      throw new Error(`نتيجة الآية رقم ${index + 1} تحتوي موضعًا أو توقيتًا غير صالح.`);
    }
  }
  return result;
}

function handleProgressLine(line, onProgress) {
  if (line.startsWith("initializedSeconds=")) {
    onProgress(0.08);
    return;
  }
  try {
    const event = JSON.parse(line);
    if (event.event === "start") onProgress(0.12);
    else if (event.event === "done") onProgress(0.94);
  } catch {
    // The reference runner also writes human-readable diagnostics to stdout.
  }
}

export async function runQrtMapping({ installation, audioPath, workDirectory, signal, onProgress = () => {} }) {
  if (!installation?.available) throw new Error(installation?.reason || "محرك QuranReciteToText غير متاح.");
  if (signal?.aborted) throw createAbortError();
  await mkdir(workDirectory, { recursive: true });
  const environment = {
    ...process.env,
    AYAH_MAPPER_RUNS_ROOT: workDirectory,
    PYTHONUTF8: "1",
    PYTHONIOENCODING: "utf-8",
    PIP_NO_INDEX: "1",
    PIP_DISABLE_PIP_VERSION_CHECK: "1",
    HF_HUB_OFFLINE: "1",
    HF_DATASETS_OFFLINE: "1",
    TRANSFORMERS_OFFLINE: "1"
  };
  if (installation.runtimeDirectory) {
    const runtimeDirectory = installation.runtimeDirectory;
    const sitePackages = path.join(runtimeDirectory, "Lib", "site-packages");
    environment.PYTHONHOME = runtimeDirectory;
    delete environment.PYTHONPATH;
    environment.PATH = [
      runtimeDirectory,
      path.join(runtimeDirectory, "DLLs"),
      path.join(installation.projectRoot, "bin"),
      path.join(installation.vendorDirectory, "data", "bin"),
      path.join(sitePackages, "onnxruntime", "capi"),
      path.join(sitePackages, "numpy.libs"),
      path.join(sitePackages, "scipy.libs"),
      process.env.PATH || ""
    ].join(path.delimiter);
  }

  const child = spawn(installation.pythonPath, [
    installation.adapterPath,
    "--audio", audioPath,
    "--vendor-dir", installation.vendorDirectory,
    "--model-dir", installation.modelDirectory,
    "--output-dir", workDirectory,
    ...(installation.decodeAudioBytes ? ["--decode-audio-bytes"] : [])
  ], {
    cwd: installation.projectRoot,
    env: environment,
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"]
  });
  const decoder = new StringDecoder("utf8");
  let stdoutTail = "";
  let stderrTail = "";
  let settled = false;
  let abortPromise = null;

  const processResult = new Promise((resolve, reject) => {
    const onAbort = () => { abortPromise = terminateProcessTree(child); };
    signal?.addEventListener("abort", onAbort, { once: true });
    child.once("error", (error) => {
      settled = true;
      signal?.removeEventListener("abort", onAbort);
      reject(error);
    });
    child.stdout.on("data", (chunk) => {
      stdoutTail += decoder.write(chunk);
      const lines = stdoutTail.split(/\r?\n/);
      stdoutTail = lines.pop() || "";
      for (const line of lines) if (line) handleProgressLine(line, onProgress);
    });
    child.stderr.on("data", (chunk) => {
      stderrTail = `${stderrTail}${chunk.toString("utf8")}`.slice(-12000);
    });
    child.once("close", async (code) => {
      await abortPromise;
      if (settled) return;
      settled = true;
      signal?.removeEventListener("abort", onAbort);
      if (signal?.aborted) {
        reject(createAbortError());
        return;
      }
      if (code !== 0) {
        const details = stderrTail.trim() || stdoutTail.trim();
        reject(new Error(details ? `تعذّرت معالجة التسجيل: ${details.slice(-1800)}` : `انتهى محرك QuranReciteToText برمز ${code}.`));
        return;
      }
      resolve();
    });
  });

  await processResult;
  const resultPath = path.join(workDirectory, "mapping.json");
  let result;
  try {
    result = JSON.parse(await readFile(resultPath, "utf8"));
  } catch (error) {
    throw new Error(`انتهى المحرك من دون حفظ نتيجة الآيات: ${error.message}`);
  }
  return validateMappingResult(result);
}

export class QrtQueueProcessor {
  constructor({ library, dataDirectory, searchRoots = [] }) {
    this.library = library;
    this.dataDirectory = path.resolve(dataDirectory);
    this.installation = findQrtInstallation(searchRoots);
    this.active = new Map();
    this.runPromise = null;
    this.wakeRequested = false;
    this.closed = false;
  }

  async status() {
    const installation = await this.installation;
    return installation.available
      ? { available: true, engine: "QuranReciteToText", model: "Quran-Lab/zipformer_p-arabic-v3", revision: expectedModelRevision }
      : { available: false, engine: "QuranReciteToText", message: installation.reason };
  }

  wake() {
    if (this.closed) return;
    this.wakeRequested = true;
    if (this.runPromise) return;
    this.runPromise = (async () => {
      while (this.wakeRequested && !this.closed) {
        this.wakeRequested = false;
        await this.drainQueue();
      }
    })().catch(() => {}).finally(() => {
      this.runPromise = null;
      if (this.wakeRequested && !this.closed) this.wake();
    });
  }

  async drainQueue() {
    const installation = await this.installation;
    if (!installation.available || this.closed) return;

    while (!this.closed) {
      const item = this.library.claimNext();
      if (!item) return;
      const controller = new AbortController();
      let finishActive;
      const activeJob = {
        controller,
        finished: new Promise((resolve) => { finishActive = resolve; })
      };
      this.active.set(item.id, activeJob);
      const workDirectory = path.join(this.dataDirectory, "engine-jobs", item.id);
      try {
        this.library.updateProgress(item.id, 0.02);
        const recording = this.library.queryRecordings({ id: item.recordingId })[0];
        if (!recording) throw new Error("لم أجد التسجيل المرتبط بمهمة الفهرسة.");
        const result = await runQrtMapping({
          installation,
          audioPath: recording.mediaPath,
          workDirectory,
          signal: controller.signal,
          onProgress: (progress) => {
            if (this.closed || controller.signal.aborted) return;
            try { this.library.updateProgress(item.id, progress); } catch {}
          }
        });
        if (this.closed || controller.signal.aborted) continue;
        const evidence = await stageEvidenceArtifacts(
          path.join(workDirectory, "native"),
          this.dataDirectory,
          recording.id,
          item.id
        );
        result.mappingEvidencePath = evidence.relativePath;
        let mappingSaved = false;
        try {
          this.library.saveMappingResult(recording.id, result);
          mappingSaved = true;
          this.library.complete(item.id);
          await evidence.commit();
        } catch (error) {
          if (!mappingSaved) await evidence.rollback().catch(() => {});
          else await evidence.commit().catch(() => {});
          throw error;
        }
      } catch (error) {
        const latest = this.library.queueItems().find((queueItem) => queueItem.id === item.id);
        if (this.closed || controller.signal.aborted || latest?.state === "paused") continue;
        if (latest?.state === "running") this.library.fail(item.id, error.message || "تعذّرت فهرسة التسجيل.");
      } finally {
        this.active.delete(item.id);
        await rm(workDirectory, { recursive: true, force: true }).catch(() => {});
        finishActive();
      }
    }
  }

  pause(queueItemId) {
    const item = this.library.pause(queueItemId);
    this.active.get(queueItemId)?.controller.abort();
    return item;
  }

  async cancelRecording(recordingId) {
    const activeItem = this.library.queueItems().find((item) => item.recordingId === recordingId && item.state === "running");
    const activeJob = activeItem && this.active.get(activeItem.id);
    if (!activeJob) return;
    activeJob.controller.abort();
    await activeJob.finished;
  }

  resume(queueItemId) {
    const item = this.library.resume(queueItemId);
    this.wake();
    return item;
  }

  retry(queueItemId) {
    const item = this.library.retry(queueItemId);
    this.wake();
    return item;
  }

  async close() {
    this.closed = true;
    for (const job of this.active.values()) job.controller.abort();
    await this.runPromise;
  }
}
