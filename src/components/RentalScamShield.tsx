import React, { useState } from 'react';
import {
  Home,
  ShieldAlert,
  ShieldQuestion,
  Search,
  ExternalLink,
  PlusCircle,
  Loader2,
  AlertTriangle,
  CheckSquare,
  Square,
  PhoneCall,
  Building2,
  ThumbsUp,
  BadgeCheck,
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
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  RENTAL_RED_FLAGS,
  MALAYSIA_BANKS,
  RentalScanHit,
  RentalCommunityReport,
  normalizePropertyKey,
  normalizePhoneNumber,
  searchRentalScamAndHomestay,
  calculateRentalRiskScore,
} from '../utils/scamRadarUtils';

interface Props {
  workerUrl: string;
  serperKey: string;
  onOpenSettings: () => void;
}

export default function RentalScamShield({ workerUrl, serperKey, onOpenSettings }: Props) {
  const [propertyName, setPropertyName] = useState('');
  const [area, setArea] = useState('');
  const [phone, setPhone] = useState('');
  const [bankAccount, setBankAccount] = useState('');
  const [agentName, setAgentName] = useState('');
  const [renNumber, setRenNumber] = useState('');
  const [checkedFlags, setCheckedFlags] = useState<string[]>([]);

  const [isScanning, setIsScanning] = useState(false);
  const [hasScanned, setHasScanned] = useState(false);
  const [homestayHits, setHomestayHits] = useState<RentalScanHit[]>([]);
  const [scamHits, setScamHits] = useState<RentalScanHit[]>([]);
  const [communityReports, setCommunityReports] = useState<RentalCommunityReport[]>([]);
  const [scanError, setScanError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'homestay' | 'warnings' | 'community'>('homestay');

  // Report form
  const [showReportForm, setShowReportForm] = useState(false);
  const [reportBankName, setReportBankName] = useState(MALAYSIA_BANKS[0]);
  const [reportScamType, setReportScamType] = useState('Homestay / Airbnb Fake Rental');
  const [reportDesc, setReportDesc] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [upvotedIds, setUpvotedIds] = useState<Record<string, boolean>>({});

  const toggleFlag = (id: string) => {
    setCheckedFlags((prev) =>
      prev.includes(id) ? prev.filter((f) => f !== id) : [...prev, id]
    );
  };

  const runRentalCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!propertyName.trim() && !phone.trim() && !bankAccount.trim() && !agentName.trim()) return;

    setIsScanning(true);
    setHasScanned(true);
    setScanError(null);
    setHomestayHits([]);
    setScamHits([]);
    setCommunityReports([]);
    setShowReportForm(false);
    setFeedback(null);

    const propKey = normalizePropertyKey(propertyName);
    const normPhone = phone.trim() ? normalizePhoneNumber(phone, '+60') : null;
    const bankDigits = bankAccount.replace(/\D/g, '');

    // 1. Query Firebase rental_scam_reports by propertyKey, phoneKey, or bankAccount
    const dbPromise = (async () => {
      const queries = [];
      const col = collection(db, 'rental_scam_reports');
      if (propKey.length >= 3) queries.push(getDocs(query(col, where('propertyKey', '==', propKey))));
      if (normPhone) queries.push(getDocs(query(col, where('phoneKey', '==', normPhone.canonicalKey))));
      if (bankDigits.length >= 8) queries.push(getDocs(query(col, where('bankAccount', '==', bankDigits))));

      if (queries.length === 0) return [];
      const snaps = await Promise.allSettled(queries);
      const map = new Map<string, RentalCommunityReport>();
      for (const s of snaps) {
        if (s.status !== 'fulfilled') continue;
        for (const d of s.value.docs) {
          if (!map.has(d.id)) {
            map.set(d.id, { id: d.id, ...(d.data() as Omit<RentalCommunityReport, 'id'>) });
          }
        }
      }
      return Array.from(map.values()).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    })();

    // 2. Run live Homestay Trap + Rental Scam web search (Worker or Serper)
    const hasEngine = Boolean(workerUrl.trim() || serperKey.trim());
    const webPromise = hasEngine
      ? searchRentalScamAndHomestay(
          { propertyName, area, phone, bankAccount, agentName, renNumber, checkedFlags },
          { workerUrl, serperKey }
        )
      : Promise.resolve({ homestayHits: [] as RentalScanHit[], scamHits: [] as RentalScanHit[], error: undefined });

    const [reports, webRes] = await Promise.all([dbPromise, webPromise]);

    setCommunityReports(reports);
    setHomestayHits(webRes.homestayHits);
    setScamHits(webRes.scamHits);
    setScanError(webRes.error || null);
    setIsScanning(false);

    if (reports.length > 0) setActiveTab('community');
    else if (webRes.homestayHits.length > 0) setActiveTab('homestay');
    else if (webRes.scamHits.length > 0) setActiveTab('warnings');
    else setActiveTab('homestay');
  };

  const handleSubmitRentalReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportDesc.trim()) return;

    setIsSubmitting(true);
    setFeedback(null);
    try {
      const normPhone = phone.trim() ? normalizePhoneNumber(phone, '+60') : null;
      const payload = {
        propertyName: propertyName.trim() || 'Unspecified Property',
        propertyKey: normalizePropertyKey(propertyName),
        area: area.trim(),
        phoneKey: normPhone ? normPhone.canonicalKey : '',
        displayPhone: normPhone ? normPhone.e164 : phone.trim(),
        bankAccount: bankAccount.replace(/\D/g, ''),
        bankName: reportBankName,
        agentName: agentName.trim(),
        scamType: reportScamType,
        description: reportDesc.trim().slice(0, 650),
        upvotes: 1,
        createdAt: Date.now(),
      };
      const docRef = await addDoc(collection(db, 'rental_scam_reports'), payload);
      const created: RentalCommunityReport = { id: docRef.id, ...payload };
      setCommunityReports((prev) => [created, ...prev]);
      setReportDesc('');
      setShowReportForm(false);
      setActiveTab('community');
      setFeedback('Rental scam report published — thank you for protecting future Malaysian tenants!');
    } catch (err: any) {
      setFeedback(`Could not save report: ${err?.message || 'Check connection'}`);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpvote = async (id: string) => {
    if (upvotedIds[id]) return;
    setUpvotedIds((prev) => ({ ...prev, [id]: true }));
    setCommunityReports((prev) =>
      prev.map((r) => (r.id === id ? { ...r, upvotes: (r.upvotes || 0) + 1 } : r))
    );
    try {
      await updateDoc(doc(db, 'rental_scam_reports', id), { upvotes: increment(1) });
    } catch {
      // ignore
    }
  };

  const risk = hasScanned
    ? calculateRentalRiskScore(checkedFlags, communityReports, homestayHits, scamHits)
    : null;

  return (
    <div className="sr-rental-wrap">
      {/* Explainer Banner */}
      <div className="sr-rental-alert-banner">
        <Home size={18} />
        <div>
          <strong>Malaysia Homestay / Airbnb Fake Rental Shield</strong> — Scammers book a homestay for 1 night,
          bring you inside to view it, collect a 2+1 deposit, then disappear. Check the property, bank account,
          and red flags here <strong>before</strong> transferring a single sen.
        </div>
      </div>

      {/* Input Form */}
      <form className="sr-rental-form" onSubmit={runRentalCheck}>
        <div className="sr-form-grid">
          <label className="sr-field">
            <span>Condo / Apartment / Property Name *</span>
            <input
              type="text"
              className="sr-text-input"
              placeholder="e.g. Arte Mont Kiara, The Robertson, M Vertica"
              value={propertyName}
              onChange={(e) => setPropertyName(e.target.value)}
            />
          </label>
          <label className="sr-field">
            <span>Area / City</span>
            <input
              type="text"
              className="sr-text-input"
              placeholder="e.g. Kuala Lumpur, Cheras, JB, Penang"
              value={area}
              onChange={(e) => setArea(e.target.value)}
            />
          </label>
        </div>

        <div className="sr-form-grid">
          <label className="sr-field">
            <span>Agent / Landlord Phone Number</span>
            <input
              type="text"
              className="sr-text-input"
              placeholder="e.g. 011-7434 7729"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </label>
          <label className="sr-field">
            <span>Deposit Bank Account Number (Keldai Akaun)</span>
            <input
              type="text"
              className="sr-text-input"
              placeholder="e.g. 164012345678"
              value={bankAccount}
              onChange={(e) => setBankAccount(e.target.value)}
            />
          </label>
        </div>

        <div className="sr-form-grid">
          <label className="sr-field">
            <span>Agent / Owner Name (Optional)</span>
            <input
              type="text"
              className="sr-text-input"
              placeholder="Name on WhatsApp / Tenancy Agreement"
              value={agentName}
              onChange={(e) => setAgentName(e.target.value)}
            />
          </label>
          <label className="sr-field">
            <span>REN / REA Number (Optional)</span>
            <input
              type="text"
              className="sr-text-input"
              placeholder="e.g. REN 12345"
              value={renNumber}
              onChange={(e) => setRenNumber(e.target.value)}
            />
          </label>
        </div>

        {/* Interactive Red Flag Checklist */}
        <div className="sr-checklist-block">
          <div className="sr-sub-label">Tick Any Red Flags You Noticed During Viewing / Chat:</div>
          <div className="sr-flag-grid">
            {RENTAL_RED_FLAGS.map((flag) => {
              const checked = checkedFlags.includes(flag.id);
              return (
                <button
                  key={flag.id}
                  type="button"
                  className={`sr-flag-card ${checked ? 'checked' : ''}`}
                  onClick={() => toggleFlag(flag.id)}
                >
                  <div className="sr-flag-icon">
                    {checked ? <CheckSquare size={17} /> : <Square size={17} />}
                  </div>
                  <div className="sr-flag-text">
                    <div className="sr-flag-title">{flag.label}</div>
                    <div className="sr-flag-detail">{flag.detail}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="sr-rental-submit-row">
          <button
            type="submit"
            className="sr-primary-btn"
            disabled={isScanning || (!propertyName.trim() && !phone.trim() && !bankAccount.trim() && !agentName.trim())}
          >
            {isScanning ? (
              <>
                <Loader2 size={17} className="sr-spin" />
                <span>Checking Homestays, Scam DB &amp; Community Reports...</span>
              </>
            ) : (
              <>
                <Search size={17} />
                <span>Run Rental &amp; Homestay Scam Check</span>
              </>
            )}
          </button>
        </div>
      </form>

      {/* Official Malaysia Verification & Emergency Bar */}
      <div className="sr-my-verify-bar">
        <a href="https://search.lppeh.gov.my/" target="_blank" rel="noopener noreferrer" className="sr-verify-pill">
          <BadgeCheck size={15} />
          <span>Verify Agent REN (LPPEH)</span>
          <ExternalLink size={12} />
        </a>
        <a href="https://semakmule.rmp.gov.my/" target="_blank" rel="noopener noreferrer" className="sr-verify-pill">
          <Building2 size={15} />
          <span>Check Bank Account (PDRM Semak Mule)</span>
          <ExternalLink size={12} />
        </a>
        <a href="tel:997" className="sr-verify-pill emergency">
          <PhoneCall size={15} />
          <span>Already Scammed? Call NSRC 997 Immediately</span>
        </a>
      </div>

      {/* Results */}
      {hasScanned && risk && (
        <div className="sr-results-container" style={{ marginTop: '1.25rem' }}>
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
                    ) : (
                      <ShieldQuestion size={18} />
                    )}
                    <span className="sr-risk-level">{risk.level}</span>
                    <span className="sr-risk-label">— {risk.label}</span>
                  </div>
                  <div className="sr-target-number">
                    <span>{propertyName || phone || bankAccount || agentName}</span>
                    {area && <span className="sr-target-alt">({area})</span>}
                  </div>
                  <div className="sr-meta-row">
                    <span>{homestayHits.length} Homestay Listings Found</span>
                    <span>•</span>
                    <span>{scamHits.length} Web Scam Warnings</span>
                    <span>•</span>
                    <span>{communityReports.length} Community Reports</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                className="sr-report-cta"
                onClick={() => setShowReportForm((v) => !v)}
              >
                <PlusCircle size={16} />
                <span>{showReportForm ? 'Close Form' : 'Report Rental Scam'}</span>
              </button>
            </div>

            <ul className="sr-reasons-list">
              {risk.reasons.map((r, i) => (
                <li key={i}>{r}</li>
              ))}
            </ul>
          </section>

          {/* Report Rental Scam Form */}
          {showReportForm && (
            <section className="sr-glass-card sr-report-form-card">
              <div className="sr-section-title">
                <AlertTriangle size={18} />
                <span>Report Rental / Homestay Scammer to Warn Other Malaysians</span>
              </div>
              <form onSubmit={handleSubmitRentalReport} className="sr-report-form">
                <div className="sr-form-grid">
                  <label className="sr-field">
                    <span>Scam Type</span>
                    <select value={reportScamType} onChange={(e) => setReportScamType(e.target.value)}>
                      <option value="Homestay / Airbnb Fake Rental">Homestay / Airbnb Fake Rental</option>
                      <option value="Fake Property Agent / Stolen REN">Fake Property Agent / Stolen REN</option>
                      <option value="Deposit Taken & Ghosted">Deposit Taken &amp; Ghosted</option>
                      <option value="Duplicate / Stolen Listing Photos">Duplicate / Stolen Listing Photos</option>
                    </select>
                  </label>
                  <label className="sr-field">
                    <span>Scammer&apos;s Bank</span>
                    <select value={reportBankName} onChange={(e) => setReportBankName(e.target.value)}>
                      {MALAYSIA_BANKS.map((b) => (
                        <option key={b} value={b}>{b}</option>
                      ))}
                    </select>
                  </label>
                </div>

                <label className="sr-field">
                  <span>Describe what happened (condo block/unit hint, how they tricked you, platform found on)</span>
                  <textarea
                    rows={3}
                    required
                    placeholder="e.g. Found on Facebook Marketplace, brought me to view unit at Arte Mont Kiara which turned out to be an Airbnb homestay. Asked RM3,600 deposit to personal Maybank account then blocked me."
                    value={reportDesc}
                    onChange={(e) => setReportDesc(e.target.value)}
                  />
                </label>

                <div className="sr-form-footer">
                  <button type="button" className="sr-secondary-btn" onClick={() => setShowReportForm(false)}>
                    Cancel
                  </button>
                  <button type="submit" className="sr-primary-btn" disabled={isSubmitting}>
                    {isSubmitting ? 'Publishing...' : 'Publish Warning'}
                  </button>
                </div>
              </form>
            </section>
          )}

          {feedback && <div className="sr-toast">{feedback}</div>}

          {/* Result Tabs */}
          <div className="sr-result-tabs">
            <button
              type="button"
              className={`sr-result-tab ${activeTab === 'homestay' ? 'active' : ''}`}
              onClick={() => setActiveTab('homestay')}
            >
              <Home size={15} />
              <span>Homestay Trap Check</span>
              <span className="sr-count-pill">{homestayHits.length}</span>
            </button>
            <button
              type="button"
              className={`sr-result-tab ${activeTab === 'warnings' ? 'active' : ''}`}
              onClick={() => setActiveTab('warnings')}
            >
              <AlertTriangle size={15} />
              <span>Web Scam Warnings</span>
              <span className="sr-count-pill">{scamHits.length}</span>
            </button>
            <button
              type="button"
              className={`sr-result-tab ${activeTab === 'community' ? 'active' : ''}`}
              onClick={() => setActiveTab('community')}
            >
              <ShieldAlert size={15} />
              <span>Community Rental Reports</span>
              <span className="sr-count-pill">{communityReports.length}</span>
            </button>
          </div>

          {scanError && (
            <div className="sr-info-banner">
              <AlertTriangle size={15} />
              <div>{scanError}</div>
            </div>
          )}

          {/* TAB 1: Homestay Trap Matches */}
          {activeTab === 'homestay' && (
            <section className="sr-glass-card sr-tab-panel">
              <div className="sr-panel-header">
                <div>
                  <h3>Active Short-Term Homestay Listings (Airbnb / Agoda / Booking.com)</h3>
                  <p>
                    If the condo you viewed is heavily listed as short-term homestays, compare the furniture &amp; photos
                    below — scammers book these exact units for 1 night to stage fake viewings!
                  </p>
                </div>
              </div>

              {!workerUrl.trim() && !serperKey.trim() ? (
                <div className="sr-empty-state">
                  <p>Connect your free <strong>Serper.dev</strong> API key in Engine Settings to auto-check Airbnb, Agoda &amp; Booking.com listings.</p>
                  <button type="button" className="sr-primary-btn small" onClick={onOpenSettings}>
                    Connect Search Engine
                  </button>
                </div>
              ) : homestayHits.length === 0 ? (
                <div className="sr-empty-state">
                  <p>No active Airbnb / Agoda / Booking.com listings returned for this property name.</p>
                </div>
              ) : (
                <div className="sr-hits-list">
                  {homestayHits.map((hit) => (
                    <a
                      key={hit.id}
                      href={hit.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="sr-hit-card scam-signal"
                    >
                      <div className="sr-hit-meta">
                        <span className="sr-hit-platform">{hit.platform}</span>
                        <span className="sr-hit-flag">Short-Term Homestay Found</span>
                      </div>
                      <div className="sr-hit-title">
                        <span>{hit.title}</span>
                        <ExternalLink size={14} />
                      </div>
                      <p className="sr-hit-snippet">{hit.snippet}</p>
                    </a>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* TAB 2: Web Scam Warnings */}
          {activeTab === 'warnings' && (
            <section className="sr-glass-card sr-tab-panel">
              <div className="sr-panel-header">
                <div>
                  <h3>Public Rental Scam Warnings (Property / Bank / Phone / Agent)</h3>
                  <p>Public posts from Facebook, Reddit, Lowyat Forum &amp; web mentioning scam keywords.</p>
                </div>
              </div>
              {scamHits.length === 0 ? (
                <div className="sr-empty-state">
                  <p>No public rental scam posts found on Google for these details.</p>
                </div>
              ) : (
                <div className="sr-hits-list">
                  {scamHits.map((hit) => (
                    <a
                      key={hit.id}
                      href={hit.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="sr-hit-card scam-signal"
                    >
                      <div className="sr-hit-meta">
                        <span className="sr-hit-platform">{hit.platform}</span>
                        <span className="sr-hit-flag">Scam Warning</span>
                      </div>
                      <div className="sr-hit-title">
                        <span>{hit.title}</span>
                        <ExternalLink size={14} />
                      </div>
                      <p className="sr-hit-snippet">{hit.snippet}</p>
                      <div className="sr-keyword-chips">
                        {hit.matchedKeywords.map((kw) => (
                          <span key={kw} className="sr-kw-chip">{kw}</span>
                        ))}
                      </div>
                    </a>
                  ))}
                </div>
              )}
            </section>
          )}

          {/* TAB 3: Community Rental Reports */}
          {activeTab === 'community' && (
            <section className="sr-glass-card sr-tab-panel">
              <div className="sr-panel-header">
                <div>
                  <h3>ScamRadar Malaysia Rental Scam Reports</h3>
                  <p>Matched by condo/property name, scammer phone number, or mule bank account.</p>
                </div>
                <button
                  type="button"
                  className="sr-primary-btn small"
                  onClick={() => setShowReportForm(true)}
                >
                  <PlusCircle size={15} />
                  <span>Report Rental Scam</span>
                </button>
              </div>
              {communityReports.length === 0 ? (
                <div className="sr-empty-state">
                  <p>No community rental scam reports match this property, phone, or bank account yet.</p>
                  <button
                    type="button"
                    className="sr-primary-btn small"
                    onClick={() => setShowReportForm(true)}
                  >
                    Report a Rental Scammer
                  </button>
                </div>
              ) : (
                <div className="sr-reports-list">
                  {communityReports.map((rep) => (
                    <div key={rep.id} className="sr-report-card verdict-scam">
                      <div className="sr-report-head">
                        <div className="sr-report-badges">
                          <span className="sr-verdict-pill verdict-scam">{rep.scamType}</span>
                          <span className="sr-cat-pill">{rep.propertyName}</span>
                          {rep.bankAccount && (
                            <span className="sr-plat-pill">
                              {rep.bankName}: {rep.bankAccount}
                            </span>
                          )}
                          {rep.displayPhone && (
                            <span className="sr-plat-pill">{rep.displayPhone}</span>
                          )}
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
                          onClick={() => handleUpvote(rep.id)}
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
    </div>
  );
}
