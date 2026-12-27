import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  MousePointer2,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  SkipBack,
  SkipForward,
  Repeat,
} from 'lucide-react';

interface Scene {
  id: string;
  durationMs: number;
  label: string;
  caption: string;
  searchVal: string;
  showDropdown: boolean;
  dropdownText: string;
  dropdownActive: boolean;
  isSearching: boolean;
  row: {
    mrn: string;
    name: string;
    status: string;
    pillColor: 'green' | 'red' | 'amber';
    checked: boolean;
    verifyState: 'none' | 'match' | 'mismatch';
    verifyText: string;
  } | null;
  highlightBtn: 'search' | 'send' | 'copy_unsent' | null;
  modal:
    | null
    | {
        kind: 'confirm';
        title: string;
        body: string;
        clickingBtn: 'none' | 'yes';
      }
    | {
        kind: 'error';
        title: string;
        body: string;
        clickingBtn: 'none' | 'ok';
      };
  cursor: { x: number; y: number; click?: boolean };
  panelLogs: Array<{ text: string; color: string }>;
  panelProgress: string;
}

const SCENES: Scene[] = [
  {
    id: 'start',
    durationMs: 2600,
    label: '1. Load Excel & Start',
    caption: 'Upload .xlsx or paste rows from Excel. Script filters only Mark = "O" rows and clicks Start.',
    searchVal: '',
    showDropdown: false,
    dropdownText: '',
    dropdownActive: false,
    isSearching: false,
    row: null,
    highlightBtn: null,
    modal: null,
    cursor: { x: 85, y: 54, click: true },
    panelLogs: [{ text: 'Started [LIVE] — 3 marked MRNs', color: '#60a5fa' }],
    panelProgress: '1 / 3 (2900000101)',
  },
  {
    id: 'type-mrn',
    durationMs: 3000,
    label: '2. Search & Pick Dropdown',
    caption: 'Types MRN 2900000101 into Patients box, waits for Angular dropdown, and clicks the matching patient.',
    searchVal: '2900000101',
    showDropdown: true,
    dropdownText: '2900000101 — AHMAD BIN CONTOH',
    dropdownActive: true,
    isSearching: false,
    row: null,
    highlightBtn: null,
    modal: null,
    cursor: { x: 43, y: 31, click: true },
    panelLogs: [{ text: 'Started [LIVE] — 3 marked MRNs', color: '#60a5fa' }],
    panelProgress: '1 / 3 (2900000101)',
  },
  {
    id: 'search-load',
    durationMs: 2600,
    label: '3. Click Search & Wait',
    caption: 'Clicks blue Search button and waits dynamically until the spinner clears and the patient row appears.',
    searchVal: '2900000101 — AHMAD BIN CONTOH',
    showDropdown: false,
    dropdownText: '',
    dropdownActive: false,
    isSearching: true,
    row: null,
    highlightBtn: 'search',
    modal: null,
    cursor: { x: 11, y: 40, click: true },
    panelLogs: [{ text: 'Started [LIVE] — 3 marked MRNs', color: '#60a5fa' }],
    panelProgress: '1 / 3 (2900000101)',
  },
  {
    id: 'verify-tick',
    durationMs: 2800,
    label: '4. Verify Name & Tick Row',
    caption: 'Cross-checks Excel name against the returned row (2/2 words match), then ticks the row checkbox.',
    searchVal: '2900000101 — AHMAD BIN CONTOH',
    showDropdown: false,
    dropdownText: '',
    dropdownActive: false,
    isSearching: false,
    row: {
      mrn: '2900000101',
      name: 'AHMAD BIN CONTOH',
      status: 'In Medical Record',
      pillColor: 'green',
      checked: true,
      verifyState: 'match',
      verifyText: 'Name OK (2/2)',
    },
    highlightBtn: null,
    modal: null,
    cursor: { x: 7, y: 63, click: true },
    panelLogs: [{ text: 'Started [LIVE] — 3 marked MRNs', color: '#60a5fa' }],
    panelProgress: '1 / 3 (2900000101)',
  },
  {
    id: 'send-confirm',
    durationMs: 3600,
    label: '5. Send Folder → Yes',
    caption: 'Clicks Send Folder, verifies popup says "send 1 folders", and clicks Yes (or Cancel in Dry Run).',
    searchVal: '2900000101 — AHMAD BIN CONTOH',
    showDropdown: false,
    dropdownText: '',
    dropdownActive: false,
    isSearching: false,
    row: {
      mrn: '2900000101',
      name: 'AHMAD BIN CONTOH',
      status: 'In Medical Record',
      pillColor: 'green',
      checked: true,
      verifyState: 'match',
      verifyText: 'Name OK (2/2)',
    },
    highlightBtn: 'send',
    modal: {
      kind: 'confirm',
      title: 'Warning!',
      body: 'Are you sure you want to send 1 folders?',
      clickingBtn: 'yes',
    },
    cursor: { x: 35, y: 65, click: true },
    panelLogs: [
      { text: 'Started [LIVE] — 3 marked MRNs', color: '#60a5fa' },
      { text: '[1/3] 2900000101 → SENT: Confirmed Yes', color: '#4ade80' },
    ],
    panelProgress: '1 / 3 (2900000101)',
  },
  {
    id: 'cancelled-alert',
    durationMs: 3600,
    label: '6. Cancelled Appointment',
    caption: 'If CerebralPlus pops up an error alert instead of Send confirm, script clicks OK, logs CANNOT_SEND, and keeps going.',
    searchVal: '2900000104 — KUMAR A/L EXAMPLE',
    showDropdown: false,
    dropdownText: '',
    dropdownActive: false,
    isSearching: false,
    row: {
      mrn: '2900000104',
      name: 'KUMAR A/L EXAMPLE',
      status: 'In Medical Record',
      pillColor: 'amber',
      checked: true,
      verifyState: 'match',
      verifyText: 'Name OK (2/2)',
    },
    highlightBtn: 'send',
    modal: {
      kind: 'error',
      title: 'Cannot Send',
      body: 'Appointment cancelled — folder cannot be sent.',
      clickingBtn: 'ok',
    },
    cursor: { x: 40, y: 65, click: true },
    panelLogs: [
      { text: 'Started [LIVE] — 3 marked MRNs', color: '#60a5fa' },
      { text: '[1/3] 2900000101 → SENT: Confirmed Yes', color: '#4ade80' },
      { text: '[2/3] 2900000104 → CANNOT_SEND: Cancelled', color: '#f87171' },
    ],
    panelProgress: '2 / 3 (2900000104)',
  },
  {
    id: 'name-mismatch',
    durationMs: 3600,
    label: '7. Wrong Name Caught!',
    caption: 'MRN 2900000105 returned a different patient name — safety guard blocks clicking Send and flags NAME_MISMATCH.',
    searchVal: '2900000105 — ALI BIN WRONGPATIENT',
    showDropdown: false,
    dropdownText: '',
    dropdownActive: false,
    isSearching: false,
    row: {
      mrn: '2900000105',
      name: 'ALI BIN WRONGPATIENT',
      status: 'In Medical Record',
      pillColor: 'red',
      checked: false,
      verifyState: 'mismatch',
      verifyText: 'BLOCKED (0/3)',
    },
    highlightBtn: null,
    modal: null,
    cursor: { x: 35, y: 63 },
    panelLogs: [
      { text: 'Started [LIVE] — 3 marked MRNs', color: '#60a5fa' },
      { text: '[1/3] 2900000101 → SENT: Confirmed Yes', color: '#4ade80' },
      { text: '[2/3] 2900000104 → CANNOT_SEND: Cancelled', color: '#f87171' },
      { text: '[3/3] 2900000105 → NAME_MISMATCH (0/3)', color: '#f87171' },
    ],
    panelProgress: '3 / 3 (2900000105)',
  },
  {
    id: 'export-unsent',
    durationMs: 3000,
    label: '8. Export Unsent List',
    caption: 'Batch completes! Click Copy Unsent (paste into Excel) or Unsent CSV to review only skipped/cancelled folders.',
    searchVal: '',
    showDropdown: false,
    dropdownText: '',
    dropdownActive: false,
    isSearching: false,
    row: null,
    highlightBtn: 'copy_unsent',
    modal: null,
    cursor: { x: 82, y: 64, click: true },
    panelLogs: [
      { text: '[1/3] 2900000101 → SENT: Confirmed Yes', color: '#4ade80' },
      { text: '[2/3] 2900000104 → CANNOT_SEND: Cancelled', color: '#f87171' },
      { text: '[3/3] 2900000105 → NAME_MISMATCH (0/3)', color: '#f87171' },
      { text: '=== FINISHED: 1 OK, 2 skipped/err ===', color: '#60a5fa' },
    ],
    panelProgress: 'Done: 1 OK, 2 skipped/err',
  },
];

const TOTAL_MS = SCENES.reduce((acc, s) => acc + s.durationMs, 0);

function formatTime(ms: number) {
  const sec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function CerebralWalkthroughPlayer() {
  const [elapsedMs, setElapsedMs] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [loop, setLoop] = useState(true);
  const [speed, setSpeed] = useState<1 | 1.5 | 2>(1);

  const sceneStarts = useMemo(() => {
    const starts: number[] = [];
    let acc = 0;
    for (const s of SCENES) {
      starts.push(acc);
      acc += s.durationMs;
    }
    return starts;
  }, []);

  const currentIdx = useMemo(() => {
    for (let i = SCENES.length - 1; i >= 0; i--) {
      if (elapsedMs >= sceneStarts[i]) return i;
    }
    return 0;
  }, [elapsedMs, sceneStarts]);

  const scene = SCENES[currentIdx];

  useEffect(() => {
    if (!playing) return;
    const TICK = 80;
    const timer = window.setInterval(() => {
      setElapsedMs((prev) => {
        const next = prev + TICK * speed;
        if (next >= TOTAL_MS) {
          if (loop) return 0;
          setPlaying(false);
          return TOTAL_MS - 1;
        }
        return next;
      });
    }, TICK);
    return () => window.clearInterval(timer);
  }, [playing, loop, speed]);

  const jumpToScene = (idx: number) => {
    const clamped = Math.max(0, Math.min(SCENES.length - 1, idx));
    setElapsedMs(sceneStarts[clamped]);
  };

  const handleScrub = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    setElapsedMs(pct * (TOTAL_MS - 1));
  };

  const togglePlay = () => {
    if (!playing && elapsedMs >= TOTAL_MS - 100) {
      setElapsedMs(0);
    }
    setPlaying((p) => !p);
  };

  const progressPct = (elapsedMs / TOTAL_MS) * 100;

  return (
    <div className="cw-wrap">
      {/* Screen Stage */}
      <div className="cw-stage" role="region" aria-label="Animated walkthrough of CerebralPlus Auto-Send">
        {/* Browser Chrome Bar */}
        <div className="cw-chrome">
          <div className="cw-dots" aria-hidden="true">
            <span className="cw-dot cw-dot-red" />
            <span className="cw-dot cw-dot-yellow" />
            <span className="cw-dot cw-dot-green" />
          </div>
          <div className="cw-url">
            <span className="cw-lock" aria-hidden="true">🔒</span>
            <span>cerebral.ihhmy.com/cm-v2/archive</span>
          </div>
          <div className="cw-tm-badge" title="Tampermonkey active">
            TM <span>1</span>
          </div>
          <span className="cw-demo-tag">DEMO</span>
        </div>

        {/* Mock CerebralPlus Viewport */}
        <div className="cw-viewport">
          {/* Left 70%: Mock CerebralPlus App */}
          <div className="cw-app">
            {/* App Top Header */}
            <div className="cw-app-header">
              <div className="cw-app-brand">
                <span className="cw-brand-mark">C</span>
                <div>
                  <strong>CEREBRALPLUS</strong>
                  <small>MRD • DEMO HOSPITAL</small>
                </div>
              </div>
              <span className="cw-step-chip">{scene.label}</span>
            </div>

            {/* Search Filter Area */}
            <div className="cw-filter-box">
              <label className="cw-filter-label">Patients:</label>
              <div className="cw-search-input-wrap">
                <div className={`cw-search-input ${scene.showDropdown ? 'is-focus' : ''}`}>
                  {scene.searchVal ? (
                    <span>{scene.searchVal}</span>
                  ) : (
                    <span className="cw-placeholder">Name surname, MRN, national id number</span>
                  )}
                  {scene.id === 'type-mrn' && <span className="cw-caret" />}
                </div>
                {scene.showDropdown && (
                  <div className={`cw-dropdown ${scene.dropdownActive ? 'is-active' : ''}`}>
                    {scene.dropdownText}
                  </div>
                )}
              </div>
              <div className="cw-filter-btns">
                <span className={`cw-cp-btn cw-cp-primary ${scene.highlightBtn === 'search' ? 'is-pulse' : ''}`}>
                  Search
                </span>
                <span className="cw-cp-btn cw-cp-light">Clear Filters</span>
              </div>
            </div>

            {/* Table Area */}
            <div className="cw-table-wrap">
              <div className="cw-table-head">
                <span className="cw-c-cb">☐</span>
                <span className="cw-c-mrn">MRN</span>
                <span className="cw-c-name">Patient</span>
                <span className="cw-c-status">Status</span>
                <span className="cw-c-guard">Check</span>
              </div>

              {scene.isSearching ? (
                <div className="cw-loading-row">
                  <span className="cw-spinner" />
                  <span>Loading archive results...</span>
                </div>
              ) : scene.row ? (
                <div
                  className={`cw-table-row ${scene.row.checked ? 'is-checked' : ''} ${
                    scene.row.verifyState === 'mismatch' ? 'is-mismatch' : ''
                  }`}
                >
                  <span className="cw-c-cb">
                    <span className={`cw-checkbox ${scene.row.checked ? 'is-on' : ''}`}>
                      {scene.row.checked ? '✓' : ''}
                    </span>
                  </span>
                  <span className="cw-c-mrn">
                    <span className={`cw-mrn-pill cw-mrn-${scene.row.pillColor}`}>{scene.row.mrn}</span>
                  </span>
                  <span className="cw-c-name">{scene.row.name}</span>
                  <span className="cw-c-status">{scene.row.status}</span>
                  <span className="cw-c-guard">
                    {scene.row.verifyState === 'match' && (
                      <span className="cw-guard-ok">
                        <CheckCircle2 size={12} /> {scene.row.verifyText}
                      </span>
                    )}
                    {scene.row.verifyState === 'mismatch' && (
                      <span className="cw-guard-err">
                        <ShieldAlert size={12} /> {scene.row.verifyText}
                      </span>
                    )}
                  </span>
                </div>
              ) : (
                <div className="cw-empty-row">
                  Search an MRN above to load patient folder request...
                </div>
              )}
            </div>

            {/* Bottom CerebralPlus Buttons */}
            <div className="cw-bottom-actions">
              <span className="cw-cp-btn cw-cp-muted">New Request</span>
              <span className="cw-cp-btn cw-cp-muted">Receive Folder</span>
              <span className={`cw-cp-btn cw-cp-primary ${scene.highlightBtn === 'send' ? 'is-pulse' : ''}`}>
                Send Folder
              </span>
              <span className="cw-cp-btn cw-cp-muted">Print</span>
              <span className="cw-cp-btn cw-cp-muted">Reject</span>
            </div>

            {/* SweetAlert2 Modal Overlay */}
            {scene.modal && (
              <div className="cw-modal-backdrop">
                <div className="cw-modal-box">
                  <div className={`cw-modal-icon cw-modal-icon-${scene.modal.kind}`}>
                    {scene.modal.kind === 'confirm' ? '!' : '×'}
                  </div>
                  <strong>{scene.modal.title}</strong>
                  <p>{scene.modal.body}</p>
                  <div className="cw-modal-btns">
                    {scene.modal.kind === 'confirm' ? (
                      <>
                        <span className={`cw-swal-yes ${scene.modal.clickingBtn === 'yes' ? 'is-pulse' : ''}`}>
                          Yes
                        </span>
                        <span className="cw-swal-cancel">Cancel</span>
                      </>
                    ) : (
                      <span className={`cw-swal-yes ${scene.modal.clickingBtn === 'ok' ? 'is-pulse' : ''}`}>
                        OK
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Right 30%: Floating Tampermonkey Panel */}
          <div className="cw-panel">
            <div className="cw-panel-head">
              <strong>CerebralPlus Auto-Send</strong>
              <span>Hide</span>
            </div>
            <div className="cw-panel-body">
              <div className="cw-panel-summary">Loaded 4 rows → 3 marked &quot;O&quot; ready.</div>
              <div className="cw-panel-progress">{scene.panelProgress}</div>
              <div className="cw-panel-exports">
                <span className={`cw-exp-btn cw-exp-amber ${scene.highlightBtn === 'copy_unsent' ? 'is-pulse' : ''}`}>
                  Copy Unsent
                </span>
                <span className="cw-exp-btn cw-exp-red">Unsent CSV</span>
              </div>
              <div className="cw-panel-log">
                {scene.panelLogs.map((l, idx) => (
                  <div key={idx} style={{ color: l.color }}>
                    {l.text}
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Animated Cursor */}
          <div
            className={`cw-cursor ${scene.cursor.click ? 'is-clicking' : ''}`}
            style={{ left: `${scene.cursor.x}%`, top: `${scene.cursor.y}%` }}
            aria-hidden="true"
          >
            {scene.cursor.click && <span className="cw-cursor-ring" />}
            <MousePointer2 size={20} fill="#ffffff" color="#0d0b15" strokeWidth={2} />
          </div>
        </div>
      </div>

      {/* Video Player Controls Bar */}
      <div className="cw-controls">
        {/* Progress Scrubber with Scene Markers */}
        <div className="cw-scrubber" onClick={handleScrub} role="slider" aria-label="Walkthrough timeline" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progressPct)}>
          <div className="cw-scrubber-fill" style={{ width: `${progressPct}%` }} />
          {sceneStarts.map((start, idx) => (
            <span
              key={SCENES[idx].id}
              className={`cw-scrubber-mark ${idx === currentIdx ? 'is-active' : ''}`}
              style={{ left: `${(start / TOTAL_MS) * 100}%` }}
              title={SCENES[idx].label}
            />
          ))}
        </div>

        <div className="cw-control-row">
          <div className="cw-control-left">
            <button type="button" className="cw-ctrl-btn" onClick={() => jumpToScene(currentIdx - 1)} title="Previous step">
              <SkipBack size={15} />
            </button>
            <button type="button" className="cw-ctrl-btn cw-ctrl-play" onClick={togglePlay} title={playing ? 'Pause' : 'Play'}>
              {playing ? <Pause size={15} /> : <Play size={15} />}
            </button>
            <button type="button" className="cw-ctrl-btn" onClick={() => jumpToScene(currentIdx + 1)} title="Next step">
              <SkipForward size={15} />
            </button>
            <button type="button" className="cw-ctrl-btn" onClick={() => { setElapsedMs(0); setPlaying(true); }} title="Restart">
              <RotateCcw size={14} />
            </button>
            <span className="cw-timecode">
              {formatTime(elapsedMs)} / {formatTime(TOTAL_MS)}
            </span>
          </div>

          <div className="cw-caption">
            <strong>{scene.label}:</strong> {scene.caption}
          </div>

          <div className="cw-control-right">
            <button
              type="button"
              className="cw-ctrl-pill"
              onClick={() => setSpeed((s) => (s === 1 ? 1.5 : s === 1.5 ? 2 : 1))}
              title="Playback speed"
            >
              {speed}x
            </button>
            <button
              type="button"
              className={`cw-ctrl-pill ${loop ? 'is-on' : ''}`}
              onClick={() => setLoop((l) => !l)}
              title="Toggle loop"
            >
              <Repeat size={13} />
            </button>
          </div>
        </div>

        {/* Clickable Chapter Pills */}
        <div className="cw-chapters">
          {SCENES.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              className={`cw-chapter-btn ${idx === currentIdx ? 'is-active' : ''}`}
              onClick={() => jumpToScene(idx)}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
