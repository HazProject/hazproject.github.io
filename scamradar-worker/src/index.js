// ============================================================
// SCAMRADAR CLOUDFLARE WORKER — Live Multi-Platform Search API
// Supports:
//   POST /api/scan   -> Phone & Social/Spam-DB OSINT sweep
//   POST /api/rental -> Malaysia Rental & Homestay Trap sweep
//
// Secrets:
//   SERPER_API_KEY (required)
// ============================================================

const SCAM_KEYWORDS = [
  'scam', 'scammer', 'scammers', 'scamming', 'scammed',
  'fraud', 'fraudster', 'phishing', 'conman', 'cheater',
  'penipu', 'tipu', 'ditipu', 'menipu',
  'macau', 'lhdn', 'pdrm', 'polis', 'mahkamah', 'kastam', 'bank negara',
  'poslaju', 'parcel', 'courier', 'otp', 'tac', 'mule', 'keldai akaun',
  'blacklist', 'jangan angkat', 'hati-hati', 'beware', 'warning', 'fake',
  'spam', 'robocall', 'telemarketer', 'debt collector', 'harass', 'dangerous',
  'negative', 'nuisance', 'unwanted', 'deposit', 'homestay', 'fake agent',
];

function corsHeaders(origin) {
  return {
    'Access-Control-Allow-Origin': origin || '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Content-Type': 'application/json',
  };
}

function classifyPlatform(url) {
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

function classifyHomestayPlatform(url) {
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

function isGarbageResult(title, snippet, url) {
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

function resultMentionsAnyVariant(title, snippet, url, variants) {
  const combinedDigits = `${title || ''} ${snippet || ''} ${url || ''}`.replace(/\D/g, '');
  for (const v of variants) {
    const digits = String(v || '').replace(/\D/g, '');
    if (digits.length >= 7 && combinedDigits.includes(digits)) return true;
  }
  return false;
}

function detectKeywords(text) {
  const lower = (text || '').toLowerCase();
  return SCAM_KEYWORDS.filter((kw) => {
    if (kw.length <= 5 && !kw.includes(' ')) {
      const re = new RegExp(`\\b${kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
      return re.test(lower);
    }
    return lower.includes(kw);
  });
}

// Extract clean condo/taman/location name from full street addresses
// e.g. "700, Jalan 1/1e, Taman Batik" -> "Taman Batik"
function extractPropertyCore(rawProp) {
  const parts = String(rawProp || '')
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  // Prefer the last meaningful segment that isn't just a street/unit number
  for (let i = parts.length - 1; i >= 0; i--) {
    const seg = parts[i];
    if (!/^(no\.?|lot|unit|blok|block|jalan|jln|lorong|lrg|persiaran|\d+[\w/-]*)$/i.test(seg) && seg.length >= 4) {
      return seg;
    }
  }
  return String(rawProp || '').trim();
}

function rentalResultIsRelevant(title, snippet, url, ctx) {
  const combined = `${title || ''} ${snippet || ''} ${url || ''}`.toLowerCase();
  const combinedDigits = combined.replace(/\D/g, '');

  if (ctx.bankDigits.length >= 8 && combinedDigits.includes(ctx.bankDigits)) return true;
  if (ctx.phoneDigits.length >= 8 && combinedDigits.includes(ctx.phoneDigits)) return true;
  if (ctx.agentLower.length >= 3 && combined.includes(ctx.agentLower)) return true;
  if (ctx.propCoreLower.length >= 4 && combined.includes(ctx.propCoreLower)) return true;
  if (ctx.propFullLower.length >= 4 && combined.includes(ctx.propFullLower)) return true;

  return false;
}

async function querySerper(apiKey, q, gl = 'my', num = 10) {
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

async function handlePhoneScan(request, apiKey, origin) {
  const url = new URL(request.url);
  let variants = [];
  let gl = 'my';

  if (request.method === 'POST') {
    const body = await request.json();
    variants = Array.isArray(body.variants) ? body.variants.slice(0, 4) : [];
    if (body.gl) gl = String(body.gl).toLowerCase();
  } else {
    const raw = url.searchParams.get('variants') || url.searchParams.get('q') || '';
    variants = raw.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 4);
    if (url.searchParams.get('gl')) gl = url.searchParams.get('gl').toLowerCase();
  }

  if (variants.length === 0) {
    return new Response(JSON.stringify({ error: 'Missing phone number variants' }), {
      status: 400,
      headers: corsHeaders(origin),
    });
  }

  const orBlock = `(${variants.map((v) => `"${v}"`).join(' OR ')})`;
  const queries = [
    orBlock,
    `${orBlock} (scam OR scammer OR penipu OR tipu OR fraud OR spam)`,
    `(site:facebook.com OR site:threads.net OR site:threads.com OR site:x.com OR site:reddit.com OR site:tiktok.com OR site:instagram.com OR site:t.me) ${orBlock}`,
    `(site:truecaller.com OR site:whocallsme.com OR site:tellows.com OR site:shouldianswer.com OR site:junkcall.org OR site:sync.me OR site:whoscall.com) ${orBlock}`,
  ];

  const settled = await Promise.allSettled(
    queries.map((q) => querySerper(apiKey, q, gl, 10))
  );

  const seenUrls = new Set();
  const results = [];
  const errors = [];

  for (const item of settled) {
    if (item.status === 'rejected') {
      errors.push(item.reason?.message || 'Search batch failed');
      continue;
    }
    for (const r of item.value) {
      if (!r.link || seenUrls.has(r.link)) continue;
      if (isGarbageResult(r.title, r.snippet, r.link)) continue;
      if (!resultMentionsAnyVariant(r.title, r.snippet, r.link, variants)) continue;
      seenUrls.add(r.link);
      const platform = classifyPlatform(r.link);
      const matchedKeywords = detectKeywords(`${r.title || ''} ${r.snippet || ''}`);
      const isScamSignal = matchedKeywords.length > 0 || platform === 'Spam DB';

      results.push({
        id: `serper-${results.length}-${Date.now()}`,
        platform,
        title: r.title || r.link,
        snippet: r.snippet || '',
        url: r.link,
        createdAt: r.date || '',
        matchedKeywords,
        isScamSignal,
      });
    }
  }

  results.sort((a, b) => {
    if (a.isScamSignal !== b.isScamSignal) return a.isScamSignal ? -1 : 1;
    return b.matchedKeywords.length - a.matchedKeywords.length;
  });

  return new Response(
    JSON.stringify({ ok: true, count: results.length, results, errors }),
    { status: 200, headers: corsHeaders(origin) }
  );
}

async function handleRentalScan(request, apiKey, origin) {
  const url = new URL(request.url);
  let body = {};
  if (request.method === 'POST') {
    body = await request.json().catch(() => ({}));
  } else {
    body = {
      propertyName: url.searchParams.get('propertyName') || '',
      area: url.searchParams.get('area') || '',
      bankAccount: url.searchParams.get('bankAccount') || '',
      phone: url.searchParams.get('phone') || '',
      agentName: url.searchParams.get('agentName') || '',
    };
  }
  const prop = String(body.propertyName || '').trim();
  const propCore = extractPropertyCore(prop);
  const area = String(body.area || '').trim();
  const bankDigits = String(body.bankAccount || '').replace(/\D/g, '');
  const phoneRaw = String(body.phone || '').trim();
  const phoneDigits = phoneRaw.replace(/\D/g, '');
  const agent = String(body.agentName || '').trim();

  const relevanceCtx = {
    propFullLower: prop.toLowerCase(),
    propCoreLower: propCore.toLowerCase(),
    bankDigits,
    phoneDigits,
    agentLower: agent.toLowerCase(),
  };

  const homestayQueries = [];
  const scamQueries = [];

  if (propCore) {
    homestayQueries.push(
      `(site:airbnb.com OR site:airbnb.com.my OR site:agoda.com OR site:booking.com OR site:traveloka.com) "${propCore}" ${area}`.trim()
    );
    scamQueries.push(
      `"${propCore}" ${area} ("rental scam" OR "homestay scam" OR "scam sewa" OR "tipu sewa" OR "fake agent" OR "ejen tipu" OR ("deposit" (scam OR penipu OR tipu)))`.trim()
    );
  }
  if (bankDigits.length >= 8) {
    scamQueries.push(`"${bankDigits}" (scam OR penipu OR tipu OR mule OR "keldai akaun" OR deposit)`);
  }
  if (phoneDigits.length >= 8) {
    scamQueries.push(`("${phoneDigits}" OR "${phoneRaw}") (scam OR penipu OR rental OR sewa OR deposit)`);
  }
  if (agent.length >= 3) {
    scamQueries.push(`"${agent}" (scam OR penipu OR "fake agent" OR rental OR sewa OR deposit)`);
  }

  const [homestaySettled, scamSettled] = await Promise.all([
    Promise.allSettled(homestayQueries.map((q) => querySerper(apiKey, q, 'my', 8))),
    Promise.allSettled(scamQueries.map((q) => querySerper(apiKey, q, 'my', 8))),
  ]);

  const seenHomestay = new Set();
  const homestayHits = [];
  for (const item of homestaySettled) {
    if (item.status !== 'fulfilled') continue;
    for (const r of item.value) {
      if (!r.link || seenHomestay.has(r.link)) continue;
      if (!rentalResultIsRelevant(r.title, r.snippet, r.link, relevanceCtx)) continue;
      seenHomestay.add(r.link);
      homestayHits.push({
        id: `home-${homestayHits.length}`,
        category: 'homestay',
        platform: classifyHomestayPlatform(r.link),
        title: r.title || r.link,
        snippet: r.snippet || '',
        url: r.link,
        matchedKeywords: ['Short-term Homestay'],
      });
    }
  }

  const seenScam = new Set();
  const scamHits = [];
  for (const item of scamSettled) {
    if (item.status !== 'fulfilled') continue;
    for (const r of item.value) {
      if (!r.link || seenScam.has(r.link)) continue;
      if (isGarbageResult(r.title, r.snippet, r.link)) continue;
      if (!rentalResultIsRelevant(r.title, r.snippet, r.link, relevanceCtx)) continue;
      const kws = detectKeywords(`${r.title || ''} ${r.snippet || ''}`);
      if (kws.length === 0) continue;
      seenScam.add(r.link);
      scamHits.push({
        id: `rwarn-${scamHits.length}`,
        category: 'scam_warning',
        platform: classifyHomestayPlatform(r.link),
        title: r.title || r.link,
        snippet: r.snippet || '',
        url: r.link,
        matchedKeywords: kws,
      });
    }
  }

  return new Response(
    JSON.stringify({ ok: true, homestayHits, scamHits }),
    { status: 200, headers: corsHeaders(origin) }
  );
}

export default {
  async fetch(request, env) {
    const origin = env.ALLOWED_ORIGIN || '*';

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }

    const url = new URL(request.url);
    if (url.pathname === '/health') {
      return new Response(JSON.stringify({ ok: true, service: 'scamradar-api' }), {
        status: 200,
        headers: corsHeaders(origin),
      });
    }

    const apiKey = (env.SERPER_API_KEY || '').replace(/^\uFEFF/, '').trim();
    if (!apiKey) {
      return new Response(
        JSON.stringify({ error: 'SERPER_API_KEY secret is not configured on this worker.' }),
        { status: 500, headers: corsHeaders(origin) }
      );
    }

    try {
      if (url.pathname === '/api/rental') {
        return await handleRentalScan(request, apiKey, origin);
      }
      if (url.pathname === '/api/scan' || url.pathname === '/') {
        return await handlePhoneScan(request, apiKey, origin);
      }
      return new Response(JSON.stringify({ error: 'Not found. Use POST /api/scan or POST /api/rental' }), {
        status: 404,
        headers: corsHeaders(origin),
      });
    } catch (err) {
      return new Response(
        JSON.stringify({ error: err?.message || 'Internal worker error' }),
        { status: 500, headers: corsHeaders(origin) }
      );
    }
  },
};
