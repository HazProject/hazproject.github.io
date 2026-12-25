import ExcelJS from 'exceljs';

export interface MrnRow {
  id: string;
  pageId: string;
  pageIndex: number;
  mrn: string;
  name: string;
  mark: 'O' | '';
  needsReview: boolean;
  note?: string;
}

export type PageStatus = 'pending' | 'scanning' | 'done' | 'error';

export interface ScannedPage {
  id: string;
  fileName: string;
  previewUrl: string;
  rotation: number; // 0, 90, 180, 270
  status: PageStatus;
  error?: string;
  rowCount: number;
}

export type GeminiModelId = string;

export interface GeminiModelOption {
  id: string;
  label: string;
  hint: string;
}

export const DEFAULT_GEMINI_MODELS: GeminiModelOption[] = [
  {
    id: 'gemini-flash-latest',
    label: 'Gemini Flash (Auto Latest)',
    hint: 'Automatically uses Google’s current Flash model',
  },
  {
    id: 'gemini-2.5-flash',
    label: 'Gemini 2.5 Flash',
    hint: 'Fast multimodal table & circle extraction',
  },
  {
    id: 'gemini-2.5-flash-lite',
    label: 'Gemini 2.5 Flash-Lite',
    hint: 'Lightweight & higher free-tier quota',
  },
];

export const STORAGE_KEY_API = 'haz_mrn_scanner_gemini_key';
export const STORAGE_KEY_MODEL = 'haz_mrn_scanner_gemini_model';

function scoreModelForVision(id: string): number {
  const lower = id.toLowerCase();
  const excluded = [
    'embedding',
    'aqa',
    'tts',
    'imagen',
    'veo',
    'audio',
    'robotics',
    'image',
    'live',
    'dialog',
    'speech',
    'transcribe',
    'computer-use',
    'deep-research',
    'learnlm',
    'gemma',
  ];
  if (excluded.some((bad) => lower.includes(bad))) {
    return -1;
  }
  let score = 10;
  // Prefer flash models for speed + free tier
  if (lower.includes('flash') && !lower.includes('lite')) score += 50;
  else if (lower.includes('flash-lite') || lower.includes('lite')) score += 40;
  else if (lower.includes('pro')) score += 25;

  // Prefer newer major.minor versions
  const verMatch = lower.match(/gemini-(\d+)(?:\.(\d+))?/);
  if (verMatch) {
    const major = parseInt(verMatch[1], 10) || 0;
    const minor = parseInt(verMatch[2] || '0', 10) || 0;
    score += major * 10 + minor;
  }

  // Prefer stable over preview/exp when same version
  if (lower.includes('latest')) score += 8;
  if (lower.includes('preview')) score -= 2;
  if (lower.includes('exp') || lower.includes('001')) score -= 4;
  return score;
}

export async function fetchAvailableGeminiModels(apiKey: string): Promise<GeminiModelOption[]> {
  const trimmedKey = apiKey.trim();
  if (!trimmedKey) return DEFAULT_GEMINI_MODELS;

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(trimmedKey)}&pageSize=100`
  );
  if (!res.ok) {
    throw new Error(`Could not list models (HTTP ${res.status}).`);
  }

  const data = await res.json();
  const rawModels: Array<{
    name?: string;
    displayName?: string;
    description?: string;
    supportedGenerationMethods?: string[];
  }> = Array.isArray(data?.models) ? data.models : [];

  const usable = rawModels
    .filter((m) => {
      const name = m.name || '';
      const methods = m.supportedGenerationMethods || [];
      if (!name.startsWith('models/gemini-')) return false;
      if (!methods.includes('generateContent')) return false;
      return scoreModelForVision(name.replace(/^models\//, '')) > 0;
    })
    .map((m) => {
      const id = (m.name || '').replace(/^models\//, '');
      return {
        id,
        label: m.displayName ? `${m.displayName} (${id})` : id,
        hint: m.description ? m.description.slice(0, 90) : 'Available on your Google AI Studio key',
        _score: scoreModelForVision(id),
      };
    })
    .sort((a, b) => b._score - a._score)
    .map(({ id, label, hint }) => ({ id, label, hint }));

  return usable.length > 0 ? usable : DEFAULT_GEMINI_MODELS;
}

const EXTRACTION_PROMPT = `Extract every data row from this printed 3-column table in exact top-to-bottom order (skip the header row "Shoplot MRN").
Columns:
- Index 0: Shoplot MRN digits as string (e.g. "2900070085")
- Index 1: Full Name in uppercase (preserve A/L, A/P, @, BIN, BINTI, apostrophes)
- Index 2: "O" if there is ANY hand-drawn circle/oval in that row's rightmost box, otherwise "" (ignore faint paper bleed-through)
- Index 3: 1 ONLY if uncertain/blurry, otherwise 0

Return compact JSON array of arrays ONLY:
[["2900070085","FOO SAU HAN","",0],["2900290085","KUN CHONG SAN @ HON CHONG SAN","O",0]]`;

function generateId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export function createRowId(): string {
  return generateId('row');
}

export function createPageId(): string {
  return generateId('page');
}

/**
 * Loads an image URL or File onto a canvas, applies rotation and max-dimension resizing,
 * and returns a clean JPEG base64 string (without data URL prefix) for Gemini.
 */
export async function prepareImageForGemini(
  imageSrc: string,
  rotationDegrees = 0,
  maxDimension = 1350
): Promise<{ base64: string; mimeType: string }> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not load image for scanning.'));
    el.src = imageSrc;
  });

  const normalizedRot = ((rotationDegrees % 360) + 360) % 360;
  const swapDims = normalizedRot === 90 || normalizedRot === 270;

  const srcW = img.naturalWidth || img.width;
  const srcH = img.naturalHeight || img.height;

  const scale = Math.min(1, maxDimension / Math.max(srcW, srcH));
  const drawW = Math.round(srcW * scale);
  const drawH = Math.round(srcH * scale);

  const canvas = document.createElement('canvas');
  canvas.width = swapDims ? drawH : drawW;
  canvas.height = swapDims ? drawW : drawH;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Browser canvas is unavailable.');
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((normalizedRot * Math.PI) / 180);
  ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);

  const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
  const base64 = dataUrl.split(',')[1] || '';
  return { base64, mimeType: 'image/jpeg' };
}

function normalizeMark(val: unknown): 'O' | '' {
  if (val === true) return 'O';
  if (typeof val !== 'string') return '';
  const cleaned = val.trim().toUpperCase();
  if (
    cleaned === 'O' ||
    cleaned === '0' ||
    cleaned === 'CIRCLE' ||
    cleaned === 'YES' ||
    cleaned === 'TRUE' ||
    cleaned === 'CHECK' ||
    cleaned === '✓' ||
    cleaned === '✔' ||
    cleaned === 'X'
  ) {
    return 'O';
  }
  return '';
}

export function parseGeminiRowsResponse(
  rawText: string,
  pageId: string,
  pageIndex: number
): MrnRow[] {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    // Fallback: try extracting the first JSON object or array
    const match = cleaned.match(/(\{[\s\S]*\}|\[[\s\S]*\])/);
    if (!match) {
      throw new Error('Gemini returned an unreadable response. Please try scanning again.');
    }
    parsed = JSON.parse(match[1]);
  }

  const rawRows: unknown[] = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === 'object' && Array.isArray((parsed as { rows?: unknown[] }).rows)
      ? (parsed as { rows: unknown[] }).rows
      : [];

  if (rawRows.length === 0) {
    throw new Error('No table rows were detected in this photo.');
  }

  return rawRows
    .map((item): MrnRow | null => {
      if (Array.isArray(item)) {
        const mrn = String(item[0] ?? '')
          .replace(/\s+/g, '')
          .trim();
        const name = String(item[1] ?? '')
          .replace(/\s+/g, ' ')
          .trim();
        const mark = normalizeMark(item[2]);
        const flagVal = item[3];
        const needsReview =
          flagVal === 1 || flagVal === true || flagVal === '1' || !mrn || !name;
        const note = typeof item[4] === 'string' && item[4].trim() ? item[4].trim() : undefined;
        return {
          id: createRowId(),
          pageId,
          pageIndex,
          mrn,
          name,
          mark,
          needsReview,
          note,
        };
      }

      if (item && typeof item === 'object') {
        const obj = item as Record<string, unknown>;
        const mrn = String(obj.mrn ?? obj.MRN ?? obj['Shoplot MRN'] ?? '')
          .replace(/\s+/g, '')
          .trim();
        const name = String(obj.name ?? obj.Name ?? '')
          .replace(/\s+/g, ' ')
          .trim();
        const mark = normalizeMark(obj.mark ?? obj.Mark ?? obj.circle ?? obj.status);
        const needsReview = Boolean(obj.needsReview) || !mrn || !name;
        const note = typeof obj.note === 'string' && obj.note.trim() ? obj.note.trim() : undefined;

        return {
          id: createRowId(),
          pageId,
          pageIndex,
          mrn,
          name,
          mark,
          needsReview,
          note,
        };
      }

      return null;
    })
    .filter(
      (row): row is MrnRow =>
        Boolean(row) &&
        row!.mrn.toUpperCase() !== 'SHOPLOTMRN' &&
        Boolean(row!.mrn || row!.name)
    );
}

type ThinkingMode = 'budget0' | 'minimal' | 'none';

async function callGeminiStream(
  trimmedKey: string,
  model: string,
  mimeType: string,
  base64: string,
  thinkingChain: ThinkingMode[],
  signal: AbortSignal
): Promise<Response> {
  const thinkingMode = thinkingChain[0] ?? 'none';
  const cleanModel = model.replace(/^models\//, '');
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(cleanModel)}:streamGenerateContent?alt=sse&key=${encodeURIComponent(trimmedKey)}`;

  const generationConfig: Record<string, unknown> = {
    temperature: 0,
    maxOutputTokens: 8192,
    responseMimeType: 'application/json',
  };

  if (thinkingMode === 'minimal') {
    generationConfig.thinkingConfig = { thinkingLevel: 'minimal' };
  } else if (thinkingMode === 'budget0') {
    generationConfig.thinkingConfig = { thinkingBudget: 0 };
  }

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify({
      contents: [
        {
          parts: [
            { text: EXTRACTION_PROMPT },
            {
              inlineData: {
                mimeType,
                data: base64,
              },
            },
          ],
        },
      ],
      generationConfig,
    }),
  });

  // Smart fallback if a model rejects thinkingBudget vs thinkingLevel
  if (res.status === 400 && thinkingChain.length > 1) {
    const cloneText = await res.clone().text().catch(() => '');
    const lowerErr = cloneText.toLowerCase();
    if (lowerErr.includes('thinking') || lowerErr.includes('budget') || lowerErr.includes('level')) {
      return callGeminiStream(trimmedKey, model, mimeType, base64, thinkingChain.slice(1), signal);
    }
  }

  return res;
}

function getThinkingChain(model: string): ThinkingMode[] {
  const lower = model.toLowerCase();
  if (lower.includes('gemini-3') || lower.includes('flash-latest')) {
    return ['minimal', 'budget0', 'none'];
  }
  if (lower.includes('2.5') && lower.includes('flash')) {
    return ['budget0', 'minimal', 'none'];
  }
  return ['none'];
}

async function readGeminiSseStream(
  response: Response,
  onProgress?: (stage: string) => void
): Promise<{ text: string; blockReason?: string }> {
  if (!response.body) {
    const data = await response.json();
    const text =
      data?.candidates?.[0]?.content?.parts
        ?.filter((p: { thought?: boolean }) => !p.thought)
        .map((p: { text?: string }) => p.text || '')
        .join('') || '';
    return { text: text.trim(), blockReason: data?.promptFeedback?.blockReason };
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let fullText = '';
  let blockReason: string | undefined;
  let lastReportedRows = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('data:')) continue;
      const jsonStr = trimmed.slice(5).trim();
      if (!jsonStr || jsonStr === '[DONE]') continue;

      try {
        const chunk = JSON.parse(jsonStr);
        if (chunk?.promptFeedback?.blockReason) {
          blockReason = chunk.promptFeedback.blockReason;
        }
        const parts: Array<{ text?: string; thought?: boolean }> =
          chunk?.candidates?.[0]?.content?.parts || [];
        for (const p of parts) {
          if (p.thought) continue;
          if (p.text) fullText += p.text;
        }
      } catch {
        // ignore partial/malformed SSE chunk
      }
    }

    // Count completed array rows like ],[ or ]\n to show live progress
    const approxRows = (fullText.match(/\],\s*\[/g) || []).length + (fullText.includes('[') ? 1 : 0);
    if (approxRows > lastReportedRows) {
      lastReportedRows = approxRows;
      onProgress?.(`Reading rows... (${approxRows} found)`);
    }
  }

  return { text: fullText.trim(), blockReason };
}

export async function scanSheetWithGemini(
  apiKey: string,
  imageSrc: string,
  rotation: number,
  model: GeminiModelId,
  pageId: string,
  pageIndex: number,
  onProgress?: (stage: string) => void
): Promise<{ rows: MrnRow[]; resolvedModel: string }> {
  const trimmedKey = apiKey.trim();
  if (!trimmedKey) {
    throw new Error('Please enter your free Google AI Studio API key first.');
  }

  onProgress?.('Compressing photo...');
  const { base64, mimeType } = await prepareImageForGemini(imageSrc, rotation);

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 90000);

  let usedModel = model;
  let response: Response;
  try {
    onProgress?.(`Connecting to ${usedModel}...`);
    response = await callGeminiStream(
      trimmedKey,
      usedModel,
      mimeType,
      base64,
      getThinkingChain(usedModel),
      controller.signal
    );

    // If the selected model is unavailable (404), overloaded/high-demand (500/502/503/504), or rate-limited (429),
    // automatically fail over across up to 5 other live models on the user's key
    const isRetryableModelError = (status: number) =>
      status === 404 || status === 429 || status === 500 || status === 502 || status === 503 || status === 504;

    if (isRetryableModelError(response.status)) {
      try {
        const reason =
          response.status === 503
            ? 'busy (high demand)'
            : response.status === 429
              ? 'rate-limited'
              : `HTTP ${response.status}`;
        onProgress?.(`${usedModel} ${reason}, trying another model...`);
        const liveModels = await fetchAvailableGeminiModels(trimmedKey);
        const candidates = liveModels
          .map((m) => m.id)
          .filter((id) => id !== usedModel)
          .slice(0, 5);

        for (const candidate of candidates) {
          usedModel = candidate;
          onProgress?.(`Trying ${usedModel}...`);
          response = await callGeminiStream(
            trimmedKey,
            usedModel,
            mimeType,
            base64,
            getThinkingChain(usedModel),
            controller.signal
          );
          if (!isRetryableModelError(response.status)) break;
        }
      } catch {
        // fall through to standard error handling
      }
    }

    if (!response.ok) {
      let apiMessage = '';
      try {
        const errBody = await response.json();
        apiMessage = errBody?.error?.message || '';
      } catch {
        // ignore
      }

      if (response.status === 400 || response.status === 401 || response.status === 403) {
        throw new Error(
          `Invalid or unauthorized API key (${response.status}). ${apiMessage || 'Double-check your key from Google AI Studio.'}`
        );
      }
      if (response.status === 429) {
        throw new Error(
          `Free-tier rate limit reached (429) on "${usedModel}". Wait ~30 seconds or switch to another model in Settings. ${apiMessage}`
        );
      }
      if (response.status === 404) {
        throw new Error(
          `Model "${usedModel}" returned 404. ${apiMessage || 'Open Settings and choose another model.'}`
        );
      }
      throw new Error(apiMessage || `Gemini API error (HTTP ${response.status}) on "${usedModel}".`);
    }

    onProgress?.(`Reading rows from ${usedModel}...`);
    const { text, blockReason } = await readGeminiSseStream(response, onProgress);

    if (!text) {
      throw new Error(
        blockReason
          ? `Gemini blocked the request (${blockReason}).`
          : 'Gemini returned an empty response. Please try again.'
      );
    }

    return {
      rows: parseGeminiRowsResponse(text, pageId, pageIndex),
      resolvedModel: usedModel,
    };
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error(
        `Timed out after 90s waiting on "${usedModel}". Try a Flash-Lite model in Settings or check your connection.`
      );
    }
    if (err instanceof Error) throw err;
    throw new Error('Network error while contacting Google AI Studio. Check your internet connection.');
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function exportMrnToExcel(
  rows: MrnRow[],
  options?: { filename?: string; includePageCol?: boolean }
): Promise<void> {
  const includePageCol = Boolean(options?.includePageCol);
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Haz Project — MRN Sheet Scanner';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Shoplot MRN', {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  const columns: Partial<ExcelJS.Column>[] = [
    { header: 'Shoplot MRN', key: 'mrn', width: 18 },
    { header: 'Name', key: 'name', width: 46 },
    { header: 'Mark', key: 'mark', width: 10 },
  ];

  if (includePageCol) {
    columns.push({ header: 'Page', key: 'page', width: 10 });
  }

  sheet.columns = columns;

  // Style header row
  const headerRow = sheet.getRow(1);
  headerRow.height = 24;
  headerRow.eachCell((cell, colNumber) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 11, name: 'Calibri' };
    cell.fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF2D2545' },
    };
    cell.alignment = { vertical: 'middle', horizontal: colNumber === 3 ? 'center' : 'left' };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF4B4268' } },
      bottom: { style: 'medium', color: { argb: 'FF8B5CF6' } },
      left: { style: 'thin', color: { argb: 'FF4B4268' } },
      right: { style: 'thin', color: { argb: 'FF4B4268' } },
    };
  });

  // Add data rows
  rows.forEach((row, idx) => {
    const excelRow = sheet.addRow(
      includePageCol
        ? { mrn: row.mrn, name: row.name, mark: row.mark, page: row.pageIndex + 1 }
        : { mrn: row.mrn, name: row.name, mark: row.mark }
    );

    excelRow.height = 20;

    // Keep MRN strictly as text so Excel never drops leading zeros
    const mrnCell = excelRow.getCell('mrn');
    mrnCell.numFmt = '@';
    mrnCell.alignment = { vertical: 'middle', horizontal: 'left' };

    const nameCell = excelRow.getCell('name');
    nameCell.alignment = { vertical: 'middle', horizontal: 'left' };

    const markCell = excelRow.getCell('mark');
    markCell.alignment = { vertical: 'middle', horizontal: 'center' };
    if (row.mark === 'O') {
      markCell.font = { bold: true, size: 11, name: 'Calibri', color: { argb: 'FF1E40AF' } };
    }

    if (includePageCol) {
      excelRow.getCell('page').alignment = { vertical: 'middle', horizontal: 'center' };
    }

    const isEven = idx % 2 === 1;
    excelRow.eachCell((cell) => {
      if (!cell.font) {
        cell.font = { size: 11, name: 'Calibri', color: { argb: 'FF111827' } };
      }
      if (isEven) {
        cell.fill = {
          type: 'pattern',
          pattern: 'solid',
          fgColor: { argb: 'FFF8F7FC' },
        };
      }
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFE5E7EB' } },
        bottom: { style: 'thin', color: { argb: 'FFE5E7EB' } },
        left: { style: 'thin', color: { argb: 'FFE5E7EB' } },
        right: { style: 'thin', color: { argb: 'FFE5E7EB' } },
      };
    });
  });

  // Auto-fit name column based on longest name
  const maxNameLen = rows.reduce((max, r) => Math.max(max, r.name.length), 24);
  sheet.getColumn('name').width = Math.min(Math.max(maxNameLen + 4, 30), 65);

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });

  const dateStamp = new Date().toISOString().slice(0, 10);
  const filename = options?.filename || `shoplot-mrn-${dateStamp}.xlsx`;

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function escapeCsvCell(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function exportMrnToCsv(rows: MrnRow[], includePageCol = false): void {
  const headers = includePageCol
    ? ['Shoplot MRN', 'Name', 'Mark', 'Page']
    : ['Shoplot MRN', 'Name', 'Mark'];

  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => {
      const cells = includePageCol
        ? [r.mrn, r.name, r.mark, String(r.pageIndex + 1)]
        : [r.mrn, r.name, r.mark];
      return cells.map(escapeCsvCell).join(',');
    }),
  ];

  const blob = new Blob(['\uFEFF' + lines.join('\r\n')], {
    type: 'text/csv;charset=utf-8;',
  });
  const dateStamp = new Date().toISOString().slice(0, 10);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `shoplot-mrn-${dateStamp}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function formatRowsAsTsv(rows: MrnRow[], includePageCol = false): string {
  const headers = includePageCol
    ? ['Shoplot MRN', 'Name', 'Mark', 'Page']
    : ['Shoplot MRN', 'Name', 'Mark'];

  const lines = [
    headers.join('\t'),
    ...rows.map((r) =>
      includePageCol
        ? `${r.mrn}\t${r.name}\t${r.mark}\t${r.pageIndex + 1}`
        : `${r.mrn}\t${r.name}\t${r.mark}`
    ),
  ];

  return lines.join('\n');
}
