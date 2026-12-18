# MRN Sheet Scanner — Short Design

## Intent & Why
Turn photos of printed `Shoplot MRN` sheets (3-column tables with `Shoplot MRN`, `Name`, and a rightmost column where hand-drawn circles indicate `O`) into clean, ready-to-use Excel (`.xlsx`) files without manual typing.

## Approaches Considered
1. **100% In-Browser (`tesseract.js` + grid/circle detection):** Unlimited and free, no API key, but less accurate on angled/shadowed phone photos and complex Malaysian names.
2. **Google AI Studio (Gemini Vision API) — Chosen:** Free tier (~100–250 photos/day, no credit card), understands table structure + hand-drawn circles in one shot with high accuracy.
3. **Hybrid (Offline + optional Gemini):** More code complexity than needed when Gemini's free tier covers daily usage.

## Design Summary
- **Placement:** Standalone tool page at `/#/mrn-scanner` with a project card placed directly beside **MRN AutoSorter** on the Haz Project home page.
- **API Key Handling:** User enters their free Google AI Studio key once; stored only in `localStorage` in their browser (never committed or sent to any backend). Model selector defaults to `gemini-2.5-flash`.
- **Upload & Multi-Page:** Drag-and-drop, file picker, or phone camera capture; supports multiple pages combined into one dataset.
- **Extraction:** Sends resized JPEG to Gemini `generateContent` with `responseMimeType: "application/json"`, returning `{ mrn, name, mark, needsReview, note }[]` where any hand-drawn circle in the row's rightmost box maps to `"O"` and empty maps to `""`.
- **Side-by-Side Review:** Photo viewer (zoom + rotate) alongside an editable table with filter pills (`All`, `O`, `Blank`, `Flagged`), 1-click `O` toggle, inline editing, and add/delete row controls.
- **Export:** `.xlsx` via `exceljs` (text-formatted MRNs, centered `O`, auto-width columns, no extra junk rows so it works directly with Excel and `MRN AutoSorter`), plus CSV download and clipboard copy.
