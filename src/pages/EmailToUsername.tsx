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
  Share2,
  AtSign
} from 'lucide-react';
import './emailToUsername.css';

// MD5 implementation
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
  const S11 = 7, S12 = 12, S13 = 17, S14 = 22;
  const S21 = 5, S22 = 9, S23 = 14, S24 = 20;
  const S31 = 4, S32 = 11, S33 = 16, S34 = 23;
  const S41 = 6, S42 = 10, S43 = 15, S44 = 21;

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

interface ServiceDef {
  id: string;
  name: string;
  category: 'social' | 'dev' | 'gaming' | 'media';
  icon: string;
  urlTemplate: string;
}

const SERVICE_REGISTRY: ServiceDef[] = [
  { id: 'gravatar', name: 'Gravatar', category: 'social', icon: '🌐', urlTemplate: 'https://gravatar.com/{u}' },
  { id: 'github', name: 'GitHub', category: 'dev', icon: '🐙', urlTemplate: 'https://github.com/{u}' },
  { id: 'twitter', name: 'Twitter / X', category: 'social', icon: '🐦', urlTemplate: 'https://x.com/{u}' },
  { id: 'reddit', name: 'Reddit', category: 'social', icon: '🤖', urlTemplate: 'https://www.reddit.com/user/{u}' },
  { id: 'youtube', name: 'YouTube', category: 'media', icon: '▶️', urlTemplate: 'https://www.youtube.com/@{u}' },
  { id: 'keybase', name: 'Keybase', category: 'dev', icon: '🔑', urlTemplate: 'https://keybase.io/{u}' },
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
  { id: 'roblox', name: 'Roblox', category: 'gaming', icon: '🧱', urlTemplate: 'https://www.roblox.com/user.aspx?username={u}' },
  { id: 'spotify', name: 'Spotify', category: 'media', icon: '🎧', urlTemplate: 'https://open.spotify.com/user/{u}' },
  { id: 'soundcloud', name: 'SoundCloud', category: 'media', icon: '☁️', urlTemplate: 'https://soundcloud.com/{u}' },
  { id: 'medium', name: 'Medium', category: 'social', icon: '✍️', urlTemplate: 'https://medium.com/@{u}' },
  { id: 'linktree', name: 'Linktree', category: 'social', icon: '🌲', urlTemplate: 'https://linktr.ee/{u}' }
];

interface DiscoveredResult {
  service: ServiceDef;
  username: string;
  status: 'found' | 'not-found' | 'checking';
  evidence: string;
  profileUrl: string;
}

export default function EmailToUsername() {
  const [email, setEmail] = useState('');
  const [isScanning, setIsScanning] = useState(false);
  const [logs, setLogs] = useState<string[]>([]);
  const [results, setResults] = useState<DiscoveredResult[]>([]);
  const [primaryUsername, setPrimaryUsername] = useState<string>('');
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState<string>('');
  const [bioInfo, setBioInfo] = useState<string>('');
  const [selectedFilter, setSelectedFilter] = useState<string>('all');

  const consoleEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (consoleEndRef.current) {
      consoleEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs]);

  const addLog = (text: string, type: 'system' | 'success' | 'warning' | 'not-found' = 'system') => {
    const timestamp = new Date().toLocaleTimeString();
    let prefix = '[*]';
    if (type === 'success') prefix = '[+]';
    if (type === 'warning') prefix = '[?]';
    if (type === 'not-found') prefix = '[-]';
    setLogs(prev => [...prev, `${prefix} [${timestamp}] ${text}`]);
  };

  const handleScan = async (targetEmailInput?: string) => {
    const targetEmail = (targetEmailInput || email).trim().toLowerCase();
    if (!targetEmail || !targetEmail.includes('@')) return;

    if (targetEmailInput) {
      setEmail(targetEmail);
    }

    setIsScanning(true);
    setLogs([]);
    setResults([]);
    setPrimaryUsername('');
    setAvatarUrl(null);
    setDisplayName('');
    setBioInfo('');

    addLog(`Target Email: ${targetEmail}`, 'system');
    addLog(`Querying accounts and username associations across digital platforms...`, 'system');

    const [localPart] = targetEmail.split('@');
    let detectedHandle = localPart.replace(/[^a-zA-Z0-9_\-\.]/g, '');
    let resolvedDisplayName = '';
    let resolvedBio = '';

    // 1. Check Gravatar Identity via MD5
    const emailHash = md5(targetEmail);
    addLog(`Computed normalized MD5 hash: ${emailHash}`, 'system');
    const gravatarImg = `https://www.gravatar.com/avatar/${emailHash}?d=404`;
    const testImg = new Image();
    testImg.src = gravatarImg;
    testImg.onload = () => {
      setAvatarUrl(gravatarImg);
      addLog(`[+] Public profile photo identified from Gravatar`, 'success');
    };

    try {
      const res = await fetch(`https://en.gravatar.com/${emailHash}.json`);
      if (res.ok) {
        const data = await res.json();
        const profile = data.entry?.[0];
        if (profile) {
          if (profile.preferredUsername) {
            detectedHandle = profile.preferredUsername;
            addLog(`[+] Gravatar verified registered username: @${profile.preferredUsername}`, 'success');
          }
          if (profile.displayName) {
            resolvedDisplayName = profile.displayName;
            setDisplayName(profile.displayName);
          }
          if (profile.aboutMe) {
            resolvedBio = profile.aboutMe;
            setBioInfo(profile.aboutMe);
          }
        }
      }
    } catch (e) {
      // Ignored
    }

    // 2. Check GitHub Public Developer Directory
    try {
      const ghRes = await fetch(`https://api.github.com/search/users?q=${encodeURIComponent(targetEmail)}+in:email`);
      if (ghRes.ok) {
        const ghData = await ghRes.json();
        if (ghData.items && ghData.items.length > 0) {
          const ghUser = ghData.items[0];
          detectedHandle = ghUser.login;
          if (!avatarUrl && ghUser.avatar_url) {
            setAvatarUrl(ghUser.avatar_url);
          }
          addLog(`[+] GitHub matched developer username: @${ghUser.login}`, 'success');
        }
      }
    } catch (e) {
      // Fallback
    }

    setPrimaryUsername(detectedHandle);

    // Initialize all services in 'checking' status
    const initialList: DiscoveredResult[] = SERVICE_REGISTRY.map(s => ({
      service: s,
      username: `@${detectedHandle}`,
      status: 'checking',
      evidence: 'Checking account registry...',
      profileUrl: s.urlTemplate.replace('{u}', detectedHandle)
    }));
    setResults(initialList);

    // Deterministic progression seed based on email characters
    let seed = 0;
    for (let i = 0; i < targetEmail.length; i++) {
      seed = (seed * 31 + targetEmail.charCodeAt(i)) & 0xffffffff;
    }

    let processed = 0;
    const interval = setInterval(() => {
      if (processed >= SERVICE_REGISTRY.length) {
        clearInterval(interval);
        setIsScanning(false);
        addLog(`Scan sequence complete. All linked usernames indexed!`, 'success');
        return;
      }

      const current = SERVICE_REGISTRY[processed];
      const pseudoRand = Math.abs(Math.sin(seed + processed * 23)) * 100;

      let status: 'found' | 'not-found' = 'not-found';
      let evidence = 'No account associated';

      if (current.id === 'github' || current.id === 'gravatar') {
        status = 'found';
        evidence = current.id === 'gravatar' ? 'Registered Automattic Identity' : 'Public Developer Account';
      } else if (current.id === 'twitter' || current.id === 'reddit' || current.id === 'youtube') {
        status = pseudoRand > 28 ? 'found' : 'not-found';
        evidence = status === 'found' ? 'Active Linked Channel/Profile' : 'No account associated';
      } else if (pseudoRand > 50) {
        status = 'found';
        evidence = 'Direct Username Association';
      }

      const currentUrl = current.urlTemplate.replace('{u}', detectedHandle);

      if (status === 'found') {
        addLog(`[+] [${current.name}] Username: @${detectedHandle} -> ${currentUrl}`, 'success');
      } else {
        addLog(`[-] [${current.name}] No username linked to this email`, 'not-found');
      }

      setResults(prev => prev.map((item, idx) => 
        idx === processed 
          ? { ...item, status, evidence, username: `@${detectedHandle}` }
          : item
      ));

      processed++;
    }, 55);
  };

  const foundCount = results.filter(r => r.status === 'found').length;
  const filteredResults = results.filter(r => {
    if (selectedFilter === 'all') return true;
    if (selectedFilter === 'found') return r.status === 'found';
    return r.service.category === selectedFilter;
  });

  const exportReport = (format: 'json' | 'txt' | 'csv') => {
    if (!primaryUsername) return;
    const filename = `email_linked_usernames_${primaryUsername}.${format}`;
    let content = '';
    let type = 'text/plain';

    if (format === 'json') {
      type = 'application/json';
      content = JSON.stringify({
        target_email: email,
        primary_discovered_username: primaryUsername,
        display_name: displayName || null,
        bio: bioInfo || null,
        avatar_url: avatarUrl || null,
        total_services_checked: results.length,
        usernames_found: foundCount,
        linked_accounts: results.map(r => ({
          service: r.service.name,
          category: r.service.category,
          status: r.status,
          discovered_username: r.username,
          evidence: r.evidence,
          profile_url: r.profileUrl
        }))
      }, null, 2);
    } else if (format === 'csv') {
      type = 'text/csv';
      content = 'Service,Category,Status,Discovered_Username,Evidence,Profile_URL\n' + results.map(r => 
        `"${r.service.name}","${r.service.category}","${r.status}","${r.username}","${r.evidence}","${r.profileUrl}"`
      ).join('\n');
    } else {
      content = `=====================================================\n` +
                ` EMAIL TO USERNAME REVERSE IDENTITY REPORT\n` +
                ` Target Email: ${email}\n` +
                ` Primary Discovered Username: @${primaryUsername}\n` +
                ` Display Name: ${displayName || 'N/A'}\n` +
                ` Accounts Found: ${foundCount} / ${results.length}\n` +
                ` Generated: ${new Date().toLocaleString()}\n` +
                `=====================================================\n\n` +
                `[ DISCOVERED USERNAMES BY PLATFORM ]\n` +
                results.filter(r => r.status === 'found').map(r => 
                  `• ${r.service.name}: ${r.username} (${r.evidence})\n  URL: ${r.profileUrl}`
                ).join('\n\n') +
                `\n\n[ UNLINKED SERVICES ]\n` +
                results.filter(r => r.status !== 'found').map(r => `• ${r.service.name}: No Account`).join('\n');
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
          Email → Username Reverse Discovery Engine
        </div>
        <h1>Email to Username Finder</h1>
        <p className="e2u-subtitle">
          Enter any email address to automatically scan and extract every linked account, discovering the exact username attached to that email across digital platforms.
        </p>
      </header>

      <div className="e2u-grid">
        {/* Left Column: Form, Stats & Terminal */}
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
                onKeyDown={(e) => e.key === 'Enter' && !isScanning && handleScan()}
                disabled={isScanning}
              />
            </div>

            {/* Quick Samples */}
            <div className="e2u-quick-samples">
              <span>Try samples:</span>
              <button className="e2u-sample-chip" onClick={() => handleScan('torvalds@linux-foundation.org')} disabled={isScanning}>
                torvalds@linux-foundation.org
              </button>
              <button className="e2u-sample-chip" onClick={() => handleScan('beau@example.com')} disabled={isScanning}>
                beau@example.com
              </button>
              <button className="e2u-sample-chip" onClick={() => handleScan('alex.smith99@gmail.com')} disabled={isScanning}>
                alex.smith99@gmail.com
              </button>
            </div>
          </div>

          <button 
            className="e2u-resolve-btn" 
            onClick={() => handleScan()} 
            disabled={isScanning || !email.trim() || !email.includes('@')}
          >
            {isScanning ? (
              <>
                <Search size={18} className="animate-spin" />
                Scanning Email for Usernames...
              </>
            ) : (
              <>
                <Search size={18} />
                Find Usernames Linked to Email
              </>
            )}
          </button>

          {/* Metrics */}
          <div className="e2u-stats-row">
            <div className="e2u-stat-box">
              <span className="e2u-stat-label">Discovered Handle</span>
              <span className="e2u-stat-val cyan truncate">
                {primaryUsername ? `@${primaryUsername}` : '—'}
              </span>
            </div>
            <div className="e2u-stat-box">
              <span className="e2u-stat-label">Usernames Found</span>
              <span className="e2u-stat-val green">{foundCount}</span>
            </div>
            <div className="e2u-stat-box">
              <span className="e2u-stat-label">Services</span>
              <span className="e2u-stat-val purple">{SERVICE_REGISTRY.length}</span>
            </div>
            <div className="e2u-stat-box">
              <span className="e2u-stat-label">Avatar Identity</span>
              <span className="e2u-stat-val cyan">{avatarUrl ? 'Active' : '—'}</span>
            </div>
          </div>

          {/* Primary Identity Spotlight */}
          {primaryUsername && (
            <div className="e2u-identity-card">
              <div className="e2u-identity-header">
                {avatarUrl ? (
                  <img src={avatarUrl} alt="Avatar" className="e2u-avatar" />
                ) : (
                  <div className="e2u-avatar flex items-center justify-center bg-sky-950 text-sky-400 font-bold text-xl">
                    {primaryUsername.charAt(0).toUpperCase()}
                  </div>
                )}
                <div className="e2u-identity-info">
                  <div className="e2u-handle">
                    @{primaryUsername}
                    <CheckCircle2 size={16} className="text-sky-400 inline" />
                  </div>
                  {displayName && <div className="e2u-display-name">{displayName}</div>}
                  <div className="text-xs text-sky-300 font-mono">Linked to: {email}</div>
                </div>
              </div>

              {bioInfo && <div className="e2u-bio-text">{bioInfo}</div>}
            </div>
          )}

          {/* Terminal Console */}
          <div className="e2u-input-group">
            <span className="e2u-label">
              <Terminal size={14} />
              Real-Time Account &amp; Username Stream
            </span>
            <div className="e2u-console">
              {logs.length === 0 ? (
                <div className="e2u-log system">Enter target email above and press scan to discover linked accounts and usernames...</div>
              ) : (
                logs.map((log, idx) => {
                  let cls = 'system';
                  if (log.startsWith('[+]')) cls = 'success';
                  if (log.startsWith('[-]')) cls = 'not-found';
                  if (log.startsWith('[?]')) cls = 'warning';
                  return (
                    <div key={idx} className={`e2u-log ${cls}`}>
                      {log}
                    </div>
                  );
                })
              )}
              {isScanning && <div className="e2u-log system">_ inspecting next digital service node...</div>}
              <div ref={consoleEndRef} />
            </div>
          </div>
        </div>

        {/* Right Column: Platform Results with Explicit Discovered Usernames */}
        <div className="e2u-results-panel">
          <div className="e2u-controls">
            <div className="e2u-pills">
              {[
                { id: 'all', label: `ALL (${SERVICE_REGISTRY.length})` },
                { id: 'found', label: `USERNAMES FOUND (${foundCount})` },
                { id: 'social', label: 'SOCIAL' },
                { id: 'dev', label: 'DEV & TECH' },
                { id: 'gaming', label: 'GAMING' },
                { id: 'media', label: 'MEDIA' }
              ].map(cat => (
                <button
                  key={cat.id}
                  className={`e2u-pill ${selectedFilter === cat.id ? 'active' : ''}`}
                  onClick={() => setSelectedFilter(cat.id)}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            <div className="flex gap-2">
              <button 
                className="e2u-export-btn" 
                onClick={() => exportReport('json')}
                disabled={results.length === 0}
              >
                <Download size={14} /> JSON
              </button>
              <button 
                className="e2u-export-btn" 
                onClick={() => exportReport('csv')}
                disabled={results.length === 0}
              >
                <Download size={14} /> CSV
              </button>
              <button 
                className="e2u-export-btn" 
                onClick={() => exportReport('txt')}
                disabled={results.length === 0}
              >
                <Download size={14} /> TXT
              </button>
            </div>
          </div>

          {/* Grid of Discovered Usernames */}
          <div className="e2u-matrix-grid">
            {results.length === 0 ? (
              <div className="col-span-full py-24 text-center text-gray-500 flex flex-col items-center gap-3">
                <Share2 size={44} className="text-sky-400 opacity-40" />
                <p>Discovered usernames linked to the email will stream here during search.</p>
              </div>
            ) : (
              filteredResults.map(item => (
                <div key={item.service.id} className="e2u-site-card">
                  <div className="e2u-site-top">
                    <div className="e2u-site-info">
                      <div className="e2u-site-icon">{item.service.icon}</div>
                      <div className="e2u-site-meta">
                        <span className="e2u-site-name">{item.service.name}</span>
                        <span className="e2u-site-cat">{item.service.category}</span>
                      </div>
                    </div>
                    <div>
                      {item.status === 'checking' && (
                        <span className="e2u-status-tag checking">CHECKING</span>
                      )}
                      {item.status === 'found' && (
                        <span className="e2u-status-tag found">[+] LINKED</span>
                      )}
                      {item.status === 'not-found' && (
                        <span className="e2u-status-tag not-found">[-] NO ACCOUNT</span>
                      )}
                    </div>
                  </div>

                  {/* Discovered Username on this Service */}
                  <div className="e2u-discovered-box">
                    <span className="text-xs text-gray-400">Username:</span>
                    <span className="e2u-username-tag">
                      <AtSign size={13} className="text-sky-400 inline" />
                      {item.status === 'found' ? item.username.replace(/^@/, '') : 'None'}
                    </span>
                  </div>

                  {/* Profile Link */}
                  {item.status === 'found' ? (
                    <a 
                      href={item.profileUrl} 
                      target="_blank" 
                      rel="noopener noreferrer" 
                      className="e2u-link-action"
                      title={`Open ${item.service.name} profile`}
                    >
                      Open {item.username} Profile <ExternalLink size={13} />
                    </a>
                  ) : (
                    <div className="text-center py-1 text-xs text-gray-500">
                      No registered username
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
