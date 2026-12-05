import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldAlert,
  ShieldCheck,
  ShieldQuestion,
  Search,
  Upload,
  ScanText,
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
  Phone,
  Image as ImageIcon,
  X,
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
  CommunityReport,
  normalizePhoneNumber,
  extractPhoneNumbersFromText,
  detectScamKeywords,
  searchRedditForNumber,
  searchHackerNewsForNumber,
  buildPlatformSearchLinks,
  calculateRiskScore,
} from '../utils/scamRadarUtils';
import './scamRadar.css';

type InputTab = 'lookup' | 'ocr';
type ResultTab = 'social' | 'osint' | 'community';

export default function ScamRadar() {
  const [inputTab, setInputTab] = useState<InputTab>('lookup');
  const [countryCode, setCountryCode] = useState('+60');
  const [phoneInput, setPhoneInput] = useState('');

  // Active scan state
  const [isScanning, setIsScanning] = useState(false);
  const [scanStatus, setScanStatus] = useState('');
  const [normalized, setNormalized] = useState<NormalizedPhone | null>(null);
  const [liveHits, setLiveHits] = useState<LiveOsintHit[]>([]);
  const [osintNotes, setOsintNotes] = useState<string[]>([]);
  const [communityReports, setCommunityReports] = useState<CommunityReport[]>([]);
  const [recentReports, setRecentReports] = useState<CommunityReport[]>([]);
  const [resultTab, setResultTab] = useState<ResultTab>('social');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // OCR state
  const [ocrImageUrl, setOcrImageUrl] = useState<string | null>(null);
  const [ocrProgress, setOcrProgress] = useState(0);
  const [ocrStatus, setOcrStatus] = useState('');
  const [isOcrRunning, setIsOcrRunning] = useState(false);
  const [ocrText, setOcrText] = useState('');
  const [ocrNumbers, setOcrNumbers] = useState<string[]>([]);
  const [ocrKeywords, setOcrKeywords] = useState<string[]>([]);
  const [showRawOcr, setShowRawOcr] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Report modal/form state
  const [showReportForm, setShowReportForm] = useState(false);
  const [reportVerdict, setReportVerdict] = useState<'scam' | 'spam' | 'safe'>('scam');
  const [reportCategory, setReportCategory] = useState(SCAM_CATEGORIES[0]);
  const [reportPlatform, setReportPlatform] = useState('Facebook');
  const [reportDesc, setReportDesc] = useState('');
  const [reportOcrEvidence, setReportOcrEvidence] = useState('');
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
      // Collection may be empty or offline — fail silently
    }
  };

  const copyText = (text: string, key: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1800);
  };

  // Run full lookup pipeline
  const runLookup = useCallback(async (rawNumber: string, overrideCountry?: string, keepOcrKeywords = false) => {
    const norm = normalizePhoneNumber(rawNumber, overrideCountry || countryCode);
    if (!norm) return;

    setNormalized(norm);
    setPhoneInput(rawNumber);
    setIsScanning(true);
    setLiveHits([]);
    setOsintNotes([]);
    setCommunityReports([]);
    setShowReportForm(false);
    setReportFeedback(null);
    if (!keepOcrKeywords) {
      setOcrKeywords([]);
    }

    setScanStatus('Querying ScamRadar community database...');

    // 1. Query Firestore community reports
    const dbPromise = (async () => {
      try {
        const q = query(
          collection(db, 'scam_reports'),
          where('phoneKey', '==', norm.canonicalKey)
        );
        const snap = await getDocs(q);
        const reports: CommunityReport[] = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<CommunityReport, 'id'>) }))
          .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        return reports;
      } catch {
        return [];
      }
    })();

    // 2. Query public live OSINT sources in parallel
    setScanStatus('Scanning Reddit, Hacker News & community reports...');
    const [reports, redditRes, hnRes] = await Promise.all([
      dbPromise,
      searchRedditForNumber(norm),
      searchHackerNewsForNumber(norm),
    ]);

    const combinedHits = [...redditRes.hits, ...hnRes.hits].sort((a, b) => {
      if (a.isScamSignal !== b.isScamSignal) return a.isScamSignal ? -1 : 1;
      return b.score - a.score;
    });

    const notes: string[] = [];
    if (redditRes.error) notes.push(`Reddit live API: ${redditRes.error} (use the Reddit Google Index button in Social Matrix instead).`);
    if (hnRes.error) notes.push(`Hacker News API: ${hnRes.error}`);

    setCommunityReports(reports);
    setLiveHits(combinedHits);
    setOsintNotes(notes);
    setIsScanning(false);
    setScanStatus('');

    // Auto-select the most useful tab
    if (reports.length > 0) {
      setResultTab('community');
    } else if (combinedHits.length > 0) {
      setResultTab('osint');
    } else {
      setResultTab('social');
    }
  }, [countryCode]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!phoneInput.trim()) return;
    runLookup(phoneInput, countryCode, false);
  };

  // Real client-side OCR using tesseract.js
  const processScreenshotFile = useCallback(async (file: File) => {
    if (!file.type.startsWith('image/')) return;
    const previewUrl = URL.createObjectURL(file);
    setOcrImageUrl(previewUrl);
    setIsOcrRunning(true);
    setOcrProgress(5);
    setOcrStatus('Loading Tesseract OCR engine...');
    setOcrText('');
    setOcrNumbers([]);
    setOcrKeywords([]);

    try {
      const Tesseract = await import('tesseract.js');
      const result = await Tesseract.recognize(file, 'eng', {
        logger: (m) => {
          if (m.status === 'recognizing text') {
            setOcrStatus('Reading text & phone numbers from screenshot...');
            setOcrProgress(Math.round((m.progress || 0) * 100));
          } else if (m.status) {
            setOcrStatus(m.status);
          }
        },
      });

      const text = result.data.text || '';
      const numbers = extractPhoneNumbersFromText(text);
      const keywords = detectScamKeywords(text);

      setOcrText(text);
      setOcrNumbers(numbers);
      setOcrKeywords(keywords);
      setOcrProgress(100);
      setOcrStatus(
        numbers.length > 0
          ? `Found ${numbers.length} phone number${numbers.length > 1 ? 's' : ''} in screenshot!`
          : 'OCR complete — no clear phone number detected. Try cropping closer to the number.'
      );
    } catch (err: any) {
      setOcrStatus(`OCR failed: ${err?.message || 'Unknown error'}`);
    } finally {
      setIsOcrRunning(false);
    }
  }, []);

  // Support Ctrl+V paste screenshot anywhere when on OCR tab
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (inputTab !== 'ocr') return;
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) {
            e.preventDefault();
            processScreenshotFile(file);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [inputTab, processScreenshotFile]);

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
        ocrSnippet: reportOcrEvidence.trim().slice(0, 350),
        upvotes: 1,
        createdAt: Date.now(),
      };

      const docRef = await addDoc(collection(db, 'scam_reports'), payload);
      const created: CommunityReport = { id: docRef.id, ...payload };

      setCommunityReports((prev) => [created, ...prev]);
      setRecentReports((prev) => [created, ...prev.slice(0, 5)]);
      setReportDesc('');
      setReportOcrEvidence('');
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

  const risk = normalized ? calculateRiskScore(communityReports, liveHits, ocrKeywords) : null;
  const searchMatrix = normalized ? buildPlatformSearchLinks(normalized) : null;

  const openReportFromOcr = (num: string) => {
    runLookup(num, countryCode, true);
    setReportOcrEvidence(ocrText.replace(/\s+/g, ' ').trim().slice(0, 320));
    setReportDesc(
      ocrKeywords.length > 0
        ? `Extracted from screenshot containing scam signals (${ocrKeywords.slice(0, 4).join(', ')}).`
        : 'Extracted from uploaded screenshot.'
    );
    setShowReportForm(true);
  };

  return (
    <div className="scamradar-page">
      {/* Top Bar */}
      <div className="sr-topbar">
        <Link to="/" className="sr-back-btn">
          <ArrowLeft size={16} />
          <span>Back to Haz Projects</span>
        </Link>
        <div className="sr-badge-pill">
          <Sparkles size={13} />
          <span>OSINT + OCR Prototype</span>
        </div>
      </div>

      {/* Hero Header */}
      <header className="sr-hero">
        <div className="sr-hero-icon">
          <ShieldAlert size={30} />
        </div>
        <h1>ScamRadar</h1>
        <p className="sr-hero-sub">
          Go beyond caller-ID reports. Search phone numbers across live public threads, community scam reports,
          uploaded social media screenshots (OCR), and precision OSINT dorks for Facebook, Threads, X &amp; TikTok.
        </p>
      </header>

      {/* Main Input Card */}
      <section className="sr-glass-card sr-input-card">
        <div className="sr-mode-tabs">
          <button
            type="button"
            className={`sr-mode-tab ${inputTab === 'lookup' ? 'active' : ''}`}
            onClick={() => setInputTab('lookup')}
          >
            <Phone size={16} />
            <span>Phone Number Lookup</span>
          </button>
          <button
            type="button"
            className={`sr-mode-tab ${inputTab === 'ocr' ? 'active' : ''}`}
            onClick={() => setInputTab('ocr')}
          >
            <ScanText size={16} />
            <span>Scan Screenshot (OCR)</span>
          </button>
        </div>

        {inputTab === 'lookup' ? (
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
        ) : (
          <div className="sr-ocr-panel">
            <div
              className="sr-dropzone"
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const file = e.dataTransfer.files?.[0];
                if (file) processScreenshotFile(file);
              }}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) processScreenshotFile(file);
                }}
              />
              <Upload size={28} className="sr-drop-icon" />
              <div className="sr-drop-title">
                Drop a Facebook, WhatsApp, Threads or SMS screenshot here
              </div>
              <div className="sr-drop-sub">
                Click to upload or press <kbd>Ctrl+V</kbd> to paste. Runs 100% locally in your browser — images are never uploaded to a server.
              </div>
            </div>

            {(ocrImageUrl || isOcrRunning) && (
              <div className="sr-ocr-results">
                {ocrImageUrl && (
                  <div className="sr-ocr-preview">
                    <img src={ocrImageUrl} alt="Uploaded screenshot preview" />
                  </div>
                )}

                <div className="sr-ocr-details">
                  <div className="sr-ocr-status-row">
                    {isOcrRunning ? <Loader2 size={16} className="sr-spin" /> : <ImageIcon size={16} />}
                    <span>{ocrStatus}</span>
                  </div>

                  {isOcrRunning && (
                    <div className="sr-progress-track">
                      <div className="sr-progress-fill" style={{ width: `${ocrProgress}%` }} />
                    </div>
                  )}

                  {!isOcrRunning && ocrNumbers.length > 0 && (
                    <div className="sr-ocr-numbers">
                      <div className="sr-sub-label">Detected Phone Numbers</div>
                      <div className="sr-ocr-number-list">
                        {ocrNumbers.map((num) => (
                          <div key={num} className="sr-ocr-number-item">
                            <span className="sr-mono">{num}</span>
                            <div className="sr-ocr-number-actions">
                              <button
                                type="button"
                                className="sr-mini-btn primary"
                                onClick={() => runLookup(num, countryCode, true)}
                              >
                                <Search size={13} /> Lookup
                              </button>
                              <button
                                type="button"
                                className="sr-mini-btn danger"
                                onClick={() => openReportFromOcr(num)}
                              >
                                <PlusCircle size={13} /> Report
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {!isOcrRunning && ocrKeywords.length > 0 && (
                    <div className="sr-ocr-keywords">
                      <div className="sr-sub-label">Scam Keywords Spotted in Screenshot</div>
                      <div className="sr-keyword-chips">
                        {ocrKeywords.map((kw) => (
                          <span key={kw} className="sr-kw-chip">{kw}</span>
                        ))}
                      </div>
                    </div>
                  )}

                  {!isOcrRunning && ocrText && (
                    <div className="sr-raw-ocr-wrap">
                      <button
                        type="button"
                        className="sr-text-toggle"
                        onClick={() => setShowRawOcr((v) => !v)}
                      >
                        {showRawOcr ? 'Hide extracted OCR text' : 'View raw extracted OCR text'}
                      </button>
                      {showRawOcr && <pre className="sr-raw-ocr">{ocrText}</pre>}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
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
                  <span>What happened? (Do not include your own private IC/bank password)</span>
                  <textarea
                    rows={3}
                    required
                    placeholder="e.g. Posted in Facebook Marketplace group pretending to sell PS5, asked for deposit via DuitNow then blocked me..."
                    value={reportDesc}
                    onChange={(e) => setReportDesc(e.target.value)}
                  />
                </label>

                {reportOcrEvidence && (
                  <div className="sr-ocr-attached">
                    <span>Attached OCR Screenshot Text Evidence:</span>
                    <p>{reportOcrEvidence}</p>
                  </div>
                )}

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
              <span>Live Public Hits</span>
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

          {/* TAB 1: Social Media & Web Deep Search Matrix */}
          {resultTab === 'social' && (
            <section className="sr-glass-card sr-tab-panel">
              <div className="sr-panel-header">
                <div>
                  <h3>Cross-Platform Social &amp; Web OSINT Launchpad</h3>
                  <p>
                    Platforms like Facebook, Threads, X, and TikTok block automated scraping behind login walls.
                    Use these auto-crafted multi-format queries to sweep each platform in one click.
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

          {/* TAB 2: Live Public Hits (Reddit + HN) */}
          {resultTab === 'osint' && (
            <section className="sr-glass-card sr-tab-panel">
              <div className="sr-panel-header">
                <div>
                  <h3>Live Public Mentions (Reddit &amp; Hacker News)</h3>
                  <p>Real-time search results fetched directly from open public APIs across all generated number formats.</p>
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
                  <p>No direct live hits returned from Reddit or Hacker News for this number.</p>
                  <button
                    type="button"
                    className="sr-secondary-btn"
                    onClick={() => setResultTab('social')}
                  >
                    Open Social &amp; Web Matrix instead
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

          {/* TAB 3: Community Reports (Firestore) */}
          {resultTab === 'community' && (
            <section className="sr-glass-card sr-tab-panel">
              <div className="sr-panel-header">
                <div>
                  <h3>ScamRadar Community Reports</h3>
                  <p>Crowdsourced reports &amp; OCR-extracted screenshot evidence stored in Firebase.</p>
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
                  <p>No community reports for <strong>{normalized.e164}</strong> yet. Got scammed by this number or saw a Facebook post about it?</p>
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
                      {rep.ocrSnippet && (
                        <div className="sr-report-ocr">
                          <span>OCR Evidence:</span> “{rep.ocrSnippet}”
                        </div>
                      )}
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
          ScamRadar aggregates public web links, open API mentions, and community reports for informational awareness.
          Always verify with official authorities (e.g., PDRM CCID / Semak Mule) before taking action, as phone numbers can be spoofed or recycled.
        </p>
      </footer>
    </div>
  );
}
