# MRN Sheet Scanner Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a standalone `MRN Sheet Scanner` page to Haz Project (`/#/mrn-scanner`, placed beside `MRN AutoSorter`) that scans photographed `Shoplot MRN` tables via Google AI Studio (Gemini Vision) and exports clean `.xlsx` files.

**Architecture:** Pure utility module `src/utils/mrnScanner.ts` handles image resizing/rotation, Gemini Vision API calls, response normalization, and `exceljs`/CSV export. React page `src/pages/MrnSheetScanner.tsx` + `src/pages/mrnSheetScanner.css` provide the Haz-themed UI with local API key management, multi-page upload, side-by-side photo viewer, and editable review table. `src/App.jsx` registers the route and card right beside `MRN AutoSorter`.

**Tech Stack:** React 19, TypeScript, Vite 8, `exceljs`, `lucide-react`, Gemini `v1beta` REST API.

**Spec:** `docs/superpowers/specs/2026-12-18-mrn-sheet-scanner-design.md`

## Global Constraints
- Must deploy cleanly as a static Vite build on GitHub Pages (`hazproject.github.io`) with no backend required.
- API key is stored only in browser `localStorage` and never hardcoded.
- Any hand-drawn circle on a row's rightmost column maps to `"O"`; blank maps to `""`.
- Exported `.xlsx` keeps MRN values as text (preserving leading zeros) and contains clean table rows compatible with Excel and `MRN AutoSorter`.
- Project card appears directly beside `MRN AutoSorter` in `src/App.jsx`.

## Review Focus
- Invalid or missing Gemini API key → clear inline message, no crash.
- Rate-limit (`429`) or network error → per-page error state with retry button, preserving other scanned pages.
- Non-JSON or fenced markdown JSON from Gemini → parser strips fences and normalizes booleans/lowercase `"o"` to `"O"`.
- Sideways phone photo → user can rotate photo 90° and re-scan.
- Leading zeros in MRN → exported as string cells with `@` numFmt so Excel never drops zeros.

---

### Task 1: Gemini Extraction & Excel Export Utilities
**Files:**
- Create: `src/utils/mrnScanner.ts`
- Test: verify `parseGeminiRowsResponse` and `exportMrnToCsv` logic + TypeScript check.

- [ ] Implement types (`MrnRow`, `ScannedPage`, `GeminiModelId`) and model list.
- [ ] Implement `prepareImageForGemini` (canvas resize + optional rotation to JPEG base64).
- [ ] Implement `parseGeminiRowsResponse` with fence stripping and `"O"` normalization.
- [ ] Implement `scanSheetWithGemini` calling Gemini `v1beta` `generateContent` with structured JSON output and friendly HTTP error messages.
- [ ] Implement `exportMrnToExcel` (`exceljs`) and `exportMrnToCsv` / `formatRowsAsTsv`.

### Task 2: MRN Sheet Scanner Page & Styles
**Files:**
- Create: `src/pages/MrnSheetScanner.tsx`
- Create: `src/pages/mrnSheetScanner.css`

- [ ] Build API key bar (localStorage persistence, show/hide, model selector, link to Google AI Studio).
- [ ] Build multi-page upload dropzone (drag-and-drop, file picker, mobile camera input) and page thumbnail strip with per-page status and scan/rescan/remove actions.
- [ ] Build side-by-side photo viewer (zoom, rotate 90°) and editable review table (inline MRN/Name edit, 1-click `O` toggle, filter pills, add/delete row, stats summary).
- [ ] Wire Excel `.xlsx` export, CSV download, and Copy-for-Excel (TSV) buttons.

### Task 3: Register Route & Card in Haz Project
**Files:**
- Modify: `src/App.jsx`

- [ ] Import `MrnSheetScanner` in `src/App.jsx`.
- [ ] Add `MRN Sheet Scanner` card directly after `MRN AutoSorter` in `PROJECTS`.
- [ ] Add `<Route path="/mrn-scanner" element={<MrnSheetScanner />} />`.

### Task 4: Build & Verification
- [ ] Run `npm run build` and verify zero TypeScript/Vite errors.
- [ ] Start dev server and verify UI renders cleanly on `/#/mrn-scanner` and home page card appears beside `MRN AutoSorter`.
