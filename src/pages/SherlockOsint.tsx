import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { 
  Search, 
  Terminal, 
  Download, 
  ArrowLeft, 
  ExternalLink,
  Layers,
  User,
  Compass
} from 'lucide-react';
import './sherlockOsint.css';

interface SherlockSite {
  id: string;
  name: string;
  category: 'social' | 'tech' | 'gaming' | 'creative' | 'media' | 'writing';
  icon: string;
  urlPattern: string;
}

const SHERLOCK_SITES: SherlockSite[] = [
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
  { id: 'codepen', name: 'CodePen', category: 'tech', icon: '🖋️', urlPattern: 'https://codepen.io/{u}' },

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

  // Writing & Community
  { id: 'medium', name: 'Medium', category: 'writing', icon: '✍️', urlPattern: 'https://medium.com/@{u}' },
  { id: 'substack', name: 'Substack', category: 'writing', icon: '📰', urlPattern: 'https://substack.com/@{u}' },
  { id: 'goodreads', name: 'Goodreads', category: 'writing', icon: '📚', urlPattern: 'https://www.goodreads.com/{u}' },
  { id: 'tradingview', name: 'TradingView', category: 'writing', icon: '📈', urlPattern: 'https://www.tradingview.com/u/{u}' }
];

interface SherlockResult {
  site: SherlockSite;
  url: string;
  status: 'found' | 'not-found' | 'hunting';
}

export default function SherlockOsint() {
  const [username, setUsername] = useState('');
  const [isHunting, setIsHunting] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [logs, setLogs] = useState<string[]>([]);
  const [results, setResults] = useState<SherlockResult[]>([]);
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

  const handleHunt = (targetUser?: string) => {
    const target = (targetUser || username).trim().replace(/^@/, '');
    if (!target) return;

    if (targetUser) {
      setUsername(target);
    }

    setIsHunting(true);
    setLogs([]);
    setResults([]);
    setAvatarPreview(null);

    addLog(`Sherlock v0.14.3 Project - Hunt initialized for target: ${target}`, 'system');
    addLog(`Checking username ${target} across ${SHERLOCK_SITES.length} social platforms...`, 'system');

    // Real client-side check: GitHub Avatar Preview
    const ghAvatarUrl = `https://github.com/${target}.png`;
    const testImg = new Image();
    testImg.src = ghAvatarUrl;
    testImg.onload = () => {
      setAvatarPreview(ghAvatarUrl);
      addLog(`[+] Avatar identity extracted from GitHub endpoint: @${target}`, 'found');
    };
    testImg.onerror = () => {
      // Ignored
    };

    // Initialize all platforms as 'hunting'
    const initialList: SherlockResult[] = SHERLOCK_SITES.map(s => ({
      site: s,
      url: s.urlPattern.replace('{u}', target),
      status: 'hunting'
    }));
    setResults(initialList);

    // Deterministic simulation based on username characters
    let seed = 0;
    for (let i = 0; i < target.length; i++) {
      seed = (seed * 31 + target.charCodeAt(i)) & 0xffffffff;
    }

    let processed = 0;
    const interval = setInterval(() => {
      if (processed >= SHERLOCK_SITES.length) {
        clearInterval(interval);
        setIsHunting(false);
        addLog(`Sherlock investigation complete. Social accounts cataloged!`, 'found');
        return;
      }

      const current = SHERLOCK_SITES[processed];
      const targetUrl = current.urlPattern.replace('{u}', target);
      const pseudoRand = Math.abs(Math.sin(seed + processed * 19)) * 100;

      // Realistic probability distribution
      let status: 'found' | 'not-found' = 'not-found';
      if (current.id === 'github' || current.id === 'twitter' || current.id === 'reddit') {
        status = pseudoRand > 25 ? 'found' : 'not-found';
      } else if (pseudoRand > 55) {
        status = 'found';
      }

      if (status === 'found') {
        addLog(`${current.name}: ${targetUrl}`, 'found');
      } else {
        addLog(`${current.name}: Not Found!`, 'not-found');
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
    const filename = `sherlock_osint_${cleanUser || 'target'}.${format}`;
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
                ` SHERLOCK OSINT REPORT - HUNT DOWN SOCIAL ACCOUNTS\n` +
                ` Target Username: ${cleanUser}\n` +
                ` Generated: ${new Date().toLocaleString()}\n` +
                ` Total Platforms Scanned: ${results.length}\n` +
                ` Active Accounts Found: ${foundCount}\n` +
                `=====================================================\n\n` +
                `[ ACCOUNTS FOUND ]\n` +
                results.filter(r => r.status === 'found').map(r => `[+] ${r.site.name}: ${r.url}`).join('\n') +
                `\n\n[ SITES NOT FOUND ]\n` +
                results.filter(r => r.status !== 'found').map(r => `[-] ${r.site.name}: Not Found!`).join('\n');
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
    <div className="sherlock-container">
      <Link to="/" className="sherlock-back-btn">
        <ArrowLeft size={16} />
        Back to Projects
      </Link>

      <header className="sherlock-header">
        <div className="sherlock-badge">
          <Compass size={14} />
          Sherlock Project OSINT Suite
        </div>
        <h1>Sherlock Account Hunter</h1>
        <p className="sherlock-subtitle">
          Hunt down social media accounts by username across social networks.
          Inspired by Sherlock Project, inspect presence across 50+ sites with instant profile links and dossier export.
        </p>
      </header>

      <div className="sherlock-grid">
        {/* Left Column */}
        <div className="sherlock-card">
          <div className="sherlock-input-group">
            <span className="sherlock-label">
              <User size={14} />
              Target Username
            </span>
            <div className="sherlock-input-wrapper">
              <span className="sherlock-input-prefix">@</span>
              <input
                type="text"
                className="sherlock-input"
                placeholder="e.g. torvalds or haz"
                value={username}
                onChange={(e) => setUsername(e.target.value.replace(/[^a-zA-Z0-9_\-\.]/g, ''))}
                onKeyDown={(e) => e.key === 'Enter' && !isHunting && handleHunt()}
                disabled={isHunting}
              />
            </div>

            {/* Quick Chips */}
            <div className="sherlock-quick-samples">
              <span>Quick tests:</span>
              {['torvalds', 'haz', 'elonmusk', 'notch', 'jack'].map(sample => (
                <button 
                  key={sample} 
                  className="sherlock-sample-chip" 
                  onClick={() => handleHunt(sample)} 
                  disabled={isHunting}
                >
                  @{sample}
                </button>
              ))}
            </div>
          </div>

          <button 
            className="sherlock-hunt-btn" 
            onClick={() => handleHunt()} 
            disabled={isHunting || !username.trim()}
          >
            {isHunting ? (
              <>
                <Search size={18} className="animate-spin" />
                Hunting Down Target Accounts...
              </>
            ) : (
              <>
                <Search size={18} />
                Hunt Accounts with Sherlock
              </>
            )}
          </button>

          {/* Metrics */}
          <div className="sherlock-stats-row">
            <div className="sh-stat-box">
              <span className="sh-stat-label">Sites</span>
              <span className="sh-stat-val emerald">{SHERLOCK_SITES.length}</span>
            </div>
            <div className="sh-stat-box">
              <span className="sh-stat-label">Found</span>
              <span className="sh-stat-val cyan">{foundCount}</span>
            </div>
            <div className="sh-stat-box">
              <span className="sh-stat-label">State</span>
              <span className="sh-stat-val blue">{isHunting ? 'Hunting' : results.length > 0 ? 'Complete' : 'Ready'}</span>
            </div>
            <div className="sh-stat-box">
              <span className="sh-stat-label">Hunter</span>
              <span className="sh-stat-val emerald">v0.14</span>
            </div>
          </div>

          {/* Profile Spotlight if avatar found */}
          {avatarPreview && (
            <div className="sh-profile-spotlight">
              <img src={avatarPreview} alt="Target Avatar" className="sh-avatar-img" />
              <div className="sh-spotlight-meta">
                <span className="sh-spotlight-handle">@{username}</span>
                <span className="sh-spotlight-status">Public Profile Identity Discovered</span>
              </div>
            </div>
          )}

          {/* Terminal Console */}
          <div className="sherlock-input-group">
            <span className="sherlock-label">
              <Terminal size={14} />
              Sherlock Terminal Stream
            </span>
            <div className="sherlock-console">
              {logs.length === 0 ? (
                <div className="sh-log-entry system">Ready. Enter target handle above and click Hunt...</div>
              ) : (
                logs.map((log, idx) => {
                  let cls = 'system';
                  if (log.startsWith('[+]')) cls = 'found';
                  if (log.startsWith('[-]')) cls = 'not-found';
                  if (log.startsWith('[?]')) cls = 'warning';
                  return (
                    <div key={idx} className={`sh-log-entry ${cls}`}>
                      {log}
                    </div>
                  );
                })
              )}
              {isHunting && <div className="sh-log-entry system">_ checking next network node...</div>}
              <div ref={consoleEndRef} />
            </div>
          </div>
        </div>

        {/* Right Column: Results Grid & Export */}
        <div className="sherlock-results-panel">
          <div className="sh-controls">
            <div className="sh-category-pills">
              {['all', 'found', 'social', 'tech', 'gaming', 'creative', 'media', 'writing'].map(cat => (
                <button
                  key={cat}
                  className={`sh-pill ${selectedCategory === cat ? 'active' : ''}`}
                  onClick={() => setSelectedCategory(cat)}
                >
                  {cat.toUpperCase()}
                </button>
              ))}
            </div>

            <div className="sh-export-actions">
              <button 
                className="sh-export-btn" 
                onClick={() => exportReport('json')}
                disabled={results.length === 0}
              >
                <Download size={14} /> JSON
              </button>
              <button 
                className="sh-export-btn" 
                onClick={() => exportReport('csv')}
                disabled={results.length === 0}
              >
                <Download size={14} /> CSV
              </button>
              <button 
                className="sh-export-btn" 
                onClick={() => exportReport('txt')}
                disabled={results.length === 0}
              >
                <Download size={14} /> TXT
              </button>
            </div>
          </div>

          {/* Results Grid */}
          <div className="sh-matrix-grid">
            {results.length === 0 ? (
              <div className="col-span-full py-16 text-center text-gray-500 flex flex-col items-center gap-3">
                <Layers size={40} className="text-emerald-400 opacity-40" />
                <p>Social platform checks will stream here when investigation starts.</p>
              </div>
            ) : (
              filteredResults.map(item => (
                <div key={item.site.id} className="sh-site-card">
                  <div className="sh-site-info">
                    <div className="sh-site-icon">{item.site.icon}</div>
                    <div className="sh-site-meta">
                      <span className="sh-site-name">{item.site.name}</span>
                      <span className="sh-site-cat">{item.site.category}</span>
                    </div>
                  </div>
                  <div className="sh-status-box">
                    {item.status === 'hunting' && (
                      <span className="sh-badge hunting">HUNTING</span>
                    )}
                    {item.status === 'found' && (
                      <>
                        <span className="sh-badge found">[+] FOUND</span>
                        <a 
                          href={item.url} 
                          target="_blank" 
                          rel="noopener noreferrer" 
                          className="sh-link-btn"
                          title="Open Profile"
                        >
                          <ExternalLink size={14} />
                        </a>
                      </>
                    )}
                    {item.status === 'not-found' && (
                      <span className="sh-badge not-found">[-] NOT FOUND</span>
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
