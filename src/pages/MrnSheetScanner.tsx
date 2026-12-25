import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Camera,
  Check,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  KeyRound,
  Loader2,
  Plus,
  RefreshCw,
  RotateCw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  createPageId,
  createRowId,
  DEFAULT_GEMINI_MODELS,
  exportMrnToCsv,
  exportMrnToExcel,
  fetchAvailableGeminiModels,
  formatRowsAsTsv,
  GeminiModelId,
  GeminiModelOption,
  MrnRow,
  ScannedPage,
  scanSheetWithGemini,
  STORAGE_KEY_API,
  STORAGE_KEY_MODEL,
} from '../utils/mrnScanner';
import './mrnSheetScanner.css';

type FilterMode = 'all' | 'marked' | 'blank' | 'flagged';

export default function MrnSheetScanner() {
  const navigate = useNavigate();

  // API key & model state (stored only in browser localStorage)
  const [apiKey, setApiKey] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_KEY_API) || '';
    } catch {
      return '';
    }
  });
  const [keyDraft, setKeyDraft] = useState<string>(apiKey);
  const [showKey, setShowKey] = useState(false);
  const [keyExpanded, setKeyExpanded] = useState<boolean>(() => !apiKey);
  const [availableModels, setAvailableModels] = useState<GeminiModelOption[]>(DEFAULT_GEMINI_MODELS);
  const [isLoadingModels, setIsLoadingModels] = useState(false);
  const [modelStatusText, setModelStatusText] = useState<string>('');
  const [model, setModel] = useState<GeminiModelId>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY_MODEL);
      if (saved) return saved;
    } catch {
      // ignore
    }
    return DEFAULT_GEMINI_MODELS[0].id;
  });

  // Pages & extracted rows
  const [pages, setPages] = useState<ScannedPage[]>([]);
  const [rows, setRows] = useState<MrnRow[]>([]);
  const [activePageId, setActivePageId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isScanningAll, setIsScanningAll] = useState(false);
  const [scanProgress, setScanProgress] = useState<string>('');
  const [scanSeconds, setScanSeconds] = useState<number>(0);
  const [globalError, setGlobalError] = useState<string | null>(null);

  // Viewer & table controls
  const [zoom, setZoom] = useState<number>(1);
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [onlyCurrentPage, setOnlyCurrentPage] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [includePageCol, setIncludePageCol] = useState(false);
  const [copiedFeedback, setCopiedFeedback] = useState(false);
  const [isExporting, setIsExporting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  // Clean up object URLs on unmount
  const pagesRef = useRef<ScannedPage[]>([]);
  pagesRef.current = pages;
  useEffect(() => {
    return () => {
      pagesRef.current.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    };
  }, []);

  const refreshModelsForKey = async (keyToUse: string) => {
    if (!keyToUse.trim()) return;
    setIsLoadingModels(true);
    setModelStatusText('Loading available models...');
    try {
      const liveModels = await fetchAvailableGeminiModels(keyToUse);
      setAvailableModels(liveModels);
      setModelStatusText(`Loaded ${liveModels.length} live models from your key`);
      setModel((current) => {
        const stillValid =
          current !== 'gemini-flash-latest' && liveModels.some((m) => m.id === current);
        const next = stillValid ? current : liveModels[0].id;
        try {
          localStorage.setItem(STORAGE_KEY_MODEL, next);
        } catch {
          // ignore
        }
        return next;
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load models';
      setModelStatusText(msg);
    } finally {
      setIsLoadingModels(false);
    }
  };

  useEffect(() => {
    if (apiKey) {
      refreshModelsForKey(apiKey);
    }
  }, [apiKey]);

  const handleSaveKey = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = keyDraft.trim();
    setApiKey(trimmed);
    setKeyDraft(trimmed);
    try {
      if (trimmed) {
        localStorage.setItem(STORAGE_KEY_API, trimmed);
      } else {
        localStorage.removeItem(STORAGE_KEY_API);
      }
    } catch {
      // ignore storage errors
    }
    if (trimmed) {
      setKeyExpanded(false);
      setGlobalError(null);
      refreshModelsForKey(trimmed);
    }
  };

  const handleClearKey = () => {
    setApiKey('');
    setKeyDraft('');
    setKeyExpanded(true);
    try {
      localStorage.removeItem(STORAGE_KEY_API);
    } catch {
      // ignore
    }
  };

  const handleModelChange = (nextModel: GeminiModelId) => {
    setModel(nextModel);
    try {
      localStorage.setItem(STORAGE_KEY_MODEL, nextModel);
    } catch {
      // ignore
    }
  };

  const addFiles = (fileList: FileList | File[]) => {
    const imageFiles = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
    if (imageFiles.length === 0) {
      setGlobalError('Please upload image files (JPG, PNG, HEIC, WebP).');
      return;
    }
    setGlobalError(null);

    const newPages: ScannedPage[] = imageFiles.map((file) => ({
      id: createPageId(),
      fileName: file.name,
      previewUrl: URL.createObjectURL(file),
      rotation: 0,
      status: 'pending',
      rowCount: 0,
    }));

    setPages((prev) => {
      const updated = [...prev, ...newPages];
      if (!activePageId && newPages[0]) {
        setActivePageId(newPages[0].id);
      }
      return updated;
    });
  };

  const scanSinglePage = async (targetPage: ScannedPage, pageIndex: number) => {
    const activeKey = (apiKey || keyDraft).trim();
    if (!activeKey) {
      setKeyExpanded(true);
      setGlobalError('Enter your free Google AI Studio API key above before scanning.');
      return;
    }

    if (!apiKey && keyDraft.trim()) {
      setApiKey(keyDraft.trim());
      try {
        localStorage.setItem(STORAGE_KEY_API, keyDraft.trim());
      } catch {
        // ignore
      }
    }

    setGlobalError(null);
    setScanSeconds(0);
    setScanProgress('Starting scan...');
    const startedAt = Date.now();
    const timer = window.setInterval(() => {
      setScanSeconds(Math.floor((Date.now() - startedAt) / 1000));
    }, 500);

    setPages((prev) =>
      prev.map((p) => (p.id === targetPage.id ? { ...p, status: 'scanning', error: undefined } : p))
    );

    try {
      const { rows: extracted, resolvedModel } = await scanSheetWithGemini(
        activeKey,
        targetPage.previewUrl,
        targetPage.rotation,
        model,
        targetPage.id,
        pageIndex,
        (stage) => setScanProgress(stage)
      );

      if (resolvedModel && resolvedModel !== model) {
        handleModelChange(resolvedModel);
        refreshModelsForKey(activeKey);
      }

      setRows((prev) => {
        const withoutOld = prev.filter((r) => r.pageId !== targetPage.id);
        const combined = [...withoutOld, ...extracted];
        // Keep rows grouped in page order
        const pageOrder = new Map(pagesRef.current.map((p, idx) => [p.id, idx]));
        return combined.sort((a, b) => {
          const pa = pageOrder.get(a.pageId) ?? a.pageIndex;
          const pb = pageOrder.get(b.pageId) ?? b.pageIndex;
          return pa - pb;
        });
      });

      setPages((prev) =>
        prev.map((p) =>
          p.id === targetPage.id
            ? { ...p, status: 'done', rowCount: extracted.length, error: undefined }
            : p
        )
      );
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to scan this page.';
      setPages((prev) =>
        prev.map((p) => (p.id === targetPage.id ? { ...p, status: 'error', error: message } : p))
      );
    } finally {
      window.clearInterval(timer);
      setScanProgress('');
    }
  };

  const handleScanAllPending = async () => {
    const targets = pages
      .map((p, idx) => ({ page: p, idx }))
      .filter(({ page }) => page.status === 'pending' || page.status === 'error');

    if (targets.length === 0) return;
    setIsScanningAll(true);
    try {
      for (let i = 0; i < targets.length; i++) {
        const { page, idx } = targets[i];
        if (i > 0) {
          setScanProgress('Cooling down 2s before next page...');
          await new Promise((r) => setTimeout(r, 2000));
        }
        setActivePageId(page.id);
        await scanSinglePage(page, idx);
      }
    } finally {
      setIsScanningAll(false);
    }
  };

  const handleRotateActive = () => {
    if (!activePageId) return;
    setPages((prev) =>
      prev.map((p) => (p.id === activePageId ? { ...p, rotation: (p.rotation + 90) % 360 } : p))
    );
  };

  const handleRemovePage = (pageId: string) => {
    const pageToRemove = pages.find((p) => p.id === pageId);
    if (pageToRemove) {
      URL.revokeObjectURL(pageToRemove.previewUrl);
    }
    const remaining = pages.filter((p) => p.id !== pageId);
    setPages(remaining);
    setRows((prev) => prev.filter((r) => r.pageId !== pageId));
    if (activePageId === pageId) {
      setActivePageId(remaining[0]?.id ?? null);
    }
  };

  const handleClearAll = () => {
    pages.forEach((p) => URL.revokeObjectURL(p.previewUrl));
    setPages([]);
    setRows([]);
    setActivePageId(null);
    setSearchQuery('');
    setFilterMode('all');
    setGlobalError(null);
  };

  // Row mutations
  const updateRow = (rowId: string, patch: Partial<MrnRow>) => {
    setRows((prev) => prev.map((r) => (r.id === rowId ? { ...r, ...patch } : r)));
  };

  const toggleRowMark = (rowId: string) => {
    setRows((prev) =>
      prev.map((r) => (r.id === rowId ? { ...r, mark: r.mark === 'O' ? '' : 'O' } : r))
    );
  };

  const deleteRow = (rowId: string) => {
    setRows((prev) => prev.filter((r) => r.id !== rowId));
  };

  const addBlankRow = () => {
    const targetPageIndex = Math.max(
      0,
      pages.findIndex((p) => p.id === activePageId)
    );
    const targetPageId = activePageId || pages[0]?.id || 'manual';
    const newRow: MrnRow = {
      id: createRowId(),
      pageId: targetPageId,
      pageIndex: targetPageIndex,
      mrn: '',
      name: '',
      mark: '',
      needsReview: false,
    };
    setRows((prev) => [...prev, newRow]);
  };

  const activePageIndex = useMemo(
    () => pages.findIndex((p) => p.id === activePageId),
    [pages, activePageId]
  );
  const activePage = activePageIndex >= 0 ? pages[activePageIndex] : null;

  // Derived stats
  const stats = useMemo(() => {
    const scope = onlyCurrentPage && activePageId ? rows.filter((r) => r.pageId === activePageId) : rows;
    const marked = scope.filter((r) => r.mark === 'O').length;
    const flagged = scope.filter((r) => r.needsReview).length;
    return {
      total: scope.length,
      marked,
      blank: scope.length - marked,
      flagged,
    };
  }, [rows, onlyCurrentPage, activePageId]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rows.filter((row) => {
      if (onlyCurrentPage && activePageId && row.pageId !== activePageId) return false;
      if (filterMode === 'marked' && row.mark !== 'O') return false;
      if (filterMode === 'blank' && row.mark !== '') return false;
      if (filterMode === 'flagged' && !row.needsReview) return false;
      if (q && !row.mrn.toLowerCase().includes(q) && !row.name.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [rows, onlyCurrentPage, activePageId, filterMode, searchQuery]);

  const pendingCount = useMemo(
    () => pages.filter((p) => p.status === 'pending' || p.status === 'error').length,
    [pages]
  );

  const handleExportExcel = async () => {
    if (rows.length === 0) return;
    setIsExporting(true);
    try {
      await exportMrnToExcel(rows, {
        includePageCol: pages.length > 1 && includePageCol,
      });
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportCsv = () => {
    if (rows.length === 0) return;
    exportMrnToCsv(rows, pages.length > 1 && includePageCol);
  };

  const handleCopyTsv = async () => {
    if (rows.length === 0) return;
    const tsv = formatRowsAsTsv(rows, pages.length > 1 && includePageCol);
    try {
      await navigator.clipboard.writeText(tsv);
      setCopiedFeedback(true);
      setTimeout(() => setCopiedFeedback(false), 2000);
    } catch {
      setGlobalError('Could not access clipboard. Use Export Excel or CSV instead.');
    }
  };

  const activeModelMeta =
    availableModels.find((m) => m.id === model) || {
      id: model,
      label: model,
      hint: 'Active Gemini model',
    };

  return (
    <div className="mrn-scanner-page">
      <div className="ms-top-bar">
        <button type="button" className="ms-back-btn" onClick={() => navigate('/')}>
          ← Back to Projects
        </button>
        <div className="ms-badges">
          <span className="ms-badge">Gemini Vision</span>
          <span className="ms-badge ms-badge-alt">ExcelJS</span>
        </div>
      </div>

      <header className="ms-header">
        <div className="ms-icon">📸</div>
        <h1 className="ms-title">MRN Sheet Scanner</h1>
        <p className="ms-subtitle">
          Snap or upload photos of printed <strong>Shoplot MRN</strong> lists — automatically extracts
          MRN, Name, and hand-drawn circles as <strong>O</strong> straight to Excel.
        </p>
      </header>

      {/* API Key & Model Card */}
      <section className="ms-card ms-key-card">
        <div className="ms-key-header">
          <div className="ms-key-title-wrap">
            <KeyRound size={18} className="ms-accent-icon" />
            <div>
              <h2>Google AI Studio API Key</h2>
              <p className="ms-muted">
                {apiKey
                  ? `Saved locally in this browser · Model: ${activeModelMeta.label}`
                  : 'Free tier (~100–250 sheets/day, no credit card). Stored only in your browser.'}
              </p>
            </div>
          </div>

          <div className="ms-key-header-actions">
            {apiKey && (
              <span className="ms-status-pill ms-status-done">
                <Check size={13} /> Ready
              </span>
            )}
            <button
              type="button"
              className="ms-btn ms-btn-ghost ms-btn-sm"
              onClick={() => setKeyExpanded((v) => !v)}
            >
              {keyExpanded ? 'Hide' : 'Settings'}
            </button>
          </div>
        </div>

        {keyExpanded && (
          <form className="ms-key-form" onSubmit={handleSaveKey}>
            <div className="ms-key-row">
              <div className="ms-input-wrap">
                <input
                  type={showKey ? 'text' : 'password'}
                  className="ms-input"
                  placeholder="Paste your AIza... key from Google AI Studio"
                  value={keyDraft}
                  onChange={(e) => setKeyDraft(e.target.value)}
                  autoComplete="off"
                />
                <button
                  type="button"
                  className="ms-icon-btn"
                  onClick={() => setShowKey((s) => !s)}
                  title={showKey ? 'Hide key' : 'Show key'}
                >
                  {showKey ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>

              <select
                className="ms-select"
                value={model}
                onChange={(e) => handleModelChange(e.target.value as GeminiModelId)}
                aria-label="Gemini model"
                disabled={isLoadingModels}
              >
                {availableModels.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>

              <button type="submit" className="ms-btn ms-btn-primary">
                Save Key
              </button>

              {apiKey && (
                <button type="button" className="ms-btn ms-btn-danger-ghost" onClick={handleClearKey}>
                  Clear
                </button>
              )}
            </div>

            <div className="ms-key-footer">
              <span>
                Need a free key?{' '}
                <a
                  href="https://aistudio.google.com/apikey"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ms-link"
                >
                  Get one at Google AI Studio ↗
                </a>
              </span>
              <span className="ms-muted">{modelStatusText || activeModelMeta.hint}</span>
            </div>
          </form>
        )}
      </section>

      {globalError && (
        <div className="ms-alert ms-alert-error" role="alert">
          <AlertTriangle size={18} />
          <span>{globalError}</span>
        </div>
      )}

      {/* Upload Dropzone */}
      <section
        className={`ms-card ms-dropzone ${isDragging ? 'ms-dropzone-active' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          if (e.dataTransfer.files?.length) {
            addFiles(e.dataTransfer.files);
          }
        }}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files?.length) addFiles(e.target.files);
            e.target.value = '';
          }}
        />
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          hidden
          onChange={(e) => {
            if (e.target.files?.length) addFiles(e.target.files);
            e.target.value = '';
          }}
        />

        <div className="ms-dropzone-content">
          <div className="ms-dropzone-icon">
            <Upload size={26} />
          </div>
          <div>
            <h3>Drop MRN sheet photos here</h3>
            <p className="ms-muted">
              Supports single or multiple pages (JPG, PNG, WebP). Any hand-drawn circle in the last
              column becomes <strong>O</strong>.
            </p>
          </div>
          <div className="ms-dropzone-actions">
            <button
              type="button"
              className="ms-btn ms-btn-primary"
              onClick={() => fileInputRef.current?.click()}
            >
              <Upload size={16} /> Choose Photos
            </button>
            <button
              type="button"
              className="ms-btn ms-btn-secondary"
              onClick={() => cameraInputRef.current?.click()}
            >
              <Camera size={16} /> Take Photo
            </button>
          </div>
        </div>
      </section>

      {/* Pages Strip */}
      {pages.length > 0 && (
        <section className="ms-card ms-pages-bar">
          <div className="ms-pages-bar-head">
            <div className="ms-pages-title">
              <strong>Uploaded Pages ({pages.length})</strong>
              <span className="ms-muted">Click a page to inspect it alongside the table</span>
            </div>
            <div className="ms-pages-actions">
              {pendingCount > 0 && (
                <button
                  type="button"
                  className="ms-btn ms-btn-primary"
                  disabled={isScanningAll}
                  onClick={handleScanAllPending}
                >
                  {isScanningAll ? (
                    <>
                      <Loader2 size={16} className="ms-spin" /> Scanning...
                    </>
                  ) : (
                    <>
                      <Sparkles size={16} /> Scan {pendingCount === 1 ? 'Page' : `All (${pendingCount})`}
                    </>
                  )}
                </button>
              )}
              <button
                type="button"
                className="ms-btn ms-btn-danger-ghost ms-btn-sm"
                onClick={handleClearAll}
              >
                <Trash2 size={14} /> Clear All
              </button>
            </div>
          </div>

          <div className="ms-page-strip">
            {pages.map((page, idx) => (
              <div
                key={page.id}
                className={`ms-page-chip ${page.id === activePageId ? 'ms-page-chip-active' : ''}`}
                onClick={() => setActivePageId(page.id)}
              >
                <img src={page.previewUrl} alt={page.fileName} className="ms-page-thumb" />
                <div className="ms-page-chip-info">
                  <span className="ms-page-chip-name">Page {idx + 1}</span>
                  <span className={`ms-page-chip-status ms-chip-${page.status}`}>
                    {page.status === 'pending' && 'Ready to scan'}
                    {page.status === 'scanning' &&
                      `${scanProgress || 'Scanning...'} (${scanSeconds}s)`}
                    {page.status === 'done' && `${page.rowCount} rows`}
                    {page.status === 'error' && 'Error — retry'}
                  </span>
                </div>
                <button
                  type="button"
                  className="ms-chip-remove"
                  title="Remove page"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleRemovePage(page.id);
                  }}
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Side-by-Side Workspace */}
      {pages.length > 0 && (
        <section className="ms-workspace">
          {/* Left: Photo Viewer */}
          <div className="ms-card ms-viewer-panel">
            <div className="ms-panel-head">
              <div>
                <h3>
                  {activePage ? `Page ${activePageIndex + 1}` : 'Photo Preview'}
                </h3>
                {activePage && <span className="ms-muted ms-filename">{activePage.fileName}</span>}
              </div>

              {activePage && (
                <div className="ms-viewer-controls">
                  <button
                    type="button"
                    className="ms-icon-btn"
                    title="Zoom out"
                    onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                  >
                    <ZoomOut size={16} />
                  </button>
                  <span className="ms-zoom-label">{Math.round(zoom * 100)}%</span>
                  <button
                    type="button"
                    className="ms-icon-btn"
                    title="Zoom in"
                    onClick={() => setZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
                  >
                    <ZoomIn size={16} />
                  </button>
                  <button
                    type="button"
                    className="ms-icon-btn"
                    title="Rotate 90°"
                    onClick={handleRotateActive}
                  >
                    <RotateCw size={16} />
                  </button>
                  <button
                    type="button"
                    className="ms-btn ms-btn-secondary ms-btn-sm"
                    disabled={activePage.status === 'scanning'}
                    onClick={() => scanSinglePage(activePage, activePageIndex)}
                  >
                    {activePage.status === 'scanning' ? (
                      <>
                        <Loader2 size={14} className="ms-spin" /> {scanSeconds}s
                      </>
                    ) : (
                      <>
                        <RefreshCw size={14} /> {activePage.status === 'done' ? 'Re-scan' : 'Scan'}
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>

            {activePage?.error && (
              <div className="ms-alert ms-alert-error ms-alert-inline">
                <AlertTriangle size={16} />
                <span>{activePage.error}</span>
              </div>
            )}

            <div className="ms-viewer-stage">
              {activePage ? (
                <img
                  src={activePage.previewUrl}
                  alt={activePage.fileName}
                  className="ms-viewer-img"
                  style={{
                    transform: `rotate(${activePage.rotation}deg)`,
                    width: `${zoom * 100}%`,
                  }}
                />
              ) : (
                <p className="ms-muted">Select a page to preview.</p>
              )}
            </div>
          </div>

          {/* Right: Editable Table & Export */}
          <div className="ms-card ms-table-panel">
            <div className="ms-panel-head ms-table-head">
              <div className="ms-stats-row">
                <div className="ms-stat">
                  <span className="ms-stat-num">{stats.total}</span>
                  <span className="ms-stat-label">Rows</span>
                </div>
                <div className="ms-stat ms-stat-o">
                  <span className="ms-stat-num">{stats.marked}</span>
                  <span className="ms-stat-label">Marked (O)</span>
                </div>
                <div className="ms-stat">
                  <span className="ms-stat-num">{stats.blank}</span>
                  <span className="ms-stat-label">Blank</span>
                </div>
                {stats.flagged > 0 && (
                  <div className="ms-stat ms-stat-warn">
                    <span className="ms-stat-num">{stats.flagged}</span>
                    <span className="ms-stat-label">Review</span>
                  </div>
                )}
              </div>

              <div className="ms-export-actions">
                <button
                  type="button"
                  className="ms-btn ms-btn-excel"
                  disabled={rows.length === 0 || isExporting}
                  onClick={handleExportExcel}
                >
                  <FileSpreadsheet size={16} />
                  {isExporting ? 'Exporting...' : 'Export Excel (.xlsx)'}
                </button>
                <button
                  type="button"
                  className="ms-btn ms-btn-secondary ms-btn-sm"
                  disabled={rows.length === 0}
                  onClick={handleExportCsv}
                  title="Download CSV"
                >
                  <Download size={14} /> CSV
                </button>
                <button
                  type="button"
                  className="ms-btn ms-btn-secondary ms-btn-sm"
                  disabled={rows.length === 0}
                  onClick={handleCopyTsv}
                  title="Copy rows to paste directly into Excel or Google Sheets"
                >
                  {copiedFeedback ? <Check size={14} /> : <Copy size={14} />}
                  {copiedFeedback ? 'Copied!' : 'Copy'}
                </button>
              </div>
            </div>

            {/* Filter & Search Toolbar */}
            <div className="ms-filter-bar">
              <div className="ms-filter-pills">
                {(
                  [
                    ['all', `All (${stats.total})`],
                    ['marked', `O Only (${stats.marked})`],
                    ['blank', `Blank (${stats.blank})`],
                    ...(stats.flagged > 0 ? [['flagged', `Flagged (${stats.flagged})`]] : []),
                  ] as [FilterMode, string][]
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    className={`ms-pill ${filterMode === mode ? 'ms-pill-active' : ''}`}
                    onClick={() => setFilterMode(mode)}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="ms-filter-right">
                {pages.length > 1 && (
                  <label className="ms-checkbox-label">
                    <input
                      type="checkbox"
                      checked={onlyCurrentPage}
                      onChange={(e) => setOnlyCurrentPage(e.target.checked)}
                    />
                    Page {activePageIndex + 1} only
                  </label>
                )}
                <div className="ms-search-wrap">
                  <Search size={14} className="ms-search-icon" />
                  <input
                    type="text"
                    className="ms-search-input"
                    placeholder="Filter MRN or name..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>
              </div>
            </div>

            {/* Data Table */}
            <div className="ms-table-scroll">
              {rows.length === 0 ? (
                <div className="ms-empty-table">
                  <Sparkles size={28} className="ms-accent-icon" />
                  <p>
                    Click <strong>Scan Page</strong> to extract every row and hand-drawn{' '}
                    <strong>O</strong> circle automatically.
                  </p>
                </div>
              ) : (
                <table className="ms-table">
                  <thead>
                    <tr>
                      <th className="ms-col-idx">#</th>
                      <th className="ms-col-mrn">Shoplot MRN</th>
                      <th className="ms-col-name">Name</th>
                      <th className="ms-col-mark">Mark</th>
                      <th className="ms-col-act"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRows.map((row, idx) => (
                      <tr key={row.id} className={row.needsReview ? 'ms-row-flagged' : ''}>
                        <td className="ms-col-idx">
                          <span>{idx + 1}</span>
                          {row.needsReview && (
                            <span
                              className="ms-flag-dot"
                              title={row.note || 'Flagged for review — click checkmark to clear'}
                            >
                              !
                            </span>
                          )}
                        </td>
                        <td className="ms-col-mrn">
                          <input
                            type="text"
                            className="ms-cell-input ms-mono"
                            value={row.mrn}
                            onChange={(e) => updateRow(row.id, { mrn: e.target.value })}
                            placeholder="MRN"
                          />
                        </td>
                        <td className="ms-col-name">
                          <input
                            type="text"
                            className="ms-cell-input"
                            value={row.name}
                            onChange={(e) => updateRow(row.id, { name: e.target.value })}
                            placeholder="Full Name"
                          />
                          {row.needsReview && row.note && (
                            <div className="ms-row-note">{row.note}</div>
                          )}
                        </td>
                        <td className="ms-col-mark">
                          <button
                            type="button"
                            className={`ms-mark-toggle ${row.mark === 'O' ? 'ms-mark-on' : 'ms-mark-off'}`}
                            onClick={() => toggleRowMark(row.id)}
                            title="Click to toggle O / blank"
                          >
                            {row.mark === 'O' ? 'O' : '·'}
                          </button>
                        </td>
                        <td className="ms-col-act">
                          <div className="ms-row-actions">
                            {row.needsReview && (
                              <button
                                type="button"
                                className="ms-row-btn ms-row-btn-ok"
                                title="Mark as verified"
                                onClick={() =>
                                  updateRow(row.id, { needsReview: false, note: undefined })
                                }
                              >
                                <Check size={14} />
                              </button>
                            )}
                            <button
                              type="button"
                              className="ms-row-btn ms-row-btn-del"
                              title="Delete row"
                              onClick={() => deleteRow(row.id)}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="ms-table-footer">
              <button type="button" className="ms-btn ms-btn-ghost ms-btn-sm" onClick={addBlankRow}>
                <Plus size={14} /> Add Row
              </button>

              {pages.length > 1 && (
                <label className="ms-checkbox-label">
                  <input
                    type="checkbox"
                    checked={includePageCol}
                    onChange={(e) => setIncludePageCol(e.target.checked)}
                  />
                  Include Page column in export
                </label>
              )}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
