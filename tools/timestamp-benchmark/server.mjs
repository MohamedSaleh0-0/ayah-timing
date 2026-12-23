import { createReadStream } from "node:fs";
import { readFile, readdir, realpath, stat } from "node:fs/promises";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const AUDIO_ROOT = path.resolve(process.env.TIMESTAMP_AUDIO_DIR || path.join(ROOT, "..", "..", "recitations"));
const QURAN_TEXT_PATH = path.resolve(ROOT, "..", "..", "prototype", "mushaf-reader-prototype", "data", "tanzil-uthmani-v1.1.txt");
const HOST = "127.0.0.1";
const PORT = Number(process.env.TIMESTAMP_BENCHMARK_PORT) || 4181;
const AUDIO_MIME = new Map([
  [".aac", "audio/aac"], [".flac", "audio/flac"], [".m4a", "audio/mp4"], [".mp3", "audio/mpeg"],
  [".mp4", "audio/mp4"], [".ogg", "audio/ogg"], [".opus", "audio/ogg"], [".wav", "audio/wav"],
  [".webm", "audio/webm"]
]);
const STATIC_MIME = new Map([
  [".css", "text/css; charset=utf-8"], [".html", "text/html; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"], [".mjs", "text/javascript; charset=utf-8"],
  [".json", "application/json; charset=utf-8"]
]);
let versesBySurahPromise;

function isWithin(parent, candidate) {
  const relative = path.relative(parent, candidate);
  return relative === "" || (!relative.startsWith(`..${path.sep}`) && relative !== ".." && !path.isAbsolute(relative));
}

function setHeaders(response) {
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("Referrer-Policy", "no-referrer");
  response.setHeader("Cross-Origin-Resource-Policy", "same-origin");
  response.setHeader("Content-Security-Policy", "default-src 'self' blob:; media-src 'self' blob:; style-src 'self'; script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
  response.setHeader("Cache-Control", "no-store");
}

function sendText(response, status, message) {
  response.writeHead(status, { "Content-Type": "text/plain; charset=utf-8" });
  response.end(message);
}

async function listAudioFiles() {
  const files = [];
  async function visit(directory) {
    let entries;
    try {
      entries = await readdir(directory, { withFileTypes: true });
    } catch (error) {
      if (error.code === "ENOENT") return;
      throw error;
    }
    for (const entry of entries) {
      const fullPath = path.resolve(directory, entry.name);
      if (entry.isDirectory()) {
        await visit(fullPath);
      } else if (entry.isFile() && AUDIO_MIME.has(path.extname(entry.name).toLowerCase())) {
        const fileStat = await stat(fullPath);
        const relativePath = path.relative(AUDIO_ROOT, fullPath).split(path.sep).join("/");
        files.push({
          relativePath,
          fileName: entry.name,
          folder: path.dirname(relativePath) === "." ? "" : path.dirname(relativePath),
          size: fileStat.size
        });
      }
    }
  }
  await visit(AUDIO_ROOT);
  return files.sort((left, right) => left.relativePath.localeCompare(right.relativePath, "en"));
}

async function getVersesBySurah() {
  if (!versesBySurahPromise) {
    versesBySurahPromise = readFile(QURAN_TEXT_PATH, "utf8").then((text) => {
      const bySurah = new Map();
      for (const line of text.split(/\r?\n/u)) {
        const [surahValue, ayahValue, ...verseParts] = line.split("|");
        const surahNumber = Number(surahValue);
        const ayahNumber = Number(ayahValue);
        if (!Number.isInteger(surahNumber) || !Number.isInteger(ayahNumber) || !verseParts.length) continue;
        if (!bySurah.has(surahNumber)) bySurah.set(surahNumber, []);
        bySurah.get(surahNumber).push({ ayahNumber, text: verseParts.join("|") });
      }
      return bySurah;
    }).catch((error) => {
      versesBySurahPromise = undefined;
      throw error;
    });
  }
  return versesBySurahPromise;
}

function sendRangeError(response, fileSize) {
  response.writeHead(416, {
    "Accept-Ranges": "bytes",
    "Content-Range": `bytes */${fileSize}`
  });
  response.end();
}

async function streamAudio(request, response, url) {
  const relativePath = url.searchParams.get("path");
  if (!relativePath) return sendText(response, 400, "Select an audio file from the recitations list.");
  const target = path.resolve(AUDIO_ROOT, relativePath);
  if (!isWithin(AUDIO_ROOT, target)) return sendText(response, 404, "Audio file not found.");

  let fileStat;
  let safeTarget;
  try {
    const [audioRoot, resolvedTarget] = await Promise.all([realpath(AUDIO_ROOT), realpath(target)]);
    if (!isWithin(audioRoot, resolvedTarget)) return sendText(response, 404, "Audio file not found.");
    safeTarget = resolvedTarget;
    fileStat = await stat(safeTarget);
  } catch (_) {
    return sendText(response, 404, "Audio file not found.");
  }
  if (!fileStat.isFile()) return sendText(response, 404, "Audio file not found.");
  const mime = AUDIO_MIME.get(path.extname(safeTarget).toLowerCase());
  if (!mime) return sendText(response, 415, "Unsupported audio file.");

  let start = 0;
  let end = fileStat.size - 1;
  let status = 200;
  const range = request.headers.range;
  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (!match || (!match[1] && !match[2])) return sendRangeError(response, fileStat.size);
    if (!match[1]) {
      const suffixLength = Number(match[2]);
      start = Math.max(0, fileStat.size - suffixLength);
    } else {
      start = Number(match[1]);
      if (match[2]) end = Math.min(end, Number(match[2]));
    }
    if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || start >= fileStat.size || end < start) {
      return sendRangeError(response, fileStat.size);
    }
    status = 206;
  }

  const headers = {
    "Accept-Ranges": "bytes",
    "Content-Type": mime,
    "Content-Length": end - start + 1
  };
  if (status === 206) headers["Content-Range"] = `bytes ${start}-${end}/${fileStat.size}`;
  response.writeHead(status, headers);
  if (request.method === "HEAD") return response.end();
  const stream = createReadStream(safeTarget, { start, end });
  stream.on("error", () => response.destroy());
  stream.pipe(response);
}

async function serveStatic(request, response, url) {
  let decodedPath;
  try {
    decodedPath = decodeURIComponent(url.pathname);
  } catch (_) {
    return sendText(response, 400, "Invalid path.");
  }
  const relativePath = decodedPath === "/" ? "index.html" : decodedPath.replace(/^\/+/, "");
  let target = path.resolve(ROOT, relativePath);
  if (!isWithin(ROOT, target)) return sendText(response, 404, "Not found.");
  try {
    let fileStat = await stat(target);
    if (fileStat.isDirectory()) {
      target = path.join(target, "index.html");
      fileStat = await stat(target);
    }
    if (!fileStat.isFile()) return sendText(response, 404, "Not found.");
    const contentType = STATIC_MIME.get(path.extname(target).toLowerCase()) || "application/octet-stream";
    response.writeHead(200, { "Content-Type": contentType, "Content-Length": fileStat.size });
    if (request.method === "HEAD") return response.end();
    createReadStream(target).on("error", () => response.destroy()).pipe(response);
  } catch (_) {
    sendText(response, 404, "Not found.");
  }
}

const server = createServer(async (request, response) => {
  setHeaders(response);
  if (request.method !== "GET" && request.method !== "HEAD") return sendText(response, 405, "Method not allowed.");
  let url;
  try {
    url = new URL(request.url, `http://${request.headers.host || HOST}`);
  } catch (_) {
    return sendText(response, 400, "Invalid request URL.");
  }
  if (url.pathname === "/api/audio-files") {
    try {
      const files = await listAudioFiles();
      response.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      return response.end(JSON.stringify({ directory: AUDIO_ROOT, files }));
    } catch (error) {
      return sendText(response, 500, `Could not read the recitations folder: ${error.message}`);
    }
  }
  if (url.pathname === "/api/surah-verses") {
    const surahNumber = Number(url.searchParams.get("surah"));
    if (!Number.isInteger(surahNumber) || surahNumber < 1 || surahNumber > 114) {
      return sendText(response, 400, "Provide a Surah number from 1 to 114.");
    }
    try {
      const bySurah = await getVersesBySurah();
      const verses = bySurah.get(surahNumber);
      if (!verses) return sendText(response, 404, "Surah text not found.");
      response.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
      return response.end(JSON.stringify({ surahNumber, verses }));
    } catch (error) {
      return sendText(response, 500, `Could not read the bundled Quran text: ${error.message}`);
    }
  }
  if (url.pathname === "/api/audio") return streamAudio(request, response, url);
  return serveStatic(request, response, url);
});

server.listen(PORT, HOST, () => {
  process.stdout.write(`Timestamp benchmark available at http://${HOST}:${PORT}\nAudio folder: ${AUDIO_ROOT}\n`);
});
