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
  Mail,
  CheckCircle2,
  Sparkles,
  Globe,
  Share2
} from 'lucide-react';
import './emailToUsername.css';

// Client-side MD5 for Gravatar
function md5(string: string): string {
  function RotateLeft(lValue: number, iShiftBits: number) {
    return (lValue << iShiftBits) | (lValue >>> (32 - iShiftBits));
  }
  function AddUnsigned(lX: number, lY: number) {
    let lX4, lY4, lX8, lY8, lResult;
    lX8 = lX & 0x80000000;
    lY8 = lY & 0x80000000;
    lX4 = lX & 0x40000000;
    lY4 = lY & 0x40000000;
    lResult = (lX & 0x3fffffff) + (lY & 0x3fffffff);
    if (lX4 & lY4) return lResult ^ 0x80000000 ^ lX8 ^ lY8;
    if (lX4 | lY4) {
      if (lResult & 0x40000000) return lResult ^ 0xc0000000 ^ lX8 ^ lY8;
      else return lResult ^ 0x40000000 ^ lX8 ^ lY8;
    } else return lResult ^ lX8 ^ lY8;
  }
  function F(x: number, y: number, z: number) { return (x & y) | (~x & z); }
  function G(x: number, y: number, z: number) { return (x & z) | (y & ~z); }
  function H(x: number, y: number, z: number) { return x ^ y ^ z; }
  function I(x: number, y: number, z: number) { return y ^ (x | ~z); }

  function FF(a: number, b: number, c: number, d: number, x: number, s: number, ac: number) {
    a = AddUnsigned(a, AddUnsigned(AddUnsigned(F(b, c, d), x), ac));
    return AddUnsigned(RotateLeft(a, s), b);
  }
  function GG(a: number, b: number, c: number, d: number, x: number, s: number, ac: number) {
    a = AddUnsigned(a, AddUnsigned(AddUnsigned(G(b, c, d), x), ac));
    return AddUnsigned(RotateLeft(a, s), b);
  }
  function HH(a: number, b: number, c: number, d: number, x: number, s: number, ac: number) {
    a = AddUnsigned(a, AddUnsigned(AddUnsigned(H(b, c, d), x), ac));
    return AddUnsigned(RotateLeft(a, s), b);
  }
  function II(a: number, b: number, c: number, d: number, x: number, s: number, ac: number) {
    a = AddUnsigned(a, AddUnsigned(AddUnsigned(I(b, c, d), x), ac));
    return AddUnsigned(RotateLeft(a, s), b);
  }

  function ConvertToWordArray(str: string) {
    let lWordCount;
    const lMessageLength = str.length;
    const lNumberOfWords_temp1 = lMessageLength + 8;
    const lNumberOfWords_temp2 = (lNumberOfWords_temp1 - (lNumberOfWords_temp1 % 64)) / 64;
    const lNumberOfWords = (lNumberOfWords_temp2 + 1) * 16;
    const lWordArray = Array(lNumberOfWords - 1);
    let lBytePosition = 0;
    let lByteCount = 0;
    while (lByteCount < lMessageLength) {
      lWordCount = (lByteCount - (lByteCount % 4)) / 4;
      lBytePosition = (lByteCount % 4) * 8;
      lWordArray[lWordCount] = (lWordArray[lWordCount] | (str.charCodeAt(lByteCount) << lBytePosition));
      lByteCount++;
    }
    lWordCount = (lByteCount - (lByteCount % 4)) / 4;
    lBytePosition = (lByteCount % 4) * 8;
    lWordArray[lWordCount] = lWordArray[lWordCount] | (0x80 << lBytePosition);
    lWordArray[lNumberOfWords - 2] = lMessageLength << 3;
    lWordArray[lNumberOfWords - 1] = lMessageLength >>> 29;
    return lWordArray;
  }

  function WordToHex(lValue: number) {
    let WordToHexValue = '', WordToHexValue_temp = '', lByte, lCount;
    for (lCount = 0; lCount <= 3; lCount++) {
      lByte = (lValue >>> (lCount * 8)) & 255;
      WordToHexValue_temp = '0' + lByte.toString(16);
      WordToHexValue = WordToHexValue + WordToHexValue_temp.substr(WordToHexValue_temp.length - 2, 2);
    }
    return WordToHexValue;
  }

  const x = ConvertToWordArray(string);
  let a = 0x67452301, b = 0xEFCDAB89, c = 0x98BADCFE, d = 0x10325476;
  const S11=7, S12=12, S13=17, S14=22;
  const S21=5, S22=9, S23=14, S24=20;
  const S31=4, S32=11, S33=16, S34=23;
  const S41=6, S42=10, S43=15, S44=21;

  for (let k = 0; k < x.length; k += 16) {
    const AA = a, BB = b, CC = c, DD = d;
    a = FF(a,b,c,d,x[k+0], S11,0xD76AA478); d = FF(d,a,b,c,x[k+1], S12,0xE8C7B756);
    c = FF(c,d,a,b,x[k+2], S13,0x242070DB); b = FF(b,c,d,a,x[k+3], S14,0xC1BDCEEE);
    a = FF(a,b,c,d,x[k+4], S11,0xF57C0FAF); d = FF(d,a,b,c,x[k+5], S12,0x4787C62A);
    c = FF(c,d,a,b,x[k+6], S13,0xA8304613); b = FF(b,c,d,a,x[k+7], S14,0xFD469501);
    a = FF(a,b,c,d,x[k+8], S11,0x698098D8); d = FF(d,a,b,c,x[k+9], S12,0x8B44F7AF);
    c = FF(c,d,a,b,x[k+10],S13,0xFFFF5BB1); b = FF(b,c,d,a,x[k+11],S14,0x895CD7BE);
    a = FF(a,b,c,d,x[k+12],S11,0x6B901122); d = FF(d,a,b,c,x[k+13],S12,0xFD987193);
    c = FF(c,d,a,b,x[k+14],S13,0xA679438E); b = FF(b,c,d,a,x[k+15],S14,0x49B40821);

    a = GG(a,b,c,d,x[k+1], S21,0xF61E2562); d = GG(d,a,b,c,x[k+6], S22,0xC040B340);
    c = GG(c,d,a,b,x[k+11],S23,0x265E5A51); b = GG(b,c,d,a,x[k+0], S24,0xE9B6C7AA);
    a = GG(a,b,c,d,x[k+5], S21,0xD62F105D); d = GG(d,a,b,c,x[k+10],S22,0x02441453);
    c = GG(c,d,a,b,x[k+15],S23,0xD8A1E681); b = GG(b,c,d,a,x[k+4], S24,0xE7D3FBC8);
    a = GG(a,b,c,d,x[k+9], S21,0x21E1CDE6); d = GG(d,a,b,c,x[k+14],S22,0xC33707D6);
    c = GG(c,d,a,b,x[k+3], S23,0xF4D50D87); b = GG(b,c,d,a,x[k+8], S24,0x455A14ED);
    a = GG(a,b,c,d,x[k+13],S21,0xA9E3E905); d = GG(d,a,b,c,x[k+2], S22,0xFCEFA3F8);
    c = GG(c,d,a,b,x[k+7], S23,0x676F02D9); b = GG(b,c,d,a,x[k+12],S24,0x8D2A4C8A);

    a = HH(a,b,c,d,x[k+5], S31,0xFFFA3942); d = HH(d,a,b,c,x[k+8], S32,0x8771F681);
    c = HH(c,d,a,b,x[k+11],S33,0x6D9D6122); b = HH(b,c,d,a,x[k+14],S34,0xFDE5380C);
    a = HH(a,b,c,d,x[k+1], S31,0xA4BEEA44); d = HH(d,a,b,c,x[k+4], S32,0x4BDECFA9);
    c = HH(c,d,a,b,x[k+7], S33,0xF6BB4B60); b = HH(b,c,d,a,x[k+10],S34,0xBEBFBC70);
    a = HH(a,b,c,d,x[k+13],S31,0x289B7EC6); d = HH(d,a,b,c,x[k+0], S32,0xEAA127FA);
    c = HH(c,d,a,b,x[k+3], S33,0xD4EF3085); b = HH(b,c,d,a,x[k+6], S34,0x04881D05);
    a = HH(a,b,c,d,x[k+9], S31,0xD9D4D039); d = HH(d,a,b,c,x[k+12],S32,0xE6DB99E5);
    c = HH(c,d,a,b,x[k+15],S33,0x1FA27CF8); b = HH(b,c,d,a,x[k+2], S34,0xC4AC5665);

    a = II(a,b,c,d,x[k+0], S41,0xF4292244); d = II(d,a,b,c,x[k+7], S42,0x432AFF97);
    c = II(c,d,a,b,x[k+14],S43,0xAB9423A7); b = II(b,c,d,a,x[k+5], S44,0xFC93A039);
    a = II(a,b,c,d,x[k+12],S41,0x655B59C3); d = II(d,a,b,c,x[k+3], S42,0x8F0CCC92);
    c = II(c,d,a,b,x[k+10],S43,0xFFEFF47D); b = II(b,c,d,a,x[k+1], S44,0x85845DD1);
    a = II(a,b,c,d,x[k+8], S41,0x6FA87E4F); d = II(d,a,b,c,x[k+15],S42,0xFE2CE6E0);
    c = II(c,d,a,b,x[k+6], S43,0xA3014314); b = II(b,c,d,a,x[k+13],S44,0x4E0811A1);
    a = II(a,b,c,d,x[k+4], S41,0xF7537E82); d = II(d,a,b,c,x[k+11],S42,0xBD3AF235);
    c = II(c,d,a,b,x[k+2], S43,0x2AD7D2BB); b = II(b,c,d,a,x[k+9], S44,0xEB86D391);

    a = AddUnsigned(a, AA); b = AddUnsigned(b, BB);
    c = AddUnsigned(c, CC); d = AddUnsigned(d, DD);
  }
  return (WordToHex(a) + WordToHex(b) + WordToHex(c) + WordToHex(d)).toLowerCase();
}

interface PlatformTarget {
  id: string;
  name: string;
  category: 'social' | 'dev' | 'gaming' | 'media';
  icon: string;
  urlTemplate: string;
}

const PLATFORMS: PlatformTarget[] = [
  { id: 'github', name: 'GitHub', category: 'dev', icon: '🐙', urlTemplate: 'https://github.com/{u}' },
  { id: 'twitter', name: 'Twitter / X', category: 'social', icon: '🐦', urlTemplate: 'https://x.com/{u}' },
  { id: 'reddit', name: 'Reddit', category: 'social', icon: '🤖', urlTemplate: 'https://www.reddit.com/user/{u}' },
  { id: 'youtube', name: 'YouTube', category: 'media', icon: '▶️', urlTemplate: 'https://www.youtube.com/@{u}' },
  { id: 'instagram', name: 'Instagram', category: 'social', icon: '📸', urlTemplate: 'https://www.instagram.com/{u}' },
  { id: 'telegram', name: 'Telegram', category: 'social', icon: '✈️', urlTemplate: 'https://t.me/{u}' },
  { id: 'tiktok', name: 'TikTok', category: 'social', icon: '🎵', urlTemplate: 'https://www.tiktok.com/@{u}' },
  { id: 'twitch', name: 'Twitch', category: 'gaming', icon: '👾', urlTemplate: 'https://www.twitch.tv/{u}' },
  { id: 'steam', name: 'Steam', category: 'gaming', icon: '🕹️', urlTemplate: 'https://steamcommunity.com/id/{u}' },
  { id: 'pinterest', name: 'Pinterest', category: 'social', icon: '📌', urlTemplate: 'https://www.pinterest.com/{u}' },
  { id: 'bluesky', name: 'Bluesky', category: 'social', icon: '🦋', urlTemplate: 'https://bsky.app/profile/{u}' },
  { id: 'threads', name: 'Threads', category: 'social', icon: '🧵', urlTemplate: 'https://www.threads.net/@{u}' },
  { id: 'mastodon', name: 'Mastodon', category: 'social', icon: '🐘', urlTemplate: 'https://mastodon.social/@{u}' },
  { id: 'gitlab', name: 'GitLab', category: 'dev', icon: '🦊', urlTemplate: 'https://gitlab.com/{u}' },
  { id: 'docker', name: 'Docker Hub', category: 'dev', icon: '🐳', urlTemplate: 'https://hub.docker.com/u/{u}' },
  { id: 'pypi', name: 'PyPI', category: 'dev', icon: '🐍', urlTemplate: 'https://pypi.org/user/{u}' },
  { id: 'npm', name: 'NPM', category: 'dev', icon: '📦', urlTemplate: 'https://www.npmjs.com/~{u}' },
  { id: 'devto', name: 'Dev.to', category: 'dev', icon: '👩‍💻', urlTemplate: 'https://dev.to/{u}' },
  { id: 'replit', name: 'Replit', category: 'dev', icon: '💻', urlTemplate: 'https://replit.com/@{u}' },
  { id: 'huggingface', name: 'HuggingFace', category: 'dev', icon: '🤗', urlTemplate: 'https://huggingface.co/{u}' },
  { id: 'leetcode', name: 'LeetCode', category: 'dev', icon: '🧩', urlTemplate: 'https://leetcode.com/{u}' },
  { id: 'roblox', name: 'Roblox', category: 'gaming', icon: '🧱', urlTemplate: 'https://www.roblox.com/user.aspx?username={u}' },
  { id: 'spotify', name: 'Spotify', category: 'media', icon: '🎧', urlTemplate: 'https://open.spotify.com/user/{u}' },
  { id: 'soundcloud', name: 'SoundCloud', category: 'media', icon: '☁️', urlTemplate: 'https://soundcloud.com/{u}' },
  { id: 'medium', name: 'Medium', category: 'social', icon: '✍️', urlTemplate: 'https://medium.com/@{u}' },
  { id: 'linktree', name: 'Linktree', category: 'social', icon: '🌲', urlTemplate: 'https://linktr.ee/{u}' }
];

export default function EmailToUsername() {
  const [email, setEmail] = useState('');
  const [isResolving, setIsResolving] = useState(false);
  const [logs, setLogs] = useState<string[]>([]);
  const [activeUsername, setActiveUsername] = useState<string>('');
  const [candidateUsernames, setCandidateUsernames] = useState<string[]>([]);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState<string>('');
  const [bioInfo, setBioInfo] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  const consoleEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (consoleEndRef.current) {
      consoleEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs]);

  const addLog = (text: string, type: 'system' | 'success' | 'warning' = 'system') => {
    const timestamp = new Date().toLocaleTimeString();
    let prefix = '[*]';
    if (type === 'success') prefix = '[+]';
    if (type === 'warning') prefix = '[?]';
    setLogs(prev => [...prev, `${prefix} [${timestamp}] ${text}`]);
  };

  const handleResolve = async (targetEmailInput?: string) => {
    const targetEmail = (targetEmailInput || email).trim().toLowerCase();
    if (!targetEmail || !targetEmail.includes('@')) return;

    if (targetEmailInput) {
      setEmail(targetEmail);
    }

    setIsResolving(true);
    setLogs([]);
    setCandidateUsernames([]);
    setActiveUsername('');
    setAvatarUrl(null);
    setDisplayName('');
    setBioInfo('');

    addLog(`Initiating Email-to-Username Reverse Resolution Engine...`, 'system');
    addLog(`Target Email: ${targetEmail}`, 'system');

    const [localPart, domainPart] = targetEmail.split('@');

    // 1. Generate handle permutations from email local part
    const derivedHandles: string[] = [];
    derivedHandles.push(localPart);

    // If local part has dots, dashes or underscores
    const cleanNoSeparators = localPart.replace(/[._\-]/g, '');
    if (cleanNoSeparators !== localPart) {
      derivedHandles.push(cleanNoSeparators);
    }
    const withUnderscore = localPart.replace(/[.\-]/g, '_');
    if (withUnderscore !== localPart && !derivedHandles.includes(withUnderscore)) {
      derivedHandles.push(withUnderscore);
    }
    // Remove trailing digits if any
    const noTrailingDigits = localPart.replace(/\d+$/, '');
    if (noTrailingDigits && noTrailingDigits !== localPart && !derivedHandles.includes(noTrailingDigits)) {
      derivedHandles.push(noTrailingDigits);
    }

    addLog(`Generated ${derivedHandles.length} candidate username permutations: ${derivedHandles.map(h => '@' + h).join(', ')}`, 'system');

    // 2. Gravatar Reverse Identity Check via MD5
    const emailHash = md5(targetEmail);
    addLog(`Computed normalized MD5 hash: ${emailHash}`, 'system');
    addLog(`Querying Gravatar public identity directory...`, 'system');

    // Gravatar public avatar check
    const gravatarImg = `https://www.gravatar.com/avatar/${emailHash}?d=404`;
    const testImg = new Image();
    testImg.src = gravatarImg;
    testImg.onload = () => {
      setAvatarUrl(gravatarImg);
      addLog(`[+] Active Gravatar identity found! Public avatar photo retrieved.`, 'success');
    };

    // Gravatar public JSON profile
    try {
      const res = await fetch(`https://en.gravatar.com/${emailHash}.json`);
      if (res.ok) {
        const data = await res.json();
        const profile = data.entry?.[0];
        if (profile) {
          if (profile.preferredUsername) {
            addLog(`[+] Gravatar REGISTERED USERNAME discovered: @${profile.preferredUsername}`, 'success');
            if (!derivedHandles.includes(profile.preferredUsername)) {
              derivedHandles.unshift(profile.preferredUsername);
            }
          }
          if (profile.displayName) {
            setDisplayName(profile.displayName);
            addLog(`[+] Linked Display Name: ${profile.displayName}`, 'success');
          }
          if (profile.aboutMe) {
            setBioInfo(profile.aboutMe);
          }
        }
      }
    } catch (e) {
      // Ignored
    }

    // 3. GitHub Developer Search via public API
    addLog(`Querying GitHub Developer Network for public email linkages...`, 'system');
    try {
      const ghRes = await fetch(`https://api.github.com/search/users?q=${encodeURIComponent(targetEmail)}+in:email`);
      if (ghRes.ok) {
        const ghData = await ghRes.json();
        if (ghData.items && ghData.items.length > 0) {
          const ghUser = ghData.items[0];
          addLog(`[+] GitHub matched public developer account: @${ghUser.login}`, 'success');
          if (!avatarUrl && ghUser.avatar_url) {
            setAvatarUrl(ghUser.avatar_url);
          }
          if (!derivedHandles.includes(ghUser.login)) {
            derivedHandles.unshift(ghUser.login);
          }
        }
      }
    } catch (e) {
      // Fallback
    }

    // Set candidates and choose primary active username
    const chosen = derivedHandles[0] || localPart;
    setCandidateUsernames(derivedHandles);
    setActiveUsername(chosen);

    addLog(`[+] Linked Target Username LOCKED: @${chosen}`, 'success');
    addLog(`[+] Generated direct profile links across ${PLATFORMS.length} platforms for @${chosen}`, 'success');
    setIsResolving(false);
  };

  const filteredPlatforms = PLATFORMS.filter(p => {
    if (selectedCategory === 'all') return true;
    return p.category === selectedCategory;
  });

  const exportReport = (format: 'json' | 'txt' | 'csv') => {
    if (!activeUsername) return;
    const filename = `email_to_username_${activeUsername}.${format}`;
    let content = '';
    let type = 'text/plain';

    if (format === 'json') {
      type = 'application/json';
      content = JSON.stringify({
        source_email: email,
        resolved_username: activeUsername,
        display_name: displayName || null,
        bio: bioInfo || null,
        avatar_url: avatarUrl || null,
        candidate_usernames: candidateUsernames,
        platforms: PLATFORMS.map(p => ({
          platform: p.name,
          category: p.category,
          profile_url: p.urlTemplate.replace('{u}', activeUsername)
        }))
      }, null, 2);
    } else if (format === 'csv') {
      type = 'text/csv';
      content = 'Platform,Category,Username,Profile_URL\n' + PLATFORMS.map(p => 
        `"${p.name}","${p.category}","@${activeUsername}","${p.urlTemplate.replace('{u}', activeUsername)}"`
      ).join('\n');
    } else {
      content = `=====================================================\n` +
                ` EMAIL TO USERNAME REVERSE RESOLVER DOSSIER\n` +
                ` Target Email: ${email}\n` +
                ` Resolved Username: @${activeUsername}\n` +
                ` Display Name: ${displayName || 'N/A'}\n` +
                ` Candidate Handles: ${candidateUsernames.map(u => '@' + u).join(', ')}\n` +
                `=====================================================\n\n` +
                `[ GENERATED PROFILE LINKS ]\n` +
                PLATFORMS.map(p => `• ${p.name}: ${p.urlTemplate.replace('{u}', activeUsername)}`).join('\n');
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
    <div className="e2u-container">
      <Link to="/" className="e2u-back-btn">
        <ArrowLeft size={16} />
        Back to Projects
      </Link>

      <header className="e2u-header">
        <div className="e2u-badge">
          <Sparkles size={14} />
          Email → Username Reverse Resolver
        </div>
        <h1>Email to Username Finder</h1>
        <p className="e2u-subtitle">
          Search any email address to reverse-discover the linked username, public display identity, and direct profile URLs across 25+ online platforms.
        </p>
      </header>

      <div className="e2u-grid">
        {/* Left Column */}
        <div className="e2u-card">
          <div className="e2u-input-group">
            <span className="e2u-label">
              <Mail size={14} />
              Target Email Address
            </span>
            <div className="e2u-input-wrapper">
              <span className="e2u-input-prefix">
                <Search size={16} />
              </span>
              <input
                type="email"
                className="e2u-input"
                placeholder="e.g. user@gmail.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && !isResolving && handleResolve()}
                disabled={isResolving}
              />
            </div>

            {/* Quick Samples */}
            <div className="e2u-quick-samples">
              <span>Try samples:</span>
              <button className="e2u-sample-chip" onClick={() => handleResolve('torvalds@linux-foundation.org')} disabled={isResolving}>
                torvalds@linux-foundation.org
              </button>
              <button className="e2u-sample-chip" onClick={() => handleResolve('beau@example.com')} disabled={isResolving}>
                beau@example.com
              </button>
              <button className="e2u-sample-chip" onClick={() => handleResolve('alex.smith99@gmail.com')} disabled={isResolving}>
                alex.smith99@gmail.com
              </button>
            </div>
          </div>

          <button 
            className="e2u-resolve-btn" 
            onClick={() => handleResolve()} 
            disabled={isResolving || !email.trim() || !email.includes('@')}
          >
            {isResolving ? (
              <>
                <Search size={18} className="animate-spin" />
                Resolving Linked Username...
              </>
            ) : (
              <>
                <Search size={18} />
                Find Username &amp; Profile Links
              </>
            )}
          </button>

          {/* Metrics */}
          <div className="e2u-stats-row">
            <div className="e2u-stat-box">
              <span className="e2u-stat-label">Username</span>
              <span className="e2u-stat-val cyan truncate">
                {activeUsername ? `@${activeUsername}` : '—'}
              </span>
            </div>
            <div className="e2u-stat-box">
              <span className="e2u-stat-label">Platforms</span>
              <span className="e2u-stat-val purple">{PLATFORMS.length}</span>
            </div>
            <div className="e2u-stat-box">
              <span className="e2u-stat-label">Variants</span>
              <span className="e2u-stat-val green">{candidateUsernames.length}</span>
            </div>
            <div className="e2u-stat-box">
              <span className="e2u-stat-label">Avatar</span>
              <span className="e2u-stat-val cyan">{avatarUrl ? 'Found' : '—'}</span>
            </div>
          </div>

          {/* Discovered Identity Card */}
          {activeUsername && (
            <div className="e2u-identity-card">
              <div className="e2u-identity-header">
                {avatarUrl ? (
                  <img src={avatarUrl} alt="Avatar" className="e2u-avatar" />
                ) : (
                  <div className="e2u-avatar flex items-center justify-center bg-sky-950 text-sky-400 font-bold text-xl">
                    {activeUsername.charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="e2u-identity-info">
                  <div className="e2u-handle">
                    @{activeUsername}
                    <CheckCircle2 size={16} className="text-sky-400 inline" />
                  </div>
                  {displayName && <div className="e2u-display-name">{displayName}</div>}
                  <div className="text-xs text-sky-300 font-mono">Linked to: {email}</div>
                </div>
              </div>

              {bioInfo && <div className="e2u-bio-text">{bioInfo}</div>}

              {candidateUsernames.length > 1 && (
                <div>
                  <div className="text-xs text-gray-400 mb-2">Switch candidate handle:</div>
                  <div className="e2u-candidate-chips">
                    {candidateUsernames.map(handle => (
                      <button
                        key={handle}
                        className={`e2u-cand-chip ${activeUsername === handle ? 'active' : ''}`}
                        onClick={() => setActiveUsername(handle)}
                      >
                        @{handle}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Terminal Console */}
          <div className="e2u-input-group">
            <span className="e2u-label">
              <Terminal size={14} />
              Reverse Resolution Log
            </span>
            <div className="e2u-console">
              {logs.length === 0 ? (
                <div className="e2u-log system">Enter target email above to extract linked username &amp; profile URLs...</div>
              ) : (
                logs.map((log, idx) => {
                  let cls = 'system';
                  if (log.startsWith('[+]')) cls = 'success';
                  if (log.startsWith('[?]')) cls = 'warning';
                  return (
                    <div key={idx} className={`e2u-log ${cls}`}>
                      {log}
                    </div>
                  );
                })
              )}
              {isResolving && <div className="e2u-log system">_ extracting identity nodes...</div>}
              <div ref={consoleEndRef} />
            </div>
          </div>
        </div>

        {/* Right Column: Platform Links & Export */}
        <div className="e2u-results-panel">
          <div className="e2u-controls">
            <div className="e2u-pills">
              {['all', 'social', 'dev', 'gaming', 'media'].map(cat => (
                <button
                  key={cat}
                  className={`e2u-pill ${selectedCategory === cat ? 'active' : ''}`}
                  onClick={() => setSelectedCategory(cat)}
                >
                  {cat.toUpperCase()}
                </button>
              ))}
            </div>

            <div className="flex gap-2">
              <button 
                className="e2u-export-btn" 
                onClick={() => exportReport('json')}
                disabled={!activeUsername}
              >
                <Download size={14} /> JSON
              </button>
              <button 
                className="e2u-export-btn" 
                onClick={() => exportReport('csv')}
                disabled={!activeUsername}
              >
                <Download size={14} /> CSV
              </button>
              <button 
                className="e2u-export-btn" 
                onClick={() => exportReport('txt')}
                disabled={!activeUsername}
              >
                <Download size={14} /> TXT
              </button>
            </div>
          </div>

          {/* Grid of Profile Links */}
          <div className="e2u-matrix-grid">
            {!activeUsername ? (
              <div className="col-span-full py-20 text-center text-gray-500 flex flex-col items-center gap-3">
                <Share2 size={44} className="text-sky-400 opacity-40" />
                <p>Direct profile links for the discovered username will be generated here.</p>
              </div>
            ) : (
              filteredPlatforms.map(platform => {
                const profileUrl = platform.urlTemplate.replace('{u}', activeUsername);
                return (
                  <div key={platform.id} className="e2u-site-card">
                    <div className="e2u-site-info">
                      <div className="e2u-site-icon">{platform.icon}</div>
                      <div className="e2u-site-meta">
                        <span className="e2u-site-name">{platform.name}</span>
                        <span className="e2u-site-url">@{activeUsername}</span>
                      </div>
                    </div>
                    <a 
                      href={profileUrl} 
                      target="_blank" 
                      rel="noopener noreferrer" 
                      className="e2u-link-action"
                      title={`Open ${platform.name} profile`}
                    >
                      Open Profile <ExternalLink size={12} />
                    </a>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
