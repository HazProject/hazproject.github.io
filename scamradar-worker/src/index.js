// ============================================================
// SCAMRADAR CLOUDFLARE WORKER — Live Multi-Platform Search API
// Queries Serper.dev (Google Search) across Facebook, Threads,
// X, Reddit, TikTok, Instagram, Telegram & Spam Databases.
//
// Setup:
//   1. cd scamradar-worker
//   2. npm install
//   3. npx wrangler secret put SERPER_API_KEY
//   4. npx wrangler deploy
// ============================================================

const SCAM_KEYWORDS = [
  'scam', 'scammer', 'scammers', 'scamming', 'scammed',
  'fraud', 'fraudster', 'phishing', 'conman', 'cheater',
  'penipu', 'tipu', 'ditipu', 'menipu',
  'macau', 'lhdn', 'pdrm', 'polis', 'mahkamah', 'kastam', 'bank negara',
  'poslaju', 'parcel', 'courier', 'otp', 'tac', 'mule', 'keldai akaun',
  'blacklist', 'jangan angkat', 'hati-hati', 'beware', 'warning', 'fake',
  'spam', 'robocall', 'telemarketer', 'debt collector', 'harass', 'dangerous',
  'negative', 'nuisance', 'unwanted',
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
  return SCAM_KEYWORDS.filter((kw) => lower.includes(kw));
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

export default {
  async fetch(request, env) {
    const origin = env.ALLOWED_ORIGIN || '*';

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }

    const url = new URL(request.url);
    if (url.pathname !== '/api/scan' && url.pathname !== '/') {
      return new Response(JSON.stringify({ error: 'Not found. Use POST /api/scan' }), {
        status: 404,
        headers: corsHeaders(origin),
      });
    }

    const apiKey = env.SERPER_API_KEY;
    if (!apiKey) {
      return new Response(
        JSON.stringify({ error: 'SERPER_API_KEY secret is not configured on this worker.' }),
        { status: 500, headers: corsHeaders(origin) }
      );
    }

    try {
      let variants = [];
      let gl = 'my';

      if (request.method === 'POST') {
        const body = await request.json();
        variants = Array.isArray(body.variants) ? body.variants.slice(0, 3) : [];
        if (body.gl) gl = String(body.gl).toLowerCase();
      } else {
        const raw = url.searchParams.get('variants') || url.searchParams.get('q') || '';
        variants = raw.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 3);
        if (url.searchParams.get('gl')) gl = url.searchParams.get('gl').toLowerCase();
      }

      if (variants.length === 0) {
        return new Response(JSON.stringify({ error: 'Missing phone number variants' }), {
          status: 400,
          headers: corsHeaders(origin),
        });
      }

      const orBlock = `(${variants.map((v) => `"${v}"`).join(' OR ')})`;

      // 3 targeted parallel Google sweeps covering the entire internet
      const queries = [
        orBlock,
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
          const text = `${r.title || ''} ${r.snippet || ''}`;
          const matchedKeywords = detectKeywords(text);
          const isScamSignal =
            matchedKeywords.length > 0 || platform === 'Spam DB';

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

      // Sort scam signals & Spam DB hits first
      results.sort((a, b) => {
        if (a.isScamSignal !== b.isScamSignal) return a.isScamSignal ? -1 : 1;
        return b.matchedKeywords.length - a.matchedKeywords.length;
      });

      return new Response(
        JSON.stringify({
          ok: true,
          count: results.length,
          results,
          errors,
        }),
        { status: 200, headers: corsHeaders(origin) }
      );
    } catch (err) {
      return new Response(
        JSON.stringify({ error: err?.message || 'Internal worker error' }),
        { status: 500, headers: corsHeaders(origin) }
      );
    }
  },
};
