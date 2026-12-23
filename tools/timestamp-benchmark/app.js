(function () {
  "use strict";

  const STORAGE_KEY = "mushaf.ayah-boundary-benchmark.v1";
  const desktop = window.timingDesktop;
  const timeFields = document.getElementById("timeFields");
  const qrtButton = document.getElementById("runQrt");
  const qrtStatus = document.getElementById("qrtStatus");
  const waveform = document.getElementById("waveform");
  const showWaveform = document.getElementById("showWaveform");
  const SURAH_NAMES = [
    "الفاتحة", "البقرة", "آل عمران", "النساء", "المائدة", "الأنعام", "الأعراف", "الأنفال", "التوبة", "يونس",
    "هود", "يوسف", "الرعد", "إبراهيم", "الحجر", "النحل", "الإسراء", "الكهف", "مريم", "طه",
    "الأنبياء", "الحج", "المؤمنون", "النور", "الفرقان", "الشعراء", "النمل", "القصص", "العنكبوت", "الروم",
    "لقمان", "السجدة", "الأحزاب", "سبأ", "فاطر", "يس", "الصافات", "ص", "الزمر", "غافر",
    "فصلت", "الشورى", "الزخرف", "الدخان", "الجاثية", "الأحقاف", "محمد", "الفتح", "الحجرات", "ق",
    "الذاريات", "الطور", "النجم", "القمر", "الرحمن", "الواقعة", "الحديد", "المجادلة", "الحشر", "الممتحنة",
    "الصف", "الجمعة", "المنافقون", "التغابن", "الطلاق", "التحريم", "الملك", "القلم", "الحاقة", "المعارج",
    "نوح", "الجن", "المزمل", "المدثر", "القيامة", "الإنسان", "المرسلات", "النبأ", "النازعات", "عبس",
    "التكوير", "الانفطار", "المطففين", "الانشقاق", "البروج", "الطارق", "الأعلى", "الغاشية", "الفجر", "البلد",
    "الشمس", "الليل", "الضحى", "الشرح", "التين", "العلق", "القدر", "البينة", "الزلزلة", "العاديات",
    "القارعة", "التكاثر", "العصر", "الهمزة", "الفيل", "قريش", "الماعون", "الكوثر", "الكافرون", "النصر",
    "المسد", "الإخلاص", "الفلق", "الناس"
  ];
  const SURAH_VERSE_COUNTS = [
    7, 286, 200, 176, 120, 165, 206, 75, 129, 109, 123, 111, 43, 52, 99, 128, 111, 110, 98, 135,
    112, 78, 118, 64, 77, 227, 93, 88, 69, 60, 34, 30, 73, 54, 45, 83, 182, 88, 75, 85,
    54, 53, 89, 59, 37, 35, 38, 29, 18, 45, 60, 49, 62, 55, 78, 96, 29, 22, 24, 13,
    14, 11, 11, 18, 12, 12, 30, 52, 52, 44, 28, 28, 20, 56, 40, 31, 50, 40, 46, 42,
    29, 19, 36, 25, 22, 17, 19, 26, 30, 20, 15, 21, 11, 8, 8, 19, 5, 8, 8, 11,
    11, 8, 3, 9, 5, 4, 7, 3, 6, 3, 5, 4, 5, 6
  ];

  const el = {
    form: document.getElementById("newSessionForm"),
    sessionName: document.getElementById("sessionName"),
    newAudio: document.getElementById("newAudio"),
    recitationFile: document.getElementById("recitationFile"),
    recitationFolderState: document.getElementById("recitationFolderState"),
    surah: document.getElementById("surahNumber"),
    fromAyah: document.getElementById("fromAyah"),
    toAyah: document.getElementById("toAyah"),
    savedSessions: document.getElementById("savedSessions"),
    loadSession: document.getElementById("loadSession"),
    importJson: document.getElementById("importJson"),
    workspace: document.getElementById("workspace"),
    workspaceTitle: document.getElementById("workspaceTitle"),
    sourceLabel: document.getElementById("sourceLabel"),
    audioPanel: document.getElementById("audioPanel"),
    resumeAudio: document.getElementById("resumeAudio"),
    audioWarning: document.getElementById("audioWarning"),
    audio: document.getElementById("audio"),
    seek: document.getElementById("seek"),
    fineSeekControls: document.querySelector(".fine-seek-buttons"),
    currentTime: document.getElementById("currentTime"),
    duration: document.getElementById("duration"),
    previousAyah: document.getElementById("previousAyah"),
    playAyah: document.getElementById("playAyah"),
    nextAyah: document.getElementById("nextAyah"),
    progressText: document.getElementById("progressText"),
    selectedReference: document.getElementById("selectedReference"),
    editorTitle: document.getElementById("editorTitle"),
    editorPrevious: document.getElementById("editorPrevious"),
    editorNext: document.getElementById("editorNext"),
    startSeconds: document.getElementById("startSeconds"),
    endSeconds: document.getElementById("endSeconds"),
    markStart: document.getElementById("markStart"),
    markEnd: document.getElementById("markEnd"),
    boundaryStatus: document.getElementById("boundaryStatus"),
    addRepeat: document.getElementById("addRepeat"),
    removeOccurrence: document.getElementById("removeOccurrence"),
    ayahRows: document.getElementById("ayahRows"),
    surahTextTitle: document.getElementById("surahTextTitle"),
    surahTextStatus: document.getElementById("surahTextStatus"),
    surahVerses: document.getElementById("surahVerses"),
    saveState: document.getElementById("saveState"),
    exportJson: document.getElementById("exportJson")
  };

  let saved = readSavedState();
  let audioUrl = "";
  let attachedFile = null;
  let attachedSourcePath = "";
  let audioMatchesSession = false;
  let recitationFiles = [];
  let surahTextCache = new Map();
  let surahTextRequestId = 0;
  let rangeStopMs = null;
  let boundaryPreview = null;
  let playingVerse = null;
  let qrtRunning = false;
  let waveformPeaks = null;
  let playbackFrame = 0;

  function readSavedState() {
    try {
      const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
      return {
        sessions: Array.isArray(value.sessions) ? value.sessions : [],
        activeId: typeof value.activeId === "string" ? value.activeId : ""
      };
    } catch (_) {
      return { sessions: [], activeId: "" };
    }
  }

  function currentSession() {
    return saved.sessions.find(function (session) { return session.id === saved.activeId; }) || null;
  }

  function persist() {
    const session = currentSession();
    if (session) session.updatedAt = new Date().toISOString();
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
      el.saveState.textContent = "حُفظت المسودة على هذا الجهاز";
      el.saveState.classList.remove("error");
    } catch (_) {
      el.saveState.textContent = "تعذر الحفظ التلقائي؛ صدّر JSON للاحتفاظ بالعلامات";
      el.saveState.classList.add("error");
    }
    renderSavedSessions();
  }

  function formatClock(milliseconds) {
    const time = Math.max(0, Math.round(Number(milliseconds) || 0));
    const minutes = Math.floor(time / 60000);
    const seconds = Math.floor(time / 1000) % 60;
    const fraction = time % 1000;
    return String(minutes).padStart(2, "0") + ":" + String(seconds).padStart(2, "0") + "." + String(fraction).padStart(3, "0");
  }

  function hasTime(value) {
    return value !== null && value !== undefined && value !== "" && Number.isFinite(Number(value));
  }

  function isReviewed(item, session) {
    return hasTime(item.startMs) && hasTime(item.endMs) &&
      Number(item.startMs) >= 0 && Number(item.endMs) > Number(item.startMs) &&
      (!session.sourceDurationMs || Number(item.endMs) <= session.sourceDurationMs) &&
      !item.startPending && !item.endPending;
  }

  function parseClock(value) {
    const text = value.trim().replace(/[٠-٩۰-۹]/gu, digit => String(digit.charCodeAt(0) & 15)).replace(/٫/gu, ".");
    if (!text) return null;
    const match = /^(\d+):([0-5]?\d)(?:\.(\d{1,3}))?$/u.exec(text);
    if (!match) return NaN;
    const [, minutes, seconds, fraction = ""] = match;
    const time = Number(minutes) * 60000 + Number(seconds) * 1000 + Number(fraction.padEnd(3, "0"));
    return Number.isSafeInteger(time) ? time : NaN;
  }

  function makeId() {
    return window.crypto && typeof window.crypto.randomUUID === "function"
      ? window.crypto.randomUUID()
      : String(Date.now()) + "-" + Math.random().toString(16).slice(2);
  }

  function occurrenceLabel(session, index) {
    const occurrence = session.occurrences[index];
    const count = session.occurrences.slice(0, index + 1)
      .filter(function (item) { return item.verseKey === occurrence.verseKey; }).length;
    return { verseKey: occurrence.verseKey, count: count };
  }

  function selectedIndex(session) {
    const index = Number(session && session.selectedIndex);
    return Number.isInteger(index) ? Math.max(0, Math.min(index, (session.occurrences || []).length - 1)) : 0;
  }

  function renderSurahs() {
    el.surah.innerHTML = SURAH_NAMES.map(function (name, index) {
      const number = index + 1;
      return '<option value="' + number + '">' + number + " · " + name + "</option>";
    }).join("");
    el.surah.value = "90";
    updateAyahRangeLimit();
  }

  function updateAyahRangeLimit() {
    const count = SURAH_VERSE_COUNTS[Number(el.surah.value) - 1] || 1;
    el.fromAyah.max = String(count);
    el.toAyah.max = String(count);
    if (Number(el.fromAyah.value) > count) el.fromAyah.value = String(count);
    if (Number(el.toAyah.value) > count) el.toAyah.value = String(count);
  }

  function renderSavedSessions() {
    const activeId = currentSession() ? saved.activeId : "";
    const options = saved.sessions.map(function (session) {
      const title = session.name || session.sourceFileName || "مرجع بلا اسم";
      const complete = session.occurrences.filter(item => isReviewed(item, session)).length;
      return '<option value="' + escapeHtml(session.id) + '">' + escapeHtml(title) + " · " + complete + "/" + session.occurrences.length + "</option>";
    }).join("");
    el.savedSessions.innerHTML = options || '<option value="">لا توجد مسودات بعد</option>';
    el.savedSessions.value = activeId;
    el.loadSession.disabled = !saved.sessions.length;
  }

  function escapeHtml(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (character) {
      return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[character];
    });
  }

  async function loadRecitationFiles() {
    try {
      const response = await fetch("/api/audio-files");
      if (!response.ok) throw new Error("تعذرت قراءة مجلد recitations.");
      const result = await response.json();
      recitationFiles = Array.isArray(result.files) ? result.files : [];
      el.recitationFile.innerHTML = '<option value="">اختر تسجيلًا…</option>' + recitationFiles.map(function (file) {
        const label = file.folder ? file.folder + " / " + file.fileName : file.fileName;
        return '<option value="' + escapeHtml(file.relativePath) + '">' + escapeHtml(label) + " · " + Math.round(file.size / 1024) + " كيلوبايت</option>";
      }).join("");
      el.recitationFolderState.textContent = result.directory
        ? "المجلد: " + result.directory + " · " + recitationFiles.length + " ملف صوت"
        : "المجلد الافتراضي: recitations · " + recitationFiles.length + " ملف صوت";
      const session = currentSession();
      if (session && session.sourcePath) {
        const source = recitationFiles.find(function (file) { return file.relativePath === session.sourcePath; });
        if (source) attachServerAudio(source);
      }
    } catch (_) {
      el.recitationFile.innerHTML = '<option value="">قائمة المجلد غير متاحة</option>';
      el.recitationFolderState.textContent = "شغّل server.mjs لعرض ملفات recitations، أو اختر ملفًا من جهازك أدناه.";
    }
  }

  function clearAttachedAudio() {
    el.audio.pause();
    el.audio.removeAttribute("src");
    el.audio.load();
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    audioUrl = "";
    attachedFile = null;
    attachedSourcePath = "";
    audioMatchesSession = false;
    clearPlaybackRange();
    resetWaveform();
  }

  function attachServerAudio(file) {
    if (!file) return;
    const session = currentSession();
    if (session && session.sourcePath && session.sourcePath !== file.relativePath) return;
    clearPlaybackRange();
    resetWaveform();
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    audioUrl = "";
    attachedFile = null;
    attachedSourcePath = file.relativePath;
    const query = new URLSearchParams({ path: file.relativePath });
    el.audio.src = "/api/audio?" + query.toString();
    el.audio.load();
    audioMatchesSession = Boolean(session && session.sourcePath === file.relativePath);
    if (session && !session.sourcePath) {
      audioMatchesSession = file.fileName === session.sourceFileName && (!session.sourceFileSize || Number(session.sourceFileSize) === file.size);
    }
    el.audioWarning.hidden = !session || audioMatchesSession;
    if (session && !audioMatchesSession) {
      el.audioWarning.textContent = "هذا التسجيل لا يطابق مصدر المسودة. اختر ملف المصدر المحفوظ قبل تعديل العلامات.";
    }
    el.sourceLabel.textContent = (file.folder ? file.folder + " / " : "") + file.fileName + " · " + Math.round(file.size / 1024) + " كيلوبايت";
  }

  function attachAudio(file) {
    if (!file) return;
    clearPlaybackRange();
    resetWaveform();
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    audioUrl = URL.createObjectURL(file);
    attachedFile = file;
    attachedSourcePath = "";
    el.audio.src = audioUrl;
    el.audio.load();
    const session = currentSession();
    if (session) {
      const sameName = file.name === session.sourceFileName;
      const sameSize = !session.sourceFileSize || Number(session.sourceFileSize) === file.size;
      audioMatchesSession = sameName && sameSize;
      if (!audioMatchesSession) {
        el.audioWarning.hidden = false;
        el.audioWarning.textContent = "اسم الملف أو حجمه يختلف عن المصدر المحفوظ. تأكد أنك أرفقت التسجيل الصحيح قبل تعديل العلامات.";
      } else {
        el.audioWarning.hidden = true;
      }
      el.sourceLabel.textContent = file.name + " · " + Math.round(file.size / 1024) + " كيلوبايت";
      renderEditor();
      renderProgress();
    } else {
      audioMatchesSession = false;
    }
  }

  function createSession(event) {
    event.preventDefault();
    const file = el.newAudio.files && el.newAudio.files[0];
    const sourcePath = el.recitationFile.value;
    const selectedSource = recitationFiles.find(function (item) { return item.relativePath === sourcePath; });
    const name = el.sessionName.value.trim() || (file?.name || selectedSource?.fileName || "").replace(/\.[^.]+$/, "");
    const surah = Number(el.surah.value);
    const first = Number(el.fromAyah.value);
    const last = Number(el.toAyah.value);
    const verseCount = SURAH_VERSE_COUNTS[surah - 1] || 0;
    if ((!file && !selectedSource) || !name || !Number.isInteger(surah) || !Number.isInteger(first) || !Number.isInteger(last) || first < 1 || last < first || last > verseCount) {
      window.alert("أدخل اسم التسجيل واختر ملفًا من recitations أو من جهازك، ثم تحقق من نطاق الآيات.");
      return;
    }
    const sourceFileName = file ? file.name : selectedSource.fileName;
    const sourceFileSize = file ? file.size : selectedSource.size;
    const session = {
      id: makeId(),
      name: name,
      sourceFileName: sourceFileName,
      sourceFileSize: sourceFileSize,
      sourcePath: file ? "" : selectedSource.relativePath,
      sourceLastModified: file ? (file.lastModified || null) : null,
      sourceDurationMs: null,
      surahNumber: surah,
      surahName: SURAH_NAMES[surah - 1],
      fromAyah: first,
      toAyah: last,
      selectedIndex: 0,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      occurrences: Array.from({ length: last - first + 1 }, function (_, offset) {
        return { id: makeId(), verseKey: surah + ":" + (first + offset), startMs: null, endMs: null };
      })
    };
    saved.sessions.unshift(session);
    saved.activeId = session.id;
    if (file) {
      el.recitationFile.value = "";
      attachAudio(file);
    } else {
      attachServerAudio(selectedSource);
    }
    renderWorkspace();
    persist();
    el.workspace.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function loadSession(id) {
    const session = saved.sessions.find(function (item) { return item.id === id; });
    if (!session) return;
    saved.activeId = id;
    clearPlaybackRange();
    const sameServerSource = Boolean(session.sourcePath && attachedSourcePath === session.sourcePath);
    const sameManualFile = Boolean(attachedFile && attachedFile.name === session.sourceFileName && (!session.sourceFileSize || attachedFile.size === Number(session.sourceFileSize)));
    if (!sameServerSource && !sameManualFile) clearAttachedAudio();
    el.resumeAudio.value = "";
    el.audioWarning.hidden = true;
    renderWorkspace();
    if (session.sourcePath) {
      const source = recitationFiles.find(function (item) { return item.relativePath === session.sourcePath; });
      if (source && !sameServerSource) attachServerAudio(source);
      else if (!source && !sameManualFile) {
        el.audioWarning.hidden = false;
        el.audioWarning.textContent = "لم يعد التسجيل المحفوظ موجودًا في مجلد recitations. أرفق الملف الصحيح من جهازك.";
      }
    }
    persist();
    el.workspace.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function renderWorkspace() {
    const session = currentSession();
    if (!session) {
      el.workspace.hidden = true;
      return;
    }
    if (!Array.isArray(session.occurrences)) session.occurrences = [];
    session.selectedIndex = selectedIndex(session);
    el.workspace.hidden = false;
    el.workspaceTitle.textContent = session.name || "مرجع التسجيل";
    if (!audioUrl && !attachedSourcePath) el.sourceLabel.textContent = session.sourceFileName + " · أرفق الملف للاستماع";
    renderOccurrences();
    renderEditor();
    renderProgress();
    renderSavedSessions();
    renderSurahText();
  }

  function renderOccurrences() {
    const session = currentSession();
    if (!session) return;
    const selected = selectedIndex(session);
    const scrollTop = el.ayahRows.scrollTop;
    el.ayahRows.innerHTML = session.occurrences.map(function (occurrence, index) {
      const label = occurrenceLabel(session, index);
      const repeat = label.count > 1 ? '<span class="occurrence-count">موضع ' + label.count + "</span>" : "";
      const isSelected = index === selected ? " selected" : "";
      const start = hasTime(occurrence.startMs)
        ? '<button type="button" class="timestamp-link" data-review-index="' + index + '" data-review-ms="' + Number(occurrence.startMs) + '" aria-label="انتقل إلى بداية ' + escapeHtml(label.verseKey) + ' عند ' + formatClock(occurrence.startMs) + '">' + formatClock(occurrence.startMs) + "</button>"
        : '<span class="missing" dir="ltr">—</span>';
      const end = hasTime(occurrence.endMs)
        ? '<button type="button" class="timestamp-link" data-review-index="' + index + '" data-review-ms="' + Number(occurrence.endMs) + '" aria-label="انتقل إلى نهاية ' + escapeHtml(label.verseKey) + ' عند ' + formatClock(occurrence.endMs) + '">' + formatClock(occurrence.endMs) + "</button>"
        : '<span class="missing" dir="ltr">—</span>';
      return '<div class="ayah-row' + isSelected + '" data-row-index="' + index + '">' +
        '<button type="button" data-select-index="' + index + '">' + escapeHtml(label.verseKey) + (repeat ? " · " + repeat : "") + "</button>" +
        '<span dir="ltr">' + start + "</span>" +
        '<span dir="ltr">' + end + "</span>" +
        '<button type="button" data-jump-index="' + index + '" aria-label="انتقل إلى بداية ' + escapeHtml(label.verseKey) + '">انتقال</button>' +
        "</div>";
    }).join("");
    el.ayahRows.scrollTop = scrollTop;
  }

  function renderEditor(scrollMushaf = true) {
    const session = currentSession();
    if (!session || !session.occurrences.length) return;
    const index = selectedIndex(session);
    const occurrence = session.occurrences[index];
    const label = occurrenceLabel(session, index);
    const start = hasTime(occurrence.startMs) ? Number(occurrence.startMs) : null;
    const end = hasTime(occurrence.endMs) ? Number(occurrence.endMs) : null;
    el.editorTitle.textContent = label.verseKey;
    el.selectedReference.textContent = session.surahName + " · " + label.verseKey + (label.count > 1 ? " · الموضع " + label.count : "");
    el.startSeconds.value = start === null ? "" : formatClock(start);
    el.endSeconds.value = end === null ? "" : formatClock(end);
    for (const input of [el.startSeconds, el.endSeconds]) input.setCustomValidity("");
    el.previousAyah.disabled = index <= 0;
    el.editorPrevious.disabled = index <= 0;
    el.nextAyah.disabled = index >= session.occurrences.length - 1;
    el.editorNext.disabled = index >= session.occurrences.length - 1;
    el.removeOccurrence.disabled = session.occurrences.length <= 1;
    for (const card of timeFields.querySelectorAll("[data-boundary]")) {
      const key = card.dataset.boundary;
      const time = occurrence[key + "Ms"];
      const pending = occurrence[key + "Pending"];
      card.querySelector("[data-preview]").disabled = !hasTime(time) || !audioMatchesSession;
      card.querySelector("[id^=mark]").disabled = !audioMatchesSession;
      card.querySelectorAll("[data-nudge]").forEach(button => { button.disabled = !hasTime(time); });
      const confirm = card.querySelector("[data-confirm]");
      confirm.hidden = !pending;
      confirm.disabled = !audioMatchesSession || !hasTime(time);
    }
    renderBoundaryStatus(start, end);
    updateSurahVerseHighlight(scrollMushaf);
  }

  function renderSurahText() {
    const session = currentSession();
    if (!session) return;
    const requestId = ++surahTextRequestId;
    const surahNumber = Number(session.surahNumber);
    el.surahTextTitle.textContent = session.surahName || SURAH_NAMES[surahNumber - 1] || "نص السورة";
    const cached = surahTextCache.get(surahNumber);
    if (cached) {
      el.surahVerses.innerHTML = cached.map(function (verse) {
        const verseKey = surahNumber + ":" + verse.ayahNumber;
        return '<div class="surah-verse" data-select-verse-key="' + verseKey + '">' +
          '<button type="button" class="surah-verse-text" aria-pressed="false">' + escapeHtml(verse.text) + '</button>' +
          '<button type="button" class="surah-verse-number" aria-label="استمع إلى آخر ثانيتين من الآية ' + verse.ayahNumber +
          '" title="استمع إلى آخر ثانيتين">' + new Intl.NumberFormat("ar").format(verse.ayahNumber) + "</button></div>";
      }).join("");
      updateSurahVerseHighlight(true);
      return;
    }

    el.surahTextStatus.textContent = "جارٍ تحميل آيات السورة…";
    const request = desktop ? desktop.surah(surahNumber)
      : fetch("/api/surah-verses?surah=" + encodeURIComponent(surahNumber)).then(function (response) {
        if (!response.ok) throw new Error("تعذر تحميل نص السورة.");
        return response.json();
      });
    request
      .then(function (result) {
        if (requestId !== surahTextRequestId || Number(currentSession()?.surahNumber) !== surahNumber) return;
        if (!Array.isArray(result.verses) || !result.verses.length) throw new Error("لم يُعثر على آيات هذه السورة.");
        surahTextCache.set(surahNumber, result.verses);
        renderSurahText();
      })
      .catch(function () {
        if (requestId !== surahTextRequestId || Number(currentSession()?.surahNumber) !== surahNumber) return;
        el.surahTextStatus.textContent = "تعذر تحميل نص السورة.";
      });
  }

  function updateSurahVerseHighlight(scrollToCurrent) {
    const session = currentSession();
    if (!session) return;
    const occurrence = session.occurrences[selectedIndex(session)];
    if (!occurrence) return;
    const currentKey = occurrence.verseKey;
    const verses = el.surahVerses.querySelectorAll("[data-select-verse-key]");
    let currentElement = null;
    verses.forEach(function (verse) {
      const isCurrent = verse.dataset.selectVerseKey === currentKey;
      verse.classList.toggle("current", isCurrent);
      verse.classList.toggle("playing", verse.dataset.selectVerseKey === playingVerse);
      verse.querySelector(".surah-verse-text").setAttribute("aria-pressed", String(isCurrent));
      if (isCurrent) currentElement = verse;
    });
    const ayahNumber = Number(String(currentKey).split(":")[1]);
    const total = surahTextCache.get(Number(session.surahNumber))?.length;
    el.surahTextStatus.textContent = total
      ? total + " آية · المحددة " + new Intl.NumberFormat("ar").format(ayahNumber)
      : "الآية المحددة " + new Intl.NumberFormat("ar").format(ayahNumber);
    if (scrollToCurrent && currentElement) {
      const panel = el.surahVerses.getBoundingClientRect();
      const verse = currentElement.getBoundingClientRect();
      if (verse.top < panel.top) el.surahVerses.scrollTop += verse.top - panel.top;
      else if (verse.bottom > panel.bottom) el.surahVerses.scrollTop += verse.bottom - panel.bottom;
    }
  }

  function handleSurahVerseAction(event) {
    const button = event.target.closest(".surah-verse-text, .surah-verse-number");
    if (!button) return;
    const verse = button.closest("[data-select-verse-key]");
    const session = currentSession();
    if (!session) return;
    const verseKey = verse.dataset.selectVerseKey;
    const activeIndex = selectedIndex(session);
    const index = session.occurrences[activeIndex]?.verseKey === verseKey
      ? activeIndex
      : session.occurrences.findIndex(function (item) { return item.verseKey === verseKey; });
    if (index < 0) {
      el.surahTextStatus.textContent = "هذه الآية خارج النطاق المحدد لهذا المرجع؛ وسّع نطاق الآيات لوسمها.";
      return;
    }
    selectOccurrence(index, false, false);
    const occurrence = session.occurrences[index];
    if (button.matches(".surah-verse-number")) {
      if (!hasTime(occurrence.endMs)) {
        el.boundaryStatus.textContent = "عيّن نهاية الآية أولًا للاستماع إلى آخر ثانيتين.";
        return;
      }
      if (!canSeekForReview()) return;
      const endMs = Math.min(Number(occurrence.endMs), el.audio.duration * 1000);
      if (endMs <= 0) {
        el.boundaryStatus.textContent = "يلزم وضع النهاية بعد بدء التسجيل لتشغيل المعاينة.";
        return;
      }
      playRange(Math.max(0, endMs - 2000), endMs);
    } else {
      playCurrentOccurrence();
    }
  }

  function followPlayheadAyah() {
    const session = currentSession();
    const playheadMs = el.audio.currentTime * 1000;
    const item = !el.audio.paused && audioMatchesSession && session?.occurrences.find(function (occurrence) {
      return hasTime(occurrence.startMs) && hasTime(occurrence.endMs) &&
        playheadMs >= Number(occurrence.startMs) && playheadMs < Number(occurrence.endMs);
    });
    const key = item?.verseKey || null;
    if (key === playingVerse) return;
    playingVerse = key;
    updateSurahVerseHighlight(false);
  }

  function renderBoundaryStatus(start, end) {
    const session = currentSession();
    const item = session.occurrences[selectedIndex(session)];
    el.boundaryStatus.classList.remove("invalid", "complete");
    if (start === null || end === null) {
      el.boundaryStatus.textContent = "سجّل البداية والنهاية بعد الاستماع.";
    } else if (end <= start) {
      el.boundaryStatus.textContent = "النهاية يجب أن تكون بعد البداية.";
      el.boundaryStatus.classList.add("invalid");
    } else if (session.sourceDurationMs && end > session.sourceDurationMs) {
      el.boundaryStatus.textContent = "النهاية تتجاوز مدة التسجيل.";
      el.boundaryStatus.classList.add("invalid");
    } else if (item.startPending || item.endPending) {
      el.boundaryStatus.textContent = "توقيت مقترح من QRT. استمع واعتمد كل حدّ على حدة.";
    } else {
      el.boundaryStatus.textContent = "تم وسم البداية والنهاية. استمع إلى الآية المحددة لمراجعة القطع.";
      el.boundaryStatus.classList.add("complete");
    }
  }

  function renderProgress() {
    const session = currentSession();
    if (!session) return;
    const complete = session.occurrences.filter(item => isReviewed(item, session)).length;
    el.progressText.textContent = complete + " من " + session.occurrences.length + " جاهزة للتصدير";
    el.exportJson.textContent = complete === session.occurrences.length ? "تصدير المرجع" : "تصدير مسودة";
    qrtButton.disabled = qrtRunning || !attachedFile || !audioMatchesSession || Boolean(session.qrtDraft);
    if (!qrtRunning) qrtStatus.textContent = session.qrtMessage ||
      "يحلّل QRT التسجيل على جهازك. تُراجع اقتراحاته قبل اعتمادها.";
  }

  function selectOccurrence(index, jump, scrollMushaf = true) {
    const session = currentSession();
    if (!session || index < 0 || index >= session.occurrences.length) return;
    if (rangeStopMs !== null && index !== selectedIndex(session)) {
      clearPlaybackRange();
      el.audio.pause();
    }
    session.selectedIndex = index;
    el.ayahRows.querySelector(".selected")?.classList.remove("selected");
    el.ayahRows.children[index]?.classList.add("selected");
    renderEditor(scrollMushaf);
    renderProgress();
    drawWaveform();
    persist();
    const startMs = session.occurrences[index].startMs;
    if (jump && hasTime(startMs)) seekForReview(Number(startMs));
  }

  function setBoundary(boundary, milliseconds, reviewed) {
    const session = currentSession();
    if (!session) return;
    const occurrence = session.occurrences[selectedIndex(session)];
    if (!occurrence) return;
    const max = session.sourceDurationMs || Infinity;
    occurrence[boundary + "Ms"] = milliseconds === null ? null : Math.max(0, Math.min(max, Math.round(milliseconds)));
    if (reviewed || milliseconds === null) occurrence[boundary + "Pending"] = false;
    renderEditor(false);
    renderOccurrences();
    renderProgress();
    drawWaveform();
    persist();
  }

  function editBoundary(boundary) {
    const input = boundary === "start" ? el.startSeconds : el.endSeconds;
    const time = parseClock(input.value);
    const duration = currentSession()?.sourceDurationMs;
    const error = Number.isNaN(time) ? "اكتب الوقت على هيئة دقائق:ثوانٍ.مللي ثانية، مثل 01:39.670."
      : duration && time > duration ? "الوقت المحدد يتجاوز مدة التسجيل." : "";
    input.setCustomValidity(error);
    if (error) {
      input.reportValidity();
      return;
    }
    setBoundary(boundary, time, false);
  }

  function markFromPlayhead(boundary) {
    if (!el.audio.src || !audioMatchesSession || !Number.isFinite(el.audio.duration)) {
      el.audioWarning.hidden = false;
      el.audioWarning.textContent = audioUrl
        ? "هذا الملف لا يطابق مصدر المسودة. أرفق ملف المصدر الصحيح قبل تسجيل العلامات."
        : "أرفق ملف الصوت أولًا، ثم شغّله أو حرّكه إلى الموضع المطلوب.";
      return;
    }
    setBoundary(boundary, el.audio.currentTime * 1000, true);
  }

  function clearPlaybackRange() {
    rangeStopMs = null;
    boundaryPreview = null;
    timeFields.querySelectorAll("[data-preview]").forEach(button => button.setAttribute("aria-pressed", "false"));
  }

  function previewBoundary(boundary, milliseconds) {
    if (!audioMatchesSession || !hasTime(milliseconds) || !Number.isFinite(el.audio.duration)) return;
    const durationMs = el.audio.duration * 1000;
    const startMs = Math.max(0, Math.min(durationMs, Number(milliseconds)) - 650);
    clearPlaybackRange();
    rangeStopMs = Math.min(durationMs, Number(milliseconds) + 650);
    boundaryPreview = { boundary, startMs };
    timeFields.querySelector('[data-boundary="' + boundary + '"] [data-preview]').setAttribute("aria-pressed", "true");
    seekTo(startMs);
    el.audio.play().catch(clearPlaybackRange);
  }

  function seekTo(milliseconds) {
    if (!el.audio.src || !Number.isFinite(el.audio.duration)) return false;
    const target = Math.max(0, Math.min(milliseconds / 1000, el.audio.duration));
    el.audio.currentTime = target;
    updatePlayhead();
    return true;
  }

  function canSeekForReview() {
    if (audioMatchesSession && Number.isFinite(el.audio.duration) && el.audio.duration > 0) return true;
    el.audioWarning.hidden = false;
    el.audioWarning.textContent = el.audio.src && !audioMatchesSession
      ? "أرفق ملف المصدر الصحيح لمراجعة هذا التوقيت."
      : "أرفق التسجيل وانتظر ظهور مدته لمراجعة التوقيت.";
    return false;
  }

  function seekForReview(milliseconds) {
    if (!canSeekForReview()) return;
    clearPlaybackRange();
    el.audio.pause();
    seekTo(milliseconds);
  }

  function playRange(startMs, endMs) {
    clearPlaybackRange();
    seekTo(startMs);
    rangeStopMs = endMs;
    el.audio.play().catch(function () {
      clearPlaybackRange();
      el.audioWarning.hidden = false;
      el.audioWarning.textContent = "تعذر تشغيل الملف. تحقق من صيغة الصوت ثم أرفقه من جديد.";
    });
  }

  function playCurrentOccurrence() {
    const session = currentSession();
    if (!session || !canSeekForReview()) return;
    const occurrence = session.occurrences[selectedIndex(session)];
    if (!occurrence || !hasTime(occurrence.startMs)) {
      el.boundaryStatus.textContent = "سجّل بداية الآية أولًا، أو حرّك الصوت إلى بداية الآية.";
      return;
    }
    const stopMs = hasTime(occurrence.endMs) && Number(occurrence.endMs) > Number(occurrence.startMs)
      ? Number(occurrence.endMs)
      : null;
    playRange(Number(occurrence.startMs), stopMs);
  }

  function updatePlayhead() {
    if (rangeStopMs !== null && el.audio.currentTime >= rangeStopMs / 1000 && boundaryPreview && !el.audio.paused) {
      el.audio.currentTime = boundaryPreview.startMs / 1000;
    } else if (rangeStopMs !== null && el.audio.currentTime >= rangeStopMs / 1000 && !boundaryPreview) {
      const end = rangeStopMs;
      clearPlaybackRange();
      el.audio.pause();
      el.audio.currentTime = end / 1000;
    }
    const time = Number(el.audio.currentTime) || 0;
    el.currentTime.textContent = formatClock(time * 1000);
    if (Number.isFinite(Number(el.audio.duration))) {
      el.seek.max = String(el.audio.duration);
      el.duration.textContent = formatClock(el.audio.duration * 1000);
      el.seek.value = String(Math.min(time, el.audio.duration));
    }
    drawWaveform();
  }

  function resetWaveform() {
    waveformPeaks = null;
    waveform.hidden = true;
    showWaveform.hidden = false;
    showWaveform.disabled = false;
    showWaveform.textContent = "عرض الموجة الصوتية";
  }

  async function buildWaveform() {
    const file = attachedFile;
    if (!file || !Number.isFinite(el.audio.duration)) return;
    showWaveform.disabled = true;
    showWaveform.textContent = "جارٍ قراءة الموجة…";
    const context = new OfflineAudioContext(1, 1, 8000);
    try {
      const decoded = await context.decodeAudioData(await file.arrayBuffer());
      if (attachedFile !== file) return;
      const samples = decoded.getChannelData(0);
      const step = Math.max(1, Math.ceil(samples.length / waveform.width));
      waveformPeaks = Array.from({ length: waveform.width }, (_, index) => {
        let peak = 0;
        for (let sample = index * step; sample < Math.min((index + 1) * step, samples.length); sample++) {
          peak = Math.max(peak, Math.abs(samples[sample]));
        }
        return peak;
      });
      waveform.hidden = false;
      showWaveform.hidden = true;
      drawWaveform();
    } catch {
      if (attachedFile === file) showWaveform.textContent = "تعذر عرض الموجة لهذا التسجيل";
    }
  }

  function drawWaveform() {
    if (!waveformPeaks) return;
    const ctx = waveform.getContext("2d");
    const { width, height } = waveform;
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = "#688578";
    waveformPeaks.forEach((peak, index) => {
      const amplitude = Math.max(1, peak * height);
      ctx.fillRect(index, (height - amplitude) / 2, 1, amplitude);
    });
    const session = currentSession();
    const item = session?.occurrences[selectedIndex(session)];
    const durationMs = el.audio.duration * 1000;
    const markers = [[item?.startMs, "#8ce2b8"], [item?.endMs, "#e5bd78"], [el.audio.currentTime * 1000, "#fff"]];
    for (const [time, color] of markers) {
      if (!hasTime(time) || !durationMs) continue;
      ctx.fillStyle = color;
      ctx.fillRect(Math.min(width - 2, time / durationMs * width), 0, 2, height);
    }
  }

  async function decodeForQrt(file) {
    if (/\.(mp3|wav|flac|ogg)$/i.test(file.name)) return undefined;
    const sampleRate = 16000;
    const context = new OfflineAudioContext(1, 1, sampleRate);
    const decoded = await context.decodeAudioData(await file.arrayBuffer());
    const bytes = new Uint8Array(44 + decoded.length * 2);
    const header = new DataView(bytes.buffer);
    for (const [offset, text] of [[0, "RIFF"], [8, "WAVEfmt "], [36, "data"]]) {
      bytes.set(new TextEncoder().encode(text), offset);
    }
    header.setUint32(4, bytes.length - 8, true);
    header.setUint32(16, 16, true);
    header.setUint16(20, 1, true);
    header.setUint16(22, 1, true);
    header.setUint32(24, sampleRate, true);
    header.setUint32(28, sampleRate * 2, true);
    header.setUint16(32, 2, true);
    header.setUint16(34, 16, true);
    header.setUint32(40, decoded.length * 2, true);
    const channels = Array.from({ length: decoded.numberOfChannels }, (_, index) => decoded.getChannelData(index));
    for (let index = 0; index < decoded.length; index++) {
      let sample = 0;
      for (const channel of channels) sample += channel[index];
      header.setInt16(44 + 2 * index, Math.round(32767 * Math.max(-1, Math.min(1, sample / channels.length))), true);
    }
    return bytes;
  }

  async function draftWithQrt() {
    const session = currentSession();
    const file = attachedFile;
    if (!desktop || !session || !file || !audioMatchesSession || qrtRunning || session.qrtDraft) return;
    qrtRunning = true;
    qrtButton.disabled = true;
    qrtStatus.textContent = "يحلّل QRT التسجيل على هذا الجهاز…";
    try {
      const result = await desktop.runQrt(file, await decodeForQrt(file));
      const byVerse = new Map();
      for (const match of result.matches) {
        if (!byVerse.has(match.verseKey)) byVerse.set(match.verseKey, []);
        byVerse.get(match.verseKey).push(match);
      }
      const used = new Map();
      let added = 0;
      const apply = function (item, match) {
        added++;
        return { ...item, startMs: match.startMs, endMs: match.endMs, startPending: true, endPending: true };
      };
      const existingKeys = new Set(session.occurrences.map(item => item.verseKey));
      const rows = session.occurrences.map(item => {
        const position = used.get(item.verseKey) || 0;
        used.set(item.verseKey, position + 1);
        const match = byVerse.get(item.verseKey)?.[position];
        return match && !hasTime(item.startMs) && !hasTime(item.endMs) ? apply(item, match) : item;
      });
      for (let ayah = session.fromAyah; ayah <= session.toAyah; ayah++) {
        const verseKey = session.surahNumber + ":" + ayah;
        const matches = byVerse.get(verseKey) || [];
        const firstUnused = used.get(verseKey) || 0;
        if (!existingKeys.has(verseKey)) continue;
        const extras = matches.slice(firstUnused).map(match => apply({ id: makeId(), verseKey }, match));
        if (extras.length) rows.splice(rows.findLastIndex(item => item.verseKey === verseKey) + 1, 0, ...extras);
      }
      const selectedId = session.occurrences[selectedIndex(session)]?.id;
      session.occurrences = rows;
      session.selectedIndex = Math.max(0, rows.findIndex(item => item.id === selectedId));
      if (added) session.qrtDraft = { model: result.model, suggestions: result.matches.filter(match => existingKeys.has(match.verseKey)) };
      session.qrtMessage = added ? "أضيفت " + added + " اقتراحات. استمع واعتمد البداية والنهاية لكل موضع."
        : "لم توجد اقتراحات يمكن إضافتها للمواضع الفارغة في هذا النطاق.";
    } catch (error) {
      session.qrtMessage = "تعذّر تشغيل QRT. " + error.message.replace(/^Error invoking remote method .*?: Error: /, "");
    } finally {
      qrtRunning = false;
      renderWorkspace();
      persist();
    }
  }

  function addRepeat() {
    const session = currentSession();
    if (!session) return;
    const index = selectedIndex(session);
    const current = session.occurrences[index];
    session.occurrences.splice(index + 1, 0, {
      id: makeId(), verseKey: current.verseKey, startMs: null, endMs: null
    });
    session.selectedIndex = index + 1;
    renderWorkspace();
    persist();
  }

  function removeOccurrence() {
    const session = currentSession();
    if (!session || session.occurrences.length <= 1) return;
    const index = selectedIndex(session);
    session.occurrences.splice(index, 1);
    session.selectedIndex = Math.min(index, session.occurrences.length - 1);
    renderWorkspace();
    persist();
  }

  function exportCurrent() {
    const session = currentSession();
    if (!session) return;
    const complete = session.occurrences.every(item => isReviewed(item, session));
    const ordered = complete ? [...session.occurrences].sort((left, right) => left.startMs - right.startMs) : session.occurrences;
    const payload = {
      schema: "mushaf-ayah-boundary-benchmark/v1",
      benchmarkId: session.id,
      name: session.name,
      source: {
        fileName: session.sourceFileName,
        fileSize: session.sourceFileSize,
        relativePath: session.sourcePath || null,
        durationMs: session.sourceDurationMs
      },
      reference: {
        surahNumber: session.surahNumber,
        surahName: session.surahName,
        fromAyah: session.fromAyah,
        toAyah: session.toAyah
      },
      occurrences: ordered.map(function (item, index) {
        return {
          sequence: index + 1,
          verseKey: item.verseKey,
          startMs: hasTime(item.startMs) ? Number(item.startMs) : null,
          endMs: hasTime(item.endMs) ? Number(item.endMs) : null,
          ...(item.startPending || item.endPending ? { startPending: Boolean(item.startPending), endPending: Boolean(item.endPending) } : {})
        };
      }),
      createdAt: session.createdAt,
      updatedAt: session.updatedAt,
      complete,
      ...(session.qrtDraft ? { qrtDraft: session.qrtDraft } : {})
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    const fileBase = (session.name || "timing-benchmark").normalize("NFKC").replace(/[^\p{L}\p{N}-]+/gu, "-").replace(/^-|-$/g, "");
    link.href = url;
    link.download = (fileBase || "timing-benchmark") + (complete ? ".boundaries.json" : ".draft.json");
    link.click();
    window.setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  async function importSession(file) {
    try {
      const payload = JSON.parse(await file.text());
      const occurrences = Array.isArray(payload.occurrences) ? payload.occurrences : [];
      if (payload.schema !== "mushaf-ayah-boundary-benchmark/v1" || !occurrences.length) {
        throw new Error("هذا ليس ملف علامات حدود آيات معروفًا.");
      }
      const source = payload.source || {};
      const reference = payload.reference || {};
      const session = {
        id: makeId(),
        name: payload.name || source.fileName || "مرجع مستورد",
        sourceFileName: source.fileName || "",
        sourceFileSize: Number(source.fileSize) || 0,
        sourcePath: typeof source.relativePath === "string" ? source.relativePath : "",
        sourceDurationMs: Number(source.durationMs) || null,
        surahNumber: Number(reference.surahNumber) || Number(String(occurrences[0].verseKey).split(":")[0]) || 1,
        surahName: reference.surahName || SURAH_NAMES[(Number(reference.surahNumber) || 1) - 1] || "",
        fromAyah: Number(reference.fromAyah) || 1,
        toAyah: Number(reference.toAyah) || occurrences.length,
        selectedIndex: 0,
        qrtDraft: payload.qrtDraft || undefined,
        createdAt: payload.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        occurrences: occurrences.map(function (item) {
          return {
            id: makeId(),
            verseKey: String(item.verseKey || ""),
            startMs: hasTime(item.startMs) ? Number(item.startMs) : null,
            endMs: hasTime(item.endMs) ? Number(item.endMs) : null,
            startPending: item.startPending === true,
            endPending: item.endPending === true
          };
        }).filter(function (item) { return /^\d+:\d+$/.test(item.verseKey); })
      };
      if (!session.occurrences.length) throw new Error("لا يحتوي الملف على آيات صالحة.");
      const recitationFile = recitationFiles.find(function (item) { return item.relativePath === session.sourcePath; });
      const sameServerSource = Boolean(session.sourcePath && attachedSourcePath === session.sourcePath);
      const sameManualFile = Boolean(attachedFile && attachedFile.name === session.sourceFileName && (!session.sourceFileSize || attachedFile.size === session.sourceFileSize));
      if (!sameServerSource && !sameManualFile) clearAttachedAudio();
      saved.sessions.unshift(session);
      saved.activeId = session.id;
      renderWorkspace();
      if (recitationFile) attachServerAudio(recitationFile);
      else if (session.sourcePath && !sameManualFile) {
        el.audioWarning.hidden = false;
        el.audioWarning.textContent = "لم يعد التسجيل المحفوظ موجودًا في مجلد recitations. أرفق الملف الصحيح من جهازك.";
      }
      persist();
      el.importJson.value = "";
      el.workspace.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (error) {
      window.alert(error.message || "تعذر قراءة ملف العلامات.");
    }
  }

  function handleRowAction(event) {
    const review = event.target.closest("[data-review-ms]");
    if (review) {
      const index = Number(review.dataset.reviewIndex);
      const milliseconds = Number(review.dataset.reviewMs);
      selectOccurrence(index, false, false);
      seekForReview(milliseconds);
      return;
    }
    const select = event.target.closest("[data-select-index]");
    if (select) {
      selectOccurrence(Number(select.dataset.selectIndex), false);
      return;
    }
    const jump = event.target.closest("[data-jump-index]");
    if (jump) selectOccurrence(Number(jump.dataset.jumpIndex), true, false);
  }

  function handleKeyboard(event) {
    if (event.ctrlKey && event.altKey && !event.shiftKey && !event.metaKey && event.code === "KeyJ") {
      event.preventDefault();
      markFromPlayhead("start");
      return;
    }
    if (event.ctrlKey && event.altKey && !event.shiftKey && !event.metaKey && event.code === "KeyK") {
      event.preventDefault();
      markFromPlayhead("end");
      return;
    }
    if (event.target.matches("input,select,textarea,button,[contenteditable='true']")) return;
    if (event.code === "Space") {
      event.preventDefault();
      if (el.audio.paused) el.audio.play().catch(function () {});
      else el.audio.pause();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      const session = currentSession();
      if (session) selectOccurrence(selectedIndex(session) - 1, false);
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      const session = currentSession();
      if (session) selectOccurrence(selectedIndex(session) + 1, false);
    }
  }

  renderSurahs();
  if (desktop) {
    document.getElementById("recitationPicker").hidden = true;
    document.getElementById("qrtPanel").hidden = false;
    document.getElementById("waveformPanel").hidden = false;
  }
  renderSavedSessions();
  const initialSession = currentSession();
  if (initialSession) renderWorkspace();

  el.form.addEventListener("submit", createSession);
  el.surah.addEventListener("change", updateAyahRangeLimit);
  el.loadSession.addEventListener("click", function () { loadSession(el.savedSessions.value); });
  el.savedSessions.addEventListener("change", function () { el.loadSession.disabled = !el.savedSessions.value; });
  el.importJson.addEventListener("change", function () {
    const file = el.importJson.files && el.importJson.files[0];
    if (file) importSession(file);
  });
  el.resumeAudio.addEventListener("change", function () {
    const file = el.resumeAudio.files && el.resumeAudio.files[0];
    if (file) attachAudio(file);
  });
  el.newAudio.addEventListener("change", function () {
    if (el.newAudio.files && el.newAudio.files[0]) el.recitationFile.value = "";
  });
  el.recitationFile.addEventListener("change", function () {
    if (el.recitationFile.value) el.newAudio.value = "";
    const source = recitationFiles.find(function (item) { return item.relativePath === el.recitationFile.value; });
    if (source) {
      const baseName = source.fileName.replace(/\.[^.]+$/, "");
      if (!el.sessionName.value.trim()) el.sessionName.value = baseName;
    }
  });
  el.audio.addEventListener("loadedmetadata", function () {
    const session = currentSession();
    if (session && audioMatchesSession && Number.isFinite(el.audio.duration)) {
      session.sourceDurationMs = Math.round(el.audio.duration * 1000);
      el.seek.max = String(el.audio.duration);
      el.duration.textContent = formatClock(session.sourceDurationMs);
      persist();
      renderProgress();
    }
    updatePlayhead();
  });
  el.audio.addEventListener("timeupdate", updatePlayhead);
  el.audio.addEventListener("timeupdate", followPlayheadAyah);
  el.audio.addEventListener("durationchange", updatePlayhead);
  el.audio.addEventListener("ended", function () {
    if (boundaryPreview) {
      el.audio.currentTime = boundaryPreview.startMs / 1000;
      el.audio.play().catch(clearPlaybackRange);
    } else clearPlaybackRange();
  });
  el.audio.addEventListener("pause", function () {
    cancelAnimationFrame(playbackFrame);
    playbackFrame = 0;
    followPlayheadAyah();
  });
  el.audio.addEventListener("play", function tick() {
    cancelAnimationFrame(playbackFrame);
    if (el.audio.paused) return;
    updatePlayhead();
    playbackFrame = requestAnimationFrame(tick);
  });
  el.audio.addEventListener("error", function () {
    if (el.audio.src) {
      el.audioWarning.hidden = false;
      el.audioWarning.textContent = "تعذر فتح ملف الصوت في المتصفح. جرّب MP3 أو WAV ثم أرفقه مجددًا.";
    }
  });
  el.seek.addEventListener("input", function () {
    clearPlaybackRange();
    if (Number.isFinite(el.audio.duration)) el.audio.currentTime = Number(el.seek.value);
  });
  el.fineSeekControls.addEventListener("click", function (event) {
    const button = event.target.closest("[data-seek-nudge]");
    if (!button) return;
    const nudgeMs = Number(button.dataset.seekNudge);
    clearPlaybackRange();
    seekTo((Number(el.audio.currentTime) || 0) * 1000 + nudgeMs);
  });
  el.previousAyah.addEventListener("click", function () { const session = currentSession(); if (session) selectOccurrence(selectedIndex(session) - 1, false); });
  el.editorPrevious.addEventListener("click", function () { const session = currentSession(); if (session) selectOccurrence(selectedIndex(session) - 1, false); });
  el.nextAyah.addEventListener("click", function () { const session = currentSession(); if (session) selectOccurrence(selectedIndex(session) + 1, false); });
  el.editorNext.addEventListener("click", function () { const session = currentSession(); if (session) selectOccurrence(selectedIndex(session) + 1, false); });
  el.playAyah.addEventListener("click", playCurrentOccurrence);
  el.markStart.addEventListener("click", function () { markFromPlayhead("start"); });
  el.markEnd.addEventListener("click", function () { markFromPlayhead("end"); });
  el.startSeconds.addEventListener("change", function () { editBoundary("start"); });
  el.endSeconds.addEventListener("change", function () { editBoundary("end"); });
  for (const input of [el.startSeconds, el.endSeconds]) {
    input.addEventListener("input", () => input.setCustomValidity(""));
    input.addEventListener("keydown", event => {
      if (event.key === "Enter") {
        event.preventDefault();
        editBoundary(input === el.startSeconds ? "start" : "end");
      }
    });
  }
  timeFields.addEventListener("click", function (event) {
    const button = event.target.closest("[data-preview], [data-nudge], [data-confirm]");
    const session = currentSession();
    if (!button || !session) return;
    const boundary = button.closest("[data-boundary]").dataset.boundary;
    const time = session.occurrences[selectedIndex(session)][boundary + "Ms"];
    if (!hasTime(time)) return;
    if (button.hasAttribute("data-preview")) {
      if (boundaryPreview?.boundary === boundary && !el.audio.paused) {
        clearPlaybackRange();
        el.audio.pause();
      } else previewBoundary(boundary, time);
    } else if (button.hasAttribute("data-nudge")) {
      setBoundary(boundary, Number(time) + Number(button.dataset.nudge), false);
      const updated = session.occurrences[selectedIndex(session)][boundary + "Ms"];
      if (boundaryPreview?.boundary === boundary && !el.audio.paused) previewBoundary(boundary, updated);
    } else {
      setBoundary(boundary, Number(time), true);
    }
  });
  qrtButton.addEventListener("click", draftWithQrt);
  showWaveform.addEventListener("click", buildWaveform);
  document.getElementById("listenRate").addEventListener("change", function (event) {
    el.audio.playbackRate = Number(event.target.value);
  });
  waveform.addEventListener("click", function (event) {
    const bounds = waveform.getBoundingClientRect();
    clearPlaybackRange();
    seekTo((event.clientX - bounds.left) / bounds.width * el.audio.duration * 1000);
  });
  el.addRepeat.addEventListener("click", addRepeat);
  el.removeOccurrence.addEventListener("click", removeOccurrence);
  el.ayahRows.addEventListener("click", handleRowAction);
  el.surahVerses.addEventListener("click", handleSurahVerseAction);
  el.exportJson.addEventListener("click", exportCurrent);
  document.addEventListener("keydown", handleKeyboard);
  if (!desktop) loadRecitationFiles();
})();
