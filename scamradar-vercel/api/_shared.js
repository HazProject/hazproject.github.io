// Shared helpers for ScamRadar Vercel Serverless API

export const SCAM_KEYWORDS = [
  'scam', 'scammer', 'scammers', 'scamming', 'scammed',
  'fraud', 'fraudster', 'phishing', 'conman', 'cheater',
  'penipu', 'tipu', 'ditipu', 'menipu',
  'macau', 'lhdn', 'pdrm', 'polis', 'mahkamah', 'kastam', 'bank negara',
  'poslaju', 'parcel', 'courier', 'otp', 'tac', 'mule', 'keldai akaun',
  'blacklist', 'jangan angkat', 'hati-hati', 'beware', 'warning', 'fake',
  'spam', 'robocall', 'telemarketer', 'debt collector', 'harass', 'dangerous',
  'negative', 'nuisance', 'unwanted', 'deposit', 'homestay', 'fake agent',
];

export function setCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
}

export function classifyPlatform(url) {
  const u = (url || '').toLowerCase();
  if (u.includes('facebook.com') || u.includes('fb.com')) return 'Facebook';
  if (u.includes('threads.net') || u.includes('threads.com')) return 'Threads';
  if (u.includes('x.com') || u.includes('twitter.com')) return 'X';
  if (u.includes('reddit.com')) return 'Reddit';
  if (u.includes('tiktok.com')) return 'TikTok';
  if (u.includes('instagram.com')) return 'Instagram';
  if (u.includes('t.me') || u.includes('telegram.')) return 'Telegram';
  if (
    u.includes('truecaller.com') ||
    u.includes('whocallsme.com') ||
    u.includes('tellows.') ||
    u.includes('shouldianswer.') ||
    u.includes('junkcall.') ||
    u.includes('sync.me') ||
    u.includes('whoscall.') ||
    u.includes('callfilter.') ||
    u.includes('unknownphone.') ||
    u.includes('spamcalls.')
  ) {
    return 'Spam DB';
  }
  return 'Web';
}

export function classifyHomestayPlatform(url) {
  const u = (url || '').toLowerCase();
  if (u.includes('airbnb.')) return 'Airbnb';
  if (u.includes('agoda.')) return 'Agoda';
  if (u.includes('booking.com')) return 'Booking.com';
  if (u.includes('traveloka.')) return 'Traveloka';
  if (u.includes('vrbo.') || u.includes('homestay.')) return 'Homestay';
  if (u.includes('facebook.com')) return 'Facebook';
  if (u.includes('reddit.com')) return 'Reddit';
  if (u.includes('lowyat.net')) return 'Lowyat Forum';
  if (u.includes('tiktok.com')) return 'TikTok';
  if (u.includes('threads.')) return 'Threads';
  return 'Web';
}

export function isGarbageResult(title, snippet, url) {
  const t = (title || '').trim().toLowerCase();
  const s = (snippet || '').trim().toLowerCase();
  const u = (url || '').trim().toLowerCase();
  if (
    t === 'facebook' ||
    t.startsWith('facebook - log in') ||
    t.startsWith('log into facebook') ||
    t.startsWith('log in or sign up') ||
    t.includes('threads, say more') ||
    u === 'https://www.facebook.com/' ||
    u === 'https://m.facebook.com/'
  ) {
    return true;
  }
  if (
    s.startsWith('create an account or log into facebook') ||
    s.startsWith('facebook is a platform to connect') ||
    s.startsWith('connect with friends and the world around you on facebook')
  ) {
    return true;
  }
  return false;
}

export function resultMentionsAnyVariant(title, snippet, url, variants) {
  const combinedDigits = `${title || ''} ${snippet || ''} ${url || ''}`.replace(/\D/g, '');
  for (const v of variants) {
    const digits = String(v || '').replace(/\D/g, '');
    if (digits.length >= 7 && combinedDigits.includes(digits)) return true;
  }
  return false;
}

export function detectKeywords(text) {
  const lower = (text || '').toLowerCase();
  return SCAM_KEYWORDS.filter((kw) => {
    if (kw.length <= 5 && !kw.includes(' ')) {
      const re = new RegExp(`\\b${kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
      return re.test(lower);
    }
    return lower.includes(kw);
  });
}

export function extractPropertyCore(rawProp) {
  const parts = String(rawProp || '')
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  for (let i = parts.length - 1; i >= 0; i--) {
    const seg = parts[i];
    if (!/^(no\.?|lot|unit|blok|block|jalan|jln|lorong|lrg|persiaran|\d+[\w/-]*)$/i.test(seg) && seg.length >= 4) {
      return seg;
    }
  }
  return String(rawProp || '').trim();
}

export function rentalResultIsRelevant(title, snippet, url, ctx) {
  const combined = `${title || ''} ${snippet || ''} ${url || ''}`.toLowerCase();
  const combinedDigits = combined.replace(/\D/g, '');

  if (ctx.bankDigits.length >= 8 && combinedDigits.includes(ctx.bankDigits)) return true;
  if (ctx.phoneDigits.length >= 8 && combinedDigits.includes(ctx.phoneDigits)) return true;
  if (ctx.agentLower.length >= 3 && combined.includes(ctx.agentLower)) return true;
  if (ctx.propCoreLower.length >= 4 && combined.includes(ctx.propCoreLower)) return true;
  if (ctx.propFullLower.length >= 4 && combined.includes(ctx.propFullLower)) return true;

  return false;
}

export async function querySerper(apiKey, q, gl = 'my', num = 10) {
  const res = await fetch('https://google.serper.dev/search', {
    method: 'POST',
    headers: {
      'X-API-KEY': apiKey,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ q, gl, num }),
  });
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Serper HTTP ${res.status}: ${errText.slice(0, 140)}`);
  }
  const data = await res.json();
  return data.organic || [];
}
