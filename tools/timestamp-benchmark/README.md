# Ayah boundary benchmark tool

This standalone utility creates human reference timestamps. The Windows ZIP bundles an offline desktop editor, QRT and the Tanzil Uthmani text. The recipient extracts the whole ZIP, opens **Ayah Timing.exe**, and chooses a recording from their device. Drafts are stored in the Windows user profile. The audio stays on that device.

## Build the Windows ZIP

From the project root, prepare the existing desktop QRT runtime with `node desktop/mushaf-desktop/prepare-qrt-runtime.mjs` if it has not been staged. Build using the installed Electron distribution:

```powershell
node tools/timestamp-benchmark/build-windows.mjs <output-folder> <path-to-Quran-Lab-NPL-1.3.txt>
```

Use the full [Quran Lab model license](https://sdk.quranlab.ai/licences/NPL-1.3.txt). The build includes it beside the model and includes the QRT and Tanzil notices. The desktop program uses local file access and a local Python process. See Sections 14–15 before using model outputs in model development or benchmarking models you develop or control.

## Run the browser development version

From the repository root, open a terminal and run:

```powershell
Set-Location '.\tools\timestamp-benchmark'
node .\server.mjs
```

Then open `http://127.0.0.1:4181` in your browser. The page lists audio files from the repository's `recitations` folder, including its subfolders. The server only reads and streams audio; it does not write to that folder or save labels. To use a different audio folder, set `TIMESTAMP_AUDIO_DIR` before starting the server. To choose a different port, set `TIMESTAMP_BENCHMARK_PORT`.

The labeler displays the selected Surah in a side panel using the shared corpus at `prototype/mushaf-reader-prototype/data/tanzil-uthmani-v1.1.txt`. The panel highlights the selected Ayah, follows playback across Ayat that already have boundaries, and lets you click an Ayah to select it. The source text is rendered verbatim and credited to Tanzil Project in the panel.

You can also open `index.html` directly, but browser security prevents it from listing `recitations` or loading the Surah text; use the local server for the full labeling view.

## Label a passage

1. Enter a recording name, select an audio file from `recitations` (or choose another file from your device), and choose the Surah and Ayah range.
2. Follow the Ayat in the side panel. Click one to select it; Ayat outside the selected labeling range are shown but cannot be timestamped in that session.
3. Play the recording. When an Ayah begins, press **Ctrl+Alt+J** to mark its start. After its final sound, press **Ctrl+Alt+K** to mark its end. The buttons work too.
4. Use the independent start and end cards to assign the playhead, loop around a marker, or nudge that marker by ±50 ms. Boundary times are editable to the millisecond. In the desktop version, QRT can fill empty occurrences with suggestions, with separate approval for each boundary. The Mushaf keeps the selected Ayah highlighted while playback indicates the currently audible Ayah.
5. Use **استمع إلى الآية المحددة** to replay the marked range. Use the previous/next controls or the up/down keys to move through the passage. Repeated Ayat can be added as separate occurrences.
6. Drafts save in browser storage on this device. Export a `.boundaries.json` file for backup or to move the benchmark to another browser. Import it to resume. A session made from `recitations` reopens the same relative file path when served from this repository; a manually selected file must be reattached.

Click any saved start or end timestamp in the Ayah list to select that occurrence and jump the playhead to the exact saved millisecond; the tool scrolls the audio slider into view so you can listen and check the assignment. The JSON contains source metadata, the Surah/Ayah occurrence sequence, and start/end milliseconds. It does not contain audio. Browser and codec seeking can constrain the actual decoded playhead position even when the requested step is 5 ms, so use the displayed playhead value when marking.

## Timestamp engines

The prototype's `--compare-timing-engines` option creates comparison mappings from one Nawah decode. The available timing IDs and their exact behavior are documented in `docs/research/sequence-matcher-algorithm.md`.
