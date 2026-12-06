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
} from 'lucide-react';
import bundledFeed from '../../public/data/uk-grocery-prices.json';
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
  prevRegular?: number;
  liveSynced?: boolean;
}

interface GroceryProduct {
  id: string;
  name: string;
  unit: string;
  category: string;
  emoji: string;
  searchQuery: string;
  prices: Record<StoreId, StorePrice>;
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
type PriceOverridesMap = Record<string, Partial<Record<StoreId, { regular: number; loyalty?: number }>>>;

interface OrderLineItem {
  productId: string;
  name: string;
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

/* -------------------------------------------------------
   STORAGE KEYS & HELPERS
------------------------------------------------------- */
const LS_CART = 'uk_grocery_cart_v1';
const LS_LOYALTY = 'uk_grocery_loyalty_v1';
const LS_ORDERS = 'uk_grocery_saved_orders_v1';
const LS_CUSTOM_ITEMS = 'uk_grocery_custom_items_v1';
const LS_OVERRIDES = 'uk_grocery_price_overrides_v1';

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

/* -------------------------------------------------------
   COMPONENT
------------------------------------------------------- */
export default function GroceryCompare() {
  const [feed, setFeed] = useState<PriceFeed>(bundledFeed as PriceFeed);
  const [refreshing, setRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<ActiveTab>('browse');

  // Filters
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [sortBy, setSortBy] = useState<'default' | 'cheapest' | 'loyalty' | 'az' | 'incart'>('default');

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

  // Modals & Toast
  const [toast, setToast] = useState<string | null>(null);
  const [showAddCustom, setShowAddCustom] = useState(false);
  const [editingPrice, setEditingPrice] = useState<{
    product: GroceryProduct;
    store: StoreInfo;
    regular: string;
    loyalty: string;
  } | null>(null);

  // Custom product form state
  const [newItemName, setNewItemName] = useState('');
  const [newItemUnit, setNewItemUnit] = useState('1 pack');
  const [newItemCategory, setNewItemCategory] = useState('Pantry & Tins');
  const [newItemEmoji, setNewItemEmoji] = useState('🛒');
  const [newItemPrices, setNewItemPrices] = useState<Record<StoreId, string>>({
    asda: '2.00',
    tesco: '2.10',
    tesco_express: '2.40',
    sainsburys: '2.10',
    aldi: '1.79',
    lidl: '1.79',
    waitrose: '2.50',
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

  // Fetch latest daily JSON feed on mount & on manual refresh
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

  // Merge feed products + custom products + local price overrides
  const allProducts = useMemo<GroceryProduct[]>(() => {
    const merged = [...feed.products, ...customProducts];
    return merged.map((prod) => {
      const ov = priceOverrides[prod.id];
      if (!ov) return prod;
      const nextPrices = { ...prod.prices };
      for (const sId of Object.keys(ov) as StoreId[]) {
        const patch = ov[sId];
        if (patch && nextPrices[sId]) {
          nextPrices[sId] = {
            ...nextPrices[sId],
            regular: patch.regular,
            ...(patch.loyalty !== undefined
              ? { loyalty: patch.loyalty, loyaltyTag: storeMap[sId]?.loyaltyName }
              : { loyalty: undefined }),
          };
        }
      }
      return { ...prod, prices: nextPrices };
    });
  }, [feed.products, customProducts, priceOverrides, storeMap]);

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

  // Helper: get effective price for a product at a store given a loyalty map
  const getEffectivePrice = useCallback(
    (product: GroceryProduct, storeId: StoreId, cards: LoyaltyCardsMap = loyaltyCards) => {
      const p = product.prices[storeId];
      if (!p) return { effective: 0, regular: 0, usedLoyalty: false, saving: 0 };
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

  // Helper: find cheapest store for a product
  const getCheapestForProduct = useCallback(
    (product: GroceryProduct, cards: LoyaltyCardsMap = loyaltyCards) => {
      let bestStore: StoreId = 'aldi';
      let bestPrice = Infinity;
      let maxLoyaltySaving = 0;

      for (const s of stores) {
        const res = getEffectivePrice(product, s.id, cards);
        if (res.effective < bestPrice) {
          bestPrice = res.effective;
          bestStore = s.id;
        }
        const p = product.prices[s.id];
        if (p?.loyalty !== undefined && p.regular - p.loyalty > maxLoyaltySaving) {
          maxLoyaltySaving = Number((p.regular - p.loyalty).toFixed(2));
        }
      }
      return { bestStore, bestPrice, maxLoyaltySaving };
    },
    [stores, getEffectivePrice, loyaltyCards]
  );

  // Filtered & sorted catalog
  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = allProducts.filter((p) => {
      if (category !== 'All' && p.category !== category) return false;
      if (q && !p.name.toLowerCase().includes(q) && !p.category.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });

    if (sortBy === 'cheapest') {
      list = [...list].sort(
        (a, b) => getCheapestForProduct(a).bestPrice - getCheapestForProduct(b).bestPrice
      );
    } else if (sortBy === 'loyalty') {
      list = [...list].sort(
        (a, b) =>
          getCheapestForProduct(b).maxLoyaltySaving - getCheapestForProduct(a).maxLoyaltySaving
      );
    } else if (sortBy === 'az') {
      list = [...list].sort((a, b) => a.name.localeCompare(b.name));
    } else if (sortBy === 'incart') {
      list = [...list].sort((a, b) => (cart[b.id] || 0) - (cart[a.id] || 0));
    }
    return list;
  }, [allProducts, search, category, sortBy, getCheapestForProduct, cart]);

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

  // Auto-calculated totals across ALL 7 stores (without re-adding!)
  const storeTotals = useMemo(() => {
    const rows = stores.map((store) => {
      let total = 0;
      let regularTotal = 0;
      let loyaltySavings = 0;

      for (const { product, qty } of cartEntries) {
        const res = getEffectivePrice(product, store.id, loyaltyCards);
        total += res.effective * qty;
        regularTotal += res.regular * qty;
        loyaltySavings += res.saving * qty;
      }

      return {
        store,
        total: Number(total.toFixed(2)),
        regularTotal: Number(regularTotal.toFixed(2)),
        loyaltySavings: Number(loyaltySavings.toFixed(2)),
      };
    });

    return rows.sort((a, b) => a.total - b.total);
  }, [stores, cartEntries, getEffectivePrice, loyaltyCards]);

  // Compare cheapest store WITH all loyalty vs WITHOUT any loyalty
  const loyaltyImpact = useMemo(() => {
    if (cartEntries.length === 0) return null;
    const calcBest = (cards: LoyaltyCardsMap) => {
      let bestStore = stores[0];
      let bestTotal = Infinity;
      for (const s of stores) {
        let sum = 0;
        for (const { product, qty } of cartEntries) {
          sum += getEffectivePrice(product, s.id, cards).effective * qty;
        }
        if (sum < bestTotal) {
          bestTotal = sum;
          bestStore = s;
        }
      }
      return { store: bestStore, total: Number(bestTotal.toFixed(2)) };
    };
    const withAll = calcBest(DEFAULT_LOYALTY);
    const withNone = calcBest(ALL_LOYALTY_OFF);
    return { withAll, withNone };
  }, [cartEntries, stores, getEffectivePrice]);

  // Split-shop optimal total (cherry-picking cheapest store per item)
  const splitShop = useMemo(() => {
    let total = 0;
    let savings = 0;
    const items: OrderLineItem[] = [];
    for (const { product, qty } of cartEntries) {
      const { bestStore } = getCheapestForProduct(product, loyaltyCards);
      const res = getEffectivePrice(product, bestStore, loyaltyCards);
      total += res.effective * qty;
      savings += res.saving * qty;
      items.push({
        productId: product.id,
        name: product.name,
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
  }, [cartEntries, getCheapestForProduct, getEffectivePrice, loyaltyCards]);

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
        total += res.effective * qty;
        savings += res.saving * qty;
        items.push({
          productId: product.id,
          name: product.name,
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

  // Save current cart as reusable template without placing
  const saveCartAsList = () => {
    if (cartEntries.length === 0) return;
    const cheapest = storeTotals[0];
    const name = window.prompt(
      'Name this saved grocery list (e.g. "Weekly Essentials"):',
      `Weekly Essentials (${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })})`
    );
    if (!name) return;

    const id = makeOrderRef();
    const items: OrderLineItem[] = cartEntries.map(({ product, qty }) => {
      const res = getEffectivePrice(product, cheapest.store.id, loyaltyCards);
      return {
        productId: product.id,
        name: product.name,
        unit: product.unit,
        emoji: product.emoji,
        searchQuery: product.searchQuery,
        qty,
        storeId: cheapest.store.id,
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
      storeId: cheapest.store.id,
      loyaltyModeLabel,
      loyaltySnapshot: { ...loyaltyCards },
      originalTotal: cheapest.total,
      originalSavings: cheapest.loyaltySavings,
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

  // Recalculate a saved order at TODAY's live prices
  const getSavedOrderTodayTotal = useCallback(
    (order: SavedOrder) => {
      let total = 0;
      for (const item of order.items) {
        const prod = productMap.get(item.productId);
        if (!prod) {
          total += item.unitPrice * item.qty;
          continue;
        }
        const targetStore: StoreId =
          order.storeId === 'split'
            ? getCheapestForProduct(prod, loyaltyCards).bestStore
            : (order.storeId as StoreId);
        total += getEffectivePrice(prod, targetStore, loyaltyCards).effective * item.qty;
      }
      return Number(total.toFixed(2));
    },
    [productMap, getCheapestForProduct, getEffectivePrice, loyaltyCards]
  );

  // Active order object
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

  // Add custom product
  const handleAddCustomProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItemName.trim()) return;

    const prices = {} as Record<StoreId, StorePrice>;
    for (const s of stores) {
      const val = parseFloat(newItemPrices[s.id]);
      prices[s.id] = { regular: Number.isFinite(val) && val > 0 ? Number(val.toFixed(2)) : 2.0 };
    }

    const custom: GroceryProduct = {
      id: `custom-${Date.now()}`,
      name: newItemName.trim(),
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
    setShowAddCustom(false);
    showToast(`Added "${custom.name}" and placed 1 in your cart!`);
  };

  // Save inline price edit
  const savePriceEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPrice) return;
    const reg = parseFloat(editingPrice.regular);
    const loy = editingPrice.loyalty.trim() ? parseFloat(editingPrice.loyalty) : undefined;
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

  const cheapestCartStore = storeTotals[0];
  const priciestCartStore = storeTotals[storeTotals.length - 1];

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
            <span>Daily Feed: {formatDateTime(feed.lastUpdated)}</span>
          </div>
          <button
            className="gc-btn gc-btn-sm"
            onClick={() => refreshPrices(false)}
            disabled={refreshing}
          >
            <RefreshCw size={14} className={refreshing ? 'gc-spin' : ''} />
            {refreshing ? 'Updating…' : 'Refresh Prices'}
          </button>
        </div>
      </div>

      {/* ── Hero + Loyalty Toggle Panel ── */}
      <section className="gc-hero">
        <div className="gc-hero-head">
          <div>
            <h1 className="gc-title">🛒 UK Basket</h1>
            <p className="gc-subtitle">
              Compare Asda, Tesco, Tesco Express, Sainsbury&apos;s, Aldi, Lidl &amp; Waitrose side-by-side.
              Add items once to compare every store&apos;s basket total automatically, place an order
              reference checklist, and reorder saved shops in one click.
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
          <Store size={16} /> Compare &amp; Add Items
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
                placeholder="Search milk, chicken, eggs, Heinz beans, toilet roll..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>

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
            {filteredProducts.map((product) => {
              const qty = cart[product.id] || 0;
              const { bestStore, bestPrice, maxLoyaltySaving } = getCheapestForProduct(product);

              return (
                <article
                  key={product.id}
                  className={`gc-product-card ${qty > 0 ? 'in-cart' : ''}`}
                >
                  <div className="gc-product-head">
                    <div className="gc-product-meta">
                      <div className="gc-product-emoji">{product.emoji}</div>
                      <div>
                        <div className="gc-product-name">
                          {product.name}{' '}
                          <span style={{ color: 'rgba(255,255,255,0.45)', fontWeight: 400, fontSize: '0.84rem' }}>
                            · {product.unit}
                          </span>
                        </div>
                        <div className="gc-product-sub">
                          <span>{product.category}</span>
                          <span className="gc-best-badge">
                            Cheapest: {storeMap[bestStore]?.shortName} {formatGBP(bestPrice)}
                          </span>
                          {maxLoyaltySaving > 0 && (
                            <span className="gc-loyalty-save-badge">
                              Save up to {formatGBP(maxLoyaltySaving)} w/ loyalty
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
                      const isCheapest = Math.abs(res.effective - bestPrice) < 0.001;
                      const isEdited = Boolean(priceOverrides[product.id]?.[store.id]);

                      return (
                        <div
                          key={store.id}
                          className={`gc-price-cell ${isCheapest ? 'cheapest' : ''}`}
                          onClick={() =>
                            setEditingPrice({
                              product,
                              store,
                              regular: raw.regular.toFixed(2),
                              loyalty: raw.loyalty !== undefined ? raw.loyalty.toFixed(2) : '',
                            })
                          }
                          title="Click to edit local branch price"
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

                          {res.usedLoyalty && res.loyaltyTag ? (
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

            {filteredProducts.length === 0 && (
              <div className="gc-empty">
                <p>No items match &ldquo;{search}&rdquo;.</p>
                <button
                  className="gc-btn gc-btn-primary"
                  style={{ marginTop: '0.75rem' }}
                  onClick={() => {
                    setNewItemName(search);
                    setShowAddCustom(true);
                  }}
                >
                  <Plus size={16} /> Add &ldquo;{search}&rdquo; as Custom Item
                </button>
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
                supermarkets without needing to re-add anything.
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
              {loyaltyImpact && (
                <div className="gc-panel" style={{ display: 'flex', flexWrap: 'wrap', gap: '1rem', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontSize: '0.78rem', color: '#a8d8ea', fontWeight: 600 }}>
                      LOYALTY VS NON-LOYALTY SNAPSHOT
                    </div>
                    <div style={{ marginTop: '0.25rem', fontSize: '0.92rem' }}>
                      Best <strong>With Loyalty</strong>:{' '}
                      <span style={{ color: '#6ee7b7', fontWeight: 700 }}>
                        {loyaltyImpact.withAll.store.name} ({formatGBP(loyaltyImpact.withAll.total)})
                      </span>
                      {' · '}
                      Best <strong>Without Loyalty</strong>:{' '}
                      <span style={{ color: '#fde68a', fontWeight: 700 }}>
                        {loyaltyImpact.withNone.store.name} ({formatGBP(loyaltyImpact.withNone.total)})
                      </span>
                    </div>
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
              )}

              {/* 7-Store Ranked Totals */}
              <div className="gc-cart-grid">
                {storeTotals.map((row, idx) => {
                  const diff = Number((row.total - cheapestCartStore.total).toFixed(2));
                  const isWinner = idx === 0;
                  return (
                    <div
                      key={row.store.id}
                      className={`gc-store-total-card ${isWinner ? 'winner' : ''}`}
                    >
                      <div className="gc-store-total-head">
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700, color: '#fff' }}>
                          <span className="gc-store-dot" style={{ background: row.store.color, width: 10, height: 10 }} />
                          {row.store.name}
                        </div>
                        <span className="gc-rank-pill">
                          {isWinner ? '#1 Cheapest' : `#${idx + 1}`}
                        </span>
                      </div>

                      <div className="gc-big-total">{formatGBP(row.total)}</div>

                      <div className="gc-diff-row">
                        {isWinner ? (
                          <span style={{ color: '#6ee7b7', fontWeight: 600 }}>
                            Saves {formatGBP(priciestCartStore.total - row.total)} vs {priciestCartStore.store.shortName}
                          </span>
                        ) : (
                          <span>+{formatGBP(diff)} vs {cheapestCartStore.store.shortName}</span>
                        )}
                      </div>

                      <div style={{ fontSize: '0.75rem', color: row.loyaltySavings > 0 ? '#fde68a' : 'rgba(255,255,255,0.45)' }}>
                        {row.loyaltySavings > 0
                          ? `★ Saved ${formatGBP(row.loyaltySavings)} with ${row.store.loyaltyName}`
                          : row.store.hasLoyaltyCard
                          ? loyaltyCards[row.store.id]
                            ? `${row.store.loyaltyName} active (no extra promo on cart)`
                            : `${row.store.loyaltyName} OFF (Standard prices)`
                          : 'Everyday Low Price (no card needed)'}
                      </div>

                      <button
                        className={`gc-btn ${isWinner ? 'gc-btn-emerald' : 'gc-btn-primary'} gc-btn-sm`}
                        style={{ marginTop: 'auto' }}
                        onClick={() => placeOrder(row.store.id)}
                      >
                        <ClipboardCheck size={14} /> Place Order at {row.store.shortName}
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Split-Shop Optimizer */}
              <div className="gc-split-banner">
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', color: '#e9d5ff', fontWeight: 700, fontSize: '0.96rem' }}>
                    <Sparkles size={16} color="#c084fc" /> Smart Split-Shop Total: {formatGBP(splitShop.total)}
                  </div>
                  <div style={{ fontSize: '0.82rem', color: 'rgba(255,255,255,0.68)', marginTop: '0.2rem' }}>
                    Cherry-picking the cheapest supermarket for each item saves an extra{' '}
                    <strong style={{ color: '#6ee7b7' }}>
                      {formatGBP(Math.max(0, cheapestCartStore.total - splitShop.total))}
                    </strong>{' '}
                    compared to {cheapestCartStore.store.name}.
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
                  const { bestStore, bestPrice } = getCheapestForProduct(product);
                  return (
                    <div key={product.id} className="gc-cart-item-row">
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.7rem' }}>
                        <span style={{ fontSize: '1.25rem' }}>{product.emoji}</span>
                        <div>
                          <div style={{ fontWeight: 600, color: '#fff', fontSize: '0.92rem' }}>
                            {product.name}{' '}
                            <span style={{ color: 'rgba(255,255,255,0.45)', fontWeight: 400 }}>
                              ({product.unit})
                            </span>
                          </div>
                          <div style={{ fontSize: '0.76rem', color: '#6ee7b7' }}>
                            Best: {storeMap[bestStore]?.shortName} {formatGBP(bestPrice)} each · Line: {formatGBP(bestPrice * qty)}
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

              {/* Action Buttons */}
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

              {/* Tick Progress */}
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

              {/* Itemized Checklist with Direct Store Links */}
              <div>
                {activeOrder.items.map((item) => {
                  const checked = activeOrder.checkedIds.includes(item.productId);
                  const store = storeMap[item.storeId];
                  const storeSearchHref = `${store.searchUrl}${encodeURIComponent(item.searchQuery)}`;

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
                        <span style={{ fontSize: '1.2rem' }}>{item.emoji}</span>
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

      {/* ── Sticky Floating Cart Dock (shown on Browse tab when cart has items) ── */}
      {activeTab === 'browse' && totalItemCount > 0 && cheapestCartStore && (
        <div className="gc-floating-dock">
          <div>
            <div style={{ fontSize: '0.76rem', color: 'rgba(255,255,255,0.65)' }}>
              {totalItemCount} item{totalItemCount === 1 ? '' : 's'} in cart · Auto-compared across 7 stores
            </div>
            <div style={{ fontSize: '0.96rem', fontWeight: 700, color: '#fff' }}>
              Cheapest:{' '}
              <span style={{ color: '#6ee7b7' }}>
                {cheapestCartStore.store.name} {formatGBP(cheapestCartStore.total)}
              </span>
              {priciestCartStore && priciestCartStore.total > cheapestCartStore.total && (
                <span style={{ fontSize: '0.78rem', color: '#fde68a', marginLeft: '0.5rem' }}>
                  (Save {formatGBP(priciestCartStore.total - cheapestCartStore.total)} vs {priciestCartStore.store.shortName})
                </span>
              )}
            </div>
          </div>

          <button className="gc-btn gc-btn-primary" onClick={() => setActiveTab('cart')}>
            <ShoppingCart size={16} /> Compare All 7 Stores →
          </button>
        </div>
      )}

      {/* ── Modal: Add Custom Item ── */}
      {showAddCustom && (
        <div className="gc-modal-backdrop" onClick={() => setShowAddCustom(false)}>
          <div className="gc-modal" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ color: '#fff', fontSize: '1.1rem' }}>Add Custom Grocery Item</h3>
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
                  <label>Icon Emoji</label>
                  <input
                    className="gc-input"
                    value={newItemEmoji}
                    onChange={(e) => setNewItemEmoji(e.target.value)}
                  />
                </div>
              </div>

              <div style={{ marginTop: '1rem', fontSize: '0.82rem', fontWeight: 600, color: '#a8d8ea' }}>
                Store Prices (£ GBP)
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

      {/* ── Modal: Quick Edit Local Store Price ── */}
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
                      setEditingPrice((prev) => (prev ? { ...prev, regular: e.target.value } : null))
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
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.5rem', marginTop: '1.15rem', flexWrap: 'wrap' }}>
                <button type="button" className="gc-btn gc-btn-ghost gc-btn-sm" onClick={resetPriceEdit}>
                  <RotateCcw size={14} /> Reset to Daily Feed
                </button>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button type="button" className="gc-btn gc-btn-ghost" onClick={() => setEditingPrice(null)}>
                    Cancel
                  </button>
                  <button type="submit" className="gc-btn gc-btn-primary">
                    Save Price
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
