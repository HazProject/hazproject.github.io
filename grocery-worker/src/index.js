/**
 * UK Basket Live Search Cloudflare Worker
 * ---------------------------------------
 * Proxies live, unlimited product search for UK supermarkets that expose
 * public JSON endpoints (Sainsbury's & Aldi UK) with CORS + 5-min edge caching.
 *
 * Endpoints:
 *   GET /api/health
 *   GET /api/search?q=chicken&store=all|sainsburys|aldi&page=1&limit=24
 */

const VALID_ALDI_LIMITS = [12, 16, 24, 30, 32, 48, 60];

function pickAldiLimit(n) {
  for (const v of VALID_ALDI_LIMITS) {
    if (v >= n) return v;
  }
  return 24;
}

function corsHeaders(env) {
  return {
    'Access-Control-Allow-Origin': env?.ALLOWED_ORIGIN || '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Content-Type': 'application/json; charset=utf-8',
  };
}

function normalizeSainsburys(p) {
  const retail = Number(p?.retail_price?.price);
  if (!Number.isFinite(retail) || retail <= 0) return null;

  const nectar = Number(p?.nectar_price?.retail_price);
  const firstPromo = Array.isArray(p?.promotions) ? p.promotions[0] : null;
  const origPrice = Number(firstPromo?.original_price);

  let regular = retail;
  let loyalty = undefined;
  let loyaltyTag = undefined;
  let promo = undefined;

  if (Number.isFinite(nectar) && nectar > 0 && nectar < retail) {
    loyalty = Number(nectar.toFixed(2));
    loyaltyTag = 'Nectar';
    promo = firstPromo?.strap_line || 'Nectar Price';
  } else if (Number.isFinite(origPrice) && origPrice > retail) {
    regular = Number(origPrice.toFixed(2));
    loyalty = Number(retail.toFixed(2));
    loyaltyTag = 'Promo';
    promo = firstPromo?.strap_line || `Was £${origPrice.toFixed(2)}`;
  } else if (firstPromo?.strap_line) {
    promo = firstPromo.strap_line;
  }

  let imageUrl = p?.image || null;
  if (imageUrl && imageUrl.startsWith('https://')) {
    imageUrl = imageUrl.replace(/\/image\.jpg(\?.*)?$/i, '/1/640x640.jpg');
  }

  let productUrl = p?.full_url || '';
  if (productUrl.startsWith('://')) productUrl = `https${productUrl}`;
  if (!productUrl.startsWith('http')) {
    productUrl = `https://www.sainsburys.co.uk/gol-ui/SearchResults/${encodeURIComponent(p?.name || '')}`;
  }

  const unitMeasure = p?.unit_price?.price
    ? `£${Number(p.unit_price.price).toFixed(2)}/${p.unit_price.measure || 'unit'}`
    : '';

  return {
    id: `live-sainsburys-${p.product_uid || p.sainId}`,
    storeId: 'sainsburys',
    storeName: "Sainsbury's",
    name: p.name || 'Sainsbury\'s Product',
    brand: p.attributes?.brand?.[0] || "Sainsbury's",
    unit: unitMeasure || p?.retail_price?.measure || '1 item',
    regular: Number(regular.toFixed(2)),
    ...(loyalty !== undefined ? { loyalty, loyaltyTag } : {}),
    ...(promo ? { promo } : {}),
    imageUrl,
    productUrl,
    live: true,
  };
}

function normalizeAldi(p) {
  const pence = Number(p?.price?.amountRelevant ?? p?.price?.amount);
  if (!Number.isFinite(pence) || pence <= 0) return null;
  const regular = Number((pence / 100).toFixed(2));

  let imageUrl = null;
  const assetUrl = p?.assets?.[0]?.url;
  if (assetUrl && assetUrl.startsWith('https://')) {
    imageUrl = assetUrl
      .replace('{width}', '500')
      .replace('{slug}', encodeURIComponent(p.urlSlugText || 'product'));
  }

  const promo =
    p?.price?.savingsDisplay ||
    (p?.price?.wasPriceDisplay ? `Was ${p.price.wasPriceDisplay}` : undefined) ||
    p?.badges?.[0]?.label ||
    undefined;

  const productUrl = p?.urlSlugText && p?.sku
    ? `https://www.aldi.co.uk/product/${p.urlSlugText}-${p.sku}`
    : `https://groceries.aldi.co.uk/en-GB/Search?keywords=${encodeURIComponent(p?.name || '')}`;

  const fullName = p?.brandName && !String(p.name || '').toLowerCase().includes(String(p.brandName).toLowerCase())
    ? `${p.brandName} ${p.name}`
    : p?.name || 'Aldi Product';

  return {
    id: `live-aldi-${p.sku}`,
    storeId: 'aldi',
    storeName: 'Aldi',
    name: fullName,
    brand: p?.brandName || 'Aldi',
    unit: p?.sellingSize || p?.price?.comparisonDisplay || '1 item',
    regular,
    ...(promo ? { promo } : {}),
    imageUrl,
    productUrl,
    live: true,
  };
}

async function searchSainsburys(q, page, limit) {
  try {
    const url = `https://www.sainsburys.co.uk/groceries-api/gol-services/product/v1/product?filter[keyword]=${encodeURIComponent(
      q
    )}&page_number=${page}&page_size=${limit}`;
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        Accept: 'application/json',
      },
    });
    if (!res.ok) return { items: [], total: 0, error: `HTTP ${res.status}` };
    const data = await res.json();
    const items = (data?.products || []).map(normalizeSainsburys).filter(Boolean);
    const total = Number(data?.controls?.page?.total || items.length);
    return { items, total };
  } catch (err) {
    return { items: [], total: 0, error: String(err?.message || err) };
  }
}

async function searchAldi(q, page, limit) {
  try {
    const aldiLimit = pickAldiLimit(limit);
    const offset = (page - 1) * aldiLimit;
    const url = `https://api.aldi.co.uk/v3/product-search?currency=GBP&serviceType=walk-in&q=${encodeURIComponent(
      q
    )}&limit=${aldiLimit}&offset=${offset}`;
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        Accept: 'application/json',
      },
    });
    if (!res.ok) return { items: [], total: 0, error: `HTTP ${res.status}` };
    const data = await res.json();
    const items = (data?.data || []).map(normalizeAldi).filter(Boolean);
    const total = Number(data?.meta?.pagination?.totalCount || items.length);
    return { items, total };
  } catch (err) {
    return { items: [], total: 0, error: String(err?.message || err) };
  }
}

export default {
  async fetch(request, env, ctx) {
    const headers = corsHeaders(env);
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers });
    }

    const url = new URL(request.url);
    if (url.pathname === '/api/health' || url.pathname === '/') {
      return new Response(
        JSON.stringify({ ok: true, service: 'uk-basket-api', liveStores: ['sainsburys', 'aldi'] }),
        { headers }
      );
    }

    if (url.pathname === '/api/search') {
      const q = (url.searchParams.get('q') || '').trim();
      if (!q) {
        return new Response(JSON.stringify({ error: 'Missing query parameter q' }), {
          status: 400,
          headers,
        });
      }

      const store = (url.searchParams.get('store') || 'all').toLowerCase();
      const page = Math.max(1, parseInt(url.searchParams.get('page') || '1', 10) || 1);
      const limit = Math.min(48, Math.max(12, parseInt(url.searchParams.get('limit') || '24', 10) || 24));

      // Edge cache for 5 minutes
      const cache = caches.default;
      const cacheKey = new Request(url.toString(), { method: 'GET' });
      const cached = await cache.match(cacheKey);
      if (cached) return cached;

      const tasks = [];
      if (store === 'all' || store === 'sainsburys') {
        tasks.push(searchSainsburys(q, page, limit).then((r) => ['sainsburys', r]));
      }
      if (store === 'all' || store === 'aldi') {
        tasks.push(searchAldi(q, page, limit).then((r) => ['aldi', r]));
      }

      const settled = await Promise.all(tasks);
      const byStore = Object.fromEntries(settled);

      // Interleave Sainsbury's & Aldi results so both stores show side by side
      const sItems = byStore.sainsburys?.items || [];
      const aItems = byStore.aldi?.items || [];
      const merged = [];
      const maxLen = Math.max(sItems.length, aItems.length);
      for (let i = 0; i < maxLen; i++) {
        if (sItems[i]) merged.push(sItems[i]);
        if (aItems[i]) merged.push(aItems[i]);
      }

      const body = JSON.stringify({
        query: q,
        store,
        page,
        limit,
        totals: {
          sainsburys: byStore.sainsburys?.total || 0,
          aldi: byStore.aldi?.total || 0,
        },
        errors: {
          ...(byStore.sainsburys?.error ? { sainsburys: byStore.sainsburys.error } : {}),
          ...(byStore.aldi?.error ? { aldi: byStore.aldi.error } : {}),
        },
        items: merged,
        fetchedAt: new Date().toISOString(),
      });

      const response = new Response(body, {
        headers: {
          ...headers,
          'Cache-Control': 'public, max-age=300',
        },
      });
      ctx.waitUntil(cache.put(cacheKey, response.clone()));
      return response;
    }

    return new Response(JSON.stringify({ error: 'Not found' }), { status: 404, headers });
  },
};
