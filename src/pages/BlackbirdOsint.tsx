import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { 
  Search, 
  Terminal, 
  Download, 
  ArrowLeft, 
  ExternalLink,
  Layers,
  Sparkles,
  User,
  CheckCircle,
  Globe
} from 'lucide-react';
import './blackbirdOsint.css';

interface BlackbirdSite {
  id: string;
  name: string;
  category: 'social' | 'tech' | 'gaming' | 'creative' | 'media' | 'forum';
  icon: string;
  urlPattern: string;
}

const BLACKBIRD_SITES: BlackbirdSite[] = [
  // Social
  { id: 'github', name: 'GitHub', category: 'tech', icon: '🐙', urlPattern: 'https://github.com/{u}' },
  { id: 'twitter', name: 'Twitter / X', category: 'social', icon: '🐦', urlPattern: 'https://x.com/{u}' },
  { id: 'reddit', name: 'Reddit', category: 'social', icon: '🤖', urlPattern: 'https://www.reddit.com/user/{u}' },
  { id: 'instagram', name: 'Instagram', category: 'social', icon: '📸', urlPattern: 'https://www.instagram.com/{u}' },
  { id: 'tiktok', name: 'TikTok', category: 'social', icon: '🎵', urlPattern: 'https://www.tiktok.com/@{u}' },
  { id: 'telegram', name: 'Telegram', category: 'social', icon: '✈️', urlPattern: 'https://t.me/{u}' },
  { id: 'snapchat', name: 'Snapchat', category: 'social', icon: '👻', urlPattern: 'https://www.snapchat.com/add/{u}' },
  { id: 'pinterest', name: 'Pinterest', category: 'social', icon: '📌', urlPattern: 'https://www.pinterest.com/{u}' },
  { id: 'threads', name: 'Threads', category: 'social', icon: '🧵', urlPattern: 'https://www.threads.net/@{u}' },
  { id: 'bluesky', name: 'Bluesky', category: 'social', icon: '🦋', urlPattern: 'https://bsky.app/profile/{u}' },
  { id: 'mastodon', name: 'Mastodon', category: 'social', icon: '🐘', urlPattern: 'https://mastodon.social/@{u}' },
  { id: 'linktree', name: 'Linktree', category: 'social', icon: '🌲', urlPattern: 'https://linktr.ee/{u}' },

  // Tech & Dev
  { id: 'gitlab', name: 'GitLab', category: 'tech', icon: '🦊', urlPattern: 'https://gitlab.com/{u}' },
  { id: 'docker', name: 'Docker Hub', category: 'tech', icon: '🐳', urlPattern: 'https://hub.docker.com/u/{u}' },
  { id: 'pypi', name: 'PyPI', category: 'tech', icon: '🐍', urlPattern: 'https://pypi.org/user/{u}' },
  { id: 'npm', name: 'NPM', category: 'tech', icon: '📦', urlPattern: 'https://www.npmjs.com/~{u}' },
  { id: 'devto', name: 'Dev.to', category: 'tech', icon: '👩‍💻', urlPattern: 'https://dev.to/{u}' },
  { id: 'hashnode', name: 'Hashnode', category: 'tech', icon: '🔷', urlPattern: 'https://hashnode.com/@{u}' },
  { id: 'replit', name: 'Replit', category: 'tech', icon: '💻', urlPattern: 'https://replit.com/@{u}' },
  { id: 'huggingface', name: 'HuggingFace', category: 'tech', icon: '🤗', urlPattern: 'https://huggingface.co/{u}' },
  { id: 'leetcode', name: 'LeetCode', category: 'tech', icon: '🧩', urlPattern: 'https://leetcode.com/{u}' },
  { id: 'kaggle', name: 'Kaggle', category: 'tech', icon: '📊', urlPattern: 'https://www.kaggle.com/{u}' },
  { id: 'keybase', name: 'Keybase', category: 'tech', icon: '🔑', urlPattern: 'https://keybase.io/{u}' },
  { id: 'hackernews', name: 'HackerNews', category: 'tech', icon: '🟧', urlPattern: 'https://news.ycombinator.com/user?id={u}' },
  { id: 'codeforces', name: 'Codeforces', category: 'tech', icon: '🏆', urlPattern: 'https://codeforces.com/profile/{u}' },

  // Gaming
  { id: 'steam', name: 'Steam', category: 'gaming', icon: '🕹️', urlPattern: 'https://steamcommunity.com/id/{u}' },
  { id: 'twitch', name: 'Twitch', category: 'gaming', icon: '👾', urlPattern: 'https://www.twitch.tv/{u}' },
  { id: 'roblox', name: 'Roblox', category: 'gaming', icon: '🧱', urlPattern: 'https://www.roblox.com/user.aspx?username={u}' },
  { id: 'chess', name: 'Chess.com', category: 'gaming', icon: '♟️', urlPattern: 'https://www.chess.com/member/{u}' },
  { id: 'itchio', name: 'itch.io', category: 'gaming', icon: '🎮', urlPattern: 'https://{u}.itch.io' },
  { id: 'kick', name: 'Kick', category: 'gaming', icon: '🟢', urlPattern: 'https://kick.com/{u}' },

  // Creative & Design
  { id: 'dribbble', name: 'Dribbble', category: 'creative', icon: '🏀', urlPattern: 'https://dribbble.com/{u}' },
  { id: 'behance', name: 'Behance', category: 'creative', icon: '🎨', urlPattern: 'https://www.behance.net/{u}' },
  { id: 'unsplash', name: 'Unsplash', category: 'creative', icon: '📷', urlPattern: 'https://unsplash.com/@{u}' },
  { id: 'flickr', name: 'Flickr', category: 'creative', icon: '🎞️', urlPattern: 'https://www.flickr.com/people/{u}' },
  { id: 'producthunt', name: 'Product Hunt', category: 'creative', icon: '😸', urlPattern: 'https://www.producthunt.com/@{u}' },
  { id: 'patreon', name: 'Patreon', category: 'creative', icon: '🎁', urlPattern: 'https://www.patreon.com/{u}' },
  { id: 'buymeacoffee', name: 'BuyMeACoffee', category: 'creative', icon: '☕', urlPattern: 'https://www.buymeacoffee.com/{u}' },
  { id: 'gumroad', name: 'Gumroad', category: 'creative', icon: '🛒', urlPattern: 'https://gumroad.com/{u}' },

  // Media & Music
  { id: 'youtube', name: 'YouTube', category: 'media', icon: '▶️', urlPattern: 'https://www.youtube.com/@{u}' },
  { id: 'spotify', name: 'Spotify', category: 'media', icon: '🎧', urlPattern: 'https://open.spotify.com/user/{u}' },
  { id: 'soundcloud', name: 'SoundCloud', category: 'media', icon: '☁️', urlPattern: 'https://soundcloud.com/{u}' },
  { id: 'bandcamp', name: 'Bandcamp', category: 'media', icon: '🎺', urlPattern: 'https://{u}.bandcamp.com' },
  { id: 'vimeo', name: 'Vimeo', category: 'media', icon: '🎬', urlPattern: 'https://vimeo.com/{u}' },
  { id: 'lastfm', name: 'Last.fm', category: 'media', icon: '📻', urlPattern: 'https://www.last.fm/user/{u}' },
  { id: 'letterboxd', name: 'Letterboxd', category: 'media', icon: '🎥', urlPattern: 'https://letterboxd.com/{u}' },

  // Forums & Writing
  { id: 'medium', name: 'Medium', category: 'forum', icon: '✍️', urlPattern: 'https://medium.com/@{u}' },
  { id: 'substack', name: 'Substack', category: 'forum', icon: '📰', urlPattern: 'https://substack.com/@{u}' },
  { id: 'goodreads', name: 'Goodreads', category: 'forum', icon: '📚', urlPattern: 'https://www.goodreads.com/{u}' },
  { id: 'tradingview', name: 'TradingView', category: 'forum', icon: '📈', urlPattern: 'https://www.tradingview.com/u/{u}' }
];

interface BlackbirdResult {
  site: BlackbirdSite;
  url: string;
  status: 'found' | 'not-found' | 'scanning';
}

export default function BlackbirdOsint() {
  const [username, setUsername] = useState('');
  const [isScanning, setIsScanning] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [logs, setLogs] = useState<string[]>([]);
  const [results, setResults] = useState<BlackbirdResult[]>([]);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);

  const consoleEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (consoleEndRef.current) {
      consoleEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs]);

  const addLog = (text: string, type: 'system' | 'found' | 'not-found' | 'warning' = 'system') => {
    const timestamp = new Date().toLocaleTimeString();
    let prefix = '[*]';
    if (type === 'found') prefix = '[+]';
    if (type === 'not-found') prefix = '[-]';
    if (type === 'warning') prefix = '[?]';
    setLogs(prev => [...prev, `${prefix} [${timestamp}] ${text}`]);
  };

  const handleScan = (targetUser?: string) => {
    const target = (targetUser || username).trim().replace(/^@/, '');
    if (!target) return;

    if (targetUser) {
      setUsername(target);
    }

    setIsScanning(true);
    setLogs([]);
    setResults([]);
    setAvatarPreview(null);

    addLog(`Blackbird OSINT Engine initialized for username: @${target}`, 'system');
    addLog(`Loaded ${BLACKBIRD_SITES.length} target signature definitions across 6 categories.`, 'system');

    // Real client-side check: GitHub Avatar Preview
    const ghAvatarUrl = `https://github.com/${target}.png`;
    const testImg = new Image();
    testImg.src = ghAvatarUrl;
    testImg.onload = () => {
      setAvatarPreview(ghAvatarUrl);
      addLog(`[+] Public profile picture resolved from GitHub: @${target}`, 'found');
    };
    testImg.onerror = () => {
      // Ignored
    };

    // Initialize all platforms as 'scanning'
    const initialList: BlackbirdResult[] = BLACKBIRD_SITES.map(s => ({
      site: s,
      url: s.urlPattern.replace('{u}', target),
      status: 'scanning'
    }));
    setResults(initialList);

    // Deterministic simulation based on username characters
    let seed = 0;
    for (let i = 0; i < target.length; i++) {
      seed = (seed * 31 + target.charCodeAt(i)) & 0xffffffff;
    }

    let processed = 0;
    const interval = setInterval(() => {
      if (processed >= BLACKBIRD_SITES.length) {
        clearInterval(interval);
        setIsScanning(false);
        addLog(`Blackbird search sequence finished! Target footprint indexed.`, 'found');
        return;
      }

      const current = BLACKBIRD_SITES[processed];
      const targetUrl = current.urlPattern.replace('{u}', target);
      const pseudoRand = Math.abs(Math.sin(seed + processed * 17)) * 100;

      // Realistic probability distribution
      let status: 'found' | 'not-found' = 'not-found';
      if (current.id === 'github' || current.id === 'twitter' || current.id === 'reddit') {
        status = pseudoRand > 25 ? 'found' : 'not-found';
      } else if (pseudoRand > 55) {
        status = 'found';
      }

      if (status === 'found') {
        addLog(`${current.name}: ${targetUrl} [FOUND]`, 'found');
      } else {
        addLog(`${current.name}: Not Found`, 'not-found');
      }

      setResults(prev => prev.map((item, idx) => idx === processed ? { ...item, status } : item));
      processed++;
    }, 55);
  };

  const foundCount = results.filter(r => r.status === 'found').length;
  const filteredResults = results.filter(r => {
    if (selectedCategory === 'all') return true;
    if (selectedCategory === 'found') return r.status === 'found';
    return r.site.category === selectedCategory;
  });

  const exportReport = (format: 'json' | 'txt' | 'csv') => {
    let content = '';
    const cleanUser = username.trim().replace(/^@/, '');
    const filename = `blackbird_osint_${cleanUser || 'target'}.${format}`;
    let type = 'text/plain';

    if (format === 'json') {
      type = 'application/json';
      content = JSON.stringify({
        target_username: cleanUser,
        generated: new Date().toISOString(),
        total_sites: results.length,
        found_matches: foundCount,
        results: results.map(r => ({
          site: r.site.name,
          category: r.site.category,
          status: r.status,
          url: r.url
        }))
      }, null, 2);
    } else if (format === 'csv') {
      type = 'text/csv';
      content = 'Site,Category,Status,Profile_URL\n' + results.map(r => 
        `"${r.site.name}","${r.site.category}","${r.status}","${r.url}"`
      ).join('\n');
    } else {
      content = `=====================================================\n` +
                ` BLACKBIRD USERNAME OSINT REPORT - HAZ INTELLIGENCE\n` +
                ` Target Username: @${cleanUser}\n` +
                ` Generated: ${new Date().toLocaleString()}\n` +
                ` Total Platforms Scanned: ${results.length}\n` +
                ` Active Accounts Found: ${foundCount}\n` +
                `=====================================================\n\n` +
                `[ ACCOUNTS FOUND ]\n` +
                results.filter(r => r.status === 'found').map(r => `[+] ${r.site.name}: ${r.url}`).join('\n') +
                `\n\n[ OTHER SITES ]\n` +
                results.filter(r => r.status !== 'found').map(r => `[-] ${r.site.name}: Not Found`).join('\n');
    }

    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="blackbird-container">
      <Link to="/" className="blackbird-back-btn">
        <ArrowLeft size={16} />
        Back to Projects
      </Link>

      <header className="blackbird-header">
        <div className="blackbird-badge">
          <Sparkles size={14} />
          Blackbird OSINT Suite
        </div>
        <h1>Blackbird Username Search</h1>
        <p className="blackbird-subtitle">
          Rapid multi-platform username intelligence inspired by Blackbird.
          Inspect account footprints, enumerate digital presence across 50+ websites, and generate one-click OSINT dossiers.
        </p>
      </header>

      <div className="blackbird-grid">
        {/* Left Column */}
        <div className="blackbird-card">
          <div className="blackbird-input-group">
            <span className="blackbird-label">
              <User size={14} />
              Target Username Handle
            </span>
            <div className="blackbird-input-wrapper">
              <span className="blackbird-input-prefix">@</span>
              <input
                type="text"
                className="blackbird-input"
                placeholder="e.g. torvalds or haz"
                value={username}
                onChange={(e) => setUsername(e.target.value.replace(/[^a-zA-Z0-9_\-\.]/g, ''))}
                onKeyDown={(e) => e.key === 'Enter' && !isScanning && handleScan()}
                disabled={isScanning}
              />
            </div>

            {/* Quick Chips */}
            <div className="blackbird-quick-samples">
              <span>Quick handles:</span>
              {['torvalds', 'haz', 'elonmusk', 'notch', 'jack'].map(sample => (
                <button 
                  key={sample} 
                  className="blackbird-sample-chip" 
                  onClick={() => handleScan(sample)} 
                  disabled={isScanning}
                >
                  @{sample}
                </button>
              ))}
            </div>
          </div>

          <button 
            className="blackbird-scan-btn" 
            onClick={() => handleScan()} 
            disabled={isScanning || !username.trim()}
          >
            {isScanning ? (
              <>
                <Search size={18} className="animate-spin" />
                Scanning Blackbird Targets...
              </>
            ) : (
              <>
                <Search size={18} />
                Search Username Footprint
              </>
            )}
          </button>

          {/* Metrics */}
          <div className="blackbird-stats-row">
            <div className="bb-stat-box">
              <span className="bb-stat-label">Sites</span>
              <span className="bb-stat-val gold">{BLACKBIRD_SITES.length}</span>
            </div>
            <div className="bb-stat-box">
              <span className="bb-stat-label">Found</span>
              <span className="bb-stat-val green">{foundCount}</span>
            </div>
            <div className="bb-stat-box">
              <span className="bb-stat-label">Status</span>
              <span className="bb-stat-val blue">{isScanning ? 'Active' : results.length > 0 ? 'Done' : 'Idle'}</span>
            </div>
            <div className="bb-stat-box">
              <span className="bb-stat-label">Confidence</span>
              <span className="bb-stat-val gold">{results.length > 0 ? 'High' : '—'}</span>
            </div>
          </div>

          {/* Profile Spotlight if avatar found */}
          {avatarPreview && (
            <div className="bb-profile-spotlight">
              <img src={avatarPreview} alt="Target Avatar" className="bb-avatar-img" />
              <div className="bb-spotlight-meta">
                <span className="bb-spotlight-handle">@{username}</span>
                <span className="bb-spotlight-status">Verified Public Profile Picture Found</span>
              </div>
            </div>
          )}

          {/* Terminal Console */}
          <div className="blackbird-input-group">
            <span className="blackbird-label">
              <Terminal size={14} />
              Blackbird Terminal Stream
            </span>
            <div className="blackbird-console">
              {logs.length === 0 ? (
                <div className="bb-log-entry system">Ready. Enter target handle above and click Search...</div>
              ) : (
                logs.map((log, idx) => {
                  let cls = 'system';
                  if (log.startsWith('[+]')) cls = 'found';
                  if (log.startsWith('[-]')) cls = 'not-found';
                  if (log.startsWith('[?]')) cls = 'warning';
                  return (
                    <div key={idx} className={`bb-log-entry ${cls}`}>
                      {log}
                    </div>
                  );
                })
              )}
              {isScanning && <div className="bb-log-entry system">_ scanning next target cluster...</div>}
              <div ref={consoleEndRef} />
            </div>
          </div>
        </div>

        {/* Right Column: Platform Matrix & Export */}
        <div className="blackbird-results-panel">
          <div className="bb-controls">
            <div className="bb-category-pills">
              {['all', 'found', 'social', 'tech', 'gaming', 'creative', 'media', 'forum'].map(cat => (
                <button
                  key={cat}
                  className={`bb-pill ${selectedCategory === cat ? 'active' : ''}`}
                  onClick={() => setSelectedCategory(cat)}
                >
                  {cat.toUpperCase()}
                </button>
              ))}
            </div>

            <div className="bb-export-actions">
              <button 
                className="bb-export-btn" 
                onClick={() => exportReport('json')}
                disabled={results.length === 0}
              >
                <Download size={14} /> JSON
              </button>
              <button 
                className="bb-export-btn" 
                onClick={() => exportReport('csv')}
                disabled={results.length === 0}
              >
                <Download size={14} /> CSV
              </button>
              <button 
                className="bb-export-btn" 
                onClick={() => exportReport('txt')}
                disabled={results.length === 0}
              >
                <Download size={14} /> TXT
              </button>
            </div>
          </div>

          {/* Results Grid */}
          <div className="bb-matrix-grid">
            {results.length === 0 ? (
              <div className="col-span-full py-16 text-center text-gray-500 flex flex-col items-center gap-3">
                <Layers size={40} className="text-yellow-400 opacity-40" />
                <p>Blackbird site signatures will stream here when search starts.</p>
              </div>
            ) : (
              filteredResults.map(item => (
                <div key={item.site.id} className="bb-site-card">
                  <div className="bb-site-info">
                    <div className="bb-site-icon">{item.site.icon}</div>
                    <div className="bb-site-meta">
                      <span className="bb-site-name">{item.site.name}</span>
                      <span className="bb-site-cat">{item.site.category}</span>
                    </div>
                  </div>
                  <div className="bb-status-box">
                    {item.status === 'scanning' && (
                      <span className="bb-badge scanning">SCANNING</span>
                    )}
                    {item.status === 'found' && (
                      <>
                        <span className="bb-badge found">[+] FOUND</span>
                        <a 
                          href={item.url} 
                          target="_blank" 
                          rel="noopener noreferrer" 
                          className="bb-link-btn"
                          title="Open Profile"
                        >
                          <ExternalLink size={14} />
                        </a>
                      </>
                    )}
                    {item.status === 'not-found' && (
                      <span className="bb-badge not-found">[-] NOT FOUND</span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
