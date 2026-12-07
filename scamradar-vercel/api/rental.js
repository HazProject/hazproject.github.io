import {
  setCors,
  classifyHomestayPlatform,
  isGarbageResult,
  detectKeywords,
  extractPropertyCore,
  rentalResultIsRelevant,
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
    const body =
      req.method === 'POST'
        ? (typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {}))
        : (req.query || {});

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

    return res.status(200).json({ ok: true, homestayHits, scamHits });
  } catch (err) {
    return res.status(500).json({ error: err?.message || 'Internal server error' });
  }
}
