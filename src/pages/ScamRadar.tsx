import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldAlert,
  ShieldCheck,
  ShieldQuestion,
  Search,
  ExternalLink,
  Copy,
  Check,
  AlertTriangle,
  ThumbsUp,
  PlusCircle,
  Globe,
  MessageSquareWarning,
  ArrowLeft,
  Loader2,
  Sparkles,
  Settings2,
  X,
  Radar,
  Phone,
  Home,
} from 'lucide-react';
import {
  collection,
  query,
  where,
  getDocs,
  addDoc,
  updateDoc,
  doc,
  increment,
  orderBy,
  limit,
} from 'firebase/firestore';
import { db, trackPage } from '../lib/firebase';
import {
  COUNTRY_OPTIONS,
  SCAM_CATEGORIES,
  REPORT_PLATFORMS,
  NormalizedPhone,
  LiveOsintHit,
  AiWebInvestigation,
  CommunityReport,
  normalizePhoneNumber,
  searchWebAutoFetch,
  searchInternetWithGemini,
  searchRedditForNumber,
  buildPlatformSearchLinks,
  calculateRiskScore,
} from '../utils/scamRadarUtils';
import RentalScamShield from '../components/RentalScamShield';
import './scamRadar.css';

type MainMode = 'phone' | 'rental';
type ResultTab = 'results' | 'ai' | 'community' | 'manual';

const DEFAULT_WORKER_URL = 'https://scamradar-api.hazproject.workers.dev';

const STORAGE_KEYS = {
  serper: 'scamradar_serper_api_key',
  worker: 'scamradar_worker_url',
  gemini: 'scamradar_gemini_api_key',
};

export default function ScamRadar() {
  const [mainMode, setMainMode] = useState<MainMode>('phone');
  const [countryCode, setCountryCode] = useState('+60');
  const [phoneInput, setPhoneInput] = useState('');

  // Engine settings (built-in Cloudflare Worker works out of the box with zero API key!)
  const [serperKey, setSerperKey] = useState(() => localStorage.getItem(STORAGE_KEYS.serper) || '');
  const [workerUrl, setWorkerUrl] = useState(
    () => localStorage.getItem(STORAGE_KEYS.worker) || DEFAULT_WORKER_URL
  );
  const [geminiKey, setGeminiKey] = useState(() => localStorage.getItem(STORAGE_KEYS.gemini) || '');
  const [showSettings, setShowSettings] = useState(false);
  const [draftSerper, setDraftSerper] = useState('');
  const [draftWorker, setDraftWorker] = useState('');
  const [draftGemini, setDraftGemini] = useState('');

  // Active scan state
  const [isScanning, setIsScanning] = useState(false);
  const [scanStatus, setScanStatus] = useState('');
  const [normalized, setNormalized] = useState<NormalizedPhone | null>(null);
  const [aiResult, setAiResult] = useState<AiWebInvestigation | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [liveHits, setLiveHits] = useState<LiveOsintHit[]>([]);
  const [platformFilter, setPlatformFilter] = useState<string>('All');
  const [osintNotes, setOsintNotes] = useState<string[]>([]);
  const [communityReports, setCommunityReports] = useState<CommunityReport[]>([]);
  const [recentReports, setRecentReports] = useState<CommunityReport[]>([]);
  const [resultTab, setResultTab] = useState<ResultTab>('results');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Report form state
  const [showReportForm, setShowReportForm] = useState(false);
  const [reportVerdict, setReportVerdict] = useState<'scam' | 'spam' | 'safe'>('scam');
  const [reportCategory, setReportCategory] = useState(SCAM_CATEGORIES[0]);
  const [reportPlatform, setReportPlatform] = useState('Facebook');
  const [reportDesc, setReportDesc] = useState('');
  const [isSubmittingReport, setIsSubmittingReport] = useState(false);
  const [reportFeedback, setReportFeedback] = useState<string | null>(null);
  const [upvotedIds, setUpvotedIds] = useState<Record<string, boolean>>({});

  const hasAutoWebEngine = Boolean(workerUrl.trim() || serperKey.trim());
  const hasAnyLiveEngine = hasAutoWebEngine || Boolean(geminiKey.trim());

  useEffect(() => {
    trackPage('ScamRadar');
    loadRecentCommunityReports();
  }, []);

  const loadRecentCommunityReports = async () => {
    try {
      const q = query(
        collection(db, 'scam_reports'),
        orderBy('createdAt', 'desc'),
        limit(6)
      );
      const snap = await getDocs(q);
      const items: CommunityReport[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<CommunityReport, 'id'>),
      }));
      setRecentReports(items);
    } catch {
      // ignore if empty or offline
    }
  };

  const copyText = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  const openSettings = () => {
    setDraftSerper(serperKey);
    setDraftWorker(workerUrl);
    setDraftGemini(geminiKey);
    setShowSettings((v) => !v);
  };

  const saveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    const s = draftSerper.trim();
    const w = draftWorker.trim();
    const g = draftGemini.trim();

    if (s) localStorage.setItem(STORAGE_KEYS.serper, s);
    else localStorage.removeItem(STORAGE_KEYS.serper);

    if (w && w !== DEFAULT_WORKER_URL) localStorage.setItem(STORAGE_KEYS.worker, w);
    else localStorage.removeItem(STORAGE_KEYS.worker);

    if (g) localStorage.setItem(STORAGE_KEYS.gemini, g);
    else localStorage.removeItem(STORAGE_KEYS.gemini);

    setSerperKey(s);
    setWorkerUrl(w || DEFAULT_WORKER_URL);
    setGeminiKey(g);
    setShowSettings(false);
  };

  const runLookup = useCallback(async (rawNumber: string, overrideCountry?: string) => {
    const norm = normalizePhoneNumber(rawNumber, overrideCountry || countryCode);
    if (!norm) return;

    setNormalized(norm);
    setPhoneInput(rawNumber);
    setIsScanning(true);
    setAiResult(null);
    setAiError(null);
    setLiveHits([]);
    setPlatformFilter('All');
    setOsintNotes([]);
    setCommunityReports([]);
    setShowReportForm(false);
    setReportFeedback(null);

    const activeWebEngine = Boolean(workerUrl.trim() || serperKey.trim());
    setScanStatus(
      activeWebEngine
        ? 'Auto-fetching live results from Facebook, Threads, X, Reddit, TikTok, Truecaller/Tellows/WhoCallsMe & Community DB...'
        : geminiKey.trim()
        ? 'Running Live Google AI Search, Reddit & Community DB...'
        : 'Searching Community DB & Reddit public threads...'
    );

    const dbPromise = (async () => {
      try {
        const q = query(
          collection(db, 'scam_reports'),
          where('phoneKey', '==', norm.canonicalKey)
        );
        const snap = await getDocs(q);
        return snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<CommunityReport, 'id'>) }))
          .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
      } catch {
        return [];
      }
    })();

    const webPromise = activeWebEngine
      ? searchWebAutoFetch(norm, { workerUrl, serperKey })
      : Promise.resolve({ hits: [] as LiveOsintHit[], error: undefined });

    const [reports, webRes, redditRes] = await Promise.all([
      dbPromise,
      webPromise,
      searchRedditForNumber(norm),
    ]);

    // Merge & deduplicate auto-fetched web hits + Reddit hits
    const seenUrls = new Set<string>();
    const mergedHits: LiveOsintHit[] = [];
    for (const hit of [...webRes.hits, ...redditRes.hits]) {
      if (hit.url && seenUrls.has(hit.url)) continue;
      if (hit.url) seenUrls.add(hit.url);
      mergedHits.push(hit);
    }

    mergedHits.sort((a, b) => {
      if (a.isScamSignal !== b.isScamSignal) return a.isScamSignal ? -1 : 1;
      return b.matchedKeywords.length - a.matchedKeywords.length;
    });

    // Show live results immediately while Gemini analyzes them
    setCommunityReports(reports);
    setLiveHits(mergedHits);

    let aiRes: { result: AiWebInvestigation | null; error?: string } = { result: null };
    if (geminiKey.trim()) {
      setScanStatus(
        mergedHits.length > 0
          ? `Analyzing ${mergedHits.length} live web & social results with Gemini 3.5 AI...`
          : 'Running Gemini 3.5 AI web analysis...'
      );
      aiRes = await searchInternetWithGemini(norm, geminiKey, mergedHits);
    }

    const notes: string[] = [];
    if (webRes.error) notes.push(`Auto-Search Engine: ${webRes.error}`);
    if (redditRes.error && !activeWebEngine) {
      notes.push(`Reddit direct API: ${redditRes.error}`);
    }

    setCommunityReports(reports);
    setLiveHits(mergedHits);
    setOsintNotes(notes);
    setAiResult(aiRes.result);
    setAiError(aiRes.error || null);
    setIsScanning(false);
    setScanStatus('');

    if (mergedHits.length > 0) {
      setResultTab('results');
    } else if (aiRes.result) {
      setResultTab('ai');
    } else if (reports.length > 0) {
      setResultTab('community');
    } else {
      setResultTab('results');
    }
  }, [countryCode, workerUrl, serperKey, geminiKey]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!phoneInput.trim()) return;
    runLookup(phoneInput, countryCode);
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!normalized || !reportDesc.trim()) return;

    setIsSubmittingReport(true);
    setReportFeedback(null);
    try {
      const payload = {
        phoneKey: normalized.canonicalKey,
        displayPhone: normalized.e164,
        verdict: reportVerdict,
        category: reportVerdict === 'safe' ? 'Safe / Legitimate Business' : reportCategory,
        platform: reportPlatform,
        description: reportDesc.trim().slice(0, 600),
        upvotes: 1,
        createdAt: Date.now(),
      };

      const docRef = await addDoc(collection(db, 'scam_reports'), payload);
      const created: CommunityReport = { id: docRef.id, ...payload };

      setCommunityReports((prev) => [created, ...prev]);
      setRecentReports((prev) => [created, ...prev.slice(0, 5)]);
      setReportDesc('');
      setShowReportForm(false);
      setResultTab('community');
      setReportFeedback('Report saved to ScamRadar community database.');
    } catch (err: any) {
      setReportFeedback(`Could not save report: ${err?.message || 'Check connection'}`);
    } finally {
      setIsSubmittingReport(false);
    }
  };

  const handleUpvoteReport = async (reportId: string) => {
    if (upvotedIds[reportId]) return;
    setUpvotedIds((prev) => ({ ...prev, [reportId]: true }));
    setCommunityReports((prev) =>
      prev.map((r) => (r.id === reportId ? { ...r, upvotes: (r.upvotes || 0) + 1 } : r))
    );
    try {
      await updateDoc(doc(db, 'scam_reports', reportId), {
        upvotes: increment(1),
      });
    } catch {
      // ignore if offline
    }
  };

  const risk = normalized
    ? calculateRiskScore(communityReports, liveHits, aiResult, hasAnyLiveEngine, aiError)
    : null;
  const searchMatrix = normalized ? buildPlatformSearchLinks(normalized) : null;

  // Compute available platform filter pills from actual returned hits
  const platformCounts = liveHits.reduce<Record<string, number>>((acc, h) => {
    acc[h.platform] = (acc[h.platform] || 0) + 1;
    return acc;
  }, {});
  const availablePlatforms = ['All', ...Object.keys(platformCounts)];
  const filteredHits =
    platformFilter === 'All'
      ? liveHits
      : liveHits.filter((h) => h.platform === platformFilter);

  return (
    <div className="scamradar-page">
      {/* Top Bar */}
      <div className="sr-topbar">
        <Link to="/" className="sr-back-btn">
          <ArrowLeft size={16} />
          <span>Back to Haz Projects</span>
        </Link>
        <div className="sr-badge-pill">
          <Radar size={13} />
          <span>Auto-Fetch OSINT Detector</span>
        </div>
      </div>

      {/* Hero Header */}
      <header className="sr-hero">
        <div className="sr-hero-icon">
          <ShieldAlert size={30} />
        </div>
        <h1>ScamRadar</h1>
        <p className="sr-hero-sub">
          Enter a phone number to automatically pull live results from Facebook, Threads, X, Reddit, TikTok,
          spam directories (Truecaller, Tellows, WhoCallsMe, Whoscall) &amp; community reports right here — no clicking out to other sites.
        </p>
      </header>

      {/* Main Search Card */}
      <section className="sr-glass-card sr-input-card">
        <div className="sr-mode-tabs">
          <button
            type="button"
            className={`sr-mode-tab ${mainMode === 'phone' ? 'active' : ''}`}
            onClick={() => setMainMode('phone')}
          >
            <Phone size={16} />
            <span>Phone &amp; Web Lookup</span>
          </button>
          <button
            type="button"
            className={`sr-mode-tab ${mainMode === 'rental' ? 'active' : ''}`}
            onClick={() => setMainMode('rental')}
          >
            <Home size={16} />
            <span>Rental &amp; Homestay Scam Shield (MY)</span>
          </button>
        </div>

        {mainMode === 'phone' && (
        <form className="sr-lookup-form" onSubmit={handleSearchSubmit}>
          <div className="sr-input-row">
            <select
              className="sr-country-select"
              value={countryCode}
              onChange={(e) => setCountryCode(e.target.value)}
              aria-label="Country code"
            >
              {COUNTRY_OPTIONS.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.flag} {c.code} ({c.name})
                </option>
              ))}
            </select>

            <div className="sr-phone-input-wrap">
              <Search size={18} className="sr-input-icon" />
              <input
                type="text"
                className="sr-phone-input"
                placeholder={`e.g. ${COUNTRY_OPTIONS.find((c) => c.code === countryCode)?.example || '012-345 6789'}`}
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
              />
              {phoneInput && (
                <button
                  type="button"
                  className="sr-clear-btn"
                  onClick={() => setPhoneInput('')}
                  aria-label="Clear number"
                >
                  <X size={15} />
                </button>
              )}
            </div>

            <button
              type="submit"
              className="sr-primary-btn"
              disabled={isScanning || phoneInput.replace(/\D/g, '').length < 7}
            >
              {isScanning ? (
                <>
                  <Loader2 size={17} className="sr-spin" />
                  <span>Scanning...</span>
                </>
              ) : (
                <>
                  <Search size={17} />
                  <span>Deep Scan</span>
                </>
              )}
            </button>
          </div>

          {/* Search Engine Connection Bar */}
          <div className="sr-engine-bar">
            <div className="sr-engine-status">
              <Sparkles size={14} className={hasAutoWebEngine ? 'sr-key-active' : 'sr-key-off'} />
              {hasAutoWebEngine ? (
                <span>
                  <strong>Live Search Engine: Online</strong> ({workerUrl === DEFAULT_WORKER_URL ? 'Built-in ScamRadar Cloud' : workerUrl ? 'Custom Worker' : 'Serper API'}
                  {geminiKey ? ' + Gemini AI' : ''}) — no API key needed.
                </span>
              ) : (
                <span>
                  <strong>Auto-Fetch Search: Not connected.</strong> Add a free <strong>Serper.dev</strong> key (or Cloudflare Worker URL) to auto-display Facebook, Threads, X, Reddit &amp; Truecaller/Spam DB results inline.
                </span>
              )}
            </div>
            <button
              type="button"
              className="sr-key-toggle-btn"
              onClick={openSettings}
            >
              <Settings2 size={13} />
              <span>{hasAutoWebEngine ? 'Engine Settings' : 'Connect Search Engine'}</span>
            </button>
          </div>

          {showSettings && (
            <div className="sr-key-drawer">
              <div className="sr-settings-grid">
                <div className="sr-setting-item">
                  <label className="sr-setting-label">
                    1. Serper.dev API Key <span>(Recommended — 2,500 free Google searches)</span>
                  </label>
                  <div className="sr-key-help">
                    Get a free key at{' '}
                    <a href="https://serper.dev" target="_blank" rel="noopener noreferrer">
                      serper.dev
                    </a>
                    . Fetches live Facebook, Threads, X, Reddit, TikTok &amp; Spam DB snippets directly into ScamRadar.
                  </div>
                  <input
                    type="password"
                    className="sr-key-input"
                    placeholder="Paste Serper API key..."
                    value={draftSerper}
                    onChange={(e) => setDraftSerper(e.target.value)}
                  />
                </div>

                <div className="sr-setting-item">
                  <label className="sr-setting-label">
                    2. Cloudflare Worker URL <span>(Optional — keeps Serper key server-side)</span>
                  </label>
                  <div className="sr-key-help">
                    Deploy <code>scamradar-worker/</code> on Cloudflare Workers and paste its URL here (overrides direct Serper key).
                  </div>
                  <input
                    type="url"
                    className="sr-key-input"
                    placeholder="https://scamradar-api.your-name.workers.dev"
                    value={draftWorker}
                    onChange={(e) => setDraftWorker(e.target.value)}
                  />
                </div>

                <div className="sr-setting-item">
                  <label className="sr-setting-label">
                    3. Gemini API Key <span>(Optional — adds AI summary &amp; caller verdict)</span>
                  </label>
                  <div className="sr-key-help">
                    Free key from{' '}
                    <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer">
                      Google AI Studio
                    </a>
                    .
                  </div>
                  <input
                    type="password"
                    className="sr-key-input"
                    placeholder="Paste Gemini API key (AIza...)"
                    value={draftGemini}
                    onChange={(e) => setDraftGemini(e.target.value)}
                  />
                </div>
              </div>

              <div className="sr-form-footer" style={{ marginTop: '0.85rem' }}>
                <button type="button" className="sr-secondary-btn" onClick={() => setShowSettings(false)}>
                  Cancel
                </button>
                <button type="button" className="sr-primary-btn small" onClick={saveSettings}>
                  Save Settings
                </button>
              </div>
            </div>
          )}

          {isScanning && <div className="sr-scan-status">{scanStatus}</div>}

          {recentReports.length > 0 && !normalized && (
            <div className="sr-recent-strip">
              <span className="sr-recent-label">Recently reported:</span>
              <div className="sr-recent-chips">
                {recentReports.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    className={`sr-recent-chip verdict-${r.verdict}`}
                    onClick={() => runLookup(r.displayPhone)}
                  >
                    <span>{r.displayPhone}</span>
                    <span className="sr-chip-tag">{r.verdict.toUpperCase()}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </form>
        )}

        {mainMode === 'rental' && (
          <RentalScamShield
            workerUrl={workerUrl}
            serperKey={serperKey}
            onOpenSettings={() => {
              setMainMode('phone');
              openSettings();
            }}
          />
        )}
      </section>

      {/* Results Area (Phone Mode) */}
      {mainMode === 'phone' && normalized && risk && searchMatrix && (
        <div className="sr-results-container">
          {/* Risk Summary Card */}
          <section className={`sr-glass-card sr-risk-card risk-${risk.level.toLowerCase()}`}>
            <div className="sr-risk-top">
              <div className="sr-risk-meter">
                <div className="sr-score-circle">
                  <span className="sr-score-num">{risk.score}</span>
                  <span className="sr-score-max">/100</span>
                </div>
                <div className="sr-risk-info">
                  <div className="sr-risk-badge-row">
                    {risk.level === 'CRITICAL' || risk.level === 'HIGH' ? (
                      <ShieldAlert size={18} />
                    ) : risk.level === 'LOW' ? (
                      <ShieldCheck size={18} />
                    ) : (
                      <ShieldQuestion size={18} />
                    )}
                    <span className="sr-risk-level">{risk.level}</span>
                    <span className="sr-risk-label">— {risk.label}</span>
                  </div>
                  <div className="sr-target-number">
                    <span className="sr-mono">{normalized.e164}</span>
                    <span className="sr-target-alt">({normalized.localDashed})</span>
                    <button
                      type="button"
                      className="sr-icon-copy"
                      onClick={() => copyText(normalized.localCompact, 'main')}
                      title="Copy number"
                    >
                      {copiedKey === 'main' ? <Check size={14} /> : <Copy size={14} />}
                    </button>
                  </div>
                  <div className="sr-meta-row">
                    <span>{normalized.country.flag} {normalized.country.name}</span>
                    <span>•</span>
                    <span>{normalized.carrier}</span>
                    <span>•</span>
                    <span>{normalized.lineType}</span>
                    {aiResult && aiResult.callerIdentity !== 'Unknown' && (
                      <>
                        <span>•</span>
                        <span className="sr-caller-tag">Caller: {aiResult.callerIdentity}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <div className="sr-risk-actions">
                <button
                  type="button"
                  className="sr-report-cta"
                  onClick={() => setShowReportForm((v) => !v)}
                >
                  <PlusCircle size={16} />
                  <span>{showReportForm ? 'Close Form' : 'Report Number'}</span>
                </button>
              </div>
            </div>

            <ul className="sr-reasons-list">
              {risk.reasons.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>

            <div className="sr-variants-bar">
              <span className="sr-variants-label">Formats searched:</span>
              <div className="sr-variant-chips">
                {normalized.variants.map((v) => (
                  <button
                    key={v}
                    type="button"
                    className="sr-variant-chip"
                    onClick={() => copyText(v, v)}
                    title="Click to copy"
                  >
                    <span>{v}</span>
                    {copiedKey === v ? <Check size={11} /> : <Copy size={11} />}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Inline Report Form */}
          {showReportForm && (
            <section className="sr-glass-card sr-report-form-card">
              <div className="sr-section-title">
                <MessageSquareWarning size={18} />
                <span>Submit Community Report for {normalized.e164}</span>
              </div>
              <form onSubmit={handleSubmitReport} className="sr-report-form">
                <div className="sr-verdict-group">
                  {(['scam', 'spam', 'safe'] as const).map((v) => (
                    <button
                      key={v}
                      type="button"
                      className={`sr-verdict-btn verdict-${v} ${reportVerdict === v ? 'selected' : ''}`}
                      onClick={() => setReportVerdict(v)}
                    >
                      {v === 'scam' ? '🚨 Confirmed Scam' : v === 'spam' ? '📢 Spam / Telemarketer' : '✅ Safe / Legit'}
                    </button>
                  ))}
                </div>

                <div className="sr-form-grid">
                  {reportVerdict !== 'safe' && (
                    <label className="sr-field">
                      <span>Scam Category</span>
                      <select
                        value={reportCategory}
                        onChange={(e) => setReportCategory(e.target.value)}
                      >
                        {SCAM_CATEGORIES.filter((c) => !c.startsWith('Safe')).map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </label>
                  )}

                  <label className="sr-field">
                    <span>Where did you encounter this number?</span>
                    <select
                      value={reportPlatform}
                      onChange={(e) => setReportPlatform(e.target.value)}
                    >
                      {REPORT_PLATFORMS.map((p) => (
                        <option key={p} value={p}>{p}</option>
                      ))}
                    </select>
                  </label>
                </div>

                <label className="sr-field">
                  <span>What happened?</span>
                  <textarea
                    rows={3}
                    required
                    placeholder="e.g. Pretended to be from bank/LHDN/courier, or saw people warning about this number on Facebook..."
                    value={reportDesc}
                    onChange={(e) => setReportDesc(e.target.value)}
                  />
                </label>

                <div className="sr-form-footer">
                  <button type="button" className="sr-secondary-btn" onClick={() => setShowReportForm(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="sr-primary-btn" disabled={isSubmittingReport}>
                    {isSubmittingReport ? 'Saving...' : 'Publish Report'}
                  </button>
                </div>
              </form>
            </section>
          )}

          {reportFeedback && <div className="sr-toast">{reportFeedback}</div>}

          {/* Result Tabs */}
          <div className="sr-result-tabs">
            <button
              type="button"
              className={`sr-result-tab ${resultTab === 'results' ? 'active' : ''}`}
              onClick={() => setResultTab('results')}
            >
              <Globe size={15} />
              <span>Live Internet Results</span>
              <span className="sr-count-pill">{liveHits.length}</span>
            </button>
            <button
              type="button"
              className={`sr-result-tab ${resultTab === 'community' ? 'active' : ''}`}
              onClick={() => setResultTab('community')}
            >
              <MessageSquareWarning size={15} />
              <span>Community Reports</span>
              <span className="sr-count-pill">{communityReports.length}</span>
            </button>
            {geminiKey && (
              <button
                type="button"
                className={`sr-result-tab ${resultTab === 'ai' ? 'active' : ''}`}
                onClick={() => setResultTab('ai')}
              >
                <Sparkles size={15} />
                <span>AI Summary</span>
              </button>
            )}
            <button
              type="button"
              className={`sr-result-tab ${resultTab === 'manual' ? 'active' : ''}`}
              onClick={() => setResultTab('manual')}
            >
              <ExternalLink size={15} />
              <span>Manual Links</span>
            </button>
          </div>

          {/* TAB 1: AUTO-FETCHED LIVE INTERNET & SOCIAL RESULTS */}
          {resultTab === 'results' && (
            <section className="sr-glass-card sr-tab-panel">
              <div className="sr-panel-header">
                <div>
                  <h3>Live Internet, Social Media &amp; Spam Directory Results</h3>
                  <p>
                    Actual mentions fetched automatically across Facebook, Threads, X, Reddit, TikTok, Instagram, Telegram, Truecaller/Tellows/WhoCallsMe &amp; Google Web.
                  </p>
                </div>
              </div>

              {osintNotes.length > 0 && (
                <div className="sr-info-banner">
                  <AlertTriangle size={15} />
                  <div>
                    {osintNotes.map((n, idx) => (
                      <div key={idx}>{n}</div>
                    ))}
                  </div>
                </div>
              )}

              {liveHits.length > 0 && (
                <div className="sr-filter-pills">
                  {availablePlatforms.map((plat) => (
                    <button
                      key={plat}
                      type="button"
                      className={`sr-filter-pill ${platformFilter === plat ? 'active' : ''}`}
                      onClick={() => setPlatformFilter(plat)}
                    >
                      <span>{plat}</span>
                      <span className="sr-filter-count">
                        {plat === 'All' ? liveHits.length : platformCounts[plat]}
                      </span>
                    </button>
                  ))}
                </div>
              )}

              {filteredHits.length === 0 ? (
                <div className="sr-empty-state">
                  {!hasAutoWebEngine ? (
                    <>
                      <p>
                        Connect a free <strong>Serper.dev</strong> API key (or deploy the included Cloudflare Worker) so ScamRadar automatically fetches Facebook, Threads, X, Reddit, TikTok &amp; Spam DB results directly into this page.
                      </p>
                      <button
                        type="button"
                        className="sr-primary-btn small"
                        onClick={() => {
                          openSettings();
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                      >
                        <Settings2 size={15} />
                        <span>Connect Auto-Search Engine</span>
                      </button>
                    </>
                  ) : (
                    <p>
                      No public posts or spam directory pages indexed on Google for <strong>{normalized.e164}</strong>.
                      If this scam was only shared inside a private Facebook group or WhatsApp chat, report it to Community Reports so others are warned!
                    </p>
                  )}
                </div>
              ) : (
                <div className="sr-hits-list">
                  {filteredHits.map((hit) => (
                    <a
                      key={hit.id}
                      href={hit.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`sr-hit-card ${hit.isScamSignal ? 'scam-signal' : ''}`}
                    >
                      <div className="sr-hit-meta">
                        <span className={`sr-hit-platform plat-${hit.platform.toLowerCase().replace(/\s+/g, '-')}`}>
                          {hit.platform}
                        </span>
                        {hit.community && <span className="sr-hit-comm">{hit.community}</span>}
                        {hit.isScamSignal && <span className="sr-hit-flag">Scam / Spam Signal</span>}
                        {hit.createdAt && <span className="sr-hit-date">{hit.createdAt}</span>}
                      </div>
                      <div className="sr-hit-title">
                        <span>{hit.title}</span>
                        <ExternalLink size={14} />
                      </div>
                      <p className="sr-hit-snippet">{hit.snippet || hit.url}</p>
                      {hit.matchedKeywords.length > 0 && (
                        <div className="sr-keyword-chips">
                          {hit.matchedKeywords.map((kw) => (
                            <span key={kw} className="sr-kw-chip">{kw}</span>
                          ))}
                        </div>
                      )}
                    </a>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* TAB 2: Community Reports (Firestore) */}
          {resultTab === 'community' && (
            <section className="sr-glass-card sr-tab-panel">
              <div className="sr-panel-header">
                <div>
                  <h3>ScamRadar Community Reports</h3>
                  <p>Crowdsourced reports saved in Firebase.</p>
                </div>
                <button
                  type="button"
                  className="sr-primary-btn small"
                  onClick={() => setShowReportForm(true)}
                >
                  <PlusCircle size={15} />
                  <span>Add Report</span>
                </button>
              </div>

              {communityReports.length === 0 ? (
                <div className="sr-empty-state">
                  <p>No community reports for <strong>{normalized.e164}</strong> yet.</p>
                  <button
                    type="button"
                    className="sr-primary-btn small"
                    onClick={() => setShowReportForm(true)}
                  >
                    Be the first to report it
                  </button>
                </div>
              ) : (
                <div className="sr-reports-list">
                  {communityReports.map((rep) => (
                    <div key={rep.id} className={`sr-report-card verdict-${rep.verdict}`}>
                      <div className="sr-report-head">
                        <div className="sr-report-badges">
                          <span className={`sr-verdict-pill verdict-${rep.verdict}`}>
                            {rep.verdict.toUpperCase()}
                          </span>
                          <span className="sr-cat-pill">{rep.category}</span>
                          <span className="sr-plat-pill">via {rep.platform}</span>
                        </div>
                        <span className="sr-report-date">
                          {rep.createdAt ? new Date(rep.createdAt).toLocaleDateString() : ''}
                        </span>
                      </div>
                      <p className="sr-report-desc">{rep.description}</p>
                      <div className="sr-report-actions">
                        <button
                          type="button"
                          className={`sr-upvote-btn ${upvotedIds[rep.id] ? 'voted' : ''}`}
                          onClick={() => handleUpvoteReport(rep.id)}
                          disabled={!!upvotedIds[rep.id]}
                        >
                          <ThumbsUp size={13} />
                          <span>Confirm ({rep.upvotes || 1})</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* TAB 3: Optional Gemini AI Summary */}
          {resultTab === 'ai' && (
            <section className="sr-glass-card sr-tab-panel">
              {aiError && (
                <div className="sr-info-banner">
                  <AlertTriangle size={15} />
                  <div>Gemini AI error: {aiError}</div>
                </div>
              )}

              {aiResult ? (
                <div className="sr-ai-report">
                  <div className="sr-ai-meta-grid">
                    <div className="sr-ai-stat">
                      <span className="sr-ai-stat-label">Web Verdict</span>
                      <span className={`sr-ai-stat-val verdict-${aiResult.verdict.toLowerCase()}`}>
                        {aiResult.verdict}
                      </span>
                    </div>
                    <div className="sr-ai-stat">
                      <span className="sr-ai-stat-label">Detected Caller / Entity</span>
                      <span className="sr-ai-stat-val">{aiResult.callerIdentity}</span>
                    </div>
                    <div className="sr-ai-stat">
                      <span className="sr-ai-stat-label">Category / Type</span>
                      <span className="sr-ai-stat-val">{aiResult.scamType}</span>
                    </div>
                  </div>
                  <p className="sr-ai-summary">{aiResult.summary}</p>
                  {aiResult.findings.length > 0 && (
                    <div className="sr-ai-block">
                      <h4 className="sr-group-heading">Key Findings</h4>
                      <ul className="sr-ai-findings">
                        {aiResult.findings.map((f, idx) => (
                          <li key={idx}>{f}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  {aiResult.sources.length > 0 && (
                    <div className="sr-ai-block">
                      <h4 className="sr-group-heading">AI Sources ({aiResult.sources.length})</h4>
                      <div className="sr-sources-list">
                        {aiResult.sources.map((src, idx) => (
                          <a
                            key={idx}
                            href={src.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="sr-source-chip"
                          >
                            <span>{src.title}</span>
                            <ExternalLink size={12} />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="sr-empty-state">
                  <p>No AI summary available for this lookup.</p>
                </div>
              )}
            </section>
          )}

          {/* TAB 4: Manual Fallback Links */}
          {resultTab === 'manual' && (
            <section className="sr-glass-card sr-tab-panel">
              <div className="sr-panel-header">
                <div>
                  <h3>Manual Fallback Links (Login-Walled Sites)</h3>
                  <p>
                    Only needed if you want to manually check private Facebook groups you&apos;ve joined or official PDRM Semak Mule.
                  </p>
                </div>
                <button
                  type="button"
                  className="sr-secondary-btn"
                  onClick={() => copyText(searchMatrix.booleanQuery, 'boolean')}
                >
                  {copiedKey === 'boolean' ? <Check size={14} /> : <Copy size={14} />}
                  <span>{copiedKey === 'boolean' ? 'Copied Query' : 'Copy Boolean Query'}</span>
                </button>
              </div>
              <div className="sr-link-grid">
                {searchMatrix.links.map((item) => (
                  <a
                    key={item.id}
                    href={item.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="sr-platform-card"
                  >
                    <div className="sr-platform-top">
                      <span className="sr-platform-badge">{item.badge}</span>
                      <ExternalLink size={14} className="sr-ext-icon" />
                    </div>
                    <div className="sr-platform-name">{item.name}</div>
                    <div className="sr-platform-desc">{item.description}</div>
                  </a>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Disclaimer Footer */}
      <footer className="sr-footer">
        <p>
          ScamRadar automatically queries public web, social media, spam directories, and community reports.
          Always double-check with official authorities (e.g., PDRM CCID / Semak Mule) as phone numbers can be spoofed or recycled.
        </p>
      </footer>
    </div>
  );
}
