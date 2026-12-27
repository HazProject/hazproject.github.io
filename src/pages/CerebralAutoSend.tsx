import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  BookOpen,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  HelpCircle,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import CerebralWalkthroughPlayer from '../components/CerebralWalkthroughPlayer';
import './cerebralAutoSend.css';

interface SampleRow {
  mrn: string;
  name: string;
  mark: 'O' | '';
  cerebralPatient: string;
  cerebralStatus: 'In Medical Record' | 'Out of Medical Record';
  simBehavior: 'normal' | 'cannot_send' | 'mismatch' | 'multiple' | 'out_of_mrd';
  note: string;
}

interface SimLogEntry {
  mrn: string;
  status: string;
  detail: string;
  tone: 'ok' | 'warn' | 'err' | 'info';
}

const INITIAL_SAMPLE_ROWS: SampleRow[] = [
  {
    mrn: '2900000101',
    name: 'AHMAD BIN CONTOH',
    mark: 'O',
    cerebralPatient: 'AHMAD BIN CONTOH',
    cerebralStatus: 'In Medical Record',
    simBehavior: 'normal',
    note: 'Clean match — sends normally',
  },
  {
    mrn: '2900000102',
    name: 'SITI NURUL BINTI DEMO',
    mark: '',
    cerebralPatient: 'SITI NURUL BINTI DEMO',
    cerebralStatus: 'In Medical Record',
    simBehavior: 'normal',
    note: 'Blank Mark — ignored completely',
  },
  {
    mrn: '2900000103',
    name: 'TAN WEI SAMPLE ( FILE 1 2 ) GG',
    mark: 'O',
    cerebralPatient: 'TAN WEI SAMPLE',
    cerebralStatus: 'In Medical Record',
    simBehavior: 'normal',
    note: 'Strips "( FILE 1 2 ) GG" note before matching',
  },
  {
    mrn: '2900000104',
    name: 'KUMAR A/L EXAMPLE',
    mark: 'O',
    cerebralPatient: 'KUMAR A/L EXAMPLE',
    cerebralStatus: 'In Medical Record',
    simBehavior: 'cannot_send',
    note: 'Appointment cancelled in CerebralPlus',
  },
  {
    mrn: '2900000105',
    name: 'NUR HANA BINTI TEST',
    mark: 'O',
    cerebralPatient: 'ALI BIN WRONGPATIENT',
    cerebralStatus: 'In Medical Record',
    simBehavior: 'mismatch',
    note: 'Wrong patient returned — caught by name check',
  },
  {
    mrn: '2900000106',
    name: 'LEE CHONG DEMO',
    mark: 'O',
    cerebralPatient: 'LEE CHONG DEMO',
    cerebralStatus: 'Out of Medical Record',
    simBehavior: 'out_of_mrd',
    note: 'Folder already out of MRD',
  },
  {
    mrn: '2900000107',
    name: 'FARAH BINTI SAMPLE',
    mark: 'O',
    cerebralPatient: 'FARAH BINTI SAMPLE',
    cerebralStatus: 'In Medical Record',
    simBehavior: 'multiple',
    note: '2 duplicate requests found',
  },
];

const STATUS_REFERENCE = [
  {
    status: 'SENT',
    tone: 'ok',
    meaning: 'Matched MRN & name, ticked the row, opened Send Folder popup, and clicked Yes.',
    action: 'None — transfer complete.',
  },
  {
    status: 'DRY_RUN_OK',
    tone: 'ok',
    meaning: 'Dry Run passed: matched, ticked, opened the Send 1 folders popup, then clicked Cancel.',
    action: 'Safe test succeeded. Uncheck Dry Run when ready for live run.',
  },
  {
    status: 'CANNOT_SEND',
    tone: 'err',
    meaning: 'CerebralPlus showed an alert/error popup instead of "Are you sure you want to send 1 folders?" (e.g. cancelled appointment).',
    action: 'Check the exact popup message saved in Unsent CSV.',
  },
  {
    status: 'NAME_MISMATCH',
    tone: 'err',
    meaning: 'MRN row patient name shared under 60% of distinctive words with your Excel Name column.',
    action: 'Verify the MRN manually — do not send until confirmed.',
  },
  {
    status: 'SKIPPED_STATUS',
    tone: 'warn',
    meaning: 'Row(s) matched MRN, but none were marked "In Medical Record".',
    action: 'Confirm folder status in CerebralPlus.',
  },
  {
    status: 'MULTIPLE_ROWS',
    tone: 'warn',
    meaning: 'More than 1 row matched the MRN (and "Skip if >1 row matches MRN" is ON).',
    action: 'Pick and send the right request manually.',
  },
  {
    status: 'NO_SUGGESTION',
    tone: 'warn',
    meaning: 'MRN did not appear in the patient autocomplete dropdown (even after 1 retry).',
    action: 'Check for typos or confirm the MRN exists in CerebralPlus.',
  },
  {
    status: 'NOT_FOUND',
    tone: 'warn',
    meaning: 'Patient exists in dropdown, but searching returned zero rows in the archive table.',
    action: 'Usually no active request / cancelled out of list.',
  },
];

const SCRIPT_URL = '/cerebral-auto-send.user.js';

export default function CerebralAutoSend() {
  const navigate = useNavigate();

  // Userscript fetch/copy state
  const [scriptText, setScriptText] = useState<string>('');
  const [scriptError, setScriptError] = useState<string | null>(null);
  const [showSource, setShowSource] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);
  const [copiedTsv, setCopiedTsv] = useState(false);

  // Interactive simulator state
  const [sampleRows, setSampleRows] = useState<SampleRow[]>(INITIAL_SAMPLE_ROWS);
  const [simDryRun, setSimDryRun] = useState(true);
  const [simOnlyInMrd, setSimOnlyInMrd] = useState(true);
  const [simSkipMulti, setSimSkipMulti] = useState(true);
  const [simVerifyName, setSimVerifyName] = useState(true);
  const [simRunning, setSimRunning] = useState(false);
  const [simCurrentMrn, setSimCurrentMrn] = useState<string | null>(null);
  const [simStepText, setSimStepText] = useState<string>('Click "Run Example" to watch how the script handles every row.');
  const [simLogs, setSimLogs] = useState<SimLogEntry[]>([]);
  const [simOutcomes, setSimOutcomes] = useState<Record<string, { status: string; tone: 'ok' | 'warn' | 'err' }>>({});
  const cancelRef = useRef(false);
  const logBoxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch(SCRIPT_URL)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.text();
      })
      .then((txt) => setScriptText(txt))
      .catch(() => setScriptError('Could not preload script preview. You can still download the .user.js file directly.'));
  }, []);

  useEffect(() => {
    if (logBoxRef.current) {
      logBoxRef.current.scrollTop = logBoxRef.current.scrollHeight;
    }
  }, [simLogs]);

  useEffect(() => {
    return () => {
      cancelRef.current = true;
    };
  }, []);

  const markedCount = sampleRows.filter((r) => r.mark === 'O').length;
  const sampleTsv = [
    'Shoplot MRN\tName\tMark',
    ...sampleRows.map((r) => `${r.mrn}\t${r.name}\t${r.mark}`),
  ].join('\n');

  const handleCopyScript = async () => {
    try {
      const text = scriptText || (await fetch(SCRIPT_URL).then((r) => r.text()));
      if (!scriptText) setScriptText(text);
      await navigator.clipboard.writeText(text);
      setCopiedScript(true);
      setTimeout(() => setCopiedScript(false), 2200);
    } catch {
      setScriptError('Clipboard blocked — use Download .user.js instead.');
    }
  };

  const handleCopyTsv = async () => {
    try {
      await navigator.clipboard.writeText(sampleTsv);
      setCopiedTsv(true);
      setTimeout(() => setCopiedTsv(false), 2000);
    } catch {
      // ignore
    }
  };

  const toggleSampleMark = (mrn: string) => {
    if (simRunning) return;
    setSampleRows((prev) =>
      prev.map((row) => (row.mrn === mrn ? { ...row, mark: row.mark === 'O' ? '' : 'O' } : row))
    );
  };

  const resetSim = () => {
    cancelRef.current = true;
    setSimRunning(false);
    setSimCurrentMrn(null);
    setSimLogs([]);
    setSimOutcomes({});
    setSimStepText('Click "Run Example" to watch how the script handles every row.');
  };

  const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

  const runSimulation = async () => {
    if (simRunning) return;
    const queue = sampleRows.filter((r) => r.mark === 'O');
    if (queue.length === 0) {
      setSimStepText('No rows are marked "O". Click a Mark cell in the table to enable at least one row.');
      return;
    }

    cancelRef.current = false;
    setSimRunning(true);
    setSimLogs([]);
    setSimOutcomes({});
    setSimLogs([
      {
        mrn: '',
        status: 'START',
        detail: `Started ${simDryRun ? '[DRY RUN]' : '[LIVE]'} — ${queue.length} marked MRNs`,
        tone: 'info',
      },
    ]);

    let okCount = 0;
    let skipCount = 0;

    for (let i = 0; i < queue.length; i++) {
      if (cancelRef.current) break;
      const row = queue[i];
      setSimCurrentMrn(row.mrn);
      setSimStepText(`[${i + 1}/${queue.length}] Typing ${row.mrn} → picking dropdown suggestion...`);
      await sleep(520);
      if (cancelRef.current) break;

      setSimStepText(`[${i + 1}/${queue.length}] Clicking Search → waiting for CerebralPlus table...`);
      await sleep(450);
      if (cancelRef.current) break;

      let status = simDryRun ? 'DRY_RUN_OK' : 'SENT';
      let detail = simDryRun
        ? 'Matched, ticked, opened popup, clicked Cancel'
        : 'Confirmed Yes on Send Folder';
      let tone: 'ok' | 'warn' | 'err' = 'ok';

      if (row.simBehavior === 'out_of_mrd' && simOnlyInMrd) {
        status = 'SKIPPED_STATUS';
        detail = 'Row(s) found, but none are "In Medical Record"';
        tone = 'warn';
      } else if (row.simBehavior === 'multiple' && simSkipMulti) {
        status = 'MULTIPLE_ROWS';
        detail = '2 matching rows found — skipped for safety';
        tone = 'warn';
      } else if (row.simBehavior === 'mismatch' && simVerifyName) {
        status = 'NAME_MISMATCH';
        detail = `Excel "${row.name}" did not match "${row.cerebralPatient}" (0/3 words)`;
        tone = 'err';
      } else if (row.simBehavior === 'cannot_send') {
        status = 'CANNOT_SEND';
        detail = 'Alert dismissed: Appointment cancelled — cannot send folder';
        tone = 'err';
      } else {
        setSimStepText(
          `[${i + 1}/${queue.length}] Matched "${row.cerebralPatient}" → clicking Send Folder → ${simDryRun ? 'Cancel (Dry Run)' : 'Yes (Live)'}`
        );
        await sleep(380);
        if (cancelRef.current) break;
      }

      if (tone === 'ok') okCount++;
      else skipCount++;

      setSimOutcomes((prev) => ({ ...prev, [row.mrn]: { status, tone } }));
      setSimLogs((prev) => [
        ...prev,
        {
          mrn: `[${i + 1}/${queue.length}] ${row.mrn}`,
          status,
          detail,
          tone,
        },
      ]);
      await sleep(280);
    }

    if (!cancelRef.current) {
      setSimCurrentMrn(null);
      setSimStepText(`Finished! ${okCount} OK, ${skipCount} skipped/flagged (exportable via Copy Unsent / Unsent CSV).`);
      setSimLogs((prev) => [
        ...prev,
        {
          mrn: '',
          status: 'DONE',
          detail: `=== FINISHED: ${okCount} OK, ${skipCount} skipped/err ===`,
          tone: 'info',
        },
      ]);
    }
    setSimRunning(false);
  };

  return (
    <div className="cerebral-page">
      {/* Top Bar */}
      <div className="ca-top-bar">
        <button className="ca-back-btn" onClick={() => navigate('/')}>
          ← Back to Projects
        </button>
        <div className="ca-badges">
          <span className="ca-badge">v1.0.4</span>
          <span className="ca-badge ca-badge-blue">Tampermonkey Userscript</span>
          <span className="ca-badge ca-badge-green">100% Local in Browser</span>
        </div>
      </div>

      {/* Hero Header */}
      <header className="ca-header">
        <div className="ca-icon" aria-hidden="true">🤖</div>
        <h1 className="ca-title">CerebralPlus Auto-Send</h1>
        <p className="ca-subtitle">
          Companion userscript for <strong>MRN Sheet Scanner</strong>. Drop in your Excel sheet (or copy-paste rows),
          automatically filter every <strong>O</strong>-marked record, search each MRN inside{' '}
          <strong>CerebralPlus MRD Archive</strong>, verify the patient name, and click <strong>Send Folder</strong> with
          built-in Dry Run safety and an exportable unsent list.
        </p>
      </header>

      {/* Download & Install Bar */}
      <section className="ca-card ca-cta-card">
        <div className="ca-cta-info">
          <h2>Get the Tampermonkey Script (v1.0.4)</h2>
          <p>
            Runs directly inside your logged-in Chrome/Edge tab on <code>cerebral.ihhmy.com/cm-v2/archive</code> —
            immune to AnyDesk lag or window resizing.
          </p>
        </div>
        <div className="ca-cta-actions">
          <a
            href={SCRIPT_URL}
            download="cerebral-auto-send.user.js"
            className="ca-btn ca-btn-primary"
          >
            <Download size={16} />
            Download .user.js
          </a>
          <a
            href={SCRIPT_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="ca-btn ca-btn-secondary"
            title="If Tampermonkey is installed, opening a .user.js URL prompts 1-click install"
          >
            <ExternalLink size={16} />
            Install Link
          </a>
          <button className="ca-btn ca-btn-ghost" onClick={handleCopyScript}>
            {copiedScript ? <Check size={16} /> : <Copy size={16} />}
            {copiedScript ? 'Copied Script!' : 'Copy Full Script'}
          </button>
        </div>
      </section>

      {scriptError && (
        <div className="ca-privacy-note" style={{ background: 'rgba(248,113,113,0.1)', borderColor: 'rgba(248,113,113,0.35)', color: '#fca5a5', marginTop: '-0.5rem', marginBottom: '1.1rem' }}>
          <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 2 }} />
          <span>{scriptError}</span>
        </div>
      )}

      {/* 3-Step Workflow Strip */}
      <section className="ca-pipeline" aria-label="MRN Workflow">
        <a href="/sorter/index.html" className="ca-pipe-step">
          <span className="ca-pipe-num">1</span>
          <div>
            <strong>MRN AutoSorter</strong>
            <span>Organize &amp; split Shoplot MRN Excel sheets</span>
          </div>
        </a>
        <a href="/#/mrn-scanner" className="ca-pipe-step">
          <span className="ca-pipe-num">2</span>
          <div>
            <strong>MRN Sheet Scanner</strong>
            <span>Photo of printed sheet → Excel with Mark = O</span>
          </div>
        </a>
        <div className="ca-pipe-step is-active">
          <span className="ca-pipe-num">3</span>
          <div>
            <strong>CerebralPlus Auto-Send</strong>
            <span>Auto-search, verify &amp; Send Folder in browser</span>
          </div>
        </div>
      </section>

      {/* Info & Safety Guards */}
      <section className="ca-card">
        <h2 className="ca-section-title">
          <ShieldCheck size={20} className="ca-accent" />
          What It Does &amp; Built-In Safety Guards
        </h2>
        <p className="ca-section-desc">
          Designed specifically for live hospital MRD records where sending the wrong folder or missing a cancelled
          appointment wastes time.
        </p>

        <div className="ca-feature-grid">
          <div className="ca-feature-item">
            <div className="ca-feature-head">
              <FileSpreadsheet size={16} className="ca-accent" />
              Excel Upload or Paste
            </div>
            <p>
              Accepts <code>.xlsx</code>, <code>.xls</code>, <code>.csv</code>, or direct <code>Ctrl+C</code> /{' '}
              <code>Ctrl+V</code> straight from Excel. Automatically keeps only unique rows matching your Mark value
              (default <code>O</code>).
            </p>
          </div>

          <div className="ca-feature-item">
            <div className="ca-feature-head">
              <UserCheck size={16} className="ca-accent" />
              Patient Name Cross-Check
            </div>
            <p>
              Ignores Excel notes like <code>( FILE 1 2 3 )</code>, <code>F1 F2</code>, <code>GG</code>, and connectors
              (<code>BIN</code>/<code>BINTI</code>/<code>A/L</code>/<code>A/P</code>). Blocks sending if under 60% of
              distinctive words match the returned row.
            </p>
          </div>

          <div className="ca-feature-item">
            <div className="ca-feature-head">
              <Sparkles size={16} className="ca-accent" />
              Dry Run Mode (ON by default)
            </div>
            <p>
              Runs the entire search, dropdown click, checkbox tick, and popup check — then clicks{' '}
              <strong>Cancel</strong> instead of <strong>Yes</strong> so you can verify everything risk-free first.
            </p>
          </div>

          <div className="ca-feature-item">
            <div className="ca-feature-head">
              <Clock size={16} className="ca-accent" />
              Lag-Hardened Dynamic Waits
            </div>
            <p>
              Waits for real DOM elements instead of blind timers: up to <strong>12s</strong> (+1 retry) for the MRN
              dropdown, <strong>15s</strong> for table load, and <strong>12s</strong> for popup confirmation.
            </p>
          </div>

          <div className="ca-feature-item">
            <div className="ca-feature-head">
              <AlertTriangle size={16} className="ca-accent" />
              Cancelled / Error Handling
            </div>
            <p>
              If CerebralPlus pops up an error alert (e.g. cancelled appointment) instead of{' '}
              <em>"Are you sure you want to send 1 folders?"</em>, it auto-dismisses the alert, logs{' '}
              <code>CANNOT_SEND</code>, and moves on.
            </p>
          </div>

          <div className="ca-feature-item">
            <div className="ca-feature-head">
              <Copy size={16} className="ca-accent" />
              Unsent List &amp; Audit CSV
            </div>
            <p>
              One-click <strong>Copy Unsent</strong> (paste straight into Excel), <strong>Unsent CSV</strong> (only
              skipped/failed MRNs + exact reason), and <strong>All CSV</strong> for a full timestamped log.
            </p>
          </div>
        </div>

        <div className="ca-privacy-note">
          <ShieldCheck size={16} style={{ flexShrink: 0, marginTop: 2 }} />
          <span>
            <strong>Privacy:</strong> Everything executes strictly inside your own CerebralPlus browser tab. No patient
            names, MRNs, or Excel files are uploaded to this website or any external server.
          </span>
        </div>
      </section>

      {/* Step-by-Step Tutorial */}
      <section className="ca-card">
        <h2 className="ca-section-title">
          <BookOpen size={20} className="ca-accent" />
          Step-by-Step Tutorial
        </h2>
        <p className="ca-section-desc">
          Follow these steps once on the PC where CerebralPlus runs (local or via AnyDesk).
        </p>

        <div className="ca-steps">
          <div className="ca-step">
            <span className="ca-step-num">1</span>
            <div className="ca-step-body">
              <h3>Make sure Tampermonkey is installed</h3>
              <p>
                Open Chrome or Edge on the CerebralPlus PC and confirm the black square <strong>Tampermonkey</strong>{' '}
                extension icon appears in the top toolbar.
              </p>
            </div>
          </div>

          <div className="ca-step">
            <span className="ca-step-num">2</span>
            <div className="ca-step-body">
              <h3>Install the script</h3>
              <p>
                Click <strong>Install Link</strong> above (Tampermonkey auto-detects <code>.user.js</code> links), or
                click <strong>Copy Full Script</strong> → open Tampermonkey icon → <strong>Create a new script</strong>{' '}
                → replace everything with <code>Ctrl+V</code> → press <code>Ctrl+S</code>.
              </p>
            </div>
          </div>

          <div className="ca-step">
            <span className="ca-step-num">3</span>
            <div className="ca-step-body">
              <h3>Open CerebralPlus MRD Archive &amp; refresh</h3>
              <p>
                Go to <code>cerebral.ihhmy.com/cm-v2/archive</code> and press <code>F5</code>. A dark draggable{' '}
                <strong>CerebralPlus Auto-Send</strong> panel appears in the top-right corner (click <strong>Hide</strong>{' '}
                anytime to collapse it).
              </p>
            </div>
          </div>

          <div className="ca-step">
            <span className="ca-step-num">4</span>
            <div className="ca-step-body">
              <h3>Load your MRN Excel sheet</h3>
              <p>
                Export your sheet from <strong>MRN Sheet Scanner</strong> (columns <code>Shoplot MRN</code>,{' '}
                <code>Name</code>, <code>Mark</code>) and upload the <code>.xlsx</code> file — or select the cells in
                Excel, press <code>Ctrl+C</code>, and paste into the script's text box.
              </p>
              <div className="ca-step-tip">
                Tip: If the hospital network blocks the SheetJS CDN for <code>.xlsx</code> files, pasting straight from
                Excel works 100% offline with zero external requests.
              </div>
            </div>
          </div>

          <div className="ca-step">
            <span className="ca-step-num">5</span>
            <div className="ca-step-body">
              <h3>Run a Dry Run test first</h3>
              <p>
                Keep <strong>Dry Run</strong> checked. Test 1–3 marked rows and click <strong>Start</strong>. Confirm
                the script types the MRN, selects the dropdown suggestion, ticks the row, opens the{' '}
                <em>Send 1 folders</em> popup, clicks <strong>Cancel</strong>, and logs <code>DRY_RUN_OK</code>.
              </p>
            </div>
          </div>

          <div className="ca-step">
            <span className="ca-step-num">6</span>
            <div className="ca-step-body">
              <h3>Switch to Live Mode &amp; send</h3>
              <p>
                Uncheck <strong>Dry Run</strong> → click <strong>Start</strong> → click <strong>OK</strong> on the{' '}
                <code>LIVE MODE</code> browser confirmation. Use <strong>Pause</strong> or <strong>Stop</strong> anytime.
                If CerebralPlus feels sluggish, raise <strong>Delay (ms)</strong> from <code>800</code> to{' '}
                <code>1500</code>–<code>2000</code>.
              </p>
            </div>
          </div>

          <div className="ca-step">
            <span className="ca-step-num">7</span>
            <div className="ca-step-body">
              <h3>Export any unsent MRNs</h3>
              <p>
                When the run completes, click <strong>Copy Unsent</strong> to paste every skipped/cancelled/mismatched
                MRN straight into Excel (with reason), or click <strong>Unsent CSV</strong> / <strong>All CSV</strong>{' '}
                to download a record.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Animated System Walkthrough Video */}
      <section className="ca-card">
        <h2 className="ca-section-title">
          <Play size={20} className="ca-accent" />
          Watch How It Works (With CerebralPlus Open)
        </h2>
        <p className="ca-section-desc">
          Animated walkthrough showing the script operating live inside <code>cerebral.ihhmy.com/cm-v2/archive</code> —
          searching MRNs, picking the dropdown, verifying patient names, clicking <strong>Send Folder → Yes</strong>,
          handling cancelled appointments, and blocking wrong-patient matches. Uses fictional demo data.
        </p>
        <CerebralWalkthroughPlayer />
      </section>

      {/* Interactive Working Example */}
      <section className="ca-card">
        <h2 className="ca-section-title">
          <Play size={20} className="ca-accent" />
          Interactive Example (How It Works)
        </h2>
        <p className="ca-section-desc">
          All names and MRNs below are <strong>fictional sample data</strong>. Click any <code>Mark</code> button to
          toggle <code>O</code> on/off, adjust the safety switches on the mock panel, and hit{' '}
          <strong>Run Example</strong> to watch the script process each case in real time.
        </p>

        <div className="ca-sim-layout">
          {/* Left: Sample Excel Sheet */}
          <div>
            <div className="ca-sim-sheet-wrap">
              <div className="ca-sim-sheet-head">
                <span>Sample Excel: Shoplot MRN (fictional data)</span>
                <span>{markedCount} marked &quot;O&quot;</span>
              </div>
              <div className="ca-sim-table-scroll">
                <table className="ca-sim-table">
                  <thead>
                    <tr>
                      <th>Shoplot MRN</th>
                      <th>Name &amp; Scenario</th>
                      <th>Mark</th>
                      <th>Result</th>
                    </tr>
                  </thead>
                  <tbody>
                    {sampleRows.map((row) => {
                      const out = simOutcomes[row.mrn];
                      const isCurrent = simCurrentMrn === row.mrn;
                      return (
                        <tr
                          key={row.mrn}
                          className={`${isCurrent ? 'is-current' : ''} ${row.mark !== 'O' ? 'is-unmarked' : ''}`}
                        >
                          <td className="ca-mrn-cell">{row.mrn}</td>
                          <td>
                            <div>{row.name}</div>
                            <span className="ca-name-sub">{row.note}</span>
                          </td>
                          <td>
                            <button
                              type="button"
                              className={`ca-mark-toggle ${row.mark === 'O' ? 'is-marked' : ''}`}
                              onClick={() => toggleSampleMark(row.mrn)}
                              title="Click to toggle O mark"
                            >
                              {row.mark || '—'}
                            </button>
                          </td>
                          <td>
                            {out ? (
                              <span className={`ca-outcome-pill ca-pill-${out.tone}`}>{out.status}</span>
                            ) : (
                              <span className="ca-outcome-pill ca-pill-idle">
                                {row.mark === 'O' ? 'QUEUED' : 'SKIPPED'}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="ca-sample-tsv-wrap">
              <div className="ca-tsv-head">
                <span>What Ctrl+C / Ctrl+V from Excel looks like (TSV format):</span>
                <button className="ca-btn ca-btn-ghost ca-btn-sm" onClick={handleCopyTsv}>
                  {copiedTsv ? <Check size={13} /> : <Copy size={13} />}
                  {copiedTsv ? 'Copied!' : 'Copy Sample'}
                </button>
              </div>
              <pre className="ca-code-box">{sampleTsv}</pre>
            </div>
          </div>

          {/* Right: Mock Tampermonkey Panel */}
          <div className="ca-mock-panel" aria-label="Mock CerebralPlus Auto-Send Panel">
            <div className="ca-mock-header">
              <strong>CerebralPlus Auto-Send</strong>
              <span style={{ color: '#94a3b8', fontSize: '0.7rem' }}>Live Demo</span>
            </div>
            <div className="ca-mock-body">
              <div className="ca-mock-summary">
                Loaded {sampleRows.length} rows → {markedCount} marked &quot;O&quot; ready.
              </div>

              <div className="ca-sim-step-banner">{simStepText}</div>

              <div className="ca-mock-toggles">
                <label>
                  <input
                    type="checkbox"
                    checked={simDryRun}
                    disabled={simRunning}
                    onChange={(e) => setSimDryRun(e.target.checked)}
                  />
                  <span>
                    <strong>Dry Run</strong> (clicks Cancel on popup)
                  </span>
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={simOnlyInMrd}
                    disabled={simRunning}
                    onChange={(e) => setSimOnlyInMrd(e.target.checked)}
                  />
                  <span>Only &quot;In Medical Record&quot; rows</span>
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={simSkipMulti}
                    disabled={simRunning}
                    onChange={(e) => setSimSkipMulti(e.target.checked)}
                  />
                  <span>Skip if &gt;1 row matches MRN</span>
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={simVerifyName}
                    disabled={simRunning}
                    onChange={(e) => setSimVerifyName(e.target.checked)}
                  />
                  <span>Verify patient name matches Excel</span>
                </label>
              </div>

              <div className="ca-mock-btns">
                <button className="ca-mock-start" onClick={runSimulation} disabled={simRunning}>
                  <Play size={14} />
                  {simRunning ? 'Running...' : 'Run Example'}
                </button>
                <button className="ca-mock-reset" onClick={resetSim} title="Reset demo">
                  <RotateCcw size={14} />
                </button>
              </div>

              <div className="ca-mock-status-bar">
                <span>
                  {simLogs.length === 0
                    ? 'Idle'
                    : simRunning
                    ? 'Processing...'
                    : `${Object.values(simOutcomes).filter((o) => o.tone === 'ok').length} OK, ${
                        Object.values(simOutcomes).filter((o) => o.tone !== 'ok').length
                      } flagged`}
                </span>
                <span>Mock log output</span>
              </div>

              <div className="ca-mock-log" ref={logBoxRef}>
                {simLogs.length === 0 ? (
                  <div style={{ color: '#64748b' }}>Ready. Click &quot;Run Example&quot; to simulate...</div>
                ) : (
                  simLogs.map((entry, idx) => {
                    const color =
                      entry.tone === 'ok'
                        ? '#4ade80'
                        : entry.tone === 'warn'
                        ? '#fbbf24'
                        : entry.tone === 'err'
                        ? '#f87171'
                        : '#60a5fa';
                    return (
                      <div key={idx} style={{ color }}>
                        {entry.mrn ? `${entry.mrn} → ${entry.status}: ${entry.detail}` : entry.detail}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Log Status Reference */}
      <section className="ca-card">
        <h2 className="ca-section-title">
          <FileSpreadsheet size={20} className="ca-accent" />
          Log Status Reference
        </h2>
        <p className="ca-section-desc">
          Every processed MRN receives one clear status code in both the live panel and exported CSV.
        </p>

        <div className="ca-sim-table-scroll">
          <table className="ca-ref-table">
            <thead>
              <tr>
                <th>Status</th>
                <th>What Happened</th>
                <th>What To Do</th>
              </tr>
            </thead>
            <tbody>
              {STATUS_REFERENCE.map((item) => (
                <tr key={item.status}>
                  <td>
                    <span className={`ca-outcome-pill ca-pill-${item.tone}`}>{item.status}</span>
                  </td>
                  <td>{item.meaning}</td>
                  <td>{item.action}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* FAQ / Troubleshooting */}
      <section className="ca-card">
        <h2 className="ca-section-title">
          <HelpCircle size={20} className="ca-accent" />
          Quick FAQ &amp; Troubleshooting
        </h2>

        <div className="ca-faq-grid">
          <div className="ca-faq-item">
            <h3>It said DRY_RUN_OK — why didn&apos;t it send?</h3>
            <p>
              <strong>Dry Run</strong> is checked by default so you can verify safely first. Uncheck{' '}
              <strong>Dry Run</strong>, click <strong>Start</strong>, and confirm the <code>LIVE MODE</code> prompt to
              actually click <strong>Yes</strong>.
            </p>
          </div>

          <div className="ca-faq-item">
            <h3>What if CerebralPlus is lagging?</h3>
            <p>
              Every step waits dynamically for the real dropdown, spinner, table row, and popup (12s–15s timeouts + 1
              retry). On very slow days, raise <strong>Delay (ms)</strong> in the panel to <code>1500</code> or{' '}
              <code>2000</code>.
            </p>
          </div>

          <div className="ca-faq-item">
            <h3>Can I use a different mark instead of &quot;O&quot;?</h3>
            <p>
              Yes — change the <strong>Mark value</strong> box in the panel (e.g. <code>✓</code>, <code>YES</code>, or
              comma-separated <code>O, ✓</code>). Matching is case-insensitive.
            </p>
          </div>

          <div className="ca-faq-item">
            <h3>What if .xlsx upload says SheetJS CDN blocked?</h3>
            <p>
              Just open your Excel file, select columns A–C (MRN, Name, Mark), press <code>Ctrl+C</code>, and paste
              straight into the text box inside the panel. Works 100% offline.
            </p>
          </div>
        </div>
      </section>

      {/* Collapsible Source Viewer */}
      <section className="ca-card">
        <button
          type="button"
          className="ca-source-toggle"
          onClick={() => setShowSource((v) => !v)}
          aria-expanded={showSource}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.55rem' }}>
            <Code2 size={18} className="ca-accent" />
            View Full Userscript Source (v1.0.4)
          </span>
          {showSource ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </button>

        {showSource && (
          <pre className="ca-code-box ca-source-pre">
            {scriptText || 'Loading cerebral-auto-send.user.js...'}
          </pre>
        )}
      </section>
    </div>
  );
}
