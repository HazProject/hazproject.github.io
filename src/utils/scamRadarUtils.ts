// ==========================================
// SCAMRADAR — OSINT & Live Web Search Engine
// ==========================================

export interface CountryOption {
  code: string;
  dialDigits: string;
  name: string;
  flag: string;
  localPrefix: string; // e.g. '0' for Malaysia, '' for US/SG
  example: string;
}

export const COUNTRY_OPTIONS: CountryOption[] = [
  { code: '+60', dialDigits: '60', name: 'Malaysia', flag: '🇲🇾', localPrefix: '0', example: '012-345 6789' },
  { code: '+65', dialDigits: '65', name: 'Singapore', flag: '🇸🇬', localPrefix: '', example: '8123 4567' },
  { code: '+62', dialDigits: '62', name: 'Indonesia', flag: '🇮🇩', localPrefix: '0', example: '0812-3456-7890' },
  { code: '+1', dialDigits: '1', name: 'US / Canada', flag: '🇺🇸', localPrefix: '', example: '(555) 123-4567' },
  { code: '+44', dialDigits: '44', name: 'United Kingdom', flag: '🇬🇧', localPrefix: '0', example: '07700 900123' },
  { code: '+61', dialDigits: '61', name: 'Australia', flag: '🇦🇺', localPrefix: '0', example: '0412 345 678' },
  { code: '+91', dialDigits: '91', name: 'India', flag: '🇮🇳', localPrefix: '0', example: '98765 43210' },
  { code: '+63', dialDigits: '63', name: 'Philippines', flag: '🇵🇭', localPrefix: '0', example: '0917 123 4567' },
  { code: '+66', dialDigits: '66', name: 'Thailand', flag: '🇹🇭', localPrefix: '0', example: '081 234 5678' },
  { code: '+81', dialDigits: '81', name: 'Japan', flag: '🇯🇵', localPrefix: '0', example: '090-1234-5678' },
];

export interface NormalizedPhone {
  canonicalKey: string;
  e164: string;
  localCompact: string;
  localDashed: string;
  country: CountryOption;
  carrier: string;
  lineType: string;
  variants: string[];
  isValidLength: boolean;
}

export interface LiveOsintHit {
  id: string;
  platform: 'Facebook' | 'Threads' | 'X' | 'Reddit' | 'TikTok' | 'Instagram' | 'Telegram' | 'Spam DB' | 'Web';
  title: string;
  snippet: string;
  url: string;
  author?: string;
  community?: string;
  score?: number;
  createdAt?: string;
  matchedKeywords: string[];
  isScamSignal: boolean;
}

export interface AiWebInvestigation {
  verdict: 'SCAM' | 'SPAM' | 'SUSPICIOUS' | 'SAFE' | 'UNKNOWN';
  riskScore: number; // 0-100
  callerIdentity: string;
  scamType: string;
  summary: string;
  findings: string[];
  sources: { title: string; url: string }[];
  searchQueriesUsed: string[];
}

export interface CommunityReport {
  id: string;
  phoneKey: string;
  displayPhone: string;
  verdict: 'scam' | 'spam' | 'safe';
  category: string;
  platform: string;
  description: string;
  upvotes: number;
  createdAt: number;
}

export interface PlatformSearchLink {
  id: string;
  name: string;
  category: 'social' | 'search' | 'database';
  badge: string;
  description: string;
  url: string;
  queryPreview: string;
}

export const SCAM_CATEGORIES = [
  'Bank / Macau Scam',
  'Parcel / Courier Scam',
  'Job / Task Scam',
  'Investment / Crypto Scam',
  'Impersonation (Police / LHDN / Gov)',
  'Marketplace / Online Shopping Scam',
  'Romance / Pig Butchering',
  'Debt Collector / Telemarketer / Spam',
  'Safe / Legitimate Business',
];

export const REPORT_PLATFORMS = [
  'Facebook',
  'WhatsApp',
  'Threads',
  'X (Twitter)',
  'Reddit',
  'TikTok',
  'Instagram',
  'Telegram',
  'SMS / Phone Call',
  'Truecaller / Other',
];

export const SCAM_KEYWORDS = [
  'scam', 'scammer', 'scammers', 'scamming', 'scammed',
  'fraud', 'fraudster', 'phishing', 'phish', 'conman', 'cheater',
  'penipu', 'tipu', 'ditipu', 'menipu',
  'macau', 'lhdn', 'pdrm', 'polis', 'mahkamah', 'kastam', 'bank negara',
  'poslaju', 'parcel', 'courier', 'customs', 'seized',
  'otp', 'tac', 'verify account', 'account suspended', 'blocked',
  'investment', 'pelaburan', 'crypto', 'usdt', 'forex',
  'job scam', 'task scam', 'mule', 'keldai akaun', 'blacklist',
  'jangan angkat', 'hati-hati', 'beware', 'warning', 'fake',
  'spam', 'robocall', 'telemarketer', 'debt collector', 'harass',
];

export function detectScamKeywords(text: string): string[] {
  if (!text) return [];
  const lower = text.toLowerCase();
  const found = new Set<string>();
  for (const kw of SCAM_KEYWORDS) {
    if (lower.includes(kw)) found.add(kw);
  }
  return Array.from(found);
}

function detectMalaysiaCarrier(localCompact: string): { carrier: string; lineType: string } {
  if (localCompact.startsWith('011')) return { carrier: 'Maxis / CelcomDigi / U Mobile / Yes (011)', lineType: 'Mobile (11-digit)' };
  if (localCompact.startsWith('012') || localCompact.startsWith('017')) return { carrier: 'Maxis / Hotlink', lineType: 'Mobile' };
  if (localCompact.startsWith('013') || localCompact.startsWith('019')) return { carrier: 'CelcomDigi (Celcom)', lineType: 'Mobile' };
  if (localCompact.startsWith('014') || localCompact.startsWith('016')) return { carrier: 'CelcomDigi (Digi)', lineType: 'Mobile' };
  if (localCompact.startsWith('018')) return { carrier: 'U Mobile', lineType: 'Mobile' };
  if (localCompact.startsWith('010')) return { carrier: 'CelcomDigi / TuneTalk / XOX', lineType: 'Mobile' };
  if (localCompact.startsWith('015')) return { carrier: 'VoIP / Virtual Mobile (015)', lineType: 'VoIP / Mobile' };
  if (localCompact.startsWith('03')) return { carrier: 'KL / Selangor Fixed Line', lineType: 'Landline' };
  if (/^0[4-9]/.test(localCompact)) return { carrier: 'Regional Fixed Line', lineType: 'Landline' };
  if (localCompact.startsWith('1800') || localCompact.startsWith('1300')) return { carrier: 'Malaysia Toll-Free / Hotline', lineType: 'Hotline' };
  return { carrier: 'Malaysia Telecom', lineType: 'Mobile / Unknown' };
}

export function normalizePhoneNumber(rawInput: string, selectedCountryCode = '+60'): NormalizedPhone | null {
  const cleaned = rawInput.trim();
  const digitsOnly = cleaned.replace(/\D/g, '');
  if (digitsOnly.length < 7) return null;

  let country = COUNTRY_OPTIONS.find((c) => c.code === selectedCountryCode) || COUNTRY_OPTIONS[0];
  let nationalDigits = digitsOnly;

  if (cleaned.startsWith('+')) {
    const sorted = [...COUNTRY_OPTIONS].sort((a, b) => b.dialDigits.length - a.dialDigits.length);
    const matched = sorted.find((c) => digitsOnly.startsWith(c.dialDigits));
    if (matched) {
      country = matched;
      nationalDigits = digitsOnly.slice(matched.dialDigits.length);
    }
  } else if (digitsOnly.startsWith(country.dialDigits) && digitsOnly.length >= country.dialDigits.length + 8) {
    nationalDigits = digitsOnly.slice(country.dialDigits.length);
  } else if (country.localPrefix && digitsOnly.startsWith(country.localPrefix)) {
    nationalDigits = digitsOnly.slice(country.localPrefix.length);
  }

  if (country.localPrefix && nationalDigits.startsWith(country.localPrefix)) {
    nationalDigits = nationalDigits.slice(country.localPrefix.length);
  }

  const canonicalKey = `${country.dialDigits}${nationalDigits}`;
  const e164 = `+${canonicalKey}`;
  const localCompact = `${country.localPrefix}${nationalDigits}`;

  let localDashed = localCompact;
  let localSpaced = localCompact;
  let e164Spaced = e164;

  if (country.code === '+60' && localCompact.startsWith('01')) {
    const p1 = localCompact.slice(0, 3);
    const rest = localCompact.slice(3);
    localDashed = `${p1}-${rest}`;
    localSpaced = rest.length === 7
      ? `${p1}-${rest.slice(0, 3)} ${rest.slice(3)}`
      : `${p1}-${rest.slice(0, 4)} ${rest.slice(4)}`;
    e164Spaced = `+60 ${nationalDigits.slice(0, 2)}-${nationalDigits.slice(2)}`;
  } else if (country.code === '+60' && /^0[3-9]/.test(localCompact)) {
    const area = localCompact.slice(0, 2);
    const rest = localCompact.slice(2);
    localDashed = `${area}-${rest}`;
    localSpaced = `${area}-${rest.slice(0, 4)} ${rest.slice(4)}`;
    e164Spaced = `+60 ${nationalDigits.slice(0, 1)}-${nationalDigits.slice(1)}`;
  } else if (country.code === '+1' && nationalDigits.length === 10) {
    localDashed = `${nationalDigits.slice(0, 3)}-${nationalDigits.slice(3, 6)}-${nationalDigits.slice(6)}`;
    localSpaced = `(${nationalDigits.slice(0, 3)}) ${nationalDigits.slice(3, 6)}-${nationalDigits.slice(6)}`;
    e164Spaced = `+1 ${localDashed}`;
  } else if (localCompact.length >= 8) {
    const split = Math.floor(localCompact.length / 2);
    localDashed = `${localCompact.slice(0, split)}-${localCompact.slice(split)}`;
    localSpaced = `${localCompact.slice(0, split)} ${localCompact.slice(split)}`;
    e164Spaced = `+${country.dialDigits} ${nationalDigits}`;
  }

  const variantSet = new Set<string>([
    localCompact,
    localDashed,
    localSpaced,
    e164,
    canonicalKey,
    e164Spaced,
  ].filter((v) => v && v.length >= 7));

  let carrier = `${country.name} Carrier`;
  let lineType = 'Mobile / Standard';
  if (country.code === '+60') {
    const myInfo = detectMalaysiaCarrier(localCompact);
    carrier = myInfo.carrier;
    lineType = myInfo.lineType;
  }

  return {
    canonicalKey,
    e164,
    localCompact,
    localDashed,
    country,
    carrier,
    lineType,
    variants: Array.from(variantSet),
    isValidLength: nationalDigits.length >= 7 && nationalDigits.length <= 12,
  };
}

const COUNTRY_TO_GL: Record<string, string> = {
  '+60': 'my',
  '+65': 'sg',
  '+62': 'id',
  '+1': 'us',
  '+44': 'gb',
  '+61': 'au',
  '+91': 'in',
  '+63': 'ph',
  '+66': 'th',
  '+81': 'jp',
};

function classifyUrlPlatform(url: string): LiveOsintHit['platform'] {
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
    u.includes('unknownphone.') ||
    u.includes('spamcalls.')
  ) {
    return 'Spam DB';
  }
  return 'Web';
}

function isGarbageResult(title: string, snippet: string, url: string): boolean {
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

// Verify the search result actually mentions this phone number (stripped of formatting)
function resultMentionsPhone(
  title: string,
  snippet: string,
  url: string,
  phone: NormalizedPhone
): boolean {
  const combinedDigits = `${title} ${snippet} ${url}`.replace(/\D/g, '');
  const localDigits = phone.localCompact.replace(/\D/g, '');
  const nationalDigits = phone.canonicalKey.slice(phone.country.dialDigits.length);
  if (localDigits.length >= 7 && combinedDigits.includes(localDigits)) return true;
  if (nationalDigits.length >= 7 && combinedDigits.includes(nationalDigits)) return true;
  return false;
}

// ==========================================
// LIVE AUTO-SEARCH ENGINE (Cloudflare Worker OR Direct Serper.dev)
// Pulls actual titles & snippets from Facebook, Threads, X,
// Reddit, TikTok, Instagram, Telegram, Spam DBs & Google Web
// directly inside ScamRadar without opening external sites.
// ==========================================
export async function searchWebAutoFetch(
  phone: NormalizedPhone,
  options: { workerUrl?: string; serperKey?: string }
): Promise<{ hits: LiveOsintHit[]; error?: string }> {
  const coreVariants = Array.from(
    new Set([phone.localCompact, phone.localDashed, phone.e164, phone.variants[2]])
  )
    .filter(Boolean)
    .slice(0, 4);
  const gl = COUNTRY_TO_GL[phone.country.code] || 'my';

  // 1. Prefer Cloudflare Worker backend if configured
  const workerUrl = (options.workerUrl || '').trim().replace(/\/+$/, '');
  if (workerUrl) {
    try {
      const endpoint = workerUrl.endsWith('/api/scan') ? workerUrl : `${workerUrl}/api/scan`;
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ variants: coreVariants, gl }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        return { hits: [], error: errData.error || `Worker returned HTTP ${res.status}` };
      }
      const data = await res.json();
      const raw: LiveOsintHit[] = Array.isArray(data.results) ? data.results : [];
      const filtered = raw.filter(
        (h) =>
          !isGarbageResult(h.title, h.snippet, h.url) &&
          resultMentionsPhone(h.title, h.snippet, h.url, phone)
      );
      return { hits: filtered };
    } catch (err: any) {
      return { hits: [], error: `Worker unreachable: ${err?.message || 'Network error'}` };
    }
  }

  // 2. Otherwise call Serper.dev Google Search API directly from browser
  const serperKey = (options.serperKey || '').trim();
  if (!serperKey) return { hits: [] };

  const orBlock = `(${coreVariants.map((v) => `"${v}"`).join(' OR ')})`;
  const queries = [
    orBlock,
    `${orBlock} (scam OR scammer OR penipu OR tipu OR fraud OR spam)`,
    `(site:facebook.com OR site:threads.net OR site:threads.com OR site:x.com OR site:reddit.com OR site:tiktok.com OR site:instagram.com OR site:t.me) ${orBlock}`,
    `(site:truecaller.com OR site:whocallsme.com OR site:tellows.com OR site:shouldianswer.com OR site:junkcall.org OR site:sync.me OR site:whoscall.com) ${orBlock}`,
  ];

  try {
    const settled = await Promise.allSettled(
      queries.map(async (q) => {
        const res = await fetch('https://google.serper.dev/search', {
          method: 'POST',
          headers: {
            'X-API-KEY': serperKey,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ q, gl, num: 10 }),
        });
        if (!res.ok) {
          const txt = await res.text().catch(() => '');
          throw new Error(`Serper HTTP ${res.status}: ${txt.slice(0, 120)}`);
        }
        const data = await res.json();
        return data.organic || [];
      })
    );

    const seenUrls = new Set<string>();
    const hits: LiveOsintHit[] = [];
    let firstError: string | undefined;

    for (const item of settled) {
      if (item.status === 'rejected') {
        if (!firstError) firstError = item.reason?.message || 'Serper search failed';
        continue;
      }
      for (const r of item.value) {
        if (!r.link || seenUrls.has(r.link)) continue;
        // Strictly drop generic login pages & unrelated results that don't mention the number
        if (isGarbageResult(r.title || '', r.snippet || '', r.link)) continue;
        if (!resultMentionsPhone(r.title || '', r.snippet || '', r.link, phone)) continue;

        seenUrls.add(r.link);
        const platform = classifyUrlPlatform(r.link);
        const matchedKeywords = detectScamKeywords(`${r.title || ''} ${r.snippet || ''}`);
        const isScamSignal = matchedKeywords.length > 0 || platform === 'Spam DB';
        hits.push({
          id: `serper-${hits.length}`,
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

    hits.sort((a, b) => {
      if (a.isScamSignal !== b.isScamSignal) return a.isScamSignal ? -1 : 1;
      return b.matchedKeywords.length - a.matchedKeywords.length;
    });

    return { hits, error: hits.length === 0 ? firstError : undefined };
  } catch (err: any) {
    return { hits: [], error: err?.message || 'Direct Serper search failed' };
  }
}

// ==========================================
// LIVE INTERNET AI ANALYZER (Gemini 3.5 Flash)
// When Serper/Worker hits are provided, Gemini analyzes the exact
// live web/social/spam-DB results directly (fast, zero grounding errors).
// Otherwise falls back to Gemini Google Search Grounding.
// ==========================================
export async function searchInternetWithGemini(
  phone: NormalizedPhone,
  apiKey: string,
  fetchedHits: LiveOsintHit[] = []
): Promise<{ result: AiWebInvestigation | null; error?: string }> {
  const cleanKey = apiKey.trim();
  if (!cleanKey) return { result: null };

  const variantsText = phone.variants.join(' | ');
  const hasFetchedHits = fetchedHits.length > 0;

  const hitsContext = hasFetchedHits
    ? `\nHere are the ${fetchedHits.length} LIVE Google/Social/Spam-DB search results just fetched for this number:\n` +
      fetchedHits
        .slice(0, 12)
        .map(
          (h, i) =>
            `${i + 1}. [${h.platform}] ${h.title}\n   URL: ${h.url}\n   Snippet: ${h.snippet}`
        )
        .join('\n')
    : '';

  const prompt = `You are a phone-number scam & OSINT investigator.
Analyze this phone number from ${phone.country.name} (formats: ${variantsText}).
${hitsContext}
${
  hasFetchedHits
    ? 'Carefully read ALL the search results above (including Facebook, Threads, X, Reddit, TikTok, Truecaller, WhoCallsMe, Tellows, Whoscall, JunkCall, and web pages) to determine if this number is a scammer, spam/telemarketer/debt collector, or a legitimate business.'
    : 'Search Google thoroughly across spam directories (Truecaller, WhoCallsMe, Tellows, Whoscall, JunkCall) and social media (Facebook, Threads, X, Reddit, TikTok, Lowyat) for this number.'
}

Respond ONLY with a valid JSON object (no markdown fences) in this exact format:
{
  "verdict": "SCAM" | "SPAM" | "SUSPICIOUS" | "SAFE" | "UNKNOWN",
  "riskScore": <integer 0 to 100>,
  "callerIdentity": "<detected caller name, company, or 'Unknown'>",
  "scamType": "<e.g. 'Bank / Macau Scam', 'Debt Collector / Telemarketer', 'Legitimate Business', or 'None detected'>",
  "summary": "<2-3 sentence plain-English summary of what was found across the internet and spam databases>",
  "findings": ["<bullet 1 with platform/source context>", "<bullet 2>", "<bullet 3>"]
}

Rules:
- If spam/scam databases or social posts report this number as scam, fraud, penipu, Macau scam, or impersonation, set verdict to "SCAM" (score 75-98).
- If reported as telemarketer, debt collector, insurance/loan promoter, or nuisance spam, set verdict to "SPAM" (score 45-70).
- If it belongs to a verified legitimate company/bank/hospital with no scam reports, set verdict to "SAFE" (score 0-15).
- If results are unrelated or nothing relevant is found, set verdict to "UNKNOWN" and riskScore to 0. Never invent fake reports.`;

  const modelsToTry = [
    'gemini-3.5-flash',
    'gemini-3.5-flash-lite',
    'gemini-3.0-flash',
    'gemini-3-flash-preview',
  ];
  let lastError = 'Gemini Search request failed';

  const callModel = async (modelName: string, useSearchTool: boolean) => {
    const cleanModel = modelName.replace(/^models\//, '');
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${cleanModel}:generateContent?key=${encodeURIComponent(cleanKey)}`;
    const body: any = {
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.1,
      },
    };
    if (useSearchTool) {
      body.tools = [{ google_search: {} }];
    }
    return fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  };

  const discoverModels = async (): Promise<string[]> => {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(cleanKey)}`
      );
      if (!res.ok) return [];
      const data = await res.json();
      const models: any[] = data?.models || [];
      return models
        .filter(
          (m) =>
            Array.isArray(m.supportedGenerationMethods) &&
            m.supportedGenerationMethods.includes('generateContent') &&
            typeof m.name === 'string' &&
            /gemini/i.test(m.name) &&
            /flash/i.test(m.name) &&
            !/tts|image|audio|embedding|1\.5|2\.0/i.test(m.name)
        )
        .map((m) => String(m.name).replace(/^models\//, ''))
        .sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
    } catch {
      return [];
    }
  };

  const tried = new Set<string>();
  const queue = [...modelsToTry];
  let discovered = false;

  while (queue.length > 0) {
    const model = queue.shift()!;
    if (tried.has(model)) continue;
    tried.add(model);

    try {
      // Only attach Google Search grounding tool if we don't already have Serper hits
      let res = await callModel(model, !hasFetchedHits);

      // If search tool caused a 400 error on this model, retry without tool
      if (!res.ok && !hasFetchedHits && res.status === 400) {
        const checkErr = await res.clone().json().catch(() => ({}));
        const msg = checkErr?.error?.message || '';
        if (/tool|search|grounding/i.test(msg)) {
          res = await callModel(model, false);
        }
      }

      if (!res.ok) {
        const errBody = await res.json().catch(() => ({}));
        lastError = errBody?.error?.message || `HTTP ${res.status} from ${model}`;
        if (res.status === 401 || res.status === 403 || /api key/i.test(lastError)) {
          return { result: null, error: lastError };
        }
        if (!discovered && (res.status === 404 || /no longer available|not found/i.test(lastError))) {
          discovered = true;
          const liveModels = await discoverModels();
          for (const lm of liveModels) {
            if (!tried.has(lm)) queue.push(lm);
          }
        }
        continue;
      }

      const data = await res.json();
      const candidate = data?.candidates?.[0];
      const rawText: string =
        candidate?.content?.parts?.map((p: any) => p.text || '').join('\n') || '';

      // Combine grounding sources (if any) with Serper sources
      const groundingMeta = candidate?.groundingMetadata;
      const chunks = groundingMeta?.groundingChunks || [];
      const seenUrls = new Set<string>();
      const sources: { title: string; url: string }[] = [];
      for (const ch of chunks) {
        const uri = ch?.web?.uri;
        const title = ch?.web?.title || uri;
        if (uri && !seenUrls.has(uri)) {
          seenUrls.add(uri);
          sources.push({ title, url: uri });
        }
      }
      if (sources.length === 0 && hasFetchedHits) {
        for (const h of fetchedHits.slice(0, 8)) {
          if (h.url && !seenUrls.has(h.url)) {
            seenUrls.add(h.url);
            sources.push({ title: `[${h.platform}] ${h.title}`, url: h.url });
          }
        }
      }
      const searchQueriesUsed: string[] = groundingMeta?.webSearchQueries || [];

      let parsed: any = null;
      const jsonMatch = rawText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        try {
          parsed = JSON.parse(jsonMatch[0]);
        } catch {
          parsed = null;
        }
      }

      if (parsed) {
        const validVerdicts = ['SCAM', 'SPAM', 'SUSPICIOUS', 'SAFE', 'UNKNOWN'];
        const verdict = validVerdicts.includes(String(parsed.verdict).toUpperCase())
          ? (String(parsed.verdict).toUpperCase() as AiWebInvestigation['verdict'])
          : 'UNKNOWN';

        return {
          result: {
            verdict,
            riskScore: Math.max(0, Math.min(100, Number(parsed.riskScore) || 0)),
            callerIdentity: parsed.callerIdentity || 'Unknown',
            scamType: parsed.scamType || 'None detected',
            summary: parsed.summary || rawText.slice(0, 350),
            findings: Array.isArray(parsed.findings) ? parsed.findings.slice(0, 6) : [],
            sources,
            searchQueriesUsed,
          },
        };
      }

      const kws = detectScamKeywords(rawText);
      return {
        result: {
          verdict: kws.length >= 2 ? 'SUSPICIOUS' : 'UNKNOWN',
          riskScore: kws.length >= 2 ? 55 : 10,
          callerIdentity: 'Unknown',
          scamType: kws.length > 0 ? kws.slice(0, 3).join(', ') : 'None detected',
          summary: rawText.slice(0, 400) || 'Analysis completed.',
          findings: [],
          sources,
          searchQueriesUsed,
        },
      };
    } catch (err: any) {
      lastError = err?.message || 'Network error calling Gemini';
    }
  }

  return { result: null, error: lastError };
}

// Live Browser OSINT: Reddit Public Search API
export async function searchRedditForNumber(phone: NormalizedPhone): Promise<{ hits: LiveOsintHit[]; error?: string }> {
  const topVariants = phone.variants.slice(0, 3);
  const query = topVariants.map((v) => `"${v}"`).join(' OR ');

  try {
    const url = `https://www.reddit.com/search.json?q=${encodeURIComponent(query)}&sort=relevance&limit=15&raw_json=1`;
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      return { hits: [], error: `Reddit returned HTTP ${res.status}` };
    }
    const data = await res.json();
    const children = data?.data?.children || [];

    const hits: LiveOsintHit[] = children.map((item: any) => {
      const d = item.data || {};
      const fullText = `${d.title || ''} ${d.selftext || ''}`;
      const matchedKeywords = detectScamKeywords(fullText);
      const snippet = (d.selftext || '').trim().slice(0, 240) || 'Click to view full Reddit thread and comments.';
      return {
        id: `reddit-${d.id}`,
        platform: 'Reddit',
        title: d.title || 'Untitled Reddit Post',
        snippet,
        url: `https://www.reddit.com${d.permalink || ''}`,
        author: d.author ? `u/${d.author}` : 'reddit user',
        community: d.subreddit_name_prefixed || `r/${d.subreddit || 'unknown'}`,
        score: d.score ?? 0,
        createdAt: d.created_utc ? new Date(d.created_utc * 1000).toLocaleDateString() : '',
        matchedKeywords,
        isScamSignal: matchedKeywords.length > 0 || (d.subreddit || '').toLowerCase().includes('scam'),
      };
    });

    return { hits };
  } catch (err: any) {
    return { hits: [], error: err?.message || 'Reddit live search unavailable in browser' };
  }
}

// Build precision OSINT Google Dorks & Direct Social Links
export function buildPlatformSearchLinks(phone: NormalizedPhone): {
  booleanQuery: string;
  links: PlatformSearchLink[];
} {
  const coreVariants = Array.from(new Set([phone.localCompact, phone.localDashed, phone.e164])).slice(0, 3);
  const orBlock = `(${coreVariants.map((v) => `"${v}"`).join(' OR ')})`;
  const scamTerms = `(scam OR scammer OR penipu OR tipu OR fraud OR spam)`;
  const booleanQuery = `${orBlock} ${scamTerms}`;

  const googleUrl = (q: string) => `https://www.google.com/search?q=${encodeURIComponent(q)}`;
  const googleImagesUrl = (q: string) => `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(q)}`;

  const links: PlatformSearchLink[] = [
    {
      id: 'facebook-dork',
      name: 'Facebook Posts & Groups',
      category: 'social',
      badge: 'FB',
      description: 'Search indexed public Facebook posts, scam alert groups & comments',
      url: googleUrl(`site:facebook.com ${orBlock}`),
      queryPreview: `site:facebook.com ${orBlock}`,
    },
    {
      id: 'facebook-direct',
      name: 'Facebook Direct Search',
      category: 'social',
      badge: 'FB Live',
      description: 'Open Facebook native search (sees posts inside groups you joined)',
      url: `https://www.facebook.com/search/posts/?q=${encodeURIComponent(phone.localCompact)}`,
      queryPreview: `facebook.com/search/posts/?q=${phone.localCompact}`,
    },
    {
      id: 'threads-dork',
      name: 'Threads',
      category: 'social',
      badge: 'Threads',
      description: 'Find public Threads posts warning about this number',
      url: googleUrl(`(site:threads.net OR site:threads.com) ${orBlock}`),
      queryPreview: `(site:threads.net OR site:threads.com) ${orBlock}`,
    },
    {
      id: 'x-direct',
      name: 'X (Twitter) Live',
      category: 'social',
      badge: 'X',
      description: 'Search live tweets & replies mentioning this number',
      url: `https://x.com/search?q=${encodeURIComponent(`${phone.localCompact} OR ${phone.localDashed}`)}&f=live`,
      queryPreview: `${phone.localCompact} OR ${phone.localDashed}`,
    },
    {
      id: 'reddit-dork',
      name: 'Reddit (Google Index)',
      category: 'social',
      badge: 'Reddit',
      description: 'Deep search Reddit comments & threads including r/malaysia & r/Scams',
      url: googleUrl(`site:reddit.com ${orBlock}`),
      queryPreview: `site:reddit.com ${orBlock}`,
    },
    {
      id: 'tiktok-dork',
      name: 'TikTok Captions',
      category: 'social',
      badge: 'TikTok',
      description: 'Find TikTok scam warning videos mentioning the number',
      url: googleUrl(`site:tiktok.com ${orBlock}`),
      queryPreview: `site:tiktok.com ${orBlock}`,
    },
    {
      id: 'instagram-dork',
      name: 'Instagram',
      category: 'social',
      badge: 'IG',
      description: 'Check Instagram scam expose pages & business profiles',
      url: googleUrl(`site:instagram.com ${orBlock}`),
      queryPreview: `site:instagram.com ${orBlock}`,
    },
    {
      id: 'telegram-dork',
      name: 'Telegram Public Channels',
      category: 'social',
      badge: 'TG',
      description: 'Search public Telegram scam-alert channels (t.me)',
      url: googleUrl(`site:t.me ${orBlock}`),
      queryPreview: `site:t.me ${orBlock}`,
    },
    {
      id: 'google-scam',
      name: 'Google Scam Sweep',
      category: 'search',
      badge: 'Web',
      description: 'Entire indexed web filtered with EN + BM scam keywords',
      url: googleUrl(booleanQuery),
      queryPreview: booleanQuery,
    },
    {
      id: 'google-images',
      name: 'Indexed Screenshots Search',
      category: 'search',
      badge: 'Images',
      description: 'Search indexed screenshots & social image posts on Google Images',
      url: googleImagesUrl(`${orBlock} (scam OR penipu OR whatsapp OR facebook)`),
      queryPreview: `${orBlock} (scam OR penipu OR whatsapp)`,
    },
    {
      id: 'semak-mule',
      name: 'PDRM Semak Mule (MY)',
      category: 'database',
      badge: 'Official MY',
      description: 'Official Royal Malaysia Police (CCID) mule & scammer checker',
      url: 'https://semakmule.rmp.gov.my/',
      queryPreview: 'semakmule.rmp.gov.my',
    },
    {
      id: 'truecaller',
      name: 'Truecaller Web Lookup',
      category: 'database',
      badge: 'Caller ID',
      description: 'Check caller name & spam reports on Truecaller',
      url: `https://www.truecaller.com/search/${phone.country.code === '+60' ? 'my' : 'us'}/${encodeURIComponent(phone.localCompact)}`,
      queryPreview: `truecaller.com/search/${phone.localCompact}`,
    },
    {
      id: 'whocallsme',
      name: 'WhoCallsMe / Tellows / Whoscall',
      category: 'database',
      badge: 'Spam DB',
      description: 'Check global reverse phone scam directories',
      url: googleUrl(`(site:tellows.com OR site:whocallsme.com OR site:shouldianswer.com OR site:sync.me OR site:junkcall.org) ${orBlock}`),
      queryPreview: `tellows / whocallsme / junkcall / sync.me`,
    },
  ];

  return { booleanQuery, links };
}

export interface RiskAssessment {
  score: number;
  level: 'CRITICAL' | 'HIGH' | 'CAUTION' | 'LOW' | 'UNVERIFIED';
  label: string;
  reasons: string[];
}

export function calculateRiskScore(
  communityReports: CommunityReport[],
  liveHits: LiveOsintHit[],
  aiResult: AiWebInvestigation | null,
  hasAiKey = false,
  aiError: string | null = null
): RiskAssessment {
  const scamReports = communityReports.filter((r) => r.verdict === 'scam');
  const spamReports = communityReports.filter((r) => r.verdict === 'spam');
  const safeReports = communityReports.filter((r) => r.verdict === 'safe');
  const scamHits = liveHits.filter((h) => h.isScamSignal);

  const reasons: string[] = [];
  let score = 0;

  if (aiResult) {
    if (aiResult.verdict === 'SCAM' || aiResult.verdict === 'SPAM' || aiResult.verdict === 'SUSPICIOUS') {
      score = Math.max(score, aiResult.riskScore);
      reasons.push(
        `Live Google Web AI (${aiResult.verdict}): ${aiResult.scamType !== 'None detected' ? aiResult.scamType : aiResult.callerIdentity}`
      );
    } else if (aiResult.verdict === 'SAFE') {
      reasons.push(`Live Google Web AI: Identified as ${aiResult.callerIdentity} (Safe)`);
    }
  }

  if (scamReports.length > 0) {
    score = Math.max(score, Math.min(95, score + scamReports.length * 30));
    reasons.push(`${scamReports.length} community scam report${scamReports.length > 1 ? 's' : ''} in ScamRadar DB`);
  }

  if (spamReports.length > 0) {
    score = Math.max(score, Math.min(70, score + spamReports.length * 15));
    reasons.push(`${spamReports.length} spam / telemarketer report${spamReports.length > 1 ? 's' : ''}`);
  }

  if (scamHits.length > 0) {
    const spamDbCount = scamHits.filter((h) => h.platform === 'Spam DB').length;
    const socialScamCount = scamHits.length - spamDbCount;
    score = Math.max(score, Math.min(92, score + scamHits.length * 24));
    if (spamDbCount > 0) {
      reasons.push(`Listed on ${spamDbCount} phone spam/caller-ID director${spamDbCount > 1 ? 'ies' : 'y'} (Truecaller / Tellows / WhoCallsMe / Whoscall)`);
    }
    if (socialScamCount > 0) {
      reasons.push(`${socialScamCount} public social/web post${socialScamCount > 1 ? 's' : ''} flagged with scam keywords`);
    }
  } else if (liveHits.length > 0) {
    score = Math.max(score, 10);
    reasons.push(`${liveHits.length} public web/social mention${liveHits.length > 1 ? 's' : ''} found (no direct scam keywords)`);
  }

  if (safeReports.length > 0) {
    score = Math.max(0, score - safeReports.length * 15);
    reasons.push(`${safeReports.length} user${safeReports.length > 1 ? 's' : ''} marked this number as Safe / Legit`);
  }

  score = Math.max(0, Math.min(100, score));

  const hasAnyEvidence =
    communityReports.length > 0 ||
    liveHits.length > 0 ||
    (aiResult !== null && aiResult.verdict !== 'UNKNOWN');

  if (!hasAnyEvidence) {
    return {
      score: 0,
      level: 'UNVERIFIED',
      label: aiError
        ? 'Live AI Search Error — See Below'
        : aiResult
        ? 'No Scam Reports Found on Web'
        : hasAiKey
        ? 'Scanning / No Public Hits Yet'
        : 'Enable Live Web AI or Check Social Matrix',
      reasons: aiError
        ? [
            'Live Google AI Search encountered an error (see Live Google AI Report tab).',
            'You can still use the Social & Web Matrix below to check Facebook, Threads, X & Truecaller directly.',
          ]
        : aiResult
        ? [
            'Live Google Search did not find scam reports for this number.',
            'Private Facebook groups & WhatsApp chats are not indexed by Google — check Facebook Direct Search below.',
          ]
        : hasAiKey
        ? ['No community reports or Reddit hits found yet.']
        : [
            'No community reports or Reddit hits found yet.',
            'Connect a free Gemini API key above to enable live Google Search across spam DBs (WhoCallsMe, Tellows, Truecaller web, Facebook, Threads, X) automatically.',
          ],
    };
  }

  const hasSafeEvidence =
    safeReports.length > 0 || (aiResult !== null && aiResult.verdict === 'SAFE');

  if (score >= 70) return { score, level: 'CRITICAL', label: 'Likely Scam — Do Not Trust', reasons };
  if (score >= 40) return { score, level: 'HIGH', label: 'High Scam / Spam Risk', reasons };
  if (score >= 15) return { score, level: 'CAUTION', label: 'Suspicious / Mixed Signals', reasons };
  if (hasSafeEvidence) return { score, level: 'LOW', label: 'Low Risk / Likely Safe', reasons };
  return {
    score,
    level: 'UNVERIFIED',
    label: 'Unverified — No Scam Proof on Public Web',
    reasons: [
      ...reasons,
      'This does NOT guarantee the number is safe — it may still be flagged inside private apps like Truecaller or private Facebook/WhatsApp groups.',
    ],
  };
}

// ==========================================
// MALAYSIA RENTAL & HOMESTAY SCAM SHIELD
// ==========================================

export interface RentalRedFlag {
  id: string;
  label: string;
  detail: string;
  weight: number;
}

export const RENTAL_RED_FLAGS: RentalRedFlag[] = [
  {
    id: 'personal_bank',
    label: 'Deposit asked to a personal bank account',
    detail: 'Not a registered agency Sdn Bhd client account or verified owner matching IC + utility bill.',
    weight: 30,
  },
  {
    id: 'lockbox_homestay',
    label: 'Key lockbox, digital passcode, Wi-Fi card or hotel toiletries inside',
    detail: 'Classic sign the unit is an Airbnb / Agoda homestay booked for 1–2 nights by a scammer.',
    weight: 28,
  },
  {
    id: 'no_ownership_proof',
    label: 'Refuses to show TNB/water bill, Strata Title, or confirm with management office',
    detail: 'Real owners can prove ownership with utility bills, S&P, or condo management verification.',
    weight: 25,
  },
  {
    id: 'rush_deposit',
    label: 'Pressuring you to pay booking fee / deposit immediately',
    detail: 'Claims "3 other tenants want it today, transfer now to lock the unit."',
    weight: 18,
  },
  {
    id: 'too_cheap',
    label: 'Price is way below market rate for a fully furnished unit',
    detail: 'Scammers price units 30–50% below normal rental to attract fast deposits.',
    weight: 15,
  },
  {
    id: 'unverified_ren',
    label: 'No LPPEH REN/REA tag or refuses to share agency details',
    detail: 'All legitimate Malaysian property agents are registered on search.lppeh.gov.my.',
    weight: 18,
  },
];

export const MALAYSIA_BANKS = [
  'Maybank',
  'CIMB Bank',
  'Public Bank',
  'RHB Bank',
  'Hong Leong Bank',
  'AmBank',
  'Bank Islam',
  'Bank Rakyat',
  'BSN',
  'UOB Malaysia',
  'OCBC Malaysia',
  'HSBC Malaysia',
  'GXBank / Touch n Go / Boost / DuitNow',
  'Other Bank',
];

export interface RentalCheckInput {
  propertyName: string;
  area: string;
  phone: string;
  bankAccount: string;
  agentName: string;
  renNumber: string;
  checkedFlags: string[];
}

export interface RentalScanHit {
  id: string;
  category: 'homestay' | 'scam_warning';
  platform: string;
  title: string;
  snippet: string;
  url: string;
  matchedKeywords: string[];
}

export interface RentalCommunityReport {
  id: string;
  propertyName: string;
  propertyKey: string;
  area: string;
  phoneKey: string;
  displayPhone: string;
  bankAccount: string;
  bankName: string;
  agentName: string;
  scamType: string;
  description: string;
  upvotes: number;
  createdAt: number;
}

export function normalizePropertyKey(name: string): string {
  return (name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function classifyHomestayPlatform(url: string): string {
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

export async function searchRentalScamAndHomestay(
  input: RentalCheckInput,
  options: { workerUrl?: string; serperKey?: string }
): Promise<{ homestayHits: RentalScanHit[]; scamHits: RentalScanHit[]; error?: string }> {
  // 1. Prefer Cloudflare Worker /api/rental if configured
  const workerUrl = (options.workerUrl || '').trim().replace(/\/+$/, '');
  if (workerUrl) {
    try {
      const base = workerUrl.replace(/\/api\/(scan|rental)$/, '');
      const res = await fetch(`${base}/api/rental`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          propertyName: input.propertyName,
          area: input.area,
          phone: input.phone,
          bankAccount: input.bankAccount,
          agentName: input.agentName,
        }),
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        return { homestayHits: [], scamHits: [], error: errData.error || `Worker HTTP ${res.status}` };
      }
      const data = await res.json();
      return {
        homestayHits: Array.isArray(data.homestayHits) ? data.homestayHits : [],
        scamHits: Array.isArray(data.scamHits) ? data.scamHits : [],
      };
    } catch (err: any) {
      return { homestayHits: [], scamHits: [], error: `Worker unreachable: ${err?.message || 'Network error'}` };
    }
  }

  // 2. Fallback to direct Serper key
  const serperKey = (options.serperKey || '').trim();
  if (!serperKey) return { homestayHits: [], scamHits: [] };

  const prop = input.propertyName.trim();
  const area = input.area.trim();
  const bankDigits = input.bankAccount.replace(/\D/g, '');
  const phoneDigits = input.phone.replace(/\D/g, '');
  const agent = input.agentName.trim();

  const homestayQueries: string[] = [];
  const scamQueries: string[] = [];

  if (prop) {
    homestayQueries.push(
      `(site:airbnb.com OR site:airbnb.com.my OR site:agoda.com OR site:booking.com OR site:traveloka.com) "${prop}" ${area}`.trim()
    );
    scamQueries.push(
      `"${prop}" ${area} (scam OR scammer OR penipu OR "fake agent" OR "rental scam" OR "homestay scam" OR deposit)`.trim()
    );
  }

  if (bankDigits.length >= 8) {
    scamQueries.push(`"${bankDigits}" (scam OR penipu OR tipu OR mule OR "keldai akaun" OR deposit)`);
  }

  if (phoneDigits.length >= 8) {
    scamQueries.push(`("${phoneDigits}" OR "${input.phone.trim()}") (scam OR penipu OR rental OR sewa OR deposit)`);
  }

  if (agent.length >= 3) {
    scamQueries.push(`"${agent}" (scam OR penipu OR "fake agent" OR rental OR sewa OR deposit)`);
  }

  const runSerper = async (q: string) => {
    const res = await fetch('https://google.serper.dev/search', {
      method: 'POST',
      headers: {
        'X-API-KEY': serperKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ q, gl: 'my', num: 8 }),
    });
    if (!res.ok) throw new Error(`Serper HTTP ${res.status}`);
    const data = await res.json();
    return data.organic || [];
  };

  try {
    const [homestaySettled, scamSettled] = await Promise.all([
      Promise.allSettled(homestayQueries.map(runSerper)),
      Promise.allSettled(scamQueries.map(runSerper)),
    ]);

    const seenHomestay = new Set<string>();
    const homestayHits: RentalScanHit[] = [];
    for (const item of homestaySettled) {
      if (item.status !== 'fulfilled') continue;
      for (const r of item.value) {
        if (!r.link || seenHomestay.has(r.link)) continue;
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

    const seenScam = new Set<string>();
    const scamHits: RentalScanHit[] = [];
    for (const item of scamSettled) {
      if (item.status !== 'fulfilled') continue;
      for (const r of item.value) {
        if (!r.link || seenScam.has(r.link)) continue;
        if (isGarbageResult(r.title || '', r.snippet || '', r.link)) continue;
        const kws = detectScamKeywords(`${r.title || ''} ${r.snippet || ''}`);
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

    return { homestayHits, scamHits };
  } catch (err: any) {
    return { homestayHits: [], scamHits: [], error: err?.message || 'Rental web sweep failed' };
  }
}

export function calculateRentalRiskScore(
  checkedFlags: string[],
  communityReports: RentalCommunityReport[],
  homestayHits: RentalScanHit[],
  scamHits: RentalScanHit[]
): RiskAssessment {
  let score = 0;
  const reasons: string[] = [];

  if (communityReports.length > 0) {
    score += Math.min(75, communityReports.length * 40);
    reasons.push(
      `🚨 ${communityReports.length} matching Rental Scam Report${communityReports.length > 1 ? 's' : ''} in ScamRadar Malaysia DB!`
    );
  }

  for (const flagId of checkedFlags) {
    const flag = RENTAL_RED_FLAGS.find((f) => f.id === flagId);
    if (flag) {
      score += flag.weight;
      reasons.push(`Red flag: ${flag.label}`);
    }
  }

  if (homestayHits.length > 0) {
    score += 18;
    reasons.push(
      `⚠️ ${homestayHits.length} active Airbnb / Agoda / Booking.com homestay listing${homestayHits.length > 1 ? 's' : ''} found for this property — high Homestay Trap risk if unit has lockbox or personal-account deposit!`
    );
  }

  if (scamHits.length > 0) {
    score += Math.min(35, scamHits.length * 14);
    reasons.push(`${scamHits.length} public rental scam discussion${scamHits.length > 1 ? 's' : ''} found online`);
  }

  score = Math.max(0, Math.min(100, score));

  if (score === 0) {
    return {
      score: 0,
      level: 'UNVERIFIED',
      label: 'Always Verify Before Paying Deposit',
      reasons: [
        'No matching reports found yet — STILL verify ownership with the condo management office, check the agent on LPPEH, and check the bank account on PDRM Semak Mule before transferring.',
      ],
    };
  }

  if (score >= 65) return { score, level: 'CRITICAL', label: 'DO NOT TRANSFER DEPOSIT — High Homestay/Rental Scam Risk', reasons };
  if (score >= 35) return { score, level: 'HIGH', label: 'High Risk — Verify With Management Office First', reasons };
  return { score, level: 'CAUTION', label: 'Proceed With Caution — Verify Ownership & REN', reasons };
}
