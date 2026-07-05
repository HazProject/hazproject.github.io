import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import './phoneNumberTracker.css';

// Simple database of common country code patterns, carriers, and coordinates for mockup/demo OSINT data
const COUNTRY_DB = {
  '+1': {
    country: 'United States',
    carrier: 'Verizon Wireless',
    timezone: 'GMT-5 (EST)',
    lat: 37.0902,
    lon: -95.7129,
    lineType: 'Mobile',
    validPattern: /^\d{10}$/
  },
  '+44': {
    country: 'United Kingdom',
    carrier: 'EE Limited',
    timezone: 'GMT+1 (BST)',
    lat: 55.3781,
    lon: -3.4360,
    lineType: 'Mobile',
    validPattern: /^\d{10}$/
  },
  '+60': {
    country: 'Malaysia',
    carrier: 'Maxis',
    timezone: 'GMT+8 (MYT)',
    lat: 4.2105,
    lon: 101.9758,
    lineType: 'Mobile',
    validPattern: /^\d{9,10}$/
  },
  '+91': {
    country: 'India',
    carrier: 'Reliance Jio',
    timezone: 'GMT+5:30 (IST)',
    lat: 20.5937,
    lon: 78.9629,
    lineType: 'Mobile',
    validPattern: /^\d{10}$/
  },
  '+81': {
    country: 'Japan',
    carrier: 'NTT Docomo',
    timezone: 'GMT+9 (JST)',
    lat: 36.2048,
    lon: 138.2529,
    lineType: 'Mobile',
    validPattern: /^\d{10}$/
  },
  '+61': {
    country: 'Australia',
    carrier: 'Telstra',
    timezone: 'GMT+10 (AEST)',
    lat: -25.2744,
    lon: 133.7751,
    lineType: 'Mobile',
    validPattern: /^\d{9}$/
  }
};

export default function PhoneNumberTracker() {
  const [countryCode, setCountryCode] = useState('+1');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [isTracking, setIsTracking] = useState(false);
  const [logs, setLogs] = useState<string[]>([]);
  const [trackedData, setTrackedData] = useState<any>(null);
  const consoleEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (consoleEndRef.current) {
      consoleEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs]);

  const addLog = (text: string, type: 'system' | 'success' | 'warning' = 'system') => {
    const timestamp = new Date().toLocaleTimeString();
    setLogs(prev => [...prev, `[${timestamp}] ${text}`]);
  };

  const handleTrack = () => {
    if (!phoneNumber.trim()) return;

    setIsTracking(true);
    setLogs([]);
    setTrackedData(null);

    addLog('Initializing OSINT Phone Tracker Engine...', 'system');

    setTimeout(() => {
      addLog(`Parsing target number: ${countryCode} ${phoneNumber}`, 'system');
    }, 600);

    setTimeout(() => {
      addLog('Verifying country prefix routing nodes...', 'system');
    }, 1200);

    setTimeout(() => {
      const cleanNum = phoneNumber.replace(/\D/g, '');
      const countryInfo = COUNTRY_DB[countryCode as keyof typeof COUNTRY_DB];
      
      if (!countryInfo) {
        addLog('Unknown country code. Proceeding with generic global heuristic lookup...', 'warning');
      } else if (!countryInfo.validPattern.test(cleanNum)) {
        addLog('Warning: Phone number format does not match expected length/digits.', 'warning');
      } else {
        addLog('Format matches expected standards. Node verified.', 'success');
      }
    }, 2000);

    setTimeout(() => {
      addLog('Scanning HLR (Home Location Register) database...', 'system');
    }, 2700);

    setTimeout(() => {
      addLog('Resolving carrier gateway routing path...', 'system');
    }, 3400);

    setTimeout(() => {
      const countryInfo = COUNTRY_DB[countryCode as keyof typeof COUNTRY_DB] || {
        country: 'Global / Unknown',
        carrier: 'Standard Virtual Route',
        timezone: 'GMT+0',
        lat: 0,
        lon: 0,
        lineType: 'VoIP / Unknown'
      };

      const finalScore = Math.floor(Math.random() * 20) + (countryCode === '+1' ? 5 : 0); // Mock spam score

      setTrackedData({
        country: countryInfo.country,
        carrier: countryInfo.carrier,
        timezone: countryInfo.timezone,
        lat: countryInfo.lat,
        lon: countryInfo.lon,
        lineType: countryInfo.lineType,
        spamScore: `${finalScore}% Low Risk`,
        valid: 'Yes (Active)'
      });

      addLog(`Database match success. Location locked: ${countryInfo.country}`, 'success');
      setIsTracking(false);
    }, 4200);
  };

  return (
    <div className="phone-tracker-container">
      <Link to="/" className="back-home-btn">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
          <line x1="19" y1="12" x2="5" y2="12"></line>
          <polyline points="12 19 5 12 12 5"></polyline>
        </svg>
        Back to Projects
      </Link>

      <header className="phone-tracker-header">
        <h1>Phone Number Tracker</h1>
        <p className="phone-tracker-subtitle">Interactive OSINT Phone Lookup & Carrier Intelligence Suite</p>
      </header>

      <div className="phone-tracker-grid">
        {/* Left Column: Form & Console */}
        <div className="phone-card">
          <div className="phone-input-group">
            <span className="phone-input-label">Target Number</span>
            <div className="phone-input-wrapper">
              <select 
                className="phone-select" 
                value={countryCode} 
                onChange={(e) => setCountryCode(e.target.value)}
                disabled={isTracking}
              >
                <option value="+1">🇺🇸 +1</option>
                <option value="+44">🇬🇧 +44</option>
                <option value="+60">🇲🇾 +60</option>
                <option value="+91">🇮🇳 +91</option>
                <option value="+81">🇯🇵 +81</option>
                <option value="+61">🇦🇺 +61</option>
              </select>
              <input
                type="text"
                className="phone-input"
                placeholder="e.g. 1234567890"
                value={phoneNumber}
                onChange={(e) => setPhoneNumber(e.target.value.replace(/[^\d\s-]/g, ''))}
                disabled={isTracking}
              />
            </div>
          </div>

          <button 
            className="track-btn" 
            onClick={handleTrack} 
            disabled={isTracking || !phoneNumber.trim()}
          >
            {isTracking ? 'Tracking Target...' : 'Scan Phone Number'}
          </button>

          <div className="phone-input-group">
            <span className="phone-input-label">Live OSINT Console</span>
            <div className="console-panel">
              {logs.length === 0 ? (
                <div className="console-line system">Ready to analyze target...</div>
              ) : (
                logs.map((log, idx) => {
                  let lineClass = 'system';
                  if (log.includes('success') || log.includes('verified')) lineClass = 'success';
                  if (log.includes('Warning') || log.includes('Unknown')) lineClass = 'warning';
                  return (
                    <div key={idx} className={`console-line ${lineClass}`}>
                      {log}
                    </div>
                  );
                })
              )}
              {isTracking && <div className="console-line system">_</div>}
              <div ref={consoleEndRef} />
            </div>
          </div>
        </div>

        {/* Right Column: Map & Output Info */}
        <div className="results-panel">
          {/* Map Container */}
          <div className="map-container">
            {isTracking ? (
              <>
                <div className="map-scan-overlay" />
                <div className="map-scan-line" />
                <div className="map-placeholder">
                  <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#c084fc" strokeWidth="1.5" style={{ animation: 'spin 2s linear infinite' }}>
                    <circle cx="12" cy="12" r="10"></circle>
                    <path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path>
                    <path d="M2 12h20"></path>
                  </svg>
                  <span>Locating target gateway node...</span>
                </div>
              </>
            ) : trackedData ? (
              <iframe
                title="Geographic Coordinates"
                width="100%"
                height="100%"
                frameBorder="0"
                scrolling="no"
                marginHeight={0}
                marginWidth={0}
                src={`https://maps.google.com/maps?q=${trackedData.lat},${trackedData.lon}&z=5&output=embed`}
                style={{ border: 0, filter: 'invert(90%) hue-rotate(180deg)' }}
              />
            ) : (
              <div className="map-placeholder">
                <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#4b5563" strokeWidth="1.5">
                  <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
                  <circle cx="12" cy="10" r="3"></circle>
                </svg>
                <span>Enter a target phone number to initialize map positioning data.</span>
              </div>
            )}
          </div>

          {/* Info Cards */}
          <div className="info-grid">
            <div className="info-item">
              <span className="info-item-label">Country</span>
              <span className="info-item-value">{trackedData ? trackedData.country : '—'}</span>
            </div>
            <div className="info-item">
              <span className="info-item-label">Carrier</span>
              <span className="info-item-value">{trackedData ? trackedData.carrier : '—'}</span>
            </div>
            <div className="info-item">
              <span className="info-item-label">Timezone</span>
              <span className="info-item-value">{trackedData ? trackedData.timezone : '—'}</span>
            </div>
            <div className="info-item">
              <span className="info-item-label">Coordinates</span>
              <span className="info-item-value">
                {trackedData ? `${trackedData.lat.toFixed(4)}, ${trackedData.lon.toFixed(4)}` : '—'}
              </span>
            </div>
            <div className="info-item">
              <span className="info-item-label">Line Type</span>
              <span className="info-item-value">{trackedData ? trackedData.lineType : '—'}</span>
            </div>
            <div className="info-item">
              <span className="info-item-label">Risk Scoring</span>
              <span className="info-item-value" style={{ color: trackedData ? '#34d399' : 'inherit' }}>
                {trackedData ? trackedData.spamScore : '—'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
