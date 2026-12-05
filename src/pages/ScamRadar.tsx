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
  KeyRound,
  X,
  Radar,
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
  searchInternetWithGemini,
  searchRedditForNumber,
  buildPlatformSearchLinks,
  calculateRiskScore,
} from '../utils/scamRadarUtils';
import './scamRadar.css';

type ResultTab = 'ai' | 'social' | 'osint' | 'community';

const GEMINI_KEY_STORAGE = 'scamradar_gemini_api_key';

export default function ScamRadar() {
  const [countryCode, setCountryCode] = useState('+60');
  const [phoneInput, setPhoneInput] = useState('');

  // Gemini Live Google Search API Key (stored locally in user's browser)
  const [geminiKey, setGeminiKey] = useState(() => localStorage.getItem(GEMINI_KEY_STORAGE) || '');
  const [showKeyInput, setShowKeyInput] = useState(false);
  const [tempKey, setTempKey] = useState('');

  // Active scan state
  const [isScanning, setIsScanning] = useState(false);
  const [scanStatus, setScanStatus] = useState('');
  const [normalized, setNormalized] = useState<NormalizedPhone | null>(null);
  const [aiResult, setAiResult] = useState<AiWebInvestigation | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [liveHits, setLiveHits] = useState<LiveOsintHit[]>([]);
  const [osintNotes, setOsintNotes] = useState<string[]>([]);
  const [communityReports, setCommunityReports] = useState<CommunityReport[]>([]);
  const [recentReports, setRecentReports] = useState<CommunityReport[]>([]);
  const [resultTab, setResultTab] = useState<ResultTab>('ai');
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

  const saveGeminiKey = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = tempKey.trim();
    if (trimmed) {
      localStorage.setItem(GEMINI_KEY_STORAGE, trimmed);
      setGeminiKey(trimmed);
    } else {
      localStorage.removeItem(GEMINI_KEY_STORAGE);
      setGeminiKey('');
    }
    setShowKeyInput(false);
  };

  const clearGeminiKey = () => {
    localStorage.removeItem(GEMINI_KEY_STORAGE);
    setGeminiKey('');
    setTempKey('');
    setShowKeyInput(false);
  };

  const runLookup = useCallback(async (rawNumber: string, overrideCountry?: string, overrideKey?: string) => {
    const norm = normalizePhoneNumber(rawNumber, overrideCountry || countryCode);
    if (!norm) return;

    const activeKey = overrideKey !== undefined ? overrideKey : geminiKey;

    setNormalized(norm);
    setPhoneInput(rawNumber);
    setIsScanning(true);
    setAiResult(null);
    setAiError(null);
    setLiveHits([]);
    setOsintNotes([]);
    setCommunityReports([]);
    setShowReportForm(false);
    setReportFeedback(null);

    setScanStatus(
      activeKey
        ? 'Searching Google (Facebook, Threads, X, Reddit, Truecaller, Tellows, WhoCallsMe) & Community DB...'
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

    const aiPromise = activeKey
      ? searchInternetWithGemini(norm, activeKey)
      : Promise.resolve({ result: null as AiWebInvestigation | null, error: undefined });

    const [reports, redditRes, aiRes] = await Promise.all([
      dbPromise,
      searchRedditForNumber(norm),
      aiPromise,
    ]);

    const sortedHits = [...redditRes.hits].sort((a, b) => {
      if (a.isScamSignal !== b.isScamSignal) return a.isScamSignal ? -1 : 1;
      return (b.score || 0) - (a.score || 0);
    });

    const notes: string[] = [];
    if (redditRes.error) {
      notes.push(`Reddit live API: ${redditRes.error} (use Reddit Google Index in the Social Matrix).`);
    }

    setCommunityReports(reports);
    setLiveHits(sortedHits);
    setOsintNotes(notes);
    setAiResult(aiRes.result);
    setAiError(aiRes.error || null);
    setIsScanning(false);
    setScanStatus('');

    if (aiRes.result) {
      setResultTab('ai');
    } else if (reports.length > 0) {
      setResultTab('community');
    } else if (sortedHits.length > 0) {
      setResultTab('osint');
    } else {
      setResultTab('social');
    }
  }, [countryCode, geminiKey]);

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
    ? calculateRiskScore(communityReports, liveHits, aiResult, !!geminiKey, aiError)
    : null;
  const searchMatrix = normalized ? buildPlatformSearchLinks(normalized) : null;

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
          <span>Internet-Wide Scam Detector</span>
        </div>
      </div>

      {/* Hero Header */}
      <header className="sr-hero">
        <div className="sr-hero-icon">
          <ShieldAlert size={30} />
        </div>
        <h1>ScamRadar</h1>
        <p className="sr-hero-sub">
          Enter any phone number to sweep Google Search, spam directories (Truecaller, WhoCallsMe, Tellows, Whoscall),
          social media (Facebook, Threads, X, Reddit, TikTok), and community scam reports in one place.
        </p>
      </header>

      {/* Main Search Card */}
      <section className="sr-glass-card sr-input-card">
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

          {/* Live Web AI Search Key Bar */}
          <div className="sr-engine-bar">
            <div className="sr-engine-status">
              <Sparkles size={14} className={geminiKey ? 'sr-key-active' : 'sr-key-off'} />
              {geminiKey ? (
                <span>
                  <strong>Live Google Search AI: Active</strong> — automatically checks Facebook, Threads, X, Reddit, Truecaller snippets, Tellows &amp; WhoCallsMe.
                </span>
              ) : (
                <span>
                  <strong>Live Google Search AI: Not connected.</strong> Add a free Gemini API key to auto-detect scam numbers from Google &amp; spam databases like Truecaller.
                </span>
              )}
            </div>
            <button
              type="button"
              className="sr-key-toggle-btn"
              onClick={() => {
                setTempKey(geminiKey);
                setShowKeyInput((v) => !v);
              }}
            >
              <KeyRound size={13} />
              <span>{geminiKey ? 'Change Key' : 'Connect Free Key'}</span>
            </button>
          </div>

          {showKeyInput && (
            <div className="sr-key-drawer">
              <div className="sr-key-help">
                Get a free API key from{' '}
                <a href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer">
                  Google AI Studio
                </a>
                . Stored only in your browser&apos;s localStorage — never sent to our server.
              </div>
              <div className="sr-key-row">
                <input
                  type="password"
                  className="sr-key-input"
                  placeholder="Paste your Gemini API key (AIza...)"
                  value={tempKey}
                  onChange={(e) => setTempKey(e.target.value)}
                />
                <button type="button" className="sr-primary-btn small" onClick={saveGeminiKey}>
                  Save Key
                </button>
                {geminiKey && (
                  <button type="button" className="sr-secondary-btn" onClick={clearGeminiKey}>
                    Remove
                  </button>
                )}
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
      </section>

      {/* Results Area */}
      {normalized && risk && searchMatrix && (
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
              <span className="sr-variants-label">Search variants generated:</span>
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
              className={`sr-result-tab ${resultTab === 'ai' ? 'active' : ''}`}
              onClick={() => setResultTab('ai')}
            >
              <Sparkles size={15} />
              <span>Live Google AI Report</span>
              {aiResult && <span className="sr-count-pill">{aiResult.sources.length}</span>}
            </button>
            <button
              type="button"
              className={`sr-result-tab ${resultTab === 'social' ? 'active' : ''}`}
              onClick={() => setResultTab('social')}
            >
              <Globe size={15} />
              <span>Social &amp; Web Matrix</span>
              <span className="sr-count-pill">{searchMatrix.links.length}</span>
            </button>
            <button
              type="button"
              className={`sr-result-tab ${resultTab === 'osint' ? 'active' : ''}`}
              onClick={() => setResultTab('osint')}
            >
              <Search size={15} />
              <span>Reddit Live Hits</span>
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
          </div>

          {/* TAB 1: Live Google AI Investigation */}
          {resultTab === 'ai' && (
            <section className="sr-glass-card sr-tab-panel">
              {aiError && (
                <div className="sr-info-banner">
                  <AlertTriangle size={15} />
                  <div>Live Google AI Search error: {aiError}</div>
                </div>
              )}

              {!geminiKey ? (
                <div className="sr-empty-state">
                  <p>
                    Connect a free <strong>Gemini API key</strong> (with Google Search grounding) so ScamRadar can
                    automatically search Google across Facebook, Threads, X, Reddit, Truecaller snippets, Tellows &amp; WhoCallsMe for you.
                  </p>
                  <button
                    type="button"
                    className="sr-primary-btn small"
                    onClick={() => {
                      setTempKey('');
                      setShowKeyInput(true);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                  >
                    <KeyRound size={15} />
                    <span>Connect Free Gemini API Key</span>
                  </button>
                </div>
              ) : aiResult ? (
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
                      <h4 className="sr-group-heading">Key Findings Across the Web</h4>
                      <ul className="sr-ai-findings">
                        {aiResult.findings.map((f, idx) => (
                          <li key={idx}>{f}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {aiResult.sources.length > 0 && (
                    <div className="sr-ai-block">
                      <h4 className="sr-group-heading">Verified Web Sources ({aiResult.sources.length})</h4>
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
                  <p>No live AI report returned for this lookup. Try clicking Deep Scan again or check the Social &amp; Web Matrix.</p>
                </div>
              )}
            </section>
          )}

          {/* TAB 2: Social Media & Web Deep Search Matrix */}
          {resultTab === 'social' && (
            <section className="sr-glass-card sr-tab-panel">
              <div className="sr-panel-header">
                <div>
                  <h3>Cross-Platform Social &amp; Web OSINT Launchpad</h3>
                  <p>
                    One-click multi-format searches for platforms behind login walls (Facebook private groups, Threads, X, TikTok) and official scam databases.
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

              {(['social', 'search', 'database'] as const).map((group) => {
                const items = searchMatrix.links.filter((l) => l.category === group);
                const groupLabel =
                  group === 'social'
                    ? 'Social Media Platforms'
                    : group === 'search'
                    ? 'Web & Indexed Screenshot Search'
                    : 'Official & Caller ID Databases';
                return (
                  <div key={group} className="sr-link-group">
                    <h4 className="sr-group-heading">{groupLabel}</h4>
                    <div className="sr-link-grid">
                      {items.map((item) => (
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
                          <div className="sr-platform-query">{item.queryPreview}</div>
                        </a>
                      ))}
                    </div>
                  </div>
                );
              })}
            </section>
          )}

          {/* TAB 3: Live Reddit Hits */}
          {resultTab === 'osint' && (
            <section className="sr-glass-card sr-tab-panel">
              <div className="sr-panel-header">
                <div>
                  <h3>Live Reddit Mentions</h3>
                  <p>Direct public Reddit search across all generated phone number formats.</p>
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

              {liveHits.length === 0 ? (
                <div className="sr-empty-state">
                  <p>No direct Reddit threads found for this number.</p>
                  <button
                    type="button"
                    className="sr-secondary-btn"
                    onClick={() => setResultTab('social')}
                  >
                    Open Social &amp; Web Matrix
                  </button>
                </div>
              ) : (
                <div className="sr-hits-list">
                  {liveHits.map((hit) => (
                    <a
                      key={hit.id}
                      href={hit.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`sr-hit-card ${hit.isScamSignal ? 'scam-signal' : ''}`}
                    >
                      <div className="sr-hit-meta">
                        <span className="sr-hit-platform">{hit.platform}</span>
                        {hit.community && <span className="sr-hit-comm">{hit.community}</span>}
                        {hit.isScamSignal && <span className="sr-hit-flag">Scam Signal</span>}
                        <span className="sr-hit-date">{hit.createdAt}</span>
                      </div>
                      <div className="sr-hit-title">
                        <span>{hit.title}</span>
                        <ExternalLink size={14} />
                      </div>
                      <p className="sr-hit-snippet">{hit.snippet}</p>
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

          {/* TAB 4: Community Reports (Firestore) */}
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
        </div>
      )}

      {/* Disclaimer Footer */}
      <footer className="sr-footer">
        <p>
          ScamRadar searches live Google web/spam directory results, open Reddit threads, and community reports.
          Always double-check with official authorities (e.g., PDRM CCID / Semak Mule) as phone numbers can be spoofed or recycled.
        </p>
      </footer>
    </div>
  );
}
