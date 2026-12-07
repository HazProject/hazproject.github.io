#!/usr/bin/env node
/**
 * UK Basket — Supabase Daily Bulk Sync (10,000 – 30,000+ UK Products)
 * -------------------------------------------------------------------
 * Upserts curated 7-store items + live paginated Sainsbury's & Aldi UK
 * catalogs straight into Supabase (`uk_grocery_products` & `uk_grocery_meta`).
 *
 * Zero Git bloat: data lives in Supabase Postgres (free tier: 500 MB) and
 * daily runs keep the free-tier database awake automatically.
 *
 * Required env vars:
 *   SUPABASE_URL
 *   SUPABASE_SERVICE_ROLE_KEY
 * Optional env vars:
 *   MAX_PAGES_PER_QUERY (default: 4, up to 10 for 30,000+ SKUs)
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const LOCAL_FEED = path.join(ROOT, 'data', 'uk-grocery-prices.json');

const SUPABASE_URL = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const MAX_PAGES = Math.max(1, parseInt(process.env.MAX_PAGES_PER_QUERY || '6', 10) || 6);

if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error('[supabase-sync] Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY env vars.');
  process.exit(1);
}

const CRAWL_TOPICS = [
  // Meat & Fish
  { q: 'chicken', category: 'Meat & Fish', emoji: '🍗' },
  { q: 'beef', category: 'Meat & Fish', emoji: '🥩' },
  { q: 'pork', category: 'Meat & Fish', emoji: '🥓' },
  { q: 'lamb', category: 'Meat & Fish', emoji: '🥩' },
  { q: 'turkey', category: 'Meat & Fish', emoji: '🍗' },
  { q: 'sausages', category: 'Meat & Fish', emoji: '🌭' },
  { q: 'bacon', category: 'Meat & Fish', emoji: '🥓' },
  { q: 'ham', category: 'Meat & Fish', emoji: '🥩' },
  { q: 'steak', category: 'Meat & Fish', emoji: '🥩' },
  { q: 'salmon', category: 'Meat & Fish', emoji: '🐟' },
  { q: 'cod', category: 'Meat & Fish', emoji: '🐟' },
  { q: 'prawns', category: 'Meat & Fish', emoji: '🦐' },
  { q: 'tuna', category: 'Meat & Fish', emoji: '🐟' },
  { q: 'fish', category: 'Meat & Fish', emoji: '🐟' },
  // Dairy & Eggs
  { q: 'milk', category: 'Dairy & Eggs', emoji: '🥛' },
  { q: 'oat', category: 'Dairy & Eggs', emoji: '🌾' },
  { q: 'butter', category: 'Dairy & Eggs', emoji: '🧈' },
  { q: 'cheese', category: 'Dairy & Eggs', emoji: '🧀' },
  { q: 'cheddar', category: 'Dairy & Eggs', emoji: '🧀' },
  { q: 'yogurt', category: 'Dairy & Eggs', emoji: '🥣' },
  { q: 'eggs', category: 'Dairy & Eggs', emoji: '🥚' },
  { q: 'cream', category: 'Dairy & Eggs', emoji: '🥛' },
  // Fresh Produce
  { q: 'apple', category: 'Fresh Produce', emoji: '🍎' },
  { q: 'banana', category: 'Fresh Produce', emoji: '🍌' },
  { q: 'berries', category: 'Fresh Produce', emoji: '🍓' },
  { q: 'orange', category: 'Fresh Produce', emoji: '🍊' },
  { q: 'grapes', category: 'Fresh Produce', emoji: '🍇' },
  { q: 'potatoes', category: 'Fresh Produce', emoji: '🥔' },
  { q: 'tomatoes', category: 'Fresh Produce', emoji: '🍅' },
  { q: 'carrots', category: 'Fresh Produce', emoji: '🥕' },
  { q: 'broccoli', category: 'Fresh Produce', emoji: '🥦' },
  { q: 'onion', category: 'Fresh Produce', emoji: '🧅' },
  { q: 'salad', category: 'Fresh Produce', emoji: '🥗' },
  { q: 'peppers', category: 'Fresh Produce', emoji: '🫑' },
  { q: 'mushroom', category: 'Fresh Produce', emoji: '🍄' },
  { q: 'avocado', category: 'Fresh Produce', emoji: '🥑' },
  // Bakery
  { q: 'bread', category: 'Bakery', emoji: '🍞' },
  { q: 'rolls', category: 'Bakery', emoji: '🥖' },
  { q: 'wraps', category: 'Bakery', emoji: '🌯' },
  { q: 'bagels', category: 'Bakery', emoji: '🥯' },
  { q: 'croissant', category: 'Bakery', emoji: '🥐' },
  { q: 'cake', category: 'Bakery', emoji: '🍰' },
  // Pantry & Tins
  { q: 'pasta', category: 'Pantry & Tins', emoji: '🍝' },
  { q: 'rice', category: 'Pantry & Tins', emoji: '🍚' },
  { q: 'noodles', category: 'Pantry & Tins', emoji: '🍜' },
  { q: 'beans', category: 'Pantry & Tins', emoji: '🥫' },
  { q: 'soup', category: 'Pantry & Tins', emoji: '🥣' },
  { q: 'oil', category: 'Pantry & Tins', emoji: '🫒' },
  { q: 'sauce', category: 'Pantry & Tins', emoji: '🍝' },
  { q: 'curry', category: 'Pantry & Tins', emoji: '🍛' },
  { q: 'ketchup', category: 'Pantry & Tins', emoji: '🍅' },
  { q: 'mayonnaise', category: 'Pantry & Tins', emoji: '🫙' },
  { q: 'jam', category: 'Pantry & Tins', emoji: '🍓' },
  { q: 'honey', category: 'Pantry & Tins', emoji: '🍯' },
  { q: 'flour', category: 'Pantry & Tins', emoji: '🌾' },
  { q: 'sugar', category: 'Pantry & Tins', emoji: '🧂' },
  // Breakfast & Snacks
  { q: 'cereal', category: 'Breakfast & Snacks', emoji: '🥣' },
  { q: 'porridge', category: 'Breakfast & Snacks', emoji: '🌾' },
  { q: 'granola', category: 'Breakfast & Snacks', emoji: '🥣' },
  { q: 'crisps', category: 'Breakfast & Snacks', emoji: '🥔' },
  { q: 'chocolate', category: 'Breakfast & Snacks', emoji: '🍫' },
  { q: 'biscuits', category: 'Breakfast & Snacks', emoji: '🍪' },
  { q: 'sweets', category: 'Breakfast & Snacks', emoji: '🍬' },
  { q: 'nuts', category: 'Breakfast & Snacks', emoji: '🥜' },
  // Drinks
  { q: 'coffee', category: 'Drinks', emoji: '☕' },
  { q: 'tea', category: 'Drinks', emoji: '🫖' },
  { q: 'juice', category: 'Drinks', emoji: '🍊' },
  { q: 'cola', category: 'Drinks', emoji: '🥤' },
  { q: 'water', category: 'Drinks', emoji: '💧' },
  { q: 'squash', category: 'Drinks', emoji: '🧃' },
  { q: 'beer', category: 'Drinks', emoji: '🍺' },
  { q: 'wine', category: 'Drinks', emoji: '🍷' },
  // Frozen
  { q: 'pizza', category: 'Frozen', emoji: '🍕' },
  { q: 'chips', category: 'Frozen', emoji: '🍟' },
  { q: 'ice cream', category: 'Frozen', emoji: '🍨' },
  { q: 'frozen', category: 'Frozen', emoji: '❄️' },
  // Household
  { q: 'toilet', category: 'Household', emoji: '🧻' },
  { q: 'kitchen roll', category: 'Household', emoji: '🧻' },
  { q: 'laundry', category: 'Household', emoji: '🧺' },
  { q: 'washing up', category: 'Household', emoji: '🫧' },
  { q: 'dishwasher', category: 'Household', emoji: '🍽️' },
  { q: 'cleaner', category: 'Household', emoji: '🧴' },
  { q: 'shampoo', category: 'Household', emoji: '🧴' },
  { q: 'shower gel', category: 'Household', emoji: '🧴' },
  { q: 'toothpaste', category: 'Household', emoji: '🪥' },
  { q: 'deodorant', category: 'Household', emoji: '🧴' },
  { q: 'nappies', category: 'Household', emoji: '👶' },
  { q: 'dog food', category: 'Household', emoji: '🐶' },
  { q: 'cat food', category: 'Household', emoji: '🐱' },
  // Extra UK supermarket aisles to reach 25,000-35,000+ SKUs
  { q: 'ready meal', category: 'Meat & Fish', emoji: '🍱' },
  { q: 'burger', category: 'Meat & Fish', emoji: '🍔' },
  { q: 'pie', category: 'Meat & Fish', emoji: '🥧' },
  { q: 'vegan', category: 'Fresh Produce', emoji: '🌱' },
  { q: 'vegetarian', category: 'Fresh Produce', emoji: '🥗' },
  { q: 'tofu', category: 'Fresh Produce', emoji: '🌱' },
  { q: 'fruit', category: 'Fresh Produce', emoji: '🍓' },
  { q: 'vegetables', category: 'Fresh Produce', emoji: '🥦' },
  { q: 'herbs', category: 'Fresh Produce', emoji: '🌿' },
  { q: 'garlic', category: 'Fresh Produce', emoji: '🧄' },
  { q: 'lemon', category: 'Fresh Produce', emoji: '🍋' },
  { q: 'mango', category: 'Fresh Produce', emoji: '🥭' },
  { q: 'cucumber', category: 'Fresh Produce', emoji: '🥒' },
  { q: 'lettuce', category: 'Fresh Produce', emoji: '🥬' },
  { q: 'spinach', category: 'Fresh Produce', emoji: '🥬' },
  { q: 'muffin', category: 'Bakery', emoji: '🧁' },
  { q: 'donut', category: 'Bakery', emoji: '🍩' },
  { q: 'pastry', category: 'Bakery', emoji: '🥐' },
  { q: 'sourdough', category: 'Bakery', emoji: '🍞' },
  { q: 'gluten free', category: 'Bakery', emoji: '🌾' },
  { q: 'sandwich', category: 'Bakery', emoji: '🥪' },
  { q: 'spice', category: 'Pantry & Tins', emoji: '🌶️' },
  { q: 'seasoning', category: 'Pantry & Tins', emoji: '🧂' },
  { q: 'gravy', category: 'Pantry & Tins', emoji: '🥣' },
  { q: 'stock', category: 'Pantry & Tins', emoji: '🥣' },
  { q: 'vinegar', category: 'Pantry & Tins', emoji: '🫙' },
  { q: 'mustard', category: 'Pantry & Tins', emoji: '🫙' },
  { q: 'chutney', category: 'Pantry & Tins', emoji: '🫙' },
  { q: 'pickle', category: 'Pantry & Tins', emoji: '🥒' },
  { q: 'peanut butter', category: 'Pantry & Tins', emoji: '🥜' },
  { q: 'baking', category: 'Pantry & Tins', emoji: '🧁' },
  { q: 'lentils', category: 'Pantry & Tins', emoji: '🥫' },
  { q: 'chickpeas', category: 'Pantry & Tins', emoji: '🥫' },
  { q: 'coconut', category: 'Pantry & Tins', emoji: '🥥' },
  { q: 'soy sauce', category: 'Pantry & Tins', emoji: '🥢' },
  { q: 'sushi', category: 'Pantry & Tins', emoji: '🍣' },
  { q: 'dessert', category: 'Dairy & Eggs', emoji: '🍮' },
  { q: 'pudding', category: 'Dairy & Eggs', emoji: '🍮' },
  { q: 'cheesecake', category: 'Dairy & Eggs', emoji: '🍰' },
  { q: 'hummus', category: 'Dairy & Eggs', emoji: '🥣' },
  { q: 'dip', category: 'Dairy & Eggs', emoji: '🥣' },
  { q: 'popcorn', category: 'Breakfast & Snacks', emoji: '🍿' },
  { q: 'protein bar', category: 'Breakfast & Snacks', emoji: '🍫' },
  { q: 'crackers', category: 'Breakfast & Snacks', emoji: '🍘' },
  { q: 'cookies', category: 'Breakfast & Snacks', emoji: '🍪' },
  { q: 'energy drink', category: 'Drinks', emoji: '⚡' },
  { q: 'smoothie', category: 'Drinks', emoji: '🥤' },
  { q: 'milkshake', category: 'Drinks', emoji: '🥛' },
  { q: 'cider', category: 'Drinks', emoji: '🍺' },
  { q: 'gin', category: 'Drinks', emoji: '🍸' },
  { q: 'whisky', category: 'Drinks', emoji: '🥃' },
  { q: 'vodka', category: 'Drinks', emoji: '🍸' },
  { q: 'prosecco', category: 'Drinks', emoji: '🥂' },
  { q: 'soft drink', category: 'Drinks', emoji: '🥤' },
  { q: 'hot chocolate', category: 'Drinks', emoji: '☕' },
  { q: 'baby', category: 'Household', emoji: '👶' },
  { q: 'wipes', category: 'Household', emoji: '🧻' },
  { q: 'vitamins', category: 'Household', emoji: '💊' },
  { q: 'medicine', category: 'Household', emoji: '💊' },
  { q: 'skincare', category: 'Household', emoji: '🧴' },
  { q: 'moisturiser', category: 'Household', emoji: '🧴' },
  { q: 'soap', category: 'Household', emoji: '🧼' },
  { q: 'bleach', category: 'Household', emoji: '🧹' },
  { q: 'bin bags', category: 'Household', emoji: '🗑️' },
  { q: 'foil', category: 'Household', emoji: '🍽️' },
  { q: 'batteries', category: 'Household', emoji: '🔋' },
  { q: 'candles', category: 'Household', emoji: '🕯️' },
  { q: 'pet', category: 'Household', emoji: '🐾' },
];

function emptyPrices() {
  return {
    asda: null,
    tesco: null,
    tesco_express: null,
    sainsburys: null,
    aldi: null,
    lidl: null,
    waitrose: null,
  };
}

function toDbRow(prod) {
  const availableStores = [];
  let hasPromo = false;
  let minPrice = Infinity;
  let maxLoyaltySaving = 0;

  for (const [sId, entry] of Object.entries(prod.prices || {})) {
    if (!entry || typeof entry.regular !== 'number') continue;
    availableStores.push(sId);
    if (entry.promo) hasPromo = true;
    const eff =
      typeof entry.loyalty === 'number' && entry.loyalty < entry.regular
        ? entry.loyalty
        : entry.regular;
    if (eff < minPrice) minPrice = eff;
    if (typeof entry.loyalty === 'number' && entry.regular - entry.loyalty > maxLoyaltySaving) {
      maxLoyaltySaving = Number((entry.regular - entry.loyalty).toFixed(2));
    }
  }

  return {
    id: prod.id,
    name: prod.name,
    brand: prod.brand || 'Own Brand',
    is_branded: Boolean(prod.isBranded),
    is_exclusive: Boolean(prod.isExclusive),
    category: prod.category || 'Pantry & Tins',
    unit: prod.unit || '1 item',
    emoji: prod.emoji || '🛒',
    search_query: prod.searchQuery || prod.name,
    image_url: prod.imageUrl || null,
    prices: prod.prices,
    available_stores: availableStores,
    has_promo: hasPromo,
    min_price: Number.isFinite(minPrice) ? Number(minPrice.toFixed(2)) : 0,
    max_loyalty_saving: maxLoyaltySaving,
    updated_at: new Date().toISOString(),
  };
}

async function fetchSainsburysPage(query, page) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    const url = `https://www.sainsburys.co.uk/groceries-api/gol-services/product/v1/product?filter[keyword]=${encodeURIComponent(
      query
    )}&page_number=${page}&page_size=60`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        Accept: 'application/json',
      },
    });
    clearTimeout(timer);
    if (!res.ok) return [];
    const data = await res.json();
    return data?.products || [];
  } catch {
    return [];
  }
}

async function fetchAldiPage(query, page) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const offset = (page - 1) * 60;
    const url = `https://api.aldi.co.uk/v3/product-search?currency=GBP&serviceType=walk-in&q=${encodeURIComponent(
      query
    )}&limit=60&offset=${offset}`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        Accept: 'application/json',
      },
    });
    clearTimeout(timer);
    if (!res.ok) return [];
    const data = await res.json();
    return data?.data || [];
  } catch {
    return [];
  }
}

function makeSupabaseHeaders(key) {
  const headers = {
    apikey: key,
    'Content-Type': 'application/json',
    Prefer: 'resolution=merge-duplicates,return=minimal',
  };
  // Legacy JWT keys (eyJ...) also use Authorization: Bearer; new sb_secret_ keys use apikey only
  if (key.startsWith('eyJ')) {
    headers.Authorization = `Bearer ${key}`;
  }
  return headers;
}

async function upsertBatch(table, rows) {
  if (rows.length === 0) return;
  const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}`, {
    method: 'POST',
    headers: makeSupabaseHeaders(SERVICE_KEY),
    body: JSON.stringify(rows),
  });
  if (!res.ok) {
    const txt = await res.text();
    throw new Error(`Supabase upsert ${table} failed (${res.status}): ${txt.slice(0, 300)}`);
  }
}

async function main() {
  const rowMap = new Map();

  // 1. Seed curated 7-store comparison products from local feed
  if (fs.existsSync(LOCAL_FEED)) {
    const local = JSON.parse(fs.readFileSync(LOCAL_FEED, 'utf8'));
    for (const p of local.products || []) {
      const stocked = Object.values(p.prices || {}).filter(Boolean).length;
      if (stocked >= 2 || p.isExclusive) {
        rowMap.set(p.id, toDbRow(p));
      }
    }
    console.log(`[supabase-sync] Seeded ${rowMap.size} curated multi-store & exclusive products`);
  }

  // 2. Crawl Sainsbury's & Aldi UK in polite parallel batches
  const CONCURRENCY = 4;
  for (let i = 0; i < CRAWL_TOPICS.length; i += CONCURRENCY) {
    const slice = CRAWL_TOPICS.slice(i, i + CONCURRENCY);
    await Promise.all(
      slice.map(async (topic) => {
        for (let page = 1; page <= MAX_PAGES; page++) {
          const [sProducts, aProducts] = await Promise.all([
            fetchSainsburysPage(topic.q, page),
            page <= 2 ? fetchAldiPage(topic.q, page) : Promise.resolve([]),
          ]);

          for (const p of sProducts) {
            const retail = Number(p?.retail_price?.price);
            if (!Number.isFinite(retail) || retail <= 0 || !p?.name) continue;
            const id = `sainsburys-${p.product_uid || p.sainId}`;
            if (rowMap.has(id)) continue;

            const nectar = Number(p?.nectar_price?.retail_price);
            const firstPromo = Array.isArray(p?.promotions) ? p.promotions[0] : null;
            const origPrice = Number(firstPromo?.original_price);
            const entry = {
              regular: Number((Number.isFinite(origPrice) && origPrice > retail ? origPrice : retail).toFixed(2)),
              liveSynced: true,
            };
            if (Number.isFinite(nectar) && nectar > 0 && nectar < retail) {
              entry.loyalty = Number(nectar.toFixed(2));
              entry.loyaltyTag = 'Nectar';
              entry.promo = firstPromo?.strap_line || 'Nectar Price';
            } else if (Number.isFinite(origPrice) && origPrice > retail) {
              entry.loyalty = Number(retail.toFixed(2));
              entry.loyaltyTag = 'Promo';
              entry.promo = firstPromo?.strap_line || `Was £${origPrice.toFixed(2)}`;
            } else if (firstPromo?.strap_line) {
              entry.promo = firstPromo.strap_line;
            }

            let img = p.image || null;
            if (img && img.startsWith('https://')) {
              img = img.replace(/\/image\.jpg(\?.*)?$/i, '/1/640x640.jpg');
            }
            const brandName = p.attributes?.brand?.[0] || "Sainsbury's";
            const prices = emptyPrices();
            prices.sainsburys = entry;

            rowMap.set(
              id,
              toDbRow({
                id,
                name: p.name,
                brand: brandName,
                isBranded: !brandName.toLowerCase().includes('sainsbury'),
                isExclusive: brandName.toLowerCase().includes('sainsbury'),
                category: topic.category,
                unit: p?.unit_price?.price
                  ? `£${Number(p.unit_price.price).toFixed(2)}/${p.unit_price.measure || 'unit'}`
                  : '1 item',
                emoji: topic.emoji,
                searchQuery: p.name,
                imageUrl: img,
                prices,
              })
            );
          }

          for (const p of aProducts) {
            const pence = Number(p?.price?.amountRelevant ?? p?.price?.amount);
            if (!Number.isFinite(pence) || pence <= 0 || !p?.name) continue;
            const id = `aldi-${p.sku}`;
            if (rowMap.has(id)) continue;

            const fullName =
              p.brandName && !String(p.name).toLowerCase().includes(String(p.brandName).toLowerCase())
                ? `${p.brandName} ${p.name}`
                : p.name;
            const assetUrl = p?.assets?.[0]?.url;
            const img =
              assetUrl && assetUrl.startsWith('https://')
                ? assetUrl
                    .replace('{width}', '500')
                    .replace('{slug}', encodeURIComponent(p.urlSlugText || 'product'))
                : null;
            const promo =
              p?.price?.savingsDisplay ||
              (p?.price?.wasPriceDisplay ? `Was ${p.price.wasPriceDisplay}` : undefined) ||
              p?.badges?.[0]?.label ||
              undefined;

            const prices = emptyPrices();
            prices.aldi = {
              regular: Number((pence / 100).toFixed(2)),
              ...(promo ? { promo } : {}),
              liveSynced: true,
            };

            rowMap.set(
              id,
              toDbRow({
                id,
                name: fullName,
                brand: p.brandName || 'Aldi',
                isBranded: Boolean(p.brandName),
                isExclusive: true,
                category: topic.category,
                unit: p.sellingSize || p?.price?.comparisonDisplay || '1 item',
                emoji: topic.emoji,
                searchQuery: fullName,
                imageUrl: img,
                prices,
              })
            );
          }

          if (sProducts.length < 60 && aProducts.length < 60) break;
        }
      })
    );
    console.log(`[supabase-sync] Progress ${Math.min(i + CONCURRENCY, CRAWL_TOPICS.length)}/${CRAWL_TOPICS.length} topics -> ${rowMap.size} unique products`);
  }

  // 3. Upsert into Supabase in chunks of 400 rows
  const allRows = Array.from(rowMap.values());
  const CHUNK_SIZE = 400;
  for (let i = 0; i < allRows.length; i += CHUNK_SIZE) {
    await upsertBatch('uk_grocery_products', allRows.slice(i, i + CHUNK_SIZE));
  }

  // 4. Query exact total row count in Supabase & update metadata row
  let exactDbTotal = allRows.length;
  try {
    const countHeaders = makeSupabaseHeaders(SERVICE_KEY);
    countHeaders.Prefer = 'count=exact';
    countHeaders.Range = '0-0';
    const countRes = await fetch(`${SUPABASE_URL}/rest/v1/uk_grocery_products?select=id`, {
      method: 'HEAD',
      headers: countHeaders,
    });
    const cr = countRes.headers.get('content-range') || '';
    const m = cr.match(/\/(\d+)$/);
    if (m) exactDbTotal = parseInt(m[1], 10);
  } catch {
    // fallback to batch count
  }

  await upsertBatch('uk_grocery_meta', [
    {
      id: 'main',
      last_updated: new Date().toISOString(),
      total_products: exactDbTotal,
      update_schedule: 'Daily 06:00 UK (GitHub Actions -> Supabase)',
      notes: `Synced ${allRows.length} items (${exactDbTotal} total in DB)`,
    },
  ]);

  console.log(`[supabase-sync] Done! Upserted ${allRows.length} products (DB total: ${exactDbTotal}).`);
  process.exit(0);
}

main().catch((err) => {
  console.error('[supabase-sync] Failed:', err);
  process.exit(1);
});
