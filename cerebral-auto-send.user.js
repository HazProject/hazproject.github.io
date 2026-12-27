// ==UserScript==
// @name         CerebralPlus Auto-Send Folder (by MRN)
// @namespace    https://cerebral.ihhmy.com/
// @version      1.0.4
// @description  Reads marked rows from Excel/CSV/pasted table, searches each MRN in CerebralPlus MRD Archive, verifies match, and clicks Send Folder automatically.
// @match        https://cerebral.ihhmy.com/cm-v2/archive*
// @match        http://cerebral.ihhmy.com/cm-v2/archive*
// @require      https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js
// @grant        none
// ==/UserScript==

(function () {
  'use strict';

  // =========================================================================
  // 1. PARSER (Excel .xlsx/.xls, CSV, or raw tab/comma paste from Excel)
  // =========================================================================
  function normalizeMrn(raw) {
    if (raw === null || raw === undefined) return '';
    return String(raw).trim().replace(/\s+/g, '');
  }

  function parseAllowedMarks(markConfig) {
    return new Set(
      String(markConfig || 'O')
        .split(',')
        .map((s) => s.trim().toUpperCase())
        .filter(Boolean)
    );
  }

  function parseRowsMatrix(rows, markConfig = 'O') {
    const allowedMarks = parseAllowedMarks(markConfig);
    if (!rows || !rows.length) return { total: 0, marked: [] };

    // Detect header row (row 0)
    const first = rows[0].map((c) => String(c ?? '').trim().toLowerCase());
    let mrnCol = first.findIndex((h) => h.includes('mrn'));
    let nameCol = first.findIndex((h) => h.includes('name') || h.includes('patient'));
    let markCol = first.findIndex((h) => h.includes('mark') || h.includes('check') || h.includes('tick'));
    let startIdx = 0;

    if (mrnCol !== -1 || markCol !== -1) {
      startIdx = 1;
      if (mrnCol === -1) mrnCol = 0;
      if (nameCol === -1) nameCol = 1;
      if (markCol === -1) markCol = 2;
    } else {
      // No header: default to A=MRN, B=Name, C=Mark
      mrnCol = 0;
      nameCol = 1;
      markCol = 2;
    }

    let total = 0;
    const marked = [];
    const seen = new Set();

    for (let i = startIdx; i < rows.length; i++) {
      const row = rows[i];
      if (!row || !row.length) continue;
      const mrn = normalizeMrn(row[mrnCol]);
      if (!mrn || !/^\d{5,}$/.test(mrn)) continue; // skip blank or non-MRN rows
      total++;
      const name = String(row[nameCol] ?? '').trim();
      const mark = String(row[markCol] ?? '').trim().toUpperCase();
      if (allowedMarks.has(mark)) {
        if (!seen.has(mrn)) {
          seen.add(mrn);
          marked.push({ rowNum: i + 1, mrn, name, mark });
        }
      }
    }

    return { total, marked };
  }

  function parsePastedText(text, markConfig = 'O') {
    const lines = String(text || '')
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .split('\n')
      .filter((l) => l.trim().length > 0);
    const delimiter = lines.some((l) => l.includes('\t')) ? '\t' : ',';
    const matrix = lines.map((line) => {
      if (delimiter === '\t') return line.split('\t');
      // Simple CSV split supporting quoted cells
      const cols = [];
      let cur = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          inQuotes = !inQuotes;
        } else if (ch === ',' && !inQuotes) {
          cols.push(cur);
          cur = '';
        } else {
          cur += ch;
        }
      }
      cols.push(cur);
      return cols;
    });
    return parseRowsMatrix(matrix, markConfig);
  }

  const NAME_STOPWORDS = new Set([
    'BIN', 'BINTI', 'BT', 'BTE', 'AL', 'AP', 'A/L', 'A/P', 'S/O', 'D/O', 'ANAK', 'AK',
    'FILE', 'FILES', 'GG', 'VOL', 'VOLUME', 'MRN', 'OLD', 'NEW',
  ]);

  function extractNameTokens(rawName) {
    if (!rawName) return [];
    const cleaned = String(rawName)
      .toUpperCase()
      .replace(/\([^)]*\)/g, ' ')         // strip ( FILE 1 2 3 ) etc.
      .replace(/\bF\d+\b/g, ' ')          // strip F1, F2, F3
      .replace(/\bV\d+\b/g, ' ')          // strip V1, V2
      .replace(/['’`]/g, '')              // CH'NG -> CHNG
      .replace(/[^A-Z0-9]+/g, ' ')        // punctuation -> space
      .trim();

    if (!cleaned) return [];
    const tokens = cleaned
      .split(/\s+/)
      .filter((t) => t.length >= 2 && !/^\d+$/.test(t) && !NAME_STOPWORDS.has(t));
    return [...new Set(tokens)];
  }

  function namesMatch(excelName, pageText) {
    const excelTokens = extractNameTokens(excelName);
    if (excelTokens.length === 0) return { ok: true, score: 1 };

    const normPage = String(pageText || '')
      .toUpperCase()
      .replace(/['’`]/g, '')
      .replace(/[^A-Z0-9]+/g, ' ');
    const pageWordSet = new Set(normPage.split(/\s+/).filter(Boolean));

    let matched = 0;
    for (const tok of excelTokens) {
      if (pageWordSet.has(tok)) matched++;
    }
    const score = matched / excelTokens.length;
    // Require >= 60% of distinctive name tokens to match (catches wrong patient even with same surname/father name)
    return { ok: score >= 0.6, score, matched, total: excelTokens.length };
  }

  // Export parser for Node unit tests when loaded outside browser
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { normalizeMrn, parseAllowedMarks, parseRowsMatrix, parsePastedText, extractNameTokens, namesMatch };
    return;
  }

  // =========================================================================
  // 2. DOM HELPERS (Angular + Angular Material + SweetAlert2)
  // =========================================================================
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function isVisible(el) {
    if (!el) return false;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || parseFloat(style.opacity) === 0) {
      return false;
    }
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  }

  async function waitFor(fn, { timeout = 8000, interval = 120 } = {}) {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      const res = fn();
      if (res) return res;
      await sleep(interval);
    }
    return null;
  }

  function setNativeInputValue(input, value) {
    const proto = Object.getPrototypeOf(input);
    const setter =
      Object.getOwnPropertyDescriptor(proto, 'value')?.set ||
      Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value')?.set;
    if (setter) setter.call(input, value);
    else input.value = value;
  }

  function dispatchAngularInput(input, value) {
    input.focus();
    setNativeInputValue(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: '0' }));
    input.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, key: '0' }));
  }

  function findMrnSearchInput() {
    return (
      document.querySelector('input[type="search"][placeholder*="MRN" i]') ||
      document.querySelector('input[placeholder*="Name surname, MRN" i]')
    );
  }

  function findButtonByText(exactText) {
    const target = exactText.trim().toLowerCase();
    const btns = [...document.querySelectorAll('button')];
    return btns.find((b) => isVisible(b) && (b.innerText || '').trim().toLowerCase() === target) || null;
  }

  function findDropdownSuggestion(mrn) {
    const selectors = [
      'ngb-typeahead-window button',
      'ngb-typeahead-window .dropdown-item',
      '.dropdown-menu.show .dropdown-item',
      '.dropdown-menu .dropdown-item',
      'mat-option',
      '.mat-autocomplete-panel mat-option',
      '.ng-dropdown-panel .ng-option',
      '[role="listbox"] [role="option"]',
      '[role="option"]',
    ];
    for (const sel of selectors) {
      const items = [...document.querySelectorAll(sel)].filter(isVisible);
      const exact = items.find((el) => (el.innerText || '').includes(mrn));
      if (exact) return exact;
    }
    return null;
  }

  function getTableRows() {
    const trs = [...document.querySelectorAll('table tbody tr, mat-table mat-row')].filter(isVisible);
    return trs;
  }

  function isLoadingIndicatorVisible() {
    const spinners = document.querySelectorAll(
      '.spinner-border, .mat-spinner, .mat-progress-spinner, .mat-progress-bar, .block-ui-wrapper.active, .ngx-spinner-overlay'
    );
    return [...spinners].some(isVisible);
  }

  function getRowCheckbox(row) {
    return row.querySelector('input[type="checkbox"]');
  }

  function isRowChecked(row) {
    const cb = getRowCheckbox(row);
    if (cb && (cb.checked || cb.getAttribute('aria-checked') === 'true')) return true;
    const mat = row.querySelector('mat-checkbox');
    return !!(mat && mat.classList.contains('mat-checkbox-checked'));
  }

  async function setRowChecked(row, shouldBeChecked) {
    const cb = getRowCheckbox(row);
    if (!cb) return false;
    if (isRowChecked(row) === shouldBeChecked) return true;

    const targets = [
      row.querySelector('mat-checkbox label.mat-checkbox-layout'),
      row.querySelector('mat-checkbox label'),
      cb,
      row.querySelector('mat-checkbox .mat-checkbox-inner-container'),
      row.querySelector('mat-checkbox'),
    ].filter(Boolean);

    // Deduplicate click targets
    const seen = new Set();
    for (const el of targets) {
      if (seen.has(el)) continue;
      seen.add(el);
      el.scrollIntoView({ block: 'center', behavior: 'instant' });
      el.click();
      const matched = await waitFor(() => isRowChecked(row) === shouldBeChecked, { timeout: 400, interval: 50 });
      if (matched) return true;
    }
    return isRowChecked(row) === shouldBeChecked;
  }

  async function uncheckAllTableRows() {
    const rows = getTableRows();
    for (const r of rows) {
      if (isRowChecked(r)) await setRowChecked(r, false);
    }
    // Also uncheck header select-all if checked
    const headerCb = document.querySelector('thead input[type="checkbox"], mat-header-row input[type="checkbox"]');
    if (headerCb && (headerCb.checked || headerCb.getAttribute('aria-checked') === 'true')) {
      const matBox = headerCb.closest('mat-checkbox');
      (matBox?.querySelector('label') || headerCb).click();
      await sleep(150);
    }
  }

  function findSwalModal() {
    const popup = document.querySelector('.swal2-popup, .modal.show .modal-content, mat-dialog-container');
    return popup && isVisible(popup) ? popup : null;
  }

  function findModalButton(modal, label) {
    const target = label.trim().toLowerCase();
    const btns = [...modal.querySelectorAll('button')].filter(isVisible);
    return btns.find((b) => (b.innerText || '').trim().toLowerCase() === target) || null;
  }

  // =========================================================================
  // 3. AUTOMATION ENGINE
  // =========================================================================
  const state = {
    queue: [],
    totalInFile: 0,
    running: false,
    paused: false,
    stopRequested: false,
    logs: [],
  };

  async function waitWhilePaused() {
    while (state.paused && !state.stopRequested) {
      await sleep(200);
    }
  }

  async function processSingleMrn(item, opts) {
    const { mrn } = item;
    const stepDelay = Math.max(200, Number(opts.delayMs) || 800);

    const searchInput = findMrnSearchInput();
    if (!searchInput) return { status: 'ERROR', detail: 'MRN search input not found on page' };

    const searchBtn = findButtonByText('Search');
    if (!searchBtn) return { status: 'ERROR', detail: 'Search button not found' };

    // 1. Clear input & type MRN (with 1 automatic retry for laggy typeahead)
    let suggestion = null;
    for (let attempt = 0; attempt < 2 && !suggestion; attempt++) {
      dispatchAngularInput(searchInput, '');
      await sleep(200);
      dispatchAngularInput(searchInput, mrn);
      suggestion = await waitFor(() => findDropdownSuggestion(mrn), { timeout: 12000, interval: 120 });
    }
    if (!suggestion) {
      return { status: 'NO_SUGGESTION', detail: 'MRN not found in patient dropdown (after retry)' };
    }
    suggestion.click();
    await sleep(Math.min(stepDelay, 500));

    // 3. Snapshot current table text, click Search, wait for load (up to 15s for laggy server)
    const prevSnapshot = getTableRows().map((r) => r.innerText).join('|');
    searchBtn.click();
    await sleep(350);

    // Wait for any spinner to finish and table to update or settle
    await waitFor(
      () => {
        if (isLoadingIndicatorVisible()) return false;
        const rows = getTableRows();
        const curSnap = rows.map((r) => r.innerText).join('|');
        const hasMrn = rows.some((r) => (r.innerText || '').includes(mrn));
        return hasMrn || curSnap !== prevSnapshot;
      },
      { timeout: 15000, interval: 150 }
    );
    await sleep(stepDelay);

    // 4. Find matching rows
    const allRows = getTableRows();
    let matchingRows = allRows.filter((r) => (r.innerText || '').includes(mrn));
    if (matchingRows.length === 0) {
      return { status: 'NOT_FOUND', detail: 'No archive request rows returned for MRN' };
    }

    if (opts.onlyInMedicalRecord) {
      const inMrdRows = matchingRows.filter((r) => /in medical record/i.test(r.innerText || ''));
      if (inMrdRows.length === 0) {
        return { status: 'SKIPPED_STATUS', detail: 'Row(s) found, but none are "In Medical Record"' };
      }
      matchingRows = inMrdRows;
    }

    if (opts.skipMultiple && matchingRows.length > 1) {
      return { status: 'MULTIPLE_ROWS', detail: `${matchingRows.length} matching rows found — skipped for safety` };
    }

    const targetRow = matchingRows[0];

    // 4b. Cross-check patient name against Excel Col B (if enabled & name provided)
    if (opts.verifyName && item.name) {
      const rowText = (targetRow.innerText || '').trim();
      const check = namesMatch(item.name, rowText);
      if (!check.ok) {
        return {
          status: 'NAME_MISMATCH',
          detail: `Excel "${item.name}" did not match row (${check.matched}/${check.total} words)`,
        };
      }
    }

    // 5. Ensure only this single row is checked
    await uncheckAllTableRows();
    await sleep(150);
    const checkedOk = await setRowChecked(targetRow, true);
    if (!checkedOk) {
      return { status: 'ERROR', detail: 'Could not tick row checkbox' };
    }
    await sleep(250);

    // 6. Click Send Folder
    const sendBtn = findButtonByText('Send Folder');
    if (!sendBtn || sendBtn.disabled) {
      await setRowChecked(targetRow, false);
      return { status: 'ERROR', detail: 'Send Folder button missing or disabled' };
    }
    sendBtn.click();

    // 7. Wait for SweetAlert2 confirmation popup (up to 12s for laggy server)
    const modal = await waitFor(findSwalModal, { timeout: 12000, interval: 120 });
    if (!modal) {
      await setRowChecked(targetRow, false);
      return { status: 'ERROR', detail: 'Confirmation popup did not appear' };
    }

    const modalText = (modal.innerText || '').trim();
    if (!/send\s+1\s+folder/i.test(modalText)) {
      const dismissBtn =
        findModalButton(modal, 'Cancel') ||
        modal.querySelector('.swal2-cancel') ||
        findModalButton(modal, 'OK') ||
        findModalButton(modal, 'Ok') ||
        findModalButton(modal, 'Close') ||
        modal.querySelector('.swal2-confirm');
      if (dismissBtn) dismissBtn.click();
      await waitFor(() => !findSwalModal(), { timeout: 3000, interval: 100 });
      await setRowChecked(targetRow, false);
      return { status: 'CANNOT_SEND', detail: modalText.replace(/\s+/g, ' ').slice(0, 120) };
    }

    await sleep(250);

    if (opts.dryRun) {
      const cancelBtn = findModalButton(modal, 'Cancel') || modal.querySelector('.swal2-cancel');
      if (cancelBtn) cancelBtn.click();
      await waitFor(() => !findSwalModal(), { timeout: 3000, interval: 100 });
      await setRowChecked(targetRow, false);
      return { status: 'DRY_RUN_OK', detail: 'Matched, ticked, opened popup, clicked Cancel' };
    }

    // LIVE SEND
    const yesBtn = findModalButton(modal, 'Yes') || modal.querySelector('.swal2-confirm');
    if (!yesBtn) {
      return { status: 'ERROR', detail: 'Yes button not found in confirmation popup' };
    }
    yesBtn.click();

    // Wait for modal to close (or change to a follow-up OK modal)
    await sleep(500);
    await waitFor(
      () => {
        const m = findSwalModal();
        if (!m) return true;
        // Auto-dismiss follow-up "OK" alert if CerebralPlus shows one
        const okBtn = findModalButton(m, 'OK') || findModalButton(m, 'Ok');
        if (okBtn && !/are you sure/i.test(m.innerText || '')) {
          okBtn.click();
          return false;
        }
        return false;
      },
      { timeout: 12000, interval: 200 }
    );

    await sleep(stepDelay);
    return { status: 'SENT', detail: 'Confirmed Yes on Send Folder' };
  }

  // =========================================================================
  // 4. FLOATING UI PANEL
  // =========================================================================
  function injectUI() {
    if (document.getElementById('n3on-cerebral-panel')) return;

    const panel = document.createElement('div');
    panel.id = 'n3on-cerebral-panel';
    panel.style.cssText = `
      position: fixed;
      top: 64px;
      right: 16px;
      width: 340px;
      max-height: 85vh;
      background: #141923;
      color: #e6edf3;
      border: 1px solid #2f3b52;
      border-radius: 10px;
      box-shadow: 0 12px 32px rgba(0,0,0,0.55);
      font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif;
      font-size: 12px;
      z-index: 999999;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    `;

    panel.innerHTML = `
      <div id="n3on-header" style="display:flex;align-items:center;justify-content:space-between;padding:8px 12px;background:#1e2636;border-bottom:1px solid #2f3b52;cursor:move;user-select:none;">
        <strong style="color:#60a5fa;letter-spacing:0.3px;">CerebralPlus Auto-Send</strong>
        <button id="n3on-toggle-min" style="background:#2d3748;color:#e6edf3;border:none;border-radius:4px;padding:2px 8px;cursor:pointer;font-size:11px;">Hide</button>
      </div>
      <div id="n3on-body" style="padding:10px 12px;display:flex;flex-direction:column;gap:8px;overflow-y:auto;">
        <div>
          <label style="display:block;color:#94a3b8;margin-bottom:4px;">1. Upload Excel (.xlsx/.csv) or Paste from Excel:</label>
          <input id="n3on-file" type="file" accept=".xlsx,.xls,.csv,.tsv,.txt" style="width:100%;font-size:11px;color:#cbd5e1;margin-bottom:6px;" />
          <textarea id="n3on-paste" rows="3" placeholder="Or paste rows directly from Excel (MRN | Name | Mark)..." style="width:100%;box-sizing:border-box;background:#0d1117;color:#e6edf3;border:1px solid #30363d;border-radius:6px;padding:6px;font-family:monospace;font-size:11px;resize:vertical;"></textarea>
        </div>

        <div style="display:flex;gap:8px;align-items:center;">
          <label style="color:#94a3b8;white-space:nowrap;">Mark value:</label>
          <input id="n3on-mark" type="text" value="O" style="width:65px;background:#0d1117;color:#e6edf3;border:1px solid #30363d;border-radius:4px;padding:3px 6px;font-size:11px;" />
          <label style="color:#94a3b8;white-space:nowrap;margin-left:auto;">Delay (ms):</label>
          <input id="n3on-delay" type="number" value="800" min="200" step="100" style="width:65px;background:#0d1117;color:#e6edf3;border:1px solid #30363d;border-radius:4px;padding:3px 6px;font-size:11px;" />
        </div>

        <div id="n3on-summary" style="background:#0d1117;border:1px solid #263042;border-radius:6px;padding:6px 8px;color:#93c5fd;">
          No data loaded yet.
        </div>

        <div style="display:flex;flex-direction:column;gap:4px;color:#cbd5e1;">
          <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
            <input id="n3on-dryrun" type="checkbox" checked />
            <span><strong style="color:#fbbf24;">Dry Run</strong> (clicks Cancel on popup — safe test)</span>
          </label>
          <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
            <input id="n3on-inmrd" type="checkbox" checked />
            <span>Only "In Medical Record" rows</span>
          </label>
          <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
            <input id="n3on-skipmulti" type="checkbox" checked />
            <span>Skip if &gt;1 row matches MRN</span>
          </label>
          <label style="display:flex;align-items:center;gap:6px;cursor:pointer;">
            <input id="n3on-verifyname" type="checkbox" checked />
            <span>Verify patient name matches Excel</span>
          </label>
        </div>

        <div style="display:flex;gap:6px;">
          <button id="n3on-start" style="flex:1;background:#2563eb;color:#fff;border:none;border-radius:6px;padding:7px;font-weight:600;cursor:pointer;">Start</button>
          <button id="n3on-pause" disabled style="background:#475569;color:#fff;border:none;border-radius:6px;padding:7px 10px;cursor:pointer;">Pause</button>
          <button id="n3on-stop" disabled style="background:#dc2626;color:#fff;border:none;border-radius:6px;padding:7px 10px;cursor:pointer;">Stop</button>
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;gap:4px;flex-wrap:wrap;">
          <span id="n3on-progress" style="color:#94a3b8;">Idle</span>
          <div style="display:flex;gap:4px;">
            <button id="n3on-copy-unsent" style="background:#3b2f16;color:#fbbf24;border:1px solid #6b4f1d;border-radius:4px;padding:2px 6px;cursor:pointer;font-size:11px;">Copy Unsent</button>
            <button id="n3on-export-unsent" style="background:#3b1d1d;color:#fca5a5;border:1px solid #7f1d1d;border-radius:4px;padding:2px 6px;cursor:pointer;font-size:11px;">Unsent CSV</button>
            <button id="n3on-export" style="background:#1e293b;color:#93c5fd;border:1px solid #334155;border-radius:4px;padding:2px 6px;cursor:pointer;font-size:11px;">All CSV</button>
          </div>
        </div>

        <div id="n3on-log" style="height:170px;overflow-y:auto;background:#0b0f17;border:1px solid #263042;border-radius:6px;padding:6px;font-family:monospace;font-size:11px;line-height:1.45;"></div>
      </div>
    `;

    document.body.appendChild(panel);

    // Drag support
    const header = panel.querySelector('#n3on-header');
    let dragging = false, startX = 0, startY = 0, origLeft = 0, origTop = 0;
    header.addEventListener('mousedown', (e) => {
      if (e.target.id === 'n3on-toggle-min') return;
      dragging = true;
      const rect = panel.getBoundingClientRect();
      startX = e.clientX;
      startY = e.clientY;
      origLeft = rect.left;
      origTop = rect.top;
      panel.style.right = 'auto';
      panel.style.left = origLeft + 'px';
      panel.style.top = origTop + 'px';
    });
    window.addEventListener('mousemove', (e) => {
      if (!dragging) return;
      panel.style.left = Math.max(0, origLeft + (e.clientX - startX)) + 'px';
      panel.style.top = Math.max(0, origTop + (e.clientY - startY)) + 'px';
    });
    window.addEventListener('mouseup', () => { dragging = false; });

    const bodyEl = panel.querySelector('#n3on-body');
    const toggleMinBtn = panel.querySelector('#n3on-toggle-min');
    const fileInput = panel.querySelector('#n3on-file');
    const pasteArea = panel.querySelector('#n3on-paste');
    const markInput = panel.querySelector('#n3on-mark');
    const delayInput = panel.querySelector('#n3on-delay');
    const summaryEl = panel.querySelector('#n3on-summary');
    const dryRunCb = panel.querySelector('#n3on-dryrun');
    const inMrdCb = panel.querySelector('#n3on-inmrd');
    const skipMultiCb = panel.querySelector('#n3on-skipmulti');
    const verifyNameCb = panel.querySelector('#n3on-verifyname');
    const startBtn = panel.querySelector('#n3on-start');
    const pauseBtn = panel.querySelector('#n3on-pause');
    const stopBtn = panel.querySelector('#n3on-stop');
    const progressEl = panel.querySelector('#n3on-progress');
    const copyUnsentBtn = panel.querySelector('#n3on-copy-unsent');
    const exportUnsentBtn = panel.querySelector('#n3on-export-unsent');
    const exportBtn = panel.querySelector('#n3on-export');
    const logEl = panel.querySelector('#n3on-log');

    let lastMatrix = null;

    toggleMinBtn.addEventListener('click', () => {
      const hidden = bodyEl.style.display === 'none';
      bodyEl.style.display = hidden ? 'flex' : 'none';
      toggleMinBtn.textContent = hidden ? 'Hide' : 'Show';
    });

    function addLog(text, color = '#cbd5e1') {
      const div = document.createElement('div');
      div.style.color = color;
      div.textContent = text;
      logEl.appendChild(div);
      logEl.scrollTop = logEl.scrollHeight;
    }

    function refreshParsedData() {
      const markVal = markInput.value || 'O';
      let res = { total: 0, marked: [] };
      if (lastMatrix) {
        res = parseRowsMatrix(lastMatrix, markVal);
      } else if (pasteArea.value.trim()) {
        res = parsePastedText(pasteArea.value, markVal);
      }
      state.totalInFile = res.total;
      state.queue = res.marked;
      if (res.total === 0) {
        summaryEl.textContent = 'No valid MRNs loaded.';
      } else {
        summaryEl.textContent = `Loaded ${res.total} rows → ${res.marked.length} marked "${markVal}" ready.`;
      }
    }

    fileInput.addEventListener('change', async (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      pasteArea.value = '';
      try {
        if (/\.xlsx?$/i.test(file.name)) {
          if (typeof XLSX === 'undefined') {
            addLog('ERROR: SheetJS CDN blocked — copy-paste rows from Excel into the box instead.', '#f87171');
            return;
          }
          const buf = await file.arrayBuffer();
          const wb = XLSX.read(buf, { type: 'array' });
          const ws = wb.Sheets[wb.SheetNames[0]];
          lastMatrix = XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '' });
        } else {
          const txt = await file.text();
          lastMatrix = null;
          pasteArea.value = txt;
        }
        refreshParsedData();
        addLog(`Loaded file: ${file.name} (${state.queue.length} marked)`, '#60a5fa');
      } catch (err) {
        addLog(`File parse error: ${err.message}`, '#f87171');
      }
    });

    pasteArea.addEventListener('input', () => {
      lastMatrix = null;
      refreshParsedData();
    });
    markInput.addEventListener('input', refreshParsedData);

    pauseBtn.addEventListener('click', () => {
      if (!state.running) return;
      state.paused = !state.paused;
      pauseBtn.textContent = state.paused ? 'Resume' : 'Pause';
      addLog(state.paused ? '--- PAUSED ---' : '--- RESUMED ---', '#fbbf24');
    });

    stopBtn.addEventListener('click', () => {
      if (!state.running) return;
      state.stopRequested = true;
      state.paused = false;
      addLog('--- STOP REQUESTED ---', '#f87171');
    });

    function downloadCsv(records, prefix) {
      if (!records.length) {
        addLog(`Nothing to export for ${prefix}.`, '#fbbf24');
        return;
      }
      const header = 'MRN,Name,Status,Detail,Timestamp\n';
      const rows = records
        .map((l) => [l.mrn, l.name, l.status, l.detail, l.ts].map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(','))
        .join('\n');
      const blob = new Blob([header + rows], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${prefix}-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    }

    function getUnsentLogs() {
      return state.logs.filter((l) => l.status !== 'SENT' && l.status !== 'DRY_RUN_OK');
    }

    exportBtn.addEventListener('click', () => downloadCsv(state.logs, 'cerebral-all'));
    exportUnsentBtn.addEventListener('click', () => downloadCsv(getUnsentLogs(), 'cerebral-unsent'));
    copyUnsentBtn.addEventListener('click', async () => {
      const unsent = getUnsentLogs();
      if (!unsent.length) {
        addLog('No unsent MRNs to copy.', '#4ade80');
        return;
      }
      const tsv = ['MRN\tName\tStatus\tReason', ...unsent.map((l) => `${l.mrn}\t${l.name}\t${l.status}\t${l.detail}`)].join('\n');
      try {
        await navigator.clipboard.writeText(tsv);
        addLog(`Copied ${unsent.length} unsent MRNs to clipboard (paste straight into Excel).`, '#fbbf24');
      } catch {
        addLog('Clipboard blocked — use "Unsent CSV" button instead.', '#f87171');
      }
    });

    startBtn.addEventListener('click', async () => {
      if (state.running) return;
      refreshParsedData();
      if (!state.queue.length) {
        addLog('Nothing to run — load Excel or paste rows first.', '#fbbf24');
        return;
      }

      const opts = {
        dryRun: dryRunCb.checked,
        onlyInMedicalRecord: inMrdCb.checked,
        skipMultiple: skipMultiCb.checked,
        verifyName: verifyNameCb.checked,
        delayMs: Number(delayInput.value) || 800,
      };

      if (!opts.dryRun) {
        const ok = window.confirm(
          `LIVE MODE: About to send up to ${state.queue.length} folders in CerebralPlus.\n\nClick OK to proceed, or Cancel to switch back to Dry Run.`
        );
        if (!ok) return;
      }

      state.running = true;
      state.paused = false;
      state.stopRequested = false;
      state.logs = [];
      logEl.innerHTML = '';

      startBtn.disabled = true;
      pauseBtn.disabled = false;
      stopBtn.disabled = false;
      pauseBtn.textContent = 'Pause';

      addLog(`Started ${opts.dryRun ? '[DRY RUN]' : '[LIVE]'} — ${state.queue.length} MRNs`, '#60a5fa');

      let okCount = 0;
      let skipCount = 0;

      for (let i = 0; i < state.queue.length; i++) {
        await waitWhilePaused();
        if (state.stopRequested) break;

        const item = state.queue[i];
        progressEl.textContent = `${i + 1} / ${state.queue.length} (${item.mrn})`;

        let result;
        try {
          result = await processSingleMrn(item, opts);
        } catch (err) {
          result = { status: 'EXCEPTION', detail: err.message };
        }

        const ts = new Date().toLocaleTimeString();
        state.logs.push({ mrn: item.mrn, name: item.name, status: result.status, detail: result.detail, ts });

        const isSuccess = result.status === 'SENT' || result.status === 'DRY_RUN_OK';
        if (isSuccess) okCount++;
        else skipCount++;

        const color = isSuccess ? '#4ade80' : result.status.startsWith('SKIP') || result.status === 'NOT_FOUND' || result.status === 'MULTIPLE_ROWS' ? '#fbbf24' : '#f87171';
        addLog(`[${i + 1}/${state.queue.length}] ${item.mrn} → ${result.status}: ${result.detail}`, color);
      }

      state.running = false;
      startBtn.disabled = false;
      pauseBtn.disabled = true;
      stopBtn.disabled = true;
      progressEl.textContent = `Done: ${okCount} OK, ${skipCount} skipped/err`;
      addLog(`=== FINISHED: ${okCount} OK, ${skipCount} skipped/err ===`, '#60a5fa');
    });
  }

  // Wait for Angular app to render, then inject panel
  const boot = setInterval(() => {
    if (document.body) {
      injectUI();
      clearInterval(boot);
    }
  }, 500);
})();
