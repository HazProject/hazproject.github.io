import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  RefreshCw,
  ShoppingCart,
  Search,
  Plus,
  Minus,
  Trash2,
  CheckCircle2,
  ExternalLink,
  Copy,
  Printer,
  History,
  Sparkles,
  Tag,
  Save,
  Upload,
  Download,
  RotateCcw,
  Edit3,
  Store,
  ClipboardCheck,
  X,
  AlertTriangle,
  Flame,
  Database,
} from 'lucide-react';
import './groceryCompare.css';

/* -------------------------------------------------------
   TYPES
------------------------------------------------------- */
type StoreId =
  | 'asda'
  | 'tesco'
  | 'tesco_express'
  | 'sainsburys'
  | 'aldi'
  | 'lidl'
  | 'waitrose';

interface StoreInfo {
  id: StoreId;
  name: string;
  shortName: string;
  color: string;
  loyaltyName: string;
  hasLoyaltyCard: boolean;
  searchUrl: string;
}

interface StorePrice {
  regular: number;
  loyalty?: number;
  loyaltyTag?: string;
  promo?: string;
  prevRegular?: number;
  liveSynced?: boolean;
}

interface GroceryProduct {
  id: string;
  name: string;
  brand?: string;
  isBranded?: boolean;
  isExclusive?: boolean;
  imageUrl?: string;
  unit: string;
  category: string;
  emoji: string;
  searchQuery: string;
  prices: Record<StoreId, StorePrice | null>;
  isCustom?: boolean;
}

interface PriceFeed {
  schemaVersion: number;
  currency: string;
  symbol: string;
  lastUpdated: string;
  updateSchedule: string;
  liveSyncedItems: number;
  stores: StoreInfo[];
  products: GroceryProduct[];
}

type CartMap = Record<string, number>;
type LoyaltyCardsMap = Record<StoreId, boolean>;
type PriceOverrideValue = { regular: number; loyalty?: number; promo?: string } | null;
type PriceOverridesMap = Record<string, Partial<Record<StoreId, PriceOverrideValue>>>;

interface OrderLineItem {
  productId: string;
  name: string;
  brand?: string;
  imageUrl?: string;
  unit: string;
  emoji: string;
  searchQuery: string;
  qty: number;
  storeId: StoreId;
  unitPrice: number;
  regularUnitPrice: number;
  usedLoyalty: boolean;
  loyaltyTag?: string;
}

interface SavedOrder {
  id: string;
  label: string;
  createdAt: string;
  mode: 'single-store' | 'split-shop' | 'saved-list';
  storeId: StoreId | 'split';
  loyaltyModeLabel: string;
  loyaltySnapshot: LoyaltyCardsMap;
  originalTotal: number;
  originalSavings: number;
  items: OrderLineItem[];
  checkedIds: string[];
}

type ActiveTab = 'browse' | 'cart' | 'order' | 'saved';
type BrandFilter = 'all' | 'branded' | 'exclusive' | 'own';

const DEFAULT_STORES: StoreInfo[] = [
  {
    id: 'asda',
    name: 'Asda Grocery',
    shortName: 'Asda',
    color: '#68a51c',
    loyaltyName: 'Asda Rewards',
    hasLoyaltyCard: true,
    searchUrl: 'https://groceries.asda.com/search/',
  },
  {
    id: 'tesco',
    name: 'Tesco',
    shortName: 'Tesco',
    color: '#00539f',
    loyaltyName: 'Clubcard',
    hasLoyaltyCard: true,
    searchUrl: 'https://www.tesco.com/groceries/en-GB/search?query=',
  },
  {
    id: 'tesco_express',
    name: 'Tesco Express',
    shortName: 'Tesco Exp',
    color: '#38bdf8',
    loyaltyName: 'Clubcard',
    hasLoyaltyCard: true,
    searchUrl: 'https://www.tesco.com/groceries/en-GB/search?query=',
  },
  {
    id: 'sainsburys',
    name: "Sainsbury's",
    shortName: "Sainsbury's",
    color: '#f06c00',
    loyaltyName: 'Nectar',
    hasLoyaltyCard: true,
    searchUrl: 'https://www.sainsburys.co.uk/gol-ui/SearchResults/',
  },
  {
    id: 'aldi',
    name: 'Aldi',
    shortName: 'Aldi',
    color: '#00b4d8',
    loyaltyName: 'Everyday Low',
    hasLoyaltyCard: false,
    searchUrl: 'https://groceries.aldi.co.uk/en-GB/Search?keywords=',
  },
  {
    id: 'lidl',
    name: 'Lidl',
    shortName: 'Lidl',
    color: '#fbbf24',
    loyaltyName: 'Lidl Plus',
    hasLoyaltyCard: true,
    searchUrl: 'https://www.lidl.co.uk/q/search?q=',
  },
  {
    id: 'waitrose',
    name: 'Waitrose',
    shortName: 'Waitrose',
    color: '#65a30d',
    loyaltyName: 'myWaitrose',
    hasLoyaltyCard: true,
    searchUrl: 'https://www.waitrose.com/ecom/shop/search?&searchTerm=',
  },
];

const INITIAL_EMPTY_FEED: PriceFeed = {
  schemaVersion: 3,
  currency: 'GBP',
  symbol: '£',
  lastUpdated: new Date().toISOString(),
  updateSchedule: 'Daily 06:00 UK (GitHub Actions)',
  liveSyncedItems: 0,
  stores: DEFAULT_STORES,
  products: [],
};

/* -------------------------------------------------------
   STORAGE KEYS & HELPERS
------------------------------------------------------- */
const LS_CART = 'uk_grocery_cart_v1';
const LS_LOYALTY = 'uk_grocery_loyalty_v1';
const LS_ORDERS = 'uk_grocery_saved_orders_v1';
const LS_CUSTOM_ITEMS = 'uk_grocery_custom_items_v1';
const LS_OVERRIDES = 'uk_grocery_price_overrides_v2';
const LS_SB_URL = 'uk_grocery_supabase_url_v1';
const LS_SB_KEY = 'uk_grocery_supabase_anon_v1';

const ENV_SB_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined) || '';
const ENV_SB_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || '';

interface SupabaseProductRow {
  id: string;
  name: string;
  brand: string;
  is_branded: boolean;
  is_exclusive: boolean;
  category: string;
  unit: string;
  emoji: string;
  search_query: string;
  image_url: string | null;
  prices: Record<StoreId, StorePrice | null>;
}

function sbAuthHeaders(key: string, extra?: Record<string, string>): Record<string, string> {
  const h: Record<string, string> = { apikey: key, ...(extra || {}) };
  if (key.startsWith('eyJ')) h.Authorization = `Bearer ${key}`;
  return h;
}

function mapSupabaseRow(r: SupabaseProductRow): GroceryProduct {
  return {
    id: r.id,
    name: r.name,
    brand: r.brand,
    isBranded: r.is_branded,
    isExclusive: r.is_exclusive,
    category: r.category,
    unit: r.unit,
    emoji: r.emoji,
    searchQuery: r.search_query || r.name,
    imageUrl: r.image_url || undefined,
    prices: r.prices,
  };
}

const DEFAULT_LOYALTY: LoyaltyCardsMap = {
  asda: true,
  tesco: true,
  tesco_express: true,
  sainsburys: true,
  aldi: false,
  lidl: true,
  waitrose: true,
};

const ALL_LOYALTY_OFF: LoyaltyCardsMap = {
  asda: false,
  tesco: false,
  tesco_express: false,
  sainsburys: false,
  aldi: false,
  lidl: false,
  waitrose: false,
};

const CATEGORIES = [
  'All',
  'Dairy & Eggs',
  'Fresh Produce',
  'Meat & Fish',
  'Bakery',
  'Pantry & Tins',
  'Breakfast & Snacks',
  'Drinks',
  'Frozen',
  'Household',
];

function formatGBP(amount: number): string {
  return `£${amount.toFixed(2)}`;
}

function formatDateTime(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function makeOrderRef(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `UKG-${y}${m}${d}-${rand}`;
}

function safeReadLS<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

const BRAND_ACCENTS: Record<string, string> = {
  Lurpak: '#60a5fa',
  'Cathedral City': '#38bdf8',
  Alpro: '#34d399',
  'Müller': '#60a5fa',
  Warburtons: '#fb923c',
  Hovis: '#f59e0b',
  Heinz: '#ef4444',
  "Hellmann's": '#facc15',
  Dolmio: '#ef4444',
  Tilda: '#38bdf8',
  Nutella: '#f87171',
  Marmite: '#facc15',
  Weetabix: '#fbbf24',
  "Kellogg's": '#f43f5e',
  Walkers: '#facc15',
  Pringles: '#ef4444',
  Cadbury: '#a855f7',
  "McVitie's": '#f59e0b',
  Lindt: '#d97706',
  'Yorkshire Tea': '#f97316',
  Nescafe: '#d97706',
  Tropicana: '#fb923c',
  Innocent: '#4ade80',
  'Coca-Cola': '#ef4444',
  Pepsi: '#3b82f6',
  McCain: '#facc15',
  'Birds Eye': '#38bdf8',
  "Ben & Jerry's": '#60a5fa',
  Andrex: '#93c5fd',
  Ariel: '#34d399',
  Fairy: '#22c55e',
  Plenty: '#38bdf8',
  Finish: '#3b82f6',
  Dove: '#93c5fd',
  'Aldi Exclusive': '#00b4d8',
  'Lidl Bakery': '#fbbf24',
  'Tesco Finest': '#3b82f6',
  'Waitrose Duchy Organic': '#65a30d',
  'Taste the Difference': '#f06c00',
  'Asda Extra Special': '#68a51c',
};

function getBrandRibbon(brand?: string, isBranded?: boolean, isExclusive?: boolean): string {
  if (!isBranded || !brand || brand === 'Own Brand') return 'OWN BRAND';
  if (isExclusive) {
    const low = brand.toLowerCase();
    if (low.includes('aldi')) return 'ALDI ONLY';
    if (low.includes('lidl')) return 'LIDL ONLY';
    if (low.includes('tesco')) return 'TESCO ONLY';
    if (low.includes('waitrose')) return 'WAITROSE';
    if (low.includes('taste')) return "SAINSBURY'S";
    if (low.includes('asda')) return 'ASDA ONLY';
  }
  return brand;
}

/* ── Standardized Product Tile (consistent dark-glass frame for Branded & Own-Brand) ── */
const ProductThumb: React.FC<{
  imageUrl?: string;
  emoji: string;
  alt: string;
  brand?: string;
  isBranded?: boolean;
  isExclusive?: boolean;
  small?: boolean;
  onPreview?: () => void;
}> = ({ imageUrl, emoji, alt, brand, isBranded, isExclusive, small, onPreview }) => {
  const [failed, setFailed] = useState(false);
  const accent = (brand && BRAND_ACCENTS[brand]) || (isExclusive ? '#c084fc' : isBranded ? '#a8d8ea' : '#64748b');
  const ribbon = getBrandRibbon(brand, isBranded, isExclusive);
  const hasPhoto = Boolean(imageUrl && !failed);
  const variantClass = isExclusive ? 'exclusive' : isBranded ? 'branded' : '';

  return (
    <div
      className={`gc-product-tile ${variantClass} ${hasPhoto ? 'has-photo' : ''} ${small ? 'gc-product-tile-sm' : ''} ${hasPhoto && onPreview ? 'clickable' : ''}`}
      style={{
        background: `linear-gradient(155deg, ${accent}26 0%, rgba(18, 16, 28, 0.92) 78%)`,
        borderColor: `${accent}55`,
      }}
      onClick={hasPhoto && onPreview ? onPreview : undefined}
      title={hasPhoto && onPreview ? 'Click to view full product photo' : alt}
    >
      {hasPhoto ? (
        <img
          src={imageUrl}
          alt={alt}
          className="gc-product-tile-img"
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
        />
      ) : (
        <span className="gc-product-tile-emoji">{emoji}</span>
      )}
      {!small && (
        <span
          className="gc-product-tile-ribbon"
          style={{
            borderTopColor: `${accent}44`,
            color: isBranded ? '#ffffff' : 'rgba(255,255,255,0.72)',
          }}
        >
          {ribbon}
        </span>
      )}
    </div>
  );
};

/* -------------------------------------------------------
   COMPONENT
------------------------------------------------------- */
export default function GroceryCompare() {
  const [feed, setFeed] = useState<PriceFeed>(INITIAL_EMPTY_FEED);
  const [loadingFeed, setLoadingFeed] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>('browse');

  // Filters
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [brandFilter, setBrandFilter] = useState<BrandFilter>('all');
  const [storeFilter, setStoreFilter] = useState<StoreId | 'all' | 'multi'>('all');
  const [promoOnly, setPromoOnly] = useState(false);
  const [promoStoreFilter, setPromoStoreFilter] = useState<StoreId | 'all'>('all');
  const [sortBy, setSortBy] = useState<'default' | 'cheapest' | 'loyalty' | 'az' | 'incart'>('default');
  const [visibleCount, setVisibleCount] = useState(24);

  // Persisted state
  const [cart, setCart] = useState<CartMap>(() => safeReadLS<CartMap>(LS_CART, {}));
  const [loyaltyCards, setLoyaltyCards] = useState<LoyaltyCardsMap>(() =>
    safeReadLS<LoyaltyCardsMap>(LS_LOYALTY, DEFAULT_LOYALTY)
  );
  const [savedOrders, setSavedOrders] = useState<SavedOrder[]>(() =>
    safeReadLS<SavedOrder[]>(LS_ORDERS, [])
  );
  const [customProducts, setCustomProducts] = useState<GroceryProduct[]>(() =>
    safeReadLS<GroceryProduct[]>(LS_CUSTOM_ITEMS, [])
  );
  const [priceOverrides, setPriceOverrides] = useState<PriceOverridesMap>(() =>
    safeReadLS<PriceOverridesMap>(LS_OVERRIDES, {})
  );

  // Active Order Reference
  const [activeOrderId, setActiveOrderId] = useState<string | null>(() => {
    const initial = safeReadLS<SavedOrder[]>(LS_ORDERS, []);
    return initial.length > 0 ? initial[0].id : null;
  });

  // Supabase DB connection (for 10,000-30,000+ server-side products)
  const [sbUrl, setSbUrl] = useState<string>(() =>
    safeReadLS<string>(LS_SB_URL, ENV_SB_URL) || ENV_SB_URL
  );
  const [sbAnonKey, setSbAnonKey] = useState<string>(() =>
    safeReadLS<string>(LS_SB_KEY, ENV_SB_KEY) || ENV_SB_KEY
  );
  const [showDbModal, setShowDbModal] = useState(false);
  const [sbProducts, setSbProducts] = useState<GroceryProduct[]>([]);
  const [sbHydratedMap, setSbHydratedMap] = useState<Record<string, GroceryProduct>>({});
  const [sbTotalCount, setSbTotalCount] = useState<number>(0);
  const [sbCatalogTotal, setSbCatalogTotal] = useState<number>(0);
  const [sbLoading, setSbLoading] = useState(false);
  const [sbPage, setSbPage] = useState(0);
  const [debouncedSearch, setDebouncedSearch] = useState('');

  const isSupabaseActive = Boolean(sbUrl.trim() && sbAnonKey.trim());

  // Modals & Toast
  const [toast, setToast] = useState<string | null>(null);
  const [showAddCustom, setShowAddCustom] = useState(false);
  const [previewProduct, setPreviewProduct] = useState<GroceryProduct | null>(null);
  const [editingPrice, setEditingPrice] = useState<{
    product: GroceryProduct;
    store: StoreInfo;
    regular: string;
    loyalty: string;
    promo: string;
    unavailable: boolean;
  } | null>(null);

  // Custom product form state
  const [newItemName, setNewItemName] = useState('');
  const [newItemBrand, setNewItemBrand] = useState('');
  const [newItemImageUrl, setNewItemImageUrl] = useState('');
  const [newItemUnit, setNewItemUnit] = useState('1 pack');
  const [newItemCategory, setNewItemCategory] = useState('Pantry & Tins');
  const [newItemEmoji, setNewItemEmoji] = useState('🛒');
  const [newItemPrices, setNewItemPrices] = useState<Record<StoreId, string>>({
    asda: '2.50',
    tesco: '2.60',
    tesco_express: '',
    sainsburys: '2.60',
    aldi: '',
    lidl: '',
    waitrose: '2.85',
  });

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2800);
  }, []);

  // Persist to localStorage
  useEffect(() => {
    localStorage.setItem(LS_CART, JSON.stringify(cart));
  }, [cart]);

  useEffect(() => {
    localStorage.setItem(LS_LOYALTY, JSON.stringify(loyaltyCards));
  }, [loyaltyCards]);

  useEffect(() => {
    localStorage.setItem(LS_ORDERS, JSON.stringify(savedOrders));
  }, [savedOrders]);

  useEffect(() => {
    localStorage.setItem(LS_CUSTOM_ITEMS, JSON.stringify(customProducts));
  }, [customProducts]);

  useEffect(() => {
    localStorage.setItem(LS_OVERRIDES, JSON.stringify(priceOverrides));
  }, [priceOverrides]);

  useEffect(() => {
    localStorage.setItem(LS_SB_URL, JSON.stringify(sbUrl.trim()));
  }, [sbUrl]);

  useEffect(() => {
    localStorage.setItem(LS_SB_KEY, JSON.stringify(sbAnonKey.trim()));
  }, [sbAnonKey]);

  // Debounce search input for smooth server-side Supabase queries
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 260);
    return () => clearTimeout(t);
  }, [search]);

  // Reset pagination when browse filters change
  useEffect(() => {
    setVisibleCount(24);
    setSbPage(0);
  }, [debouncedSearch, category, brandFilter, storeFilter, promoOnly, promoStoreFilter, sortBy]);

  // Query Supabase PostgREST for server-side filtered & paginated products
  const querySupabaseProducts = useCallback(
    async (pageIdx: number, append: boolean) => {
      if (!isSupabaseActive) return;
      const base = sbUrl.trim().replace(/\/+$/, '');
      const key = sbAnonKey.trim();
      setSbLoading(true);
      try {
        const params = new URLSearchParams();
        params.set(
          'select',
          'id,name,brand,is_branded,is_exclusive,category,unit,emoji,search_query,image_url,prices'
        );
        if (category !== 'All') params.set('category', `eq.${category}`);
        if (brandFilter === 'branded') params.set('is_branded', 'eq.true');
        if (brandFilter === 'exclusive') params.set('is_exclusive', 'eq.true');
        if (brandFilter === 'own') params.set('is_branded', 'eq.false');
        if (promoOnly) {
          params.set('has_promo', 'eq.true');
          if (promoStoreFilter !== 'all') {
            params.set('available_stores', `cs.{${promoStoreFilter}}`);
          }
        }
        if (storeFilter !== 'all' && storeFilter !== 'multi') {
          params.set('available_stores', `cs.{${storeFilter}}`);
        }
        if (debouncedSearch) {
          const safe = debouncedSearch.replace(/[,()]/g, ' ');
          params.set('or', `(name.ilike.*${safe}*,brand.ilike.*${safe}*)`);
        }

        if (sortBy === 'cheapest') params.set('order', 'min_price.asc,name.asc');
        else if (sortBy === 'loyalty') params.set('order', 'max_loyalty_saving.desc,min_price.asc');
        else if (sortBy === 'az') params.set('order', 'name.asc');
        else params.set('order', 'is_exclusive.asc,min_price.asc,name.asc');

        const PAGE_SIZE = 24;
        const from = pageIdx * PAGE_SIZE;
        const to = from + PAGE_SIZE - 1;

        const res = await fetch(`${base}/rest/v1/uk_grocery_products?${params.toString()}`, {
          headers: sbAuthHeaders(key, {
            Range: `${from}-${to}`,
            Prefer: 'count=exact',
          }),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const rows = (await res.json()) as SupabaseProductRow[];
        const mapped = rows.map(mapSupabaseRow);

        const contentRange = res.headers.get('content-range') || '';
        const totalMatch = contentRange.match(/\/(\d+)$/);
        if (totalMatch) {
          const exact = parseInt(totalMatch[1], 10);
          setSbTotalCount(exact);
          if (
            category === 'All' &&
            brandFilter === 'all' &&
            storeFilter === 'all' &&
            !promoOnly &&
            !debouncedSearch
          ) {
            setSbCatalogTotal(exact);
          }
        }

        setSbProducts((prev) => (append ? [...prev, ...mapped] : mapped));
        setSbHydratedMap((prev) => {
          const next = { ...prev };
          for (const p of mapped) next[p.id] = p;
          return next;
        });
        setSbPage(pageIdx);
      } catch (err) {
        showToast(
          `Supabase query failed (${err instanceof Error ? err.message : 'error'}) — check URL & anon key`
        );
      } finally {
        setSbLoading(false);
        setLoadingFeed(false);
      }
    },
    [
      isSupabaseActive,
      sbUrl,
      sbAnonKey,
      category,
      brandFilter,
      storeFilter,
      promoOnly,
      promoStoreFilter,
      debouncedSearch,
      sortBy,
      showToast,
    ]
  );

  // Fetch Supabase meta & initial page whenever filters or connection change
  useEffect(() => {
    if (!isSupabaseActive) return;
    querySupabaseProducts(0, false);
  }, [isSupabaseActive, querySupabaseProducts]);

  useEffect(() => {
    if (!isSupabaseActive) return;
    const base = sbUrl.trim().replace(/\/+$/, '');
    const key = sbAnonKey.trim();
    fetch(`${base}/rest/v1/uk_grocery_meta?id=eq.main&select=*`, {
      headers: sbAuthHeaders(key),
    })
      .then((r) => (r.ok ? r.json() : []))
      .then((rows) => {
        const meta = rows?.[0];
        if (meta) {
          setSbCatalogTotal(Number(meta.total_products) || 0);
          setFeed((prev) => ({
            ...prev,
            lastUpdated: meta.last_updated || prev.lastUpdated,
            updateSchedule: meta.update_schedule || prev.updateSchedule,
          }));
        }
      })
      .catch(() => {});
  }, [isSupabaseActive, sbUrl, sbAnonKey]);

  // Hydrate any cart / saved order IDs from Supabase that aren't currently in memory
  useEffect(() => {
    if (!isSupabaseActive) return;
    const needed = new Set<string>(Object.keys(cart));
    for (const o of savedOrders) {
      for (const it of o.items) needed.add(it.productId);
    }
    const missingIds = Array.from(needed).filter(
      (id) => !id.startsWith('custom-') && !sbHydratedMap[id]
    );
    if (missingIds.length === 0) return;

    const base = sbUrl.trim().replace(/\/+$/, '');
    const key = sbAnonKey.trim();
    const inList = missingIds.slice(0, 100).map((id) => `"${id}"`).join(',');
    fetch(
      `${base}/rest/v1/uk_grocery_products?id=in.(${encodeURIComponent(
        inList
      )})&select=id,name,brand,is_branded,is_exclusive,category,unit,emoji,search_query,image_url,prices`,
      { headers: sbAuthHeaders(key) }
    )
      .then((r) => (r.ok ? r.json() : []))
      .then((rows: SupabaseProductRow[]) => {
        if (!rows?.length) return;
        setSbHydratedMap((prev) => {
          const next = { ...prev };
          for (const r of rows) next[r.id] = mapSupabaseRow(r);
          return next;
        });
      })
      .catch(() => {});
  }, [isSupabaseActive, sbUrl, sbAnonKey, cart, savedOrders, sbHydratedMap]);

  // Fetch latest daily JSON feed on mount & manual refresh
  const refreshPrices = useCallback(
    async (silent = false) => {
      setRefreshing(true);
      try {
        const res = await fetch(`/data/uk-grocery-prices.json?t=${Date.now()}`, {
          cache: 'no-store',
        });
        if (res.ok) {
          const data = (await res.json()) as PriceFeed;
          if (data?.products?.length) {
            setFeed(data);
            if (!silent) showToast('Prices refreshed from daily UK feed!');
          }
        } else if (!silent) {
          showToast('Using latest bundled daily UK prices');
        }
      } catch {
        if (!silent) showToast('Offline — using cached daily UK prices');
      } finally {
        setRefreshing(false);
        setLoadingFeed(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    refreshPrices(true);
  }, [refreshPrices]);

  const stores = feed.stores;
  const storeMap = useMemo(() => {
    const m = {} as Record<StoreId, StoreInfo>;
    for (const s of stores) m[s.id] = s;
    return m;
  }, [stores]);

  // Merge feed products (or Supabase hydrated products) + custom products + local price overrides
  const applyOverrides = useCallback(
    (prod: GroceryProduct): GroceryProduct => {
      const ov = priceOverrides[prod.id];
      if (!ov) return prod;
      const nextPrices = { ...prod.prices };
      for (const sId of Object.keys(ov) as StoreId[]) {
        const patch = ov[sId];
        if (patch === null) {
          nextPrices[sId] = null;
        } else if (patch) {
          nextPrices[sId] = {
            ...(nextPrices[sId] || {}),
            regular: patch.regular,
            ...(patch.loyalty !== undefined
              ? { loyalty: patch.loyalty, loyaltyTag: storeMap[sId]?.loyaltyName }
              : { loyalty: undefined }),
            ...(patch.promo !== undefined ? { promo: patch.promo || undefined } : {}),
          };
        }
      }
      return { ...prod, prices: nextPrices };
    },
    [priceOverrides, storeMap]
  );

  const allProducts = useMemo<GroceryProduct[]>(() => {
    const baseList = isSupabaseActive
      ? Object.values(sbHydratedMap)
      : feed.products;
    return [...baseList, ...customProducts].map(applyOverrides);
  }, [isSupabaseActive, sbHydratedMap, feed.products, customProducts, applyOverrides]);

  const displayProducts = useMemo<GroceryProduct[]>(() => {
    if (!isSupabaseActive) return [];
    const customMatching = customProducts
      .filter((p) => {
        if (category !== 'All' && p.category !== category) return false;
        if (debouncedSearch && !p.name.toLowerCase().includes(debouncedSearch.toLowerCase())) {
          return false;
        }
        return true;
      })
      .map(applyOverrides);
    return [...customMatching, ...sbProducts.map(applyOverrides)];
  }, [isSupabaseActive, sbProducts, customProducts, category, debouncedSearch, applyOverrides]);

  const productMap = useMemo(() => {
    const m = new Map<string, GroceryProduct>();
    for (const p of allProducts) m.set(p.id, p);
    return m;
  }, [allProducts]);

  // Loyalty mode summary
  const loyaltyMode: 'all' | 'none' | 'custom' = useMemo(() => {
    const cardStores = stores.filter((s) => s.hasLoyaltyCard);
    const onCount = cardStores.filter((s) => loyaltyCards[s.id]).length;
    if (onCount === cardStores.length) return 'all';
    if (onCount === 0) return 'none';
    return 'custom';
  }, [stores, loyaltyCards]);

  const loyaltyModeLabel = useMemo(() => {
    if (loyaltyMode === 'all') return 'All Loyalty Cards ON';
    if (loyaltyMode === 'none') return 'Non-Loyalty (Standard)';
    const active = stores
      .filter((s) => s.hasLoyaltyCard && loyaltyCards[s.id])
      .map((s) => s.loyaltyName);
    return `Custom (${active.join(', ')})`;
  }, [loyaltyMode, stores, loyaltyCards]);

  // Effective price for a product at a store (returns null if NOT stocked at that store)
  const getEffectivePrice = useCallback(
    (product: GroceryProduct, storeId: StoreId, cards: LoyaltyCardsMap = loyaltyCards) => {
      const p = product.prices[storeId];
      if (!p) return null;
      const useLoyalty = Boolean(cards[storeId] && p.loyalty !== undefined && p.loyalty < p.regular);
      const effective = useLoyalty ? p.loyalty! : p.regular;
      return {
        effective,
        regular: p.regular,
        usedLoyalty: useLoyalty,
        saving: useLoyalty ? Number((p.regular - p.loyalty!).toFixed(2)) : 0,
        loyaltyTag: p.loyaltyTag || storeMap[storeId]?.loyaltyName,
      };
    },
    [loyaltyCards, storeMap]
  );

  // Cheapest available store + availability count + active promos for a product
  const getProductSummary = useCallback(
    (product: GroceryProduct, cards: LoyaltyCardsMap = loyaltyCards) => {
      let bestStore: StoreId | null = null;
      let bestPrice = Infinity;
      let maxLoyaltySaving = 0;
      const availableStores: StoreId[] = [];
      const activePromos: { storeId: StoreId; label: string }[] = [];

      for (const s of stores) {
        const res = getEffectivePrice(product, s.id, cards);
        if (!res) continue;
        availableStores.push(s.id);
        if (res.effective < bestPrice) {
          bestPrice = res.effective;
          bestStore = s.id;
        }
        const p = product.prices[s.id];
        if (p?.promo) {
          activePromos.push({ storeId: s.id, label: p.promo });
        }
        if (p?.loyalty !== undefined && p.regular - p.loyalty > maxLoyaltySaving) {
          maxLoyaltySaving = Number((p.regular - p.loyalty).toFixed(2));
        }
      }
      return { bestStore, bestPrice, maxLoyaltySaving, availableStores, activePromos };
    },
    [stores, getEffectivePrice, loyaltyCards]
  );

  // Count how many items have promos today
  const promoProductCount = useMemo(() => {
    return allProducts.filter((p) => stores.some((s) => Boolean(p.prices[s.id]?.promo))).length;
  }, [allProducts, stores]);

  // Filtered & sorted catalog
  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = allProducts.filter((p) => {
      if (category !== 'All' && p.category !== category) return false;
      if (brandFilter === 'branded' && !p.isBranded) return false;
      if (brandFilter === 'exclusive' && !p.isExclusive) return false;
      if (brandFilter === 'own' && p.isBranded) return false;
      if (storeFilter === 'multi') {
        const stocked = stores.filter((s) => Boolean(p.prices[s.id])).length;
        if (stocked < 2) return false;
      } else if (storeFilter !== 'all') {
        if (!p.prices[storeFilter]) return false;
      }
      if (promoOnly) {
        if (promoStoreFilter === 'all') {
          const hasAnyPromo = stores.some((s) => Boolean(p.prices[s.id]?.promo));
          if (!hasAnyPromo) return false;
        } else {
          if (!p.prices[promoStoreFilter]?.promo) return false;
        }
      }
      if (
        q &&
        !p.name.toLowerCase().includes(q) &&
        !(p.brand || '').toLowerCase().includes(q) &&
        !p.category.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });

    if (sortBy === 'cheapest') {
      list = [...list].sort(
        (a, b) => getProductSummary(a).bestPrice - getProductSummary(b).bestPrice
      );
    } else if (sortBy === 'loyalty') {
      list = [...list].sort(
        (a, b) =>
          getProductSummary(b).maxLoyaltySaving - getProductSummary(a).maxLoyaltySaving
      );
    } else if (sortBy === 'az') {
      list = [...list].sort((a, b) => a.name.localeCompare(b.name));
    } else if (sortBy === 'incart') {
      list = [...list].sort((a, b) => (cart[b.id] || 0) - (cart[a.id] || 0));
    }
    return list;
  }, [allProducts, stores, search, category, brandFilter, storeFilter, promoOnly, promoStoreFilter, sortBy, getProductSummary, cart]);

  // Cart item list
  const cartEntries = useMemo(() => {
    return Object.entries(cart)
      .filter(([, qty]) => qty > 0)
      .map(([id, qty]) => ({ product: productMap.get(id), qty }))
      .filter((e): e is { product: GroceryProduct; qty: number } => Boolean(e.product));
  }, [cart, productMap]);

  const totalItemCount = useMemo(
    () => cartEntries.reduce((sum, e) => sum + e.qty, 0),
    [cartEntries]
  );

  // Auto-calculated totals across ALL 7 stores (tracking missing/unavailable items!)
  const storeTotals = useMemo(() => {
    const rows = stores.map((store) => {
      let total = 0;
      let regularTotal = 0;
      let loyaltySavings = 0;
      let availableLines = 0;
      const missingItems: GroceryProduct[] = [];

      for (const { product, qty } of cartEntries) {
        const res = getEffectivePrice(product, store.id, loyaltyCards);
        if (!res) {
          missingItems.push(product);
          continue;
        }
        availableLines++;
        total += res.effective * qty;
        regularTotal += res.regular * qty;
        loyaltySavings += res.saving * qty;
      }

      return {
        store,
        total: Number(total.toFixed(2)),
        regularTotal: Number(regularTotal.toFixed(2)),
        loyaltySavings: Number(loyaltySavings.toFixed(2)),
        availableLines,
        missingItems,
        hasAllItems: missingItems.length === 0 && cartEntries.length > 0,
      };
    });

    // Sort: full-stock stores first (cheapest to priciest), then partial-stock stores (fewest missing, then cheapest)
    return rows.sort((a, b) => {
      if (a.missingItems.length !== b.missingItems.length) {
        return a.missingItems.length - b.missingItems.length;
      }
      return a.total - b.total;
    });
  }, [stores, cartEntries, getEffectivePrice, loyaltyCards]);

  // Compare cheapest FULL-STOCK store WITH all loyalty vs WITHOUT any loyalty
  const loyaltyImpact = useMemo(() => {
    if (cartEntries.length === 0) return null;
    const calcBest = (cards: LoyaltyCardsMap) => {
      let bestStore: StoreInfo | null = null;
      let bestTotal = Infinity;
      for (const s of stores) {
        let sum = 0;
        let ok = true;
        for (const { product, qty } of cartEntries) {
          const res = getEffectivePrice(product, s.id, cards);
          if (!res) {
            ok = false;
            break;
          }
          sum += res.effective * qty;
        }
        if (ok && sum < bestTotal) {
          bestTotal = sum;
          bestStore = s;
        }
      }
      return bestStore ? { store: bestStore, total: Number(bestTotal.toFixed(2)) } : null;
    };
    return { withAll: calcBest(DEFAULT_LOYALTY), withNone: calcBest(ALL_LOYALTY_OFF) };
  }, [cartEntries, stores, getEffectivePrice]);

  // Split-shop optimal total (covers 100% of items, including store exclusives!)
  const splitShop = useMemo(() => {
    let total = 0;
    let savings = 0;
    const items: OrderLineItem[] = [];
    for (const { product, qty } of cartEntries) {
      const { bestStore } = getProductSummary(product, loyaltyCards);
      if (!bestStore) continue;
      const res = getEffectivePrice(product, bestStore, loyaltyCards);
      if (!res) continue;
      total += res.effective * qty;
      savings += res.saving * qty;
      items.push({
        productId: product.id,
        name: product.name,
        brand: product.brand,
        imageUrl: product.imageUrl,
        unit: product.unit,
        emoji: product.emoji,
        searchQuery: product.searchQuery,
        qty,
        storeId: bestStore,
        unitPrice: res.effective,
        regularUnitPrice: res.regular,
        usedLoyalty: res.usedLoyalty,
        loyaltyTag: res.loyaltyTag,
      });
    }
    return {
      total: Number(total.toFixed(2)),
      savings: Number(savings.toFixed(2)),
      items,
    };
  }, [cartEntries, getProductSummary, getEffectivePrice, loyaltyCards]);

  // Cart mutations
  const setQty = (productId: string, delta: number) => {
    setCart((prev) => {
      const nextQty = (prev[productId] || 0) + delta;
      if (nextQty <= 0) {
        const copy = { ...prev };
        delete copy[productId];
        return copy;
      }
      return { ...prev, [productId]: nextQty };
    });
  };

  // Place Order → builds Order Reference & auto-saves to Saved Previous Orders
  const placeOrder = (target: StoreId | 'split') => {
    if (cartEntries.length === 0) return;

    const id = makeOrderRef();
    const nowIso = new Date().toISOString();
    let items: OrderLineItem[] = [];
    let total = 0;
    let savings = 0;
    let label = '';

    if (target === 'split') {
      items = splitShop.items;
      total = splitShop.total;
      savings = splitShop.savings;
      label = `Split Shop (${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })})`;
    } else {
      const store = storeMap[target];
      label = `${store.name} Shop (${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })})`;
      for (const { product, qty } of cartEntries) {
        const res = getEffectivePrice(product, target, loyaltyCards);
        if (!res) continue; // skip unavailable items at this single store
        total += res.effective * qty;
        savings += res.saving * qty;
        items.push({
          productId: product.id,
          name: product.name,
          brand: product.brand,
          imageUrl: product.imageUrl,
          unit: product.unit,
          emoji: product.emoji,
          searchQuery: product.searchQuery,
          qty,
          storeId: target,
          unitPrice: res.effective,
          regularUnitPrice: res.regular,
          usedLoyalty: res.usedLoyalty,
          loyaltyTag: res.loyaltyTag,
        });
      }
      if (items.length === 0) {
        showToast(`None of your cart items are stocked at ${store.name}`);
        return;
      }
      total = Number(total.toFixed(2));
      savings = Number(savings.toFixed(2));
    }

    const newOrder: SavedOrder = {
      id,
      label,
      createdAt: nowIso,
      mode: target === 'split' ? 'split-shop' : 'single-store',
      storeId: target,
      loyaltyModeLabel,
      loyaltySnapshot: { ...loyaltyCards },
      originalTotal: total,
      originalSavings: savings,
      items,
      checkedIds: [],
    };

    setSavedOrders((prev) => [newOrder, ...prev]);
    setActiveOrderId(id);
    setActiveTab('order');
    showToast(`Order ${id} created & saved to Previous Orders!`);
  };

  // Save current cart as reusable template
  const saveCartAsList = () => {
    if (cartEntries.length === 0) return;
    const name = window.prompt(
      'Name this saved grocery list (e.g. "Weekly Essentials"):',
      `Weekly Essentials (${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })})`
    );
    if (!name) return;

    const id = makeOrderRef();
    const useSplit = !storeTotals[0]?.hasAllItems;
    const items: OrderLineItem[] = useSplit
      ? splitShop.items
      : cartEntries.map(({ product, qty }) => {
          const targetStore = storeTotals[0].store.id;
          const res = getEffectivePrice(product, targetStore, loyaltyCards)!;
          return {
            productId: product.id,
            name: product.name,
            brand: product.brand,
            imageUrl: product.imageUrl,
            unit: product.unit,
            emoji: product.emoji,
            searchQuery: product.searchQuery,
            qty,
            storeId: targetStore,
            unitPrice: res.effective,
            regularUnitPrice: res.regular,
            usedLoyalty: res.usedLoyalty,
            loyaltyTag: res.loyaltyTag,
          };
        });

    const saved: SavedOrder = {
      id,
      label: name.trim(),
      createdAt: new Date().toISOString(),
      mode: 'saved-list',
      storeId: useSplit ? 'split' : storeTotals[0].store.id,
      loyaltyModeLabel,
      loyaltySnapshot: { ...loyaltyCards },
      originalTotal: useSplit ? splitShop.total : storeTotals[0].total,
      originalSavings: useSplit ? splitShop.savings : storeTotals[0].loyaltySavings,
      items,
      checkedIds: [],
    };

    setSavedOrders((prev) => [saved, ...prev]);
    showToast(`Saved "${saved.label}" to Saved Orders!`);
  };

  // Reorder saved order into cart (1-click, no re-adding!)
  const loadOrderToCart = (order: SavedOrder, merge: boolean) => {
    setCart((prev) => {
      const next: CartMap = merge ? { ...prev } : {};
      for (const item of order.items) {
        next[item.productId] = (next[item.productId] || 0) + item.qty;
      }
      return next;
    });
    setActiveTab('cart');
    showToast(
      merge
        ? `Merged ${order.items.length} items from "${order.label}" into cart!`
        : `Loaded "${order.label}" into cart — all 7 stores updated!`
    );
  };

  // Recalculate saved order at TODAY's live prices
  const getSavedOrderTodayTotal = useCallback(
    (order: SavedOrder) => {
      let total = 0;
      for (const item of order.items) {
        const prod = productMap.get(item.productId);
        if (!prod) {
          total += item.unitPrice * item.qty;
          continue;
        }
        const targetStore: StoreId | null =
          order.storeId === 'split'
            ? getProductSummary(prod, loyaltyCards).bestStore
            : (order.storeId as StoreId);
        if (!targetStore) {
          total += item.unitPrice * item.qty;
          continue;
        }
        const res = getEffectivePrice(prod, targetStore, loyaltyCards);
        total += (res ? res.effective : item.unitPrice) * item.qty;
      }
      return Number(total.toFixed(2));
    },
    [productMap, getProductSummary, getEffectivePrice, loyaltyCards]
  );

  const activeOrder = useMemo(
    () => savedOrders.find((o) => o.id === activeOrderId) || savedOrders[0] || null,
    [savedOrders, activeOrderId]
  );

  const toggleOrderCheck = (orderId: string, productId: string) => {
    setSavedOrders((prev) =>
      prev.map((o) => {
        if (o.id !== orderId) return o;
        const exists = o.checkedIds.includes(productId);
        return {
          ...o,
          checkedIds: exists
            ? o.checkedIds.filter((x) => x !== productId)
            : [...o.checkedIds, productId],
        };
      })
    );
  };

  const copyOrderChecklist = (order: SavedOrder) => {
    const storeTitle =
      order.storeId === 'split' ? 'Split Shop (Best Store per Item)' : storeMap[order.storeId]?.name;
    const lines = [
      `UK Basket Order Reference: ${order.id}`,
      `List: ${order.label}`,
      `Store: ${storeTitle} | ${order.loyaltyModeLabel}`,
      `Date: ${formatDateTime(order.createdAt)}`,
      '----------------------------------------',
      ...order.items.map((it) => {
        const done = order.checkedIds.includes(it.productId) ? '[x]' : '[ ]';
        const storeTag = order.storeId === 'split' ? ` (${storeMap[it.storeId]?.shortName})` : '';
        const lTag = it.usedLoyalty && it.loyaltyTag ? ` [${it.loyaltyTag}]` : '';
        return `${done} ${it.qty}x ${it.name} (${it.unit})${storeTag} — ${formatGBP(it.unitPrice * it.qty)}${lTag}`;
      }),
      '----------------------------------------',
      `Estimated Total: ${formatGBP(order.originalTotal)}`,
    ];
    navigator.clipboard.writeText(lines.join('\n')).then(() => {
      showToast('Order checklist copied to clipboard!');
    });
  };

  // Add custom product (blank store price = Not available at that store)
  const handleAddCustomProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItemName.trim()) return;

    const prices = {} as Record<StoreId, StorePrice | null>;
    let stockedCount = 0;
    for (const s of stores) {
      const rawStr = newItemPrices[s.id]?.trim();
      const val = rawStr ? parseFloat(rawStr) : NaN;
      if (Number.isFinite(val) && val > 0) {
        prices[s.id] = { regular: Number(val.toFixed(2)) };
        stockedCount++;
      } else {
        prices[s.id] = null;
      }
    }
    if (stockedCount === 0) {
      showToast('Enter a price for at least 1 supermarket');
      return;
    }

    const custom: GroceryProduct = {
      id: `custom-${Date.now()}`,
      name: newItemName.trim(),
      brand: newItemBrand.trim() || 'Custom Brand',
      isBranded: Boolean(newItemBrand.trim()),
      isExclusive: stockedCount === 1,
      imageUrl: newItemImageUrl.trim() || undefined,
      unit: newItemUnit.trim() || '1 pack',
      category: newItemCategory,
      emoji: newItemEmoji || '🛒',
      searchQuery: newItemName.trim(),
      prices,
      isCustom: true,
    };

    setCustomProducts((prev) => [custom, ...prev]);
    setCart((prev) => ({ ...prev, [custom.id]: 1 }));
    setNewItemName('');
    setNewItemBrand('');
    setNewItemImageUrl('');
    setShowAddCustom(false);
    showToast(`Added "${custom.name}" and placed 1 in your cart!`);
  };

  // Save inline price edit (or mark Not available)
  const savePriceEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPrice) return;

    if (editingPrice.unavailable) {
      setPriceOverrides((prev) => ({
        ...prev,
        [editingPrice.product.id]: {
          ...(prev[editingPrice.product.id] || {}),
          [editingPrice.store.id]: null,
        },
      }));
      showToast(`Marked ${editingPrice.product.name} unavailable at ${editingPrice.store.shortName}`);
      setEditingPrice(null);
      return;
    }

    const reg = parseFloat(editingPrice.regular);
    const loy = editingPrice.loyalty.trim() ? parseFloat(editingPrice.loyalty) : undefined;
    const promoText = editingPrice.promo.trim();
    if (!Number.isFinite(reg) || reg <= 0) return;

    setPriceOverrides((prev) => ({
      ...prev,
      [editingPrice.product.id]: {
        ...(prev[editingPrice.product.id] || {}),
        [editingPrice.store.id]: {
          regular: Number(reg.toFixed(2)),
          ...(loy !== undefined && Number.isFinite(loy) && loy > 0 && loy < reg
            ? { loyalty: Number(loy.toFixed(2)) }
            : {}),
          promo: promoText || '',
        },
      },
    }));
    showToast(`Updated ${editingPrice.store.shortName} price for ${editingPrice.product.name}`);
    setEditingPrice(null);
  };

  const resetPriceEdit = () => {
    if (!editingPrice) return;
    setPriceOverrides((prev) => {
      const next = { ...prev };
      if (next[editingPrice.product.id]) {
        const copy = { ...next[editingPrice.product.id] };
        delete copy[editingPrice.store.id];
        if (Object.keys(copy).length === 0) delete next[editingPrice.product.id];
        else next[editingPrice.product.id] = copy;
      }
      return next;
    });
    showToast('Restored daily feed price');
    setEditingPrice(null);
  };

  // Export / Import Saved Orders JSON backup
  const exportBackup = () => {
    const blob = new Blob(
      [JSON.stringify({ savedOrders, customProducts, priceOverrides }, null, 2)],
      { type: 'application/json' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `uk-basket-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Exported saved orders & custom items!');
  };

  const importBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (Array.isArray(parsed.savedOrders)) setSavedOrders(parsed.savedOrders);
        if (Array.isArray(parsed.customProducts)) setCustomProducts(parsed.customProducts);
        if (parsed.priceOverrides) setPriceOverrides(parsed.priceOverrides);
        showToast('Backup imported successfully!');
      } catch {
        showToast('Invalid backup JSON file');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const fullStockStores = storeTotals.filter((r) => r.hasAllItems);
  const cheapestFullStore = fullStockStores[0] || null;
  const priciestFullStore = fullStockStores[fullStockStores.length - 1] || null;

  return (
    <div className="gc-page">
      {toast && <div className="gc-toast">{toast}</div>}

      {/* ── Top Bar ── */}
      <div className="gc-topbar">
        <Link to="/" className="gc-back-link">
          <ArrowLeft size={16} /> Back to haz.
        </Link>

        <div className="gc-sync-bar">
          <div className="gc-sync-pill" title={feed.updateSchedule}>
            <span className="gc-sync-dot" />
            <span>
              {isSupabaseActive ? 'Supabase DB' : 'Daily Feed'}: {formatDateTime(feed.lastUpdated)}
            </span>
          </div>
          <button
            className="gc-btn gc-btn-ghost gc-btn-sm"
            onClick={() => setShowDbModal(true)}
            title="Connect Supabase for 30,000+ server-side UK products"
          >
            <Database size={14} /> {isSupabaseActive ? 'Supabase ON' : 'Connect Supabase'}
          </button>
          <button
            className="gc-btn gc-btn-sm"
            onClick={() => (isSupabaseActive ? querySupabaseProducts(0, false) : refreshPrices(false))}
            disabled={refreshing || sbLoading}
          >
            <RefreshCw size={14} className={refreshing || sbLoading ? 'gc-spin' : ''} />
            {refreshing || sbLoading ? 'Updating…' : 'Refresh Prices'}
          </button>
        </div>
      </div>

      {/* ── Hero + Loyalty Toggle Panel ── */}
      <section className="gc-hero">
        <div className="gc-hero-head">
          <div>
            <h1 className="gc-title">🛒 UK Basket</h1>
            <p className="gc-subtitle">
              Compare branded items, store exclusives &amp; everyday staples across Asda, Tesco,
              Tesco Express, Sainsbury&apos;s, Aldi, Lidl &amp; Waitrose. See immediately which stores
              don&apos;t stock a brand, add items once to compare all 7 baskets, and reorder saved
              shops in 1 click.
            </p>
            <div className="gc-store-badges">
              {stores.map((s) => (
                <span key={s.id} className="gc-store-chip">
                  <span className="gc-store-dot" style={{ background: s.color }} />
                  {s.name}
                </span>
              ))}
            </div>
          </div>
        </div>

        <div className="gc-disclaimer" role="note">
          <AlertTriangle size={16} />
          <span>
            <strong>Price Accuracy Notice:</strong> Prices shown are estimated daily guide prices
            and <strong>will not always match actual in-store or checkout prices</strong> due to
            local branch variations (especially Tesco Express), stock changes, and short-term
            promotions. Tap any price cell to edit it for your local branch, or verify live prices
            via the store links in your Order Reference.
          </span>
        </div>

        {/* Loyalty vs Non-Loyalty Controls */}
        <div className="gc-loyalty-panel">
          <div className="gc-loyalty-top">
            <div className="gc-loyalty-label">
              <Tag size={16} color="#a8d8ea" />
              <span>Loyalty Pricing Mode:</span>
              <span style={{ color: '#c084fc' }}>{loyaltyModeLabel}</span>
            </div>

            <div className="gc-segmented">
              <button
                className={`gc-seg-btn ${loyaltyMode === 'all' ? 'active' : ''}`}
                onClick={() => setLoyaltyCards({ ...DEFAULT_LOYALTY })}
              >
                Loyalty ON
              </button>
              <button
                className={`gc-seg-btn ${loyaltyMode === 'none' ? 'active' : ''}`}
                onClick={() => setLoyaltyCards({ ...ALL_LOYALTY_OFF })}
              >
                Non-Loyalty
              </button>
            </div>
          </div>

          <div className="gc-card-toggles">
            {stores.map((s) => {
              if (!s.hasLoyaltyCard) {
                return (
                  <span key={s.id} className="gc-card-pill static">
                    <span className="gc-store-dot" style={{ background: s.color }} />
                    {s.shortName}: {s.loyaltyName} (No card needed)
                  </span>
                );
              }
              const isOn = loyaltyCards[s.id];
              return (
                <button
                  key={s.id}
                  className={`gc-card-pill ${isOn ? 'on' : ''}`}
                  onClick={() =>
                    setLoyaltyCards((prev) => ({ ...prev, [s.id]: !prev[s.id] }))
                  }
                  title={`Toggle ${s.loyaltyName} pricing for ${s.name}`}
                >
                  <span className="gc-store-dot" style={{ background: s.color }} />
                  {s.shortName} · {s.loyaltyName}: {isOn ? 'ON' : 'OFF'}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* ── Navigation Tabs ── */}
      <nav className="gc-tabs">
        <button
          className={`gc-tab ${activeTab === 'browse' ? 'active' : ''}`}
          onClick={() => setActiveTab('browse')}
        >
          <Store size={16} /> Catalog (
          {(isSupabaseActive ? sbCatalogTotal || sbTotalCount : allProducts.length).toLocaleString()}
          )
        </button>
        <button
          className={`gc-tab ${activeTab === 'cart' ? 'active' : ''}`}
          onClick={() => setActiveTab('cart')}
        >
          <ShoppingCart size={16} /> Multi-Store Cart
          {totalItemCount > 0 && <span className="gc-tab-badge">{totalItemCount}</span>}
        </button>
        <button
          className={`gc-tab ${activeTab === 'order' ? 'active' : ''}`}
          onClick={() => setActiveTab('order')}
        >
          <ClipboardCheck size={16} /> Place Order / Ref
        </button>
        <button
          className={`gc-tab ${activeTab === 'saved' ? 'active' : ''}`}
          onClick={() => setActiveTab('saved')}
        >
          <History size={16} /> Saved Orders
          {savedOrders.length > 0 && <span className="gc-tab-badge">{savedOrders.length}</span>}
        </button>
      </nav>

      {/* =======================================================
          TAB 1: BROWSE & COMPARE
      ======================================================= */}
      {activeTab === 'browse' && (
        <div>
          <div className="gc-controls">
            <div className="gc-search-wrap">
              <Search size={16} className="gc-search-icon" />
              <input
                className="gc-input"
                type="text"
                placeholder="Search Lurpak, Heinz, Cathedral City, Aldi Norpak, milk..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

            <div className="gc-segmented">
              {(
                [
                  ['all', 'All'],
                  ['branded', 'Branded'],
                  ['exclusive', 'Store Exclusives'],
                  ['own', 'Own-Brand'],
                ] as [BrandFilter, string][]
              ).map(([val, lbl]) => (
                <button
                  key={val}
                  className={`gc-seg-btn ${brandFilter === val ? 'active' : ''}`}
                  onClick={() => setBrandFilter(val)}
                >
                  {lbl}
                </button>
              ))}
            </div>

            <select
              className="gc-select"
              value={storeFilter}
              onChange={(e) => setStoreFilter(e.target.value as StoreId | 'all' | 'multi')}
            >
              <option value="all">
                Store: All ({(isSupabaseActive ? sbCatalogTotal || sbTotalCount : allProducts.length).toLocaleString()})
              </option>
              <option value="multi">Multi-Store Compared</option>
              {stores.map((s) => (
                <option key={s.id} value={s.id}>
                  Stocked at {s.name}
                </option>
              ))}
            </select>

            <select
              className="gc-select"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            >
              <option value="default">Sort: Featured</option>
              <option value="cheapest">Sort: Cheapest First</option>
              <option value="loyalty">Sort: Biggest Loyalty Saving</option>
              <option value="incart">Sort: In Cart First</option>
              <option value="az">Sort: A – Z</option>
            </select>

            <button
              className={`gc-promo-filter-btn ${promoOnly ? 'active' : ''}`}
              onClick={() => {
                setPromoOnly((v) => !v);
                if (promoOnly) setPromoStoreFilter('all');
              }}
            >
              <Flame size={15} /> Today&apos;s Promos
              {!isSupabaseActive ? ` (${promoProductCount})` : ''}
            </button>

            {promoOnly && (
              <select
                className="gc-select"
                value={promoStoreFilter}
                onChange={(e) => setPromoStoreFilter(e.target.value as StoreId | 'all')}
              >
                <option value="all">Promos: All 7 Stores</option>
                {stores.map((s) => (
                  <option key={s.id} value={s.id}>
                    Promos at {s.name}
                  </option>
                ))}
              </select>
            )}

            <button className="gc-btn gc-btn-primary" onClick={() => setShowAddCustom(true)}>
              <Plus size={16} /> Add Custom Item
            </button>
          </div>

          <div className="gc-categories">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                className={`gc-cat-pill ${category === cat ? 'active' : ''}`}
                onClick={() => setCategory(cat)}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="gc-product-list">
            {(isSupabaseActive ? displayProducts : filteredProducts.slice(0, visibleCount)).map((product) => {
              const qty = cart[product.id] || 0;
              const { bestStore, bestPrice, maxLoyaltySaving, availableStores, activePromos } =
                getProductSummary(product);

              return (
                <article
                  key={product.id}
                  className={`gc-product-card ${qty > 0 ? 'in-cart' : ''}`}
                >
                  <div className="gc-product-head">
                    <div className="gc-product-meta">
                      <ProductThumb
                        imageUrl={product.imageUrl}
                        emoji={product.emoji}
                        alt={product.name}
                        brand={product.brand}
                        isBranded={product.isBranded}
                        isExclusive={product.isExclusive}
                        onPreview={() => setPreviewProduct(product)}
                      />
                      <div>
                        <div className="gc-product-name">
                          {product.name}{' '}
                          <span style={{ color: 'rgba(255,255,255,0.45)', fontWeight: 400, fontSize: '0.84rem' }}>
                            · {product.unit}
                          </span>
                        </div>
                        <div className="gc-product-sub">
                          <span
                            className={`gc-brand-pill ${
                              product.isExclusive
                                ? 'exclusive'
                                : product.isBranded
                                ? 'branded'
                                : 'own'
                            }`}
                          >
                            {product.isExclusive
                              ? `★ ${product.brand || 'Exclusive'}`
                              : product.isBranded
                              ? product.brand || 'Branded'
                              : 'Own-Brand'}
                          </span>
                          <span>{product.category}</span>
                          {bestStore && (
                            <span className="gc-best-badge">
                              Cheapest: {storeMap[bestStore]?.shortName} {formatGBP(bestPrice)}
                            </span>
                          )}
                          {availableStores.length < stores.length && (
                            <span className="gc-avail-badge">
                              {availableStores.length === 1
                                ? `Only at ${storeMap[availableStores[0]]?.name}`
                                : `Stocked at ${availableStores.length}/${stores.length} stores`}
                            </span>
                          )}
                          {maxLoyaltySaving > 0 && (
                            <span className="gc-loyalty-save-badge">
                              Save up to {formatGBP(maxLoyaltySaving)} w/ loyalty
                            </span>
                          )}
                          {activePromos.length > 0 && (
                            <span className="gc-promo-summary-badge">
                              <Flame size={12} /> Promo today:{' '}
                              {activePromos
                                .map((pr) => `${storeMap[pr.storeId]?.shortName} (${pr.label})`)
                                .join(' · ')}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div>
                      {qty === 0 ? (
                        <button
                          className="gc-btn gc-btn-emerald gc-btn-sm"
                          onClick={() => setQty(product.id, 1)}
                        >
                          <Plus size={15} /> Add to Cart
                        </button>
                      ) : (
                        <div className="gc-qty-control">
                          <button
                            className="gc-qty-btn"
                            onClick={() => setQty(product.id, -1)}
                            aria-label="Decrease quantity"
                          >
                            <Minus size={14} />
                          </button>
                          <span className="gc-qty-val">{qty}</span>
                          <button
                            className="gc-qty-btn"
                            onClick={() => setQty(product.id, 1)}
                            aria-label="Increase quantity"
                          >
                            <Plus size={14} />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* 7-Store Price Grid */}
                  <div className="gc-price-grid">
                    {stores.map((store) => {
                      const raw = product.prices[store.id];
                      const res = getEffectivePrice(product, store.id);
                      const isEdited =
                        priceOverrides[product.id] !== undefined &&
                        Object.prototype.hasOwnProperty.call(priceOverrides[product.id], store.id);

                      if (!raw || !res) {
                        return (
                          <div
                            key={store.id}
                            className="gc-price-cell unavailable"
                            onClick={() =>
                              setEditingPrice({
                                product,
                                store,
                                regular: '',
                                loyalty: '',
                                promo: '',
                                unavailable: true,
                              })
                            }
                            title={`Not stocked at ${store.name} (click to add local price)`}
                          >
                            <div className="gc-cell-store">
                              <span className="gc-cell-store-left">
                                <span className="gc-store-dot" style={{ background: store.color }} />
                                {store.shortName}
                              </span>
                              {isEdited && <span className="gc-cell-edited" title="Local override" />}
                            </div>
                            <div className="gc-cell-na">— Not available</div>
                            <span className="gc-cell-hint" style={{ opacity: 0.45 }}>
                              Not stocked
                            </span>
                          </div>
                        );
                      }

                      const isCheapest = Math.abs(res.effective - bestPrice) < 0.001;
                      const hasPromo = Boolean(raw.promo);

                      return (
                        <div
                          key={store.id}
                          className={`gc-price-cell ${isCheapest ? 'cheapest' : ''} ${hasPromo ? 'has-promo' : ''}`}
                          onClick={() =>
                            setEditingPrice({
                              product,
                              store,
                              regular: raw.regular.toFixed(2),
                              loyalty: raw.loyalty !== undefined ? raw.loyalty.toFixed(2) : '',
                              promo: raw.promo || '',
                              unavailable: false,
                            })
                          }
                          title="Click to edit local branch price or promo"
                        >
                          <div className="gc-cell-store">
                            <span className="gc-cell-store-left">
                              <span className="gc-store-dot" style={{ background: store.color }} />
                              {store.shortName}
                            </span>
                            {isEdited && <span className="gc-cell-edited" title="Local override" />}
                          </div>

                          <div className="gc-cell-price-row">
                            <span className="gc-cell-price">{formatGBP(res.effective)}</span>
                            {res.usedLoyalty && (
                              <span className="gc-cell-strike">{formatGBP(res.regular)}</span>
                            )}
                          </div>

                          {hasPromo ? (
                            <span className="gc-cell-promo-tag" title={`Today's promo at ${store.name}: ${raw.promo}`}>
                              🔥 {raw.promo}
                            </span>
                          ) : res.usedLoyalty && res.loyaltyTag ? (
                            <span className="gc-cell-tag">★ {res.loyaltyTag}</span>
                          ) : raw.loyalty !== undefined && raw.loyalty < raw.regular ? (
                            <span className="gc-cell-hint">
                              {formatGBP(raw.loyalty)} w/ {store.loyaltyName}
                            </span>
                          ) : (
                            <span className="gc-cell-hint" style={{ opacity: 0.45 }}>
                              Standard
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </article>
              );
            })}

            {isSupabaseActive && sbProducts.length < sbTotalCount && (
              <div style={{ textAlign: 'center', marginTop: '0.5rem' }}>
                <button
                  className="gc-btn gc-btn-primary"
                  disabled={sbLoading}
                  onClick={() => querySupabaseProducts(sbPage + 1, true)}
                >
                  {sbLoading
                    ? 'Loading more from Supabase…'
                    : `Load More (${sbProducts.length.toLocaleString()} of ${sbTotalCount.toLocaleString()} matches)`}
                </button>
              </div>
            )}

            {!isSupabaseActive && filteredProducts.length > visibleCount && (
              <div style={{ textAlign: 'center', marginTop: '0.5rem' }}>
                <button
                  className="gc-btn gc-btn-primary"
                  onClick={() => setVisibleCount((c) => c + 24)}
                >
                  Show More ({visibleCount} of {filteredProducts.length} shown)
                </button>
              </div>
            )}

            {(loadingFeed || sbLoading) && (isSupabaseActive ? displayProducts.length === 0 : allProducts.length === 0) && (
              <div className="gc-empty">
                <RefreshCw size={28} className="gc-spin" style={{ margin: '0 auto 0.75rem', opacity: 0.7 }} />
                <p>Loading UK supermarket catalog…</p>
              </div>
            )}

            {!loadingFeed && !sbLoading && (isSupabaseActive ? displayProducts.length === 0 : filteredProducts.length === 0) && (
              <div className="gc-empty">
                <p>No items match your current search/filter.</p>
                <div style={{ display: 'flex', gap: '0.6rem', justifyContent: 'center', marginTop: '0.85rem', flexWrap: 'wrap' }}>
                  <button
                    className="gc-btn gc-btn-primary"
                    onClick={() => {
                      setNewItemName(search);
                      setShowAddCustom(true);
                    }}
                  >
                    <Plus size={16} /> Add &ldquo;{search || 'New Item'}&rdquo; as Custom Item
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* =======================================================
          TAB 2: MULTI-STORE CART COMPARISON
      ======================================================= */}
      {activeTab === 'cart' && (
        <div>
          {cartEntries.length === 0 ? (
            <div className="gc-panel gc-empty">
              <ShoppingCart size={40} style={{ margin: '0 auto 0.75rem', opacity: 0.5 }} />
              <h3 style={{ color: '#fff', marginBottom: '0.4rem' }}>Your universal cart is empty</h3>
              <p>
                Add items once and we&apos;ll automatically calculate your total across all 7 UK
                supermarkets and flag any store that doesn&apos;t stock a brand.
              </p>
              <div style={{ display: 'flex', gap: '0.65rem', justifyContent: 'center', marginTop: '1rem', flexWrap: 'wrap' }}>
                <button className="gc-btn gc-btn-primary" onClick={() => setActiveTab('browse')}>
                  Browse Groceries
                </button>
                {savedOrders.length > 0 && (
                  <button className="gc-btn" onClick={() => setActiveTab('saved')}>
                    <History size={15} /> Load a Saved Order
                  </button>
                )}
              </div>
            </div>
          ) : (
            <>
              {/* Loyalty vs Non-Loyalty Comparison Banner */}
              <div className="gc-panel" style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontSize: '0.78rem', color: '#a8d8ea', fontWeight: 600 }}>
                    LOYALTY VS NON-LOYALTY SNAPSHOT
                  </div>
                  {loyaltyImpact?.withAll && loyaltyImpact?.withNone ? (
                    <div style={{ marginTop: '0.25rem', fontSize: '0.92rem' }}>
                      Best Full-Basket <strong>With Loyalty</strong>:{' '}
                      <span style={{ color: '#6ee7b7', fontWeight: 700 }}>
                        {loyaltyImpact.withAll.store.name} ({formatGBP(loyaltyImpact.withAll.total)})
                      </span>
                      {' · '}
                      <strong>Without Loyalty</strong>:{' '}
                      <span style={{ color: '#fde68a', fontWeight: 700 }}>
                        {loyaltyImpact.withNone.store.name} ({formatGBP(loyaltyImpact.withNone.total)})
                      </span>
                    </div>
                  ) : (
                    <div style={{ marginTop: '0.25rem', fontSize: '0.88rem', color: '#fde68a' }}>
                      Your cart includes store-exclusive items — use <strong>Smart Split-Shop</strong> below to cover 100% of items!
                    </div>
                  )}
                </div>
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  <button className="gc-btn gc-btn-sm" onClick={saveCartAsList}>
                    <Save size={14} /> Save Cart as List
                  </button>
                  <button
                    className="gc-btn gc-btn-danger gc-btn-sm"
                    onClick={() => {
                      setCart({});
                      showToast('Cart cleared');
                    }}
                  >
                    <Trash2 size={14} /> Clear Cart
                  </button>
                </div>
              </div>

              {/* 7-Store Ranked Totals */}
              <div className="gc-cart-grid">
                {storeTotals.map((row, idx) => {
                  const isWinner = row.hasAllItems && cheapestFullStore?.store.id === row.store.id;
                  const diff =
                    row.hasAllItems && cheapestFullStore
                      ? Number((row.total - cheapestFullStore.total).toFixed(2))
                      : null;

                  return (
                    <div
                      key={row.store.id}
                      className={`gc-store-total-card ${isWinner ? 'winner' : ''}`}
                      style={!row.hasAllItems ? { opacity: 0.85 } : undefined}
                    >
                      <div className="gc-store-total-head">
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700, color: '#fff' }}>
                          <span className="gc-store-dot" style={{ background: row.store.color, width: 10, height: 10 }} />
                          {row.store.name}
                        </div>
                        <span className="gc-rank-pill">
                          {isWinner
                            ? '#1 Cheapest Full'
                            : row.hasAllItems
                            ? `#${idx + 1} Full`
                            : `${row.availableLines}/${cartEntries.length} in stock`}
                        </span>
                      </div>

                      <div className="gc-big-total">
                        {row.availableLines === 0 ? 'N/A' : formatGBP(row.total)}
                      </div>

                      {!row.hasAllItems ? (
                        <div className="gc-missing-box">
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontWeight: 700, marginBottom: '0.2rem' }}>
                            <AlertTriangle size={13} /> Not available here ({row.missingItems.length}):
                          </div>
                          <div>
                            {row.missingItems
                              .slice(0, 3)
                              .map((m) => m.name)
                              .join(', ')}
                            {row.missingItems.length > 3
                              ? ` +${row.missingItems.length - 3} more`
                              : ''}
                          </div>
                        </div>
                      ) : (
                        <div className="gc-diff-row">
                          {isWinner && priciestFullStore && priciestFullStore.total > row.total ? (
                            <span style={{ color: '#6ee7b7', fontWeight: 600 }}>
                              Saves {formatGBP(priciestFullStore.total - row.total)} vs {priciestFullStore.store.shortName}
                            </span>
                          ) : diff !== null && diff > 0 ? (
                            <span>+{formatGBP(diff)} vs {cheapestFullStore?.store.shortName}</span>
                          ) : (
                            <span style={{ color: '#6ee7b7' }}>All {cartEntries.length} items in stock</span>
                          )}
                        </div>
                      )}

                      <div style={{ fontSize: '0.75rem', color: row.loyaltySavings > 0 ? '#fde68a' : 'rgba(255,255,255,0.45)' }}>
                        {row.loyaltySavings > 0
                          ? `★ Saved ${formatGBP(row.loyaltySavings)} with ${row.store.loyaltyName}`
                          : row.store.hasLoyaltyCard
                          ? loyaltyCards[row.store.id]
                            ? `${row.store.loyaltyName} active`
                            : `${row.store.loyaltyName} OFF (Standard)`
                          : 'Everyday Low Price (no card needed)'}
                      </div>

                      <button
                        className={`gc-btn ${isWinner ? 'gc-btn-emerald' : 'gc-btn-primary'} gc-btn-sm`}
                        style={{ marginTop: 'auto' }}
                        disabled={row.availableLines === 0}
                        onClick={() => placeOrder(row.store.id)}
                      >
                        <ClipboardCheck size={14} />{' '}
                        {row.availableLines === 0
                          ? 'No items stocked'
                          : row.hasAllItems
                          ? `Place Order at ${row.store.shortName}`
                          : `Partial Order (${row.availableLines}/${cartEntries.length})`}
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Split-Shop Optimizer */}
              <div className="gc-split-banner">
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', color: '#e9d5ff', fontWeight: 700, fontSize: '0.96rem' }}>
                    <Sparkles size={16} color="#c084fc" /> Smart Split-Shop Total: {formatGBP(splitShop.total)} (100% of items covered)
                  </div>
                  <div style={{ fontSize: '0.82rem', color: 'rgba(255,255,255,0.68)', marginTop: '0.2rem' }}>
                    {cheapestFullStore ? (
                      <>
                        Cherry-picking the cheapest supermarket for each item saves an extra{' '}
                        <strong style={{ color: '#6ee7b7' }}>
                          {formatGBP(Math.max(0, cheapestFullStore.total - splitShop.total))}
                        </strong>{' '}
                        compared to {cheapestFullStore.store.name}.
                      </>
                    ) : (
                      <>
                        Automatically assigns each branded or store-exclusive item to the cheapest
                        supermarket that actually stocks it.
                      </>
                    )}
                  </div>
                </div>
                <button className="gc-btn gc-btn-primary" onClick={() => placeOrder('split')}>
                  <ClipboardCheck size={15} /> Place Split Order
                </button>
              </div>

              {/* Cart Items Breakdown */}
              <div className="gc-panel">
                <div className="gc-panel-title">
                  <ShoppingCart size={18} color="#c084fc" /> Items in Cart ({totalItemCount})
                </div>
                {cartEntries.map(({ product, qty }) => {
                  const { bestStore, bestPrice, availableStores } = getProductSummary(product);
                  return (
                    <div key={product.id} className="gc-cart-item-row">
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem' }}>
                        <ProductThumb
                          imageUrl={product.imageUrl}
                          emoji={product.emoji}
                          alt={product.name}
                          brand={product.brand}
                          isBranded={product.isBranded}
                          isExclusive={product.isExclusive}
                          small
                        />
                        <div>
                          <div style={{ fontWeight: 600, color: '#fff', fontSize: '0.92rem' }}>
                            {product.name}{' '}
                            <span style={{ color: 'rgba(255,255,255,0.45)', fontWeight: 400 }}>
                              ({product.unit})
                            </span>
                          </div>
                          <div style={{ fontSize: '0.76rem', color: '#6ee7b7' }}>
                            {bestStore
                              ? `Best: ${storeMap[bestStore]?.shortName} ${formatGBP(bestPrice)} each · Line: ${formatGBP(bestPrice * qty)}`
                              : 'Not stocked'}
                            {availableStores.length < stores.length && (
                              <span style={{ color: '#fdba74', marginLeft: '0.45rem' }}>
                                ({availableStores.length}/7 stores)
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                        <div className="gc-qty-control">
                          <button className="gc-qty-btn" onClick={() => setQty(product.id, -1)}>
                            <Minus size={14} />
                          </button>
                          <span className="gc-qty-val">{qty}</span>
                          <button className="gc-qty-btn" onClick={() => setQty(product.id, 1)}>
                            <Plus size={14} />
                          </button>
                        </div>
                        <button
                          className="gc-btn gc-btn-danger gc-btn-sm"
                          onClick={() => setQty(product.id, -qty)}
                          aria-label="Remove item"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      {/* =======================================================
          TAB 3: PLACE ORDER / ORDER REFERENCE CHECKLIST
      ======================================================= */}
      {activeTab === 'order' && (
        <div>
          {!activeOrder ? (
            <div className="gc-panel gc-empty">
              <ClipboardCheck size={40} style={{ margin: '0 auto 0.75rem', opacity: 0.5 }} />
              <h3 style={{ color: '#fff', marginBottom: '0.4rem' }}>No active order reference yet</h3>
              <p>
                Add items to your cart and click <strong>&ldquo;Place Order&rdquo;</strong> on any
                store to generate an interactive shopping checklist with direct supermarket links.
              </p>
              <button
                className="gc-btn gc-btn-primary"
                style={{ marginTop: '1rem' }}
                onClick={() => setActiveTab('cart')}
              >
                Go to Multi-Store Cart
              </button>
            </div>
          ) : (
            <div className="gc-panel">
              <div className="gc-receipt-head">
                <div>
                  <div style={{ fontSize: '0.75rem', color: '#a8d8ea', fontWeight: 700, letterSpacing: '0.05em' }}>
                    ORDER REFERENCE · {activeOrder.id}
                  </div>
                  <h2 style={{ color: '#fff', fontSize: '1.35rem', marginTop: '0.25rem' }}>
                    {activeOrder.label}
                  </h2>
                  <div style={{ fontSize: '0.82rem', color: 'rgba(255,255,255,0.6)', marginTop: '0.25rem' }}>
                    Store:{' '}
                    <strong style={{ color: '#fff' }}>
                      {activeOrder.storeId === 'split'
                        ? 'Split Shop (Best Store per Item)'
                        : storeMap[activeOrder.storeId]?.name}
                    </strong>
                    {' · '}
                    {activeOrder.loyaltyModeLabel}
                    {' · '}
                    {formatDateTime(activeOrder.createdAt)}
                  </div>
                </div>

                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '1.7rem', fontWeight: 800, color: '#6ee7b7' }}>
                    {formatGBP(activeOrder.originalTotal)}
                  </div>
                  {activeOrder.originalSavings > 0 && (
                    <div style={{ fontSize: '0.76rem', color: '#fde68a' }}>
                      ★ Includes {formatGBP(activeOrder.originalSavings)} loyalty savings
                    </div>
                  )}
                </div>
              </div>

              <div className="gc-no-print" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.55rem', marginBottom: '1rem' }}>
                <button className="gc-btn gc-btn-sm" onClick={() => copyOrderChecklist(activeOrder)}>
                  <Copy size={14} /> Copy Checklist
                </button>
                <button className="gc-btn gc-btn-sm" onClick={() => window.print()}>
                  <Printer size={14} /> Print / Save PDF
                </button>
                <button
                  className="gc-btn gc-btn-emerald gc-btn-sm"
                  onClick={() => loadOrderToCart(activeOrder, false)}
                >
                  <RotateCcw size={14} /> Reorder to Cart
                </button>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', color: 'rgba(255,255,255,0.7)' }}>
                <span>
                  Shopping Progress: <strong>{activeOrder.checkedIds.length}</strong> /{' '}
                  {activeOrder.items.length} items ticked
                </span>
                <span>
                  {Math.round((activeOrder.checkedIds.length / Math.max(1, activeOrder.items.length)) * 100)}%
                </span>
              </div>
              <div className="gc-progress-track">
                <div
                  className="gc-progress-fill"
                  style={{
                    width: `${(activeOrder.checkedIds.length / Math.max(1, activeOrder.items.length)) * 100}%`,
                  }}
                />
              </div>

              <div>
                {activeOrder.items.map((item) => {
                  const checked = activeOrder.checkedIds.includes(item.productId);
                  const store = storeMap[item.storeId];
                  const storeSearchHref = `${store.searchUrl}${encodeURIComponent(item.searchQuery)}`;
                  const liveProd = productMap.get(item.productId);

                  return (
                    <div
                      key={`${item.productId}-${item.storeId}`}
                      className={`gc-check-item ${checked ? 'checked' : ''}`}
                    >
                      <label className="gc-check-left">
                        <input
                          type="checkbox"
                          className="gc-checkbox"
                          checked={checked}
                          onChange={() => toggleOrderCheck(activeOrder.id, item.productId)}
                        />
                        <ProductThumb
                          imageUrl={item.imageUrl || liveProd?.imageUrl}
                          emoji={item.emoji}
                          alt={item.name}
                          brand={item.brand || liveProd?.brand}
                          isBranded={liveProd?.isBranded}
                          isExclusive={liveProd?.isExclusive}
                          small
                        />
                        <div>
                          <div className="gc-check-name" style={{ fontWeight: 600, color: '#fff', fontSize: '0.92rem' }}>
                            {item.qty}× {item.name}{' '}
                            <span style={{ color: 'rgba(255,255,255,0.45)', fontWeight: 400 }}>
                              ({item.unit})
                            </span>
                          </div>
                          <div style={{ fontSize: '0.76rem', color: 'rgba(255,255,255,0.6)', display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginTop: '0.15rem' }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                              <span className="gc-store-dot" style={{ background: store.color }} />
                              {store.name}
                            </span>
                            <span>{formatGBP(item.unitPrice)} each</span>
                            {item.usedLoyalty && item.loyaltyTag && (
                              <span style={{ color: '#fde68a' }}>★ {item.loyaltyTag}</span>
                            )}
                          </div>
                        </div>
                      </label>

                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        <strong style={{ color: '#6ee7b7', fontSize: '0.95rem' }}>
                          {formatGBP(item.unitPrice * item.qty)}
                        </strong>
                        <a
                          href={storeSearchHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="gc-btn gc-btn-ghost gc-btn-sm gc-no-print"
                          title={`Open ${item.name} on ${store.name}`}
                        >
                          Open {store.shortName} <ExternalLink size={12} />
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* =======================================================
          TAB 4: SAVED PREVIOUS ORDERS & REORDER LISTS
      ======================================================= */}
      {activeTab === 'saved' && (
        <div>
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem' }}>
            <div style={{ fontSize: '0.88rem', color: 'rgba(255,255,255,0.68)' }}>
              Every placed order &amp; saved list is stored automatically so you can reorder next time
              in 1 click without re-adding items.
            </div>
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button className="gc-btn gc-btn-ghost gc-btn-sm" onClick={exportBackup}>
                <Download size={14} /> Export Backup
              </button>
              <label className="gc-btn gc-btn-ghost gc-btn-sm" style={{ cursor: 'pointer' }}>
                <Upload size={14} /> Import Backup
                <input type="file" accept="application/json" hidden onChange={importBackup} />
              </label>
            </div>
          </div>

          {savedOrders.length === 0 ? (
            <div className="gc-panel gc-empty">
              <History size={40} style={{ margin: '0 auto 0.75rem', opacity: 0.5 }} />
              <h3 style={{ color: '#fff', marginBottom: '0.4rem' }}>No saved orders yet</h3>
              <p>
                Place an order from your cart or click &ldquo;Save Cart as List&rdquo; — it will
                appear here for instant 1-click reordering next time.
              </p>
            </div>
          ) : (
            savedOrders.map((order) => {
              const todayTotal = getSavedOrderTodayTotal(order);
              const priceDiff = Number((todayTotal - order.originalTotal).toFixed(2));
              const totalUnits = order.items.reduce((s, i) => s + i.qty, 0);

              return (
                <div key={order.id} className="gc-saved-card">
                  <div className="gc-saved-top">
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                        <strong style={{ color: '#fff', fontSize: '1.02rem' }}>{order.label}</strong>
                        <span className="gc-rank-pill">{order.id}</span>
                        <span className="gc-rank-pill">
                          {order.storeId === 'split'
                            ? 'Split Shop'
                            : storeMap[order.storeId]?.name}
                        </span>
                      </div>
                      <div style={{ fontSize: '0.78rem', color: 'rgba(255,255,255,0.55)', marginTop: '0.25rem' }}>
                        {formatDateTime(order.createdAt)} · {totalUnits} items · {order.loyaltyModeLabel}
                      </div>
                    </div>

                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: '0.78rem', color: 'rgba(255,255,255,0.55)' }}>
                        Saved at {formatGBP(order.originalTotal)}
                      </div>
                      <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#6ee7b7' }}>
                        Today: {formatGBP(todayTotal)}{' '}
                        {priceDiff !== 0 && (
                          <span
                            style={{
                              fontSize: '0.75rem',
                              color: priceDiff < 0 ? '#34d399' : '#fca5a5',
                            }}
                          >
                            ({priceDiff > 0 ? '+' : ''}
                            {formatGBP(priceDiff)})
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="gc-saved-items-preview">
                    {order.items.slice(0, 8).map((it) => (
                      <span key={`${it.productId}-${it.storeId}`} className="gc-mini-chip">
                        {it.emoji} {it.qty}× {it.name}
                      </span>
                    ))}
                    {order.items.length > 8 && (
                      <span className="gc-mini-chip">+{order.items.length - 8} more</span>
                    )}
                  </div>

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                    <button
                      className="gc-btn gc-btn-emerald gc-btn-sm"
                      onClick={() => loadOrderToCart(order, false)}
                    >
                      <RotateCcw size={14} /> Reorder (Load to Cart)
                    </button>
                    <button
                      className="gc-btn gc-btn-sm"
                      onClick={() => loadOrderToCart(order, true)}
                    >
                      <Plus size={14} /> Add to Current Cart
                    </button>
                    <button
                      className="gc-btn gc-btn-ghost gc-btn-sm"
                      onClick={() => {
                        setActiveOrderId(order.id);
                        setActiveTab('order');
                      }}
                    >
                      <ClipboardCheck size={14} /> View Ref Checklist
                    </button>
                    <button
                      className="gc-btn gc-btn-danger gc-btn-sm"
                      onClick={() => {
                        setSavedOrders((prev) => prev.filter((o) => o.id !== order.id));
                        showToast(`Deleted "${order.label}"`);
                      }}
                    >
                      <Trash2 size={14} /> Delete
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* ── Sticky Floating Cart Dock ── */}
      {activeTab === 'browse' && totalItemCount > 0 && (
        <div className="gc-floating-dock">
          <div>
            <div style={{ fontSize: '0.76rem', color: 'rgba(255,255,255,0.65)' }}>
              {totalItemCount} item{totalItemCount === 1 ? '' : 's'} in cart · Auto-compared across 7 stores
            </div>
            <div style={{ fontSize: '0.96rem', fontWeight: 700, color: '#fff' }}>
              {cheapestFullStore ? (
                <>
                  Cheapest Full Basket:{' '}
                  <span style={{ color: '#6ee7b7' }}>
                    {cheapestFullStore.store.name} {formatGBP(cheapestFullStore.total)}
                  </span>
                </>
              ) : (
                <>
                  Split-Shop Total:{' '}
                  <span style={{ color: '#6ee7b7' }}>{formatGBP(splitShop.total)}</span>
                  <span style={{ fontSize: '0.78rem', color: '#fde68a', marginLeft: '0.45rem' }}>
                    (includes store exclusives)
                  </span>
                </>
              )}
            </div>
          </div>

          <button className="gc-btn gc-btn-primary" onClick={() => setActiveTab('cart')}>
            <ShoppingCart size={16} /> Compare All 7 Stores →
          </button>
        </div>
      )}

      {/* ── Modal: Supabase Database Connection ── */}
      {showDbModal && (
        <div className="gc-modal-backdrop" onClick={() => setShowDbModal(false)}>
          <div className="gc-modal" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ color: '#fff', fontSize: '1.08rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <Database size={17} color="#34d399" /> Supabase Database (30,000+ Products)
              </h3>
              <button className="gc-btn gc-btn-ghost gc-btn-sm" onClick={() => setShowDbModal(false)}>
                <X size={15} />
              </button>
            </div>
            <p style={{ fontSize: '0.8rem', color: 'rgba(255,255,255,0.65)', marginTop: '0.5rem', lineHeight: 1.5 }}>
              Connect your free-tier Supabase project for instant server-side search across
              10,000–30,000+ UK grocery items synced daily by GitHub Actions. Leave blank to use
              the built-in 1,600+ item GitHub Pages catalog.
            </p>
            <div className="gc-form-grid" style={{ gridTemplateColumns: '1fr' }}>
              <div className="gc-field">
                <label>Supabase Project URL</label>
                <input
                  className="gc-input"
                  type="url"
                  placeholder="https://xxxxxxxxxxxx.supabase.co"
                  value={sbUrl}
                  onChange={(e) => setSbUrl(e.target.value)}
                />
              </div>
              <div className="gc-field">
                <label>Supabase Publishable / Anon Key</label>
                <input
                  className="gc-input"
                  type="text"
                  placeholder="sb_publishable_... or eyJhbGciOiJIUzI1NiIsInR5cCI6..."
                  value={sbAnonKey}
                  onChange={(e) => setSbAnonKey(e.target.value)}
                />
              </div>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', marginTop: '1.15rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="gc-btn gc-btn-ghost gc-btn-sm"
                onClick={() => {
                  setSbUrl('');
                  setSbAnonKey('');
                  setShowDbModal(false);
                  showToast('Switched back to built-in GitHub Pages catalog');
                }}
              >
                Disconnect (Use Built-in)
              </button>
              <button
                type="button"
                className="gc-btn gc-btn-emerald"
                onClick={() => {
                  setShowDbModal(false);
                  if (sbUrl.trim() && sbAnonKey.trim()) {
                    querySupabaseProducts(0, false);
                    showToast('Connected to Supabase catalog!');
                  }
                }}
              >
                <CheckCircle2 size={15} /> Save &amp; Connect
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal: Add Custom Item ── */}
      {showAddCustom && (
        <div className="gc-modal-backdrop" onClick={() => setShowAddCustom(false)}>
          <div className="gc-modal" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ color: '#fff', fontSize: '1.1rem' }}>Add Custom Grocery / Brand Item</h3>
              <button className="gc-btn gc-btn-ghost gc-btn-sm" onClick={() => setShowAddCustom(false)}>
                <X size={15} />
              </button>
            </div>
            <form onSubmit={handleAddCustomProduct}>
              <div className="gc-form-grid">
                <div className="gc-field" style={{ gridColumn: '1 / -1' }}>
                  <label>Product Name *</label>
                  <input
                    className="gc-input"
                    required
                    placeholder="e.g. Lurpak Spreadable 400g"
                    value={newItemName}
                    onChange={(e) => setNewItemName(e.target.value)}
                  />
                </div>
                <div className="gc-field">
                  <label>Brand (optional)</label>
                  <input
                    className="gc-input"
                    placeholder="e.g. Lurpak / Aldi Exclusive"
                    value={newItemBrand}
                    onChange={(e) => setNewItemBrand(e.target.value)}
                  />
                </div>
                <div className="gc-field">
                  <label>Pack Size / Unit</label>
                  <input
                    className="gc-input"
                    placeholder="e.g. 400g"
                    value={newItemUnit}
                    onChange={(e) => setNewItemUnit(e.target.value)}
                  />
                </div>
                <div className="gc-field">
                  <label>Category</label>
                  <select
                    className="gc-select"
                    style={{ width: '100%' }}
                    value={newItemCategory}
                    onChange={(e) => setNewItemCategory(e.target.value)}
                  >
                    {CATEGORIES.filter((c) => c !== 'All').map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="gc-field">
                  <label>Fallback Emoji</label>
                  <input
                    className="gc-input"
                    value={newItemEmoji}
                    onChange={(e) => setNewItemEmoji(e.target.value)}
                  />
                </div>
                <div className="gc-field" style={{ gridColumn: '1 / -1' }}>
                  <label>Product Image URL (optional)</label>
                  <input
                    className="gc-input"
                    type="url"
                    placeholder="https://... (leave blank for emoji)"
                    value={newItemImageUrl}
                    onChange={(e) => setNewItemImageUrl(e.target.value)}
                  />
                </div>
              </div>

              <div style={{ marginTop: '1rem', fontSize: '0.8rem', fontWeight: 600, color: '#a8d8ea' }}>
                Store Prices (£ GBP) — Leave blank if NOT available at that store
              </div>
              <div className="gc-form-grid">
                {stores.map((s) => (
                  <div key={s.id} className="gc-field">
                    <label>{s.name}</label>
                    <input
                      className="gc-input"
                      type="number"
                      step="0.01"
                      min="0.01"
                      placeholder="Not available"
                      value={newItemPrices[s.id]}
                      onChange={(e) =>
                        setNewItemPrices((prev) => ({ ...prev, [s.id]: e.target.value }))
                      }
                    />
                  </div>
                ))}
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '1.15rem' }}>
                <button type="button" className="gc-btn gc-btn-ghost" onClick={() => setShowAddCustom(false)}>
                  Cancel
                </button>
                <button type="submit" className="gc-btn gc-btn-primary">
                  <CheckCircle2 size={15} /> Save &amp; Add to Cart
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── Modal: Product Photo Lightbox ── */}
      {previewProduct && previewProduct.imageUrl && (
        <div className="gc-modal-backdrop" onClick={() => setPreviewProduct(null)}>
          <div className="gc-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 440 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem' }}>
              <div>
                <h3 style={{ color: '#fff', fontSize: '1.05rem' }}>{previewProduct.name}</h3>
                <div style={{ fontSize: '0.78rem', color: 'rgba(255,255,255,0.6)', marginTop: '0.15rem' }}>
                  {previewProduct.brand || 'Own-Brand'} · {previewProduct.unit} · {previewProduct.category}
                </div>
              </div>
              <button className="gc-btn gc-btn-ghost gc-btn-sm" onClick={() => setPreviewProduct(null)}>
                <X size={15} />
              </button>
            </div>
            <img
              src={previewProduct.imageUrl}
              alt={previewProduct.name}
              className="gc-lightbox-img"
              referrerPolicy="no-referrer"
            />
          </div>
        </div>
      )}

      {/* ── Modal: Quick Edit Local Store Price / Availability ── */}
      {editingPrice && (
        <div className="gc-modal-backdrop" onClick={() => setEditingPrice(null)}>
          <div className="gc-modal" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ color: '#fff', fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <Edit3 size={16} color="#c084fc" /> Update {editingPrice.store.name} Price
              </h3>
              <button className="gc-btn gc-btn-ghost gc-btn-sm" onClick={() => setEditingPrice(null)}>
                <X size={15} />
              </button>
            </div>
            <p style={{ fontSize: '0.82rem', color: 'rgba(255,255,255,0.6)', marginTop: '0.4rem' }}>
              {editingPrice.product.emoji} {editingPrice.product.name} ({editingPrice.product.unit})
              — local branch adjustments are saved in your browser.
            </p>
            <form onSubmit={savePriceEdit}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.85rem', fontSize: '0.84rem', cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={editingPrice.unavailable}
                  onChange={(e) =>
                    setEditingPrice((prev) =>
                      prev ? { ...prev, unavailable: e.target.checked } : null
                    )
                  }
                />
                Mark as <strong>Not available</strong> at {editingPrice.store.name}
              </label>

              {!editingPrice.unavailable && (
                <div className="gc-form-grid">
                  <div className="gc-field">
                    <label>Regular Price (£)</label>
                    <input
                      className="gc-input"
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      value={editingPrice.regular}
                      onChange={(e) =>
                        setEditingPrice((prev) =>
                          prev ? { ...prev, regular: e.target.value } : null
                        )
                      }
                    />
                  </div>
                  {editingPrice.store.hasLoyaltyCard && (
                    <div className="gc-field">
                      <label>{editingPrice.store.loyaltyName} Price (£ optional)</label>
                      <input
                        className="gc-input"
                        type="number"
                        step="0.01"
                        min="0.01"
                        placeholder="Leave blank if none"
                        value={editingPrice.loyalty}
                        onChange={(e) =>
                          setEditingPrice((prev) =>
                            prev ? { ...prev, loyalty: e.target.value } : null
                          )
                        }
                      />
                    </div>
                  )}
                  <div className="gc-field" style={{ gridColumn: '1 / -1' }}>
                    <label>Today&apos;s Promo Label (optional)</label>
                    <input
                      className="gc-input"
                      placeholder="e.g. Rollback Deal, Super 6, 2 for £5, Clearance"
                      value={editingPrice.promo}
                      onChange={(e) =>
                        setEditingPrice((prev) =>
                          prev ? { ...prev, promo: e.target.value } : null
                        )
                      }
                    />
                  </div>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', marginTop: '1.15rem', flexWrap: 'wrap' }}>
                <button type="button" className="gc-btn gc-btn-ghost gc-btn-sm" onClick={resetPriceEdit}>
                  <RotateCcw size={14} /> Reset to Daily Feed
                </button>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button type="button" className="gc-btn gc-btn-ghost" onClick={() => setEditingPrice(null)}>
                    Cancel
                  </button>
                  <button type="submit" className="gc-btn gc-btn-primary">
                    Save
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
