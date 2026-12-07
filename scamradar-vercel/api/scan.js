import {
  setCors,
  classifyPlatform,
  isGarbageResult,
  resultMentionsAnyVariant,
  detectKeywords,
  querySerper,
} from './_shared.js';

export default async function handler(req, res) {
  setCors(res);
  if (req.method === 'OPTIONS') return res.status(204).end();

  const apiKey = (process.env.SERPER_API_KEY || '').replace(/^\uFEFF/, '').trim();
  if (!apiKey) {
    return res.status(500).json({ error: 'SERPER_API_KEY is not configured on Vercel.' });
  }

  try {
    let variants = [];
    let gl = 'my';

    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
      variants = Array.isArray(body.variants) ? body.variants.slice(0, 4) : [];
      if (body.gl) gl = String(body.gl).toLowerCase();
    } else {
      const raw = String(req.query?.variants || req.query?.q || '');
      variants = raw.split(',').map((s) => s.trim()).filter(Boolean).slice(0, 4);
      if (req.query?.gl) gl = String(req.query.gl).toLowerCase();
    }

    if (variants.length === 0) {
      return res.status(400).json({ error: 'Missing phone number variants' });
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

    return res.status(200).json({ ok: true, count: results.length, results, errors });
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Internal server error' });
  }
}
