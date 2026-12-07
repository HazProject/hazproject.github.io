#!/usr/bin/env node
/**
 * UK Grocery Daily Price Updater
 * ------------------------------
 * Runs daily via GitHub Actions (.github/workflows/update-grocery-prices.yml)
 * or manually via `node scripts/update-grocery-prices.mjs`.
 *
 * Supports:
 * - 7 UK supermarkets (Asda, Tesco, Tesco Express, Sainsbury's, Aldi, Lidl, Waitrose)
 * - Branded items, Own-Brand staples, and Single-Store Exclusives
 * - Explicit `null` prices when an item/brand is NOT stocked at a store
 * - Automatic Open Food Facts UK product photo lookup (`FETCH_IMAGES=1` or missing image)
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const PUBLIC_OUT = path.join(ROOT, 'public', 'data', 'uk-grocery-prices.json');
const ROOT_OUT = path.join(ROOT, 'data', 'uk-grocery-prices.json');

const STORES = [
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

// Per-store daily promo tags (can be refreshed daily by GitHub Actions)
const DAILY_PROMOS = {
  'lurpak-spreadable-400g': {
    asda: 'Rollback Deal',
    tesco: 'Clubcard Promo',
  },
  'cathedral-city-350g': {
    tesco: 'Clubcard Promo · -33%',
    sainsburys: 'Nectar Deal · -33%',
  },
  'heinz-beans-4pk': {
    tesco: 'Clubcard Promo',
    lidl: 'Lidl Plus Offer',
  },
  'heinz-ketchup-460g': {
    asda: 'Rollback Deal',
  },
  'hellmanns-mayo-400g': {
    sainsburys: 'Nectar Deal',
  },
  'kelloggs-crunchy-nut-500g': {
    tesco: 'Clubcard Promo',
    sainsburys: 'Nectar Deal',
  },
  'walkers-6pk': {
    tesco: 'Clubcard Deal',
  },
  'pringles-original-185g': {
    tesco: 'Clubcard Promo · -34%',
    sainsburys: 'Nectar Deal · -34%',
  },
  'cadbury-dairy-milk-180g': {
    tesco: 'Clubcard Deal',
    waitrose: 'myWaitrose Offer',
  },
  'nescafe-gold-200g': {
    asda: 'Rollback · Save £2',
    tesco: 'Clubcard · Save £2.60',
    sainsburys: 'Nectar · Save £2.60',
  },
  'tropicana-orange-900ml': {
    asda: 'Rollback Deal',
    tesco: 'Clubcard Promo',
  },
  'coca-cola-8pk': {
    tesco: 'Clubcard Deal',
    sainsburys: 'Nectar Deal',
  },
  'ben-jerrys-465ml': {
    asda: 'Rollback · Save £1.50',
    tesco: 'Clubcard · Save £1.75',
    sainsburys: 'Nectar · Save £1.75',
  },
  'laundry-pods-30': {
    tesco: 'Clubcard Promo · -33%',
    sainsburys: 'Nectar Promo · -33%',
  },
  'dishwasher-tabs-40': {
    tesco: 'Clubcard · Save £3.50',
    sainsburys: 'Nectar · Save £3.50',
  },
  'apples-6pk': {
    aldi: 'Super 6 Deal',
    lidl: 'Lidl Plus Coupon',
  },
  'broccoli-350g': {
    aldi: 'Super 6 Deal',
  },
  'avocados-2pk': {
    aldi: 'Super 6 Deal',
    lidl: 'Pick of the Week',
  },
  'chicken-breast-650g': {
    lidl: 'Lidl Plus Offer',
    tesco: 'Clubcard Deal',
  },
  'salmon-fillets-240g': {
    waitrose: 'myWaitrose Offer',
    lidl: 'Lidl Plus Offer',
  },
  'lidl-pastel-de-nata': {
    lidl: 'Bakery App Deal',
  },
  'waitrose-duchy-milk': {
    waitrose: 'myWaitrose Offer',
  },
  'asda-extra-special-pizza': {
    asda: 'Rollback Deal',
  },
};

// `null` for a store means that exact brand/product is NOT available at that supermarket.
const BASELINE_PRODUCTS = [
  // ═══════════════════════════════════════════════════════════
  // POPULAR UK BRANDED ITEMS (some NOT stocked at Aldi / Lidl / Tesco Express)
  // ═══════════════════════════════════════════════════════════
  {
    id: 'lurpak-spreadable-400g',
    name: 'Lurpak Slightly Salted Spreadable',
    brand: 'Lurpak',
    isBranded: true,
    unit: '400g',
    category: 'Dairy & Eggs',
    emoji: '🧈',
    searchQuery: 'lurpak slightly salted spreadable 400g',
    offQuery: 'lurpak slightly salted spreadable',
    prices: {
      asda: { regular: 4.25, loyalty: 3.50, loyaltyTag: 'Asda Rewards' },
      tesco: { regular: 4.50, loyalty: 3.50, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 4.85, loyalty: 3.85, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 4.50, loyalty: 3.50, loyaltyTag: 'Nectar' },
      aldi: null,
      lidl: null,
      waitrose: { regular: 4.50, loyalty: 3.75, loyaltyTag: 'myWaitrose' },
    },
  },
  {
    id: 'cathedral-city-350g',
    name: 'Cathedral City Mature Cheddar',
    brand: 'Cathedral City',
    isBranded: true,
    unit: '350g',
    category: 'Dairy & Eggs',
    emoji: '🧀',
    searchQuery: 'cathedral city mature cheddar 350g',
    offQuery: 'cathedral city mature cheddar',
    prices: {
      asda: { regular: 4.25, loyalty: 3.00, loyaltyTag: 'Asda Rewards' },
      tesco: { regular: 4.50, loyalty: 3.00, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 4.95, loyalty: 3.50, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 4.50, loyalty: 3.00, loyaltyTag: 'Nectar' },
      aldi: null,
      lidl: null,
      waitrose: { regular: 4.65, loyalty: 3.25, loyaltyTag: 'myWaitrose' },
    },
  },
  {
    id: 'alpro-oat-1l',
    name: 'Alpro Barista Oat Drink',
    brand: 'Alpro',
    isBranded: true,
    unit: '1L',
    category: 'Dairy & Eggs',
    emoji: '🌾',
    searchQuery: 'alpro barista oat 1l',
    offQuery: 'alpro oat barista',
    prices: {
      asda: { regular: 2.15, loyalty: 1.65, loyaltyTag: 'Asda Rewards' },
      tesco: { regular: 2.20, loyalty: 1.60, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 2.45, loyalty: 1.85, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 2.20, loyalty: 1.60, loyaltyTag: 'Nectar' },
      aldi: null,
      lidl: null,
      waitrose: { regular: 2.25, loyalty: 1.75, loyaltyTag: 'myWaitrose' },
    },
  },
  {
    id: 'muller-corner-6pk',
    name: 'Müller Corner Fruit & Crunch Yogurts',
    brand: 'Müller',
    isBranded: true,
    unit: '6 pack',
    category: 'Dairy & Eggs',
    emoji: '🥣',
    searchQuery: 'muller corner 6 pack',
    offQuery: 'muller corner yogurt',
    prices: {
      asda: { regular: 3.50, loyalty: 2.75, loyaltyTag: 'Asda Rewards' },
      tesco: { regular: 3.65, loyalty: 2.50, loyaltyTag: 'Clubcard' },
      tesco_express: null,
      sainsburys: { regular: 3.65, loyalty: 2.50, loyaltyTag: 'Nectar' },
      aldi: { regular: 2.99 },
      lidl: { regular: 2.99, loyalty: 2.49, loyaltyTag: 'Lidl Plus' },
      waitrose: { regular: 3.75 },
    },
  },
  {
    id: 'warburtons-800g',
    name: 'Warburtons Toastie Thick Sliced Bread',
    brand: 'Warburtons',
    isBranded: true,
    unit: '800g',
    category: 'Bakery',
    emoji: '🍞',
    searchQuery: 'warburtons toastie 800g',
    offQuery: 'warburtons toastie bread',
    prices: {
      asda: { regular: 1.45 },
      tesco: { regular: 1.45, loyalty: 1.25, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 1.65, loyalty: 1.40, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 1.45, loyalty: 1.25, loyaltyTag: 'Nectar' },
      aldi: { regular: 1.39 },
      lidl: { regular: 1.39 },
      waitrose: { regular: 1.50 },
    },
  },
  {
    id: 'hovis-soft-white-800g',
    name: 'Hovis Soft White Medium Bread',
    brand: 'Hovis',
    isBranded: true,
    unit: '800g',
    category: 'Bakery',
    emoji: '🥪',
    searchQuery: 'hovis soft white medium 800g',
    offQuery: 'hovis soft white bread',
    prices: {
      asda: { regular: 1.40 },
      tesco: { regular: 1.40, loyalty: 1.20, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 1.60, loyalty: 1.35, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 1.40, loyalty: 1.20, loyaltyTag: 'Nectar' },
      aldi: null,
      lidl: { regular: 1.35 },
      waitrose: { regular: 1.45 },
    },
  },
  {
    id: 'heinz-beans-4pk',
    name: 'Heinz Baked Beanz',
    brand: 'Heinz',
    isBranded: true,
    unit: '4 x 415g',
    category: 'Pantry & Tins',
    emoji: '🥫',
    searchQuery: 'heinz baked beans 4 pack',
    offQuery: 'heinz beanz baked beans',
    prices: {
      asda: { regular: 3.75, loyalty: 3.25, loyaltyTag: 'Asda Rewards' },
      tesco: { regular: 4.00, loyalty: 3.00, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 4.50, loyalty: 3.50, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 4.00, loyalty: 3.00, loyaltyTag: 'Nectar' },
      aldi: { regular: 3.49 },
      lidl: { regular: 3.49, loyalty: 2.99, loyaltyTag: 'Lidl Plus' },
      waitrose: { regular: 4.00, loyalty: 3.25, loyaltyTag: 'myWaitrose' },
    },
  },
  {
    id: 'heinz-ketchup-460g',
    name: 'Heinz Tomato Ketchup',
    brand: 'Heinz',
    isBranded: true,
    unit: '460g',
    category: 'Pantry & Tins',
    emoji: '🍅',
    searchQuery: 'heinz tomato ketchup 460g',
    offQuery: 'heinz tomato ketchup',
    prices: {
      asda: { regular: 3.40, loyalty: 2.75, loyaltyTag: 'Asda Rewards' },
      tesco: { regular: 3.50, loyalty: 2.75, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 3.95, loyalty: 3.15, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 3.50, loyalty: 2.75, loyaltyTag: 'Nectar' },
      aldi: null,
      lidl: null,
      waitrose: { regular: 3.50, loyalty: 2.85, loyaltyTag: 'myWaitrose' },
    },
  },
  {
    id: 'hellmanns-mayo-400g',
    name: "Hellmann's Real Mayonnaise",
    brand: "Hellmann's",
    isBranded: true,
    unit: '400g',
    category: 'Pantry & Tins',
    emoji: '🫙',
    searchQuery: 'hellmanns real mayonnaise 400g',
    offQuery: 'hellmanns real mayonnaise',
    prices: {
      asda: { regular: 3.25, loyalty: 2.50, loyaltyTag: 'Asda Rewards' },
      tesco: { regular: 3.40, loyalty: 2.50, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 3.75, loyalty: 2.95, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 3.40, loyalty: 2.50, loyaltyTag: 'Nectar' },
      aldi: null,
      lidl: null,
      waitrose: { regular: 3.45, loyalty: 2.75, loyaltyTag: 'myWaitrose' },
    },
  },
  {
    id: 'dolmio-sauce-500g',
    name: 'Dolmio Bolognese Original Sauce',
    brand: 'Dolmio',
    isBranded: true,
    unit: '500g',
    category: 'Pantry & Tins',
    emoji: '🍝',
    searchQuery: 'dolmio bolognese sauce 500g',
    offQuery: 'dolmio bolognese original',
    prices: {
      asda: { regular: 2.25, loyalty: 1.75, loyaltyTag: 'Asda Rewards' },
      tesco: { regular: 2.50, loyalty: 1.75, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 2.85, loyalty: 2.00, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 2.50, loyalty: 1.75, loyaltyTag: 'Nectar' },
      aldi: null,
      lidl: null,
      waitrose: { regular: 2.50, loyalty: 1.95, loyaltyTag: 'myWaitrose' },
    },
  },
  {
    id: 'tilda-basmati-1kg',
    name: 'Tilda Pure Basmati Rice',
    brand: 'Tilda',
    isBranded: true,
    unit: '1kg',
    category: 'Pantry & Tins',
    emoji: '🍚',
    searchQuery: 'tilda pure basmati rice 1kg',
    offQuery: 'tilda pure basmati rice',
    prices: {
      asda: { regular: 3.75, loyalty: 3.00, loyaltyTag: 'Asda Rewards' },
      tesco: { regular: 4.00, loyalty: 3.00, loyaltyTag: 'Clubcard' },
      tesco_express: null,
      sainsburys: { regular: 4.00, loyalty: 3.00, loyaltyTag: 'Nectar' },
      aldi: null,
      lidl: null,
      waitrose: { regular: 4.10, loyalty: 3.25, loyaltyTag: 'myWaitrose' },
    },
  },
  {
    id: 'nutella-350g',
    name: 'Nutella Hazelnut Chocolate Spread',
    brand: 'Nutella',
    isBranded: true,
    unit: '350g',
    category: 'Pantry & Tins',
    emoji: '🍫',
    searchQuery: 'nutella 350g',
    offQuery: 'nutella ferrero',
    prices: {
      asda: { regular: 3.25 },
      tesco: { regular: 3.40, loyalty: 2.90, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 3.85, loyalty: 3.30, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 3.40, loyalty: 2.90, loyaltyTag: 'Nectar' },
      aldi: { regular: 3.15 },
      lidl: { regular: 3.15 },
      waitrose: { regular: 3.50 },
    },
  },
  {
    id: 'marmite-250g',
    name: 'Marmite Yeast Extract',
    brand: 'Marmite',
    isBranded: true,
    unit: '250g',
    category: 'Pantry & Tins',
    emoji: '🫙',
    searchQuery: 'marmite 250g',
    offQuery: 'marmite yeast extract',
    prices: {
      asda: { regular: 3.50, loyalty: 3.00, loyaltyTag: 'Asda Rewards' },
      tesco: { regular: 3.65, loyalty: 3.00, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 4.10 },
      sainsburys: { regular: 3.65, loyalty: 3.00, loyaltyTag: 'Nectar' },
      aldi: null,
      lidl: null,
      waitrose: { regular: 3.70 },
    },
  },
  {
    id: 'weetabix-24pk',
    name: 'Weetabix Original Cereal',
    brand: 'Weetabix',
    isBranded: true,
    unit: '24 pack',
    category: 'Breakfast & Snacks',
    emoji: '🥣',
    searchQuery: 'weetabix 24 pack',
    offQuery: 'weetabix original',
    prices: {
      asda: { regular: 3.50, loyalty: 2.75, loyaltyTag: 'Asda Rewards' },
      tesco: { regular: 3.60, loyalty: 2.75, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 4.10, loyalty: 3.15, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 3.60, loyalty: 2.75, loyaltyTag: 'Nectar' },
      aldi: { regular: 3.19 },
      lidl: { regular: 3.19, loyalty: 2.75, loyaltyTag: 'Lidl Plus' },
      waitrose: { regular: 3.65, loyalty: 2.95, loyaltyTag: 'myWaitrose' },
    },
  },
  {
    id: 'kelloggs-crunchy-nut-500g',
    name: "Kellogg's Crunchy Nut Corn Flakes",
    brand: "Kellogg's",
    isBranded: true,
    unit: '500g',
    category: 'Breakfast & Snacks',
    emoji: '🥣',
    searchQuery: 'kelloggs crunchy nut 500g',
    offQuery: 'kelloggs crunchy nut corn flakes',
    prices: {
      asda: { regular: 3.50, loyalty: 2.75, loyaltyTag: 'Asda Rewards' },
      tesco: { regular: 3.75, loyalty: 2.75, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 4.25, loyalty: 3.25, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 3.75, loyalty: 2.75, loyaltyTag: 'Nectar' },
      aldi: null,
      lidl: null,
      waitrose: { regular: 3.80, loyalty: 2.95, loyaltyTag: 'myWaitrose' },
    },
  },
  {
    id: 'walkers-6pk',
    name: 'Walkers Ready Salted Crisps',
    brand: 'Walkers',
    isBranded: true,
    unit: '6 x 25g',
    category: 'Breakfast & Snacks',
    emoji: '🥔',
    searchQuery: 'walkers crisps 6 pack',
    offQuery: 'walkers ready salted crisps',
    prices: {
      asda: { regular: 2.00, loyalty: 1.65, loyaltyTag: 'Asda Rewards' },
      tesco: { regular: 2.15, loyalty: 1.50, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 2.50, loyalty: 1.85, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 2.15, loyalty: 1.50, loyaltyTag: 'Nectar' },
      aldi: { regular: 1.85 },
      lidl: { regular: 1.85, loyalty: 1.55, loyaltyTag: 'Lidl Plus' },
      waitrose: { regular: 2.15 },
    },
  },
  {
    id: 'pringles-original-185g',
    name: 'Pringles Original Crisps',
    brand: 'Pringles',
    isBranded: true,
    unit: '185g',
    category: 'Breakfast & Snacks',
    emoji: '🥔',
    searchQuery: 'pringles original 185g',
    offQuery: 'pringles original',
    prices: {
      asda: { regular: 2.25, loyalty: 1.75, loyaltyTag: 'Asda Rewards' },
      tesco: { regular: 2.50, loyalty: 1.65, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 2.75, loyalty: 1.95, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 2.50, loyalty: 1.65, loyaltyTag: 'Nectar' },
      aldi: { regular: 1.99 },
      lidl: { regular: 1.99, loyalty: 1.69, loyaltyTag: 'Lidl Plus' },
      waitrose: { regular: 2.50, loyalty: 1.85, loyaltyTag: 'myWaitrose' },
    },
  },
  {
    id: 'cadbury-dairy-milk-180g',
    name: 'Cadbury Dairy Milk Chocolate Bar',
    brand: 'Cadbury',
    isBranded: true,
    unit: '180g',
    category: 'Breakfast & Snacks',
    emoji: '🍫',
    searchQuery: 'cadbury dairy milk 180g',
    offQuery: 'cadbury dairy milk',
    prices: {
      asda: { regular: 2.50, loyalty: 1.95, loyaltyTag: 'Asda Rewards' },
      tesco: { regular: 2.65, loyalty: 1.85, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 2.95, loyalty: 2.25, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 2.65, loyalty: 1.85, loyaltyTag: 'Nectar' },
      aldi: { regular: 2.19 },
      lidl: { regular: 2.19 },
      waitrose: { regular: 2.70, loyalty: 2.00, loyaltyTag: 'myWaitrose' },
    },
  },
  {
    id: 'mcvities-digestives-360g',
    name: "McVitie's Milk Chocolate Digestives",
    brand: "McVitie's",
    isBranded: true,
    unit: '360g',
    category: 'Breakfast & Snacks',
    emoji: '🍪',
    searchQuery: 'mcvities milk chocolate digestives 360g',
    offQuery: 'mcvities chocolate digestives',
    prices: {
      asda: { regular: 2.00, loyalty: 1.50, loyaltyTag: 'Asda Rewards' },
      tesco: { regular: 2.15, loyalty: 1.50, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 2.45, loyalty: 1.85, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 2.15, loyalty: 1.50, loyaltyTag: 'Nectar' },
      aldi: null,
      lidl: { regular: 1.89 },
      waitrose: { regular: 2.20, loyalty: 1.65, loyaltyTag: 'myWaitrose' },
    },
  },
  {
    id: 'lindt-chocolate-100g',
    name: 'Lindt Excellence 70% Dark Chocolate',
    brand: 'Lindt',
    isBranded: true,
    unit: '100g',
    category: 'Breakfast & Snacks',
    emoji: '🍫',
    searchQuery: 'lindt 70 dark chocolate 100g',
    offQuery: 'lindt excellence 70 cocoa',
    prices: {
      asda: { regular: 2.65, loyalty: 2.00, loyaltyTag: 'Asda Rewards' },
      tesco: { regular: 2.75, loyalty: 2.00, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 3.10, loyalty: 2.35, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 2.75, loyalty: 2.00, loyaltyTag: 'Nectar' },
      aldi: null,
      lidl: null,
      waitrose: { regular: 2.75, loyalty: 2.10, loyaltyTag: 'myWaitrose' },
    },
  },
  {
    id: 'yorkshire-tea-80',
    name: 'Yorkshire Tea Bags',
    brand: 'Yorkshire Tea',
    isBranded: true,
    unit: '80 pack',
    category: 'Drinks',
    emoji: '🫖',
    searchQuery: 'yorkshire tea 80 bags',
    offQuery: 'yorkshire tea',
    prices: {
      asda: { regular: 3.40, loyalty: 2.85, loyaltyTag: 'Asda Rewards' },
      tesco: { regular: 3.50, loyalty: 2.75, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 3.95, loyalty: 3.15, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 3.50, loyalty: 2.75, loyaltyTag: 'Nectar' },
      aldi: { regular: 3.19 },
      lidl: { regular: 3.19, loyalty: 2.79, loyaltyTag: 'Lidl Plus' },
      waitrose: { regular: 3.55, loyalty: 2.95, loyaltyTag: 'myWaitrose' },
    },
  },
  {
    id: 'nescafe-gold-200g',
    name: 'Nescafe Gold Blend Instant Coffee',
    brand: 'Nescafe',
    isBranded: true,
    unit: '200g',
    category: 'Drinks',
    emoji: '☕',
    searchQuery: 'nescafe gold blend 200g',
    offQuery: 'nescafe gold blend',
    prices: {
      asda: { regular: 7.50, loyalty: 5.50, loyaltyTag: 'Asda Rewards' },
      tesco: { regular: 8.10, loyalty: 5.50, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 8.75, loyalty: 6.25, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 8.10, loyalty: 5.50, loyaltyTag: 'Nectar' },
      aldi: null,
      lidl: null,
      waitrose: { regular: 8.20, loyalty: 6.00, loyaltyTag: 'myWaitrose' },
    },
  },
  {
    id: 'tropicana-orange-900ml',
    name: 'Tropicana Smooth Orange Juice',
    brand: 'Tropicana',
    isBranded: true,
    unit: '900ml',
    category: 'Drinks',
    emoji: '🍊',
    searchQuery: 'tropicana smooth orange juice 900ml',
    offQuery: 'tropicana smooth orange juice',
    prices: {
      asda: { regular: 3.25, loyalty: 2.50, loyaltyTag: 'Asda Rewards' },
      tesco: { regular: 3.50, loyalty: 2.50, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 3.95, loyalty: 2.95, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 3.50, loyalty: 2.50, loyaltyTag: 'Nectar' },
      aldi: null,
      lidl: null,
      waitrose: { regular: 3.50, loyalty: 2.65, loyaltyTag: 'myWaitrose' },
    },
  },
  {
    id: 'innocent-smoothie-750ml',
    name: 'Innocent Strawberries & Bananas Smoothie',
    brand: 'Innocent',
    isBranded: true,
    unit: '750ml',
    category: 'Drinks',
    emoji: '🍓',
    searchQuery: 'innocent strawberries bananas smoothie 750ml',
    offQuery: 'innocent strawberries bananas smoothie',
    prices: {
      asda: { regular: 3.75, loyalty: 3.00, loyaltyTag: 'Asda Rewards' },
      tesco: { regular: 4.00, loyalty: 3.00, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 4.35, loyalty: 3.35, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 4.00, loyalty: 3.00, loyaltyTag: 'Nectar' },
      aldi: null,
      lidl: null,
      waitrose: { regular: 4.00, loyalty: 3.15, loyaltyTag: 'myWaitrose' },
    },
  },
  {
    id: 'coca-cola-8pk',
    name: 'Coca-Cola Zero Sugar Cans',
    brand: 'Coca-Cola',
    isBranded: true,
    unit: '8 x 330ml',
    category: 'Drinks',
    emoji: '🥤',
    searchQuery: 'coca cola zero 8 pack cans',
    offQuery: 'coca cola zero sugar',
    prices: {
      asda: { regular: 4.75, loyalty: 4.00, loyaltyTag: 'Asda Rewards' },
      tesco: { regular: 5.00, loyalty: 3.75, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 5.75, loyalty: 4.50, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 5.00, loyalty: 3.75, loyaltyTag: 'Nectar' },
      aldi: { regular: 4.49 },
      lidl: { regular: 4.49, loyalty: 3.99, loyaltyTag: 'Lidl Plus' },
      waitrose: { regular: 5.25, loyalty: 4.25, loyaltyTag: 'myWaitrose' },
    },
  },
  {
    id: 'pepsi-max-8pk',
    name: 'Pepsi Max Cans',
    brand: 'Pepsi',
    isBranded: true,
    unit: '8 x 330ml',
    category: 'Drinks',
    emoji: '🥤',
    searchQuery: 'pepsi max 8 pack cans',
    offQuery: 'pepsi max',
    prices: {
      asda: { regular: 4.25, loyalty: 3.50, loyaltyTag: 'Asda Rewards' },
      tesco: { regular: 4.50, loyalty: 3.50, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 5.15, loyalty: 4.00, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 4.50, loyalty: 3.50, loyaltyTag: 'Nectar' },
      aldi: { regular: 3.99 },
      lidl: { regular: 3.99 },
      waitrose: { regular: 4.65, loyalty: 3.75, loyaltyTag: 'myWaitrose' },
    },
  },
  {
    id: 'mccain-chips-1kg',
    name: 'McCain Home Chips Straight Cut',
    brand: 'McCain',
    isBranded: true,
    unit: '1kg',
    category: 'Frozen',
    emoji: '🍟',
    searchQuery: 'mccain home chips 1kg',
    offQuery: 'mccain home chips',
    prices: {
      asda: { regular: 3.50, loyalty: 2.75, loyaltyTag: 'Asda Rewards' },
      tesco: { regular: 3.70, loyalty: 2.75, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 4.10, loyalty: 3.25, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 3.70, loyalty: 2.75, loyaltyTag: 'Nectar' },
      aldi: null,
      lidl: null,
      waitrose: { regular: 3.80, loyalty: 3.00, loyaltyTag: 'myWaitrose' },
    },
  },
  {
    id: 'birds-eye-fish-fingers-10pk',
    name: 'Birds Eye 10 Cod Fish Fingers',
    brand: 'Birds Eye',
    isBranded: true,
    unit: '10 pack (280g)',
    category: 'Frozen',
    emoji: '🐟',
    searchQuery: 'birds eye 10 cod fish fingers',
    offQuery: 'birds eye cod fish fingers',
    prices: {
      asda: { regular: 3.25, loyalty: 2.50, loyaltyTag: 'Asda Rewards' },
      tesco: { regular: 3.50, loyalty: 2.50, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 3.95, loyalty: 2.95, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 3.50, loyalty: 2.50, loyaltyTag: 'Nectar' },
      aldi: null,
      lidl: null,
      waitrose: { regular: 3.60, loyalty: 2.75, loyaltyTag: 'myWaitrose' },
    },
  },
  {
    id: 'ben-jerrys-465ml',
    name: "Ben & Jerry's Cookie Dough Ice Cream",
    brand: "Ben & Jerry's",
    isBranded: true,
    unit: '465ml',
    category: 'Frozen',
    emoji: '🍨',
    searchQuery: 'ben and jerrys cookie dough 465ml',
    offQuery: 'ben jerrys cookie dough',
    prices: {
      asda: { regular: 5.25, loyalty: 3.75, loyaltyTag: 'Asda Rewards' },
      tesco: { regular: 5.50, loyalty: 3.75, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 5.95, loyalty: 4.25, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 5.50, loyalty: 3.75, loyaltyTag: 'Nectar' },
      aldi: null,
      lidl: null,
      waitrose: { regular: 5.65, loyalty: 4.00, loyaltyTag: 'myWaitrose' },
    },
  },
  {
    id: 'toilet-roll-9pk',
    name: 'Andrex Classic Clean Toilet Tissue',
    brand: 'Andrex',
    isBranded: true,
    unit: '9 rolls',
    category: 'Household',
    emoji: '🧻',
    searchQuery: 'andrex toilet roll 9 pack',
    offQuery: 'andrex classic clean',
    prices: {
      asda: { regular: 6.25, loyalty: 5.00, loyaltyTag: 'Asda Rewards' },
      tesco: { regular: 6.50, loyalty: 5.00, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 7.25, loyalty: 5.75, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 6.50, loyalty: 5.00, loyaltyTag: 'Nectar' },
      aldi: null,
      lidl: { regular: 5.49, loyalty: 4.75, loyaltyTag: 'Lidl Plus' },
      waitrose: { regular: 6.75, loyalty: 5.25, loyaltyTag: 'myWaitrose' },
    },
  },
  {
    id: 'laundry-pods-30',
    name: 'Ariel All-in-1 Laundry Pods',
    brand: 'Ariel',
    isBranded: true,
    unit: '30 washes',
    category: 'Household',
    emoji: '🧺',
    searchQuery: 'ariel all in 1 pods 30',
    offQuery: 'ariel all in 1 pods',
    prices: {
      asda: { regular: 8.50, loyalty: 6.50, loyaltyTag: 'Asda Rewards' },
      tesco: { regular: 9.00, loyalty: 6.00, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 9.75, loyalty: 7.00, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 9.00, loyalty: 6.00, loyaltyTag: 'Nectar' },
      aldi: null,
      lidl: null,
      waitrose: { regular: 9.25, loyalty: 6.75, loyaltyTag: 'myWaitrose' },
    },
  },
  {
    id: 'fairy-liquid-900ml',
    name: 'Fairy Original Washing Up Liquid',
    brand: 'Fairy',
    isBranded: true,
    unit: '900ml',
    category: 'Household',
    emoji: '🫧',
    searchQuery: 'fairy washing up liquid 900ml',
    offQuery: 'fairy washing up liquid',
    prices: {
      asda: { regular: 3.00, loyalty: 2.25, loyaltyTag: 'Asda Rewards' },
      tesco: { regular: 3.25, loyalty: 2.25, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 3.65, loyalty: 2.75, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 3.25, loyalty: 2.25, loyaltyTag: 'Nectar' },
      aldi: { regular: 2.79 },
      lidl: { regular: 2.79, loyalty: 2.29, loyaltyTag: 'Lidl Plus' },
      waitrose: { regular: 3.25, loyalty: 2.50, loyaltyTag: 'myWaitrose' },
    },
  },
  {
    id: 'kitchen-roll-4pk',
    name: 'Plenty Kitchen Towel',
    brand: 'Plenty',
    isBranded: true,
    unit: '4 rolls',
    category: 'Household',
    emoji: '🧻',
    searchQuery: 'plenty kitchen roll 4 pack',
    offQuery: 'plenty kitchen roll',
    prices: {
      asda: { regular: 4.50, loyalty: 3.50, loyaltyTag: 'Asda Rewards' },
      tesco: { regular: 4.75, loyalty: 3.50, loyaltyTag: 'Clubcard' },
      tesco_express: null,
      sainsburys: { regular: 4.75, loyalty: 3.50, loyaltyTag: 'Nectar' },
      aldi: null,
      lidl: null,
      waitrose: { regular: 4.85, loyalty: 3.75, loyaltyTag: 'myWaitrose' },
    },
  },
  {
    id: 'dishwasher-tabs-40',
    name: 'Finish Quantum Dishwasher Tablets',
    brand: 'Finish',
    isBranded: true,
    unit: '40 pack',
    category: 'Household',
    emoji: '🍽️',
    searchQuery: 'finish quantum dishwasher tablets 40',
    offQuery: 'finish quantum dishwasher',
    prices: {
      asda: { regular: 9.00, loyalty: 6.50, loyaltyTag: 'Asda Rewards' },
      tesco: { regular: 9.50, loyalty: 6.00, loyaltyTag: 'Clubcard' },
      tesco_express: null,
      sainsburys: { regular: 9.50, loyalty: 6.00, loyaltyTag: 'Nectar' },
      aldi: null,
      lidl: null,
      waitrose: { regular: 9.75, loyalty: 7.00, loyaltyTag: 'myWaitrose' },
    },
  },
  {
    id: 'shower-gel-500ml',
    name: 'Dove Deeply Nourishing Body Wash',
    brand: 'Dove',
    isBranded: true,
    unit: '450ml',
    category: 'Household',
    emoji: '🧴',
    searchQuery: 'dove body wash 450ml',
    offQuery: 'dove deeply nourishing body wash',
    prices: {
      asda: { regular: 3.25, loyalty: 2.50, loyaltyTag: 'Asda Rewards' },
      tesco: { regular: 3.50, loyalty: 2.25, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 3.95, loyalty: 2.75, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 3.50, loyalty: 2.25, loyaltyTag: 'Nectar' },
      aldi: null,
      lidl: null,
      waitrose: { regular: 3.60, loyalty: 2.50, loyaltyTag: 'myWaitrose' },
    },
  },

  // ═══════════════════════════════════════════════════════════
  // SINGLE-STORE EXCLUSIVES (shows clearly "Not available" at other 6 stores)
  // ═══════════════════════════════════════════════════════════
  {
    id: 'aldi-norpak-500g',
    name: 'Aldi Norpak Spreadable Butter',
    brand: 'Aldi Exclusive',
    isBranded: true,
    isExclusive: true,
    unit: '500g',
    category: 'Dairy & Eggs',
    emoji: '🧈',
    searchQuery: 'norpak spreadable 500g',
    offQuery: 'aldi norpak spreadable',
    prices: {
      asda: null,
      tesco: null,
      tesco_express: null,
      sainsburys: null,
      aldi: { regular: 2.19 },
      lidl: null,
      waitrose: null,
    },
  },
  {
    id: 'lidl-pastel-de-nata',
    name: 'Lidl Bakery Pastel de Nata Custard Tart',
    brand: 'Lidl Bakery',
    isBranded: true,
    isExclusive: true,
    unit: '1 tart',
    category: 'Bakery',
    emoji: '🥧',
    searchQuery: 'lidl pastel de nata',
    offQuery: 'lidl pastel de nata',
    prices: {
      asda: null,
      tesco: null,
      tesco_express: null,
      sainsburys: null,
      aldi: null,
      lidl: { regular: 0.69, loyalty: 0.55, loyaltyTag: 'Lidl Plus' },
      waitrose: null,
    },
  },
  {
    id: 'tesco-finest-lasagne',
    name: 'Tesco Finest Beef Lasagne',
    brand: 'Tesco Finest',
    isBranded: true,
    isExclusive: true,
    unit: '400g',
    category: 'Meat & Fish',
    emoji: '🍝',
    searchQuery: 'tesco finest beef lasagne 400g',
    offQuery: 'tesco finest beef lasagne',
    prices: {
      asda: null,
      tesco: { regular: 4.50, loyalty: 3.75, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 4.85, loyalty: 4.00, loyaltyTag: 'Clubcard' },
      sainsburys: null,
      aldi: null,
      lidl: null,
      waitrose: null,
    },
  },
  {
    id: 'waitrose-duchy-milk',
    name: 'Waitrose Duchy Organic Semi-Skimmed Milk',
    brand: 'Waitrose Duchy Organic',
    isBranded: true,
    isExclusive: true,
    unit: '2 Pints (1.13L)',
    category: 'Dairy & Eggs',
    emoji: '🥛',
    searchQuery: 'waitrose duchy organic semi skimmed milk',
    offQuery: 'waitrose duchy organic milk',
    prices: {
      asda: null,
      tesco: null,
      tesco_express: null,
      sainsburys: null,
      aldi: null,
      lidl: null,
      waitrose: { regular: 1.75, loyalty: 1.50, loyaltyTag: 'myWaitrose' },
    },
  },
  {
    id: 'sainsburys-ttd-sausages',
    name: "Sainsbury's Taste the Difference Pork Sausages",
    brand: 'Taste the Difference',
    isBranded: true,
    isExclusive: true,
    unit: '400g (6 pack)',
    category: 'Meat & Fish',
    emoji: '🌭',
    searchQuery: 'sainsburys taste the difference pork sausages',
    offQuery: 'sainsburys taste the difference sausages',
    prices: {
      asda: null,
      tesco: null,
      tesco_express: null,
      sainsburys: { regular: 3.50, loyalty: 2.75, loyaltyTag: 'Nectar' },
      aldi: null,
      lidl: null,
      waitrose: null,
    },
  },
  {
    id: 'asda-extra-special-pizza',
    name: 'Asda Extra Special Stonebaked Pepperoni Pizza',
    brand: 'Asda Extra Special',
    isBranded: true,
    isExclusive: true,
    unit: '460g',
    category: 'Frozen',
    emoji: '🍕',
    searchQuery: 'asda extra special pepperoni pizza',
    offQuery: 'asda extra special pizza',
    prices: {
      asda: { regular: 4.25, loyalty: 3.50, loyaltyTag: 'Asda Rewards' },
      tesco: null,
      tesco_express: null,
      sainsburys: null,
      aldi: null,
      lidl: null,
      waitrose: null,
    },
  },

  // ═══════════════════════════════════════════════════════════
  // OWN-BRAND EVERYDAY STAPLES (available across all 7 stores)
  // ═══════════════════════════════════════════════════════════
  {
    id: 'milk-4pt',
    name: 'Semi-Skimmed Milk 4 Pints',
    brand: 'Own Brand',
    isBranded: false,
    unit: '2.27L',
    category: 'Dairy & Eggs',
    emoji: '🥛',
    searchQuery: 'semi skimmed milk 4 pints',
    prices: {
      asda: { regular: 1.45 },
      tesco: { regular: 1.45 },
      tesco_express: { regular: 1.65, loyalty: 1.50, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 1.45 },
      aldi: { regular: 1.45 },
      lidl: { regular: 1.45 },
      waitrose: { regular: 1.65 },
    },
  },
  {
    id: 'eggs-12',
    name: 'Free Range Medium Eggs',
    brand: 'Own Brand',
    isBranded: false,
    unit: '12 pack',
    category: 'Dairy & Eggs',
    emoji: '🥚',
    searchQuery: 'free range medium eggs 12',
    prices: {
      asda: { regular: 2.75 },
      tesco: { regular: 2.85, loyalty: 2.50, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 3.15, loyalty: 2.75, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 2.80, loyalty: 2.55, loyaltyTag: 'Nectar' },
      aldi: { regular: 2.49 },
      lidl: { regular: 2.49, loyalty: 2.29, loyaltyTag: 'Lidl Plus' },
      waitrose: { regular: 3.25 },
    },
  },
  {
    id: 'butter-250g',
    name: 'Salted Block Butter',
    brand: 'Own Brand',
    isBranded: false,
    unit: '250g',
    category: 'Dairy & Eggs',
    emoji: '🧈',
    searchQuery: 'salted block butter 250g',
    prices: {
      asda: { regular: 1.89 },
      tesco: { regular: 1.99, loyalty: 1.75, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 2.25, loyalty: 1.95, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 1.99, loyalty: 1.79, loyaltyTag: 'Nectar' },
      aldi: { regular: 1.79 },
      lidl: { regular: 1.79 },
      waitrose: { regular: 2.20, loyalty: 1.95, loyaltyTag: 'myWaitrose' },
    },
  },
  {
    id: 'cheddar-400g',
    name: 'Mature Cheddar Cheese',
    brand: 'Own Brand',
    isBranded: false,
    unit: '400g',
    category: 'Dairy & Eggs',
    emoji: '🧀',
    searchQuery: 'mature cheddar cheese 400g',
    prices: {
      asda: { regular: 2.89, loyalty: 2.60, loyaltyTag: 'Asda Rewards' },
      tesco: { regular: 3.10, loyalty: 2.65, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 3.45, loyalty: 2.95, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 3.15, loyalty: 2.65, loyaltyTag: 'Nectar' },
      aldi: { regular: 2.49 },
      lidl: { regular: 2.49, loyalty: 2.19, loyaltyTag: 'Lidl Plus' },
      waitrose: { regular: 3.50 },
    },
  },
  {
    id: 'greek-yogurt-500g',
    name: 'Greek Style Natural Yogurt',
    brand: 'Own Brand',
    isBranded: false,
    unit: '500g',
    category: 'Dairy & Eggs',
    emoji: '🥣',
    searchQuery: 'greek style natural yogurt 500g',
    prices: {
      asda: { regular: 1.15 },
      tesco: { regular: 1.20, loyalty: 1.00, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 1.40, loyalty: 1.20, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 1.20 },
      aldi: { regular: 0.99 },
      lidl: { regular: 0.99 },
      waitrose: { regular: 1.50, loyalty: 1.25, loyaltyTag: 'myWaitrose' },
    },
  },
  {
    id: 'bananas-5pk',
    name: 'Fairtrade Bananas',
    brand: 'Own Brand',
    isBranded: false,
    unit: '5 pack',
    category: 'Fresh Produce',
    emoji: '🍌',
    searchQuery: 'bananas 5 pack',
    prices: {
      asda: { regular: 0.78 },
      tesco: { regular: 0.78 },
      tesco_express: { regular: 0.95 },
      sainsburys: { regular: 0.78 },
      aldi: { regular: 0.75 },
      lidl: { regular: 0.75 },
      waitrose: { regular: 0.95 },
    },
  },
  {
    id: 'apples-6pk',
    name: 'Gala Apples',
    brand: 'Own Brand',
    isBranded: false,
    unit: '6 pack',
    category: 'Fresh Produce',
    emoji: '🍎',
    searchQuery: 'gala apples 6 pack',
    prices: {
      asda: { regular: 1.69 },
      tesco: { regular: 1.75, loyalty: 1.50, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 2.00, loyalty: 1.75, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 1.75, loyalty: 1.50, loyaltyTag: 'Nectar' },
      aldi: { regular: 1.49 },
      lidl: { regular: 1.49, loyalty: 1.29, loyaltyTag: 'Lidl Plus' },
      waitrose: { regular: 2.15 },
    },
  },
  {
    id: 'potatoes-2kg',
    name: 'White Potatoes',
    brand: 'Own Brand',
    isBranded: false,
    unit: '2kg',
    category: 'Fresh Produce',
    emoji: '🥔',
    searchQuery: 'white potatoes 2kg',
    prices: {
      asda: { regular: 1.45 },
      tesco: { regular: 1.50, loyalty: 1.35, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 1.85 },
      sainsburys: { regular: 1.50 },
      aldi: { regular: 1.29 },
      lidl: { regular: 1.29 },
      waitrose: { regular: 1.95 },
    },
  },
  {
    id: 'broccoli-350g',
    name: 'Fresh Broccoli',
    brand: 'Own Brand',
    isBranded: false,
    unit: '350g',
    category: 'Fresh Produce',
    emoji: '🥦',
    searchQuery: 'broccoli 350g',
    prices: {
      asda: { regular: 0.79 },
      tesco: { regular: 0.82 },
      tesco_express: { regular: 0.99 },
      sainsburys: { regular: 0.82 },
      aldi: { regular: 0.75 },
      lidl: { regular: 0.75 },
      waitrose: { regular: 1.10 },
    },
  },
  {
    id: 'carrots-1kg',
    name: 'Carrots',
    brand: 'Own Brand',
    isBranded: false,
    unit: '1kg',
    category: 'Fresh Produce',
    emoji: '🥕',
    searchQuery: 'carrots 1kg',
    prices: {
      asda: { regular: 0.65 },
      tesco: { regular: 0.69 },
      tesco_express: { regular: 0.85 },
      sainsburys: { regular: 0.69 },
      aldi: { regular: 0.65 },
      lidl: { regular: 0.65 },
      waitrose: { regular: 0.90 },
    },
  },
  {
    id: 'tomatoes-6pk',
    name: 'Salad Tomatoes',
    brand: 'Own Brand',
    isBranded: false,
    unit: '6 pack',
    category: 'Fresh Produce',
    emoji: '🍅',
    searchQuery: 'salad tomatoes 6 pack',
    prices: {
      asda: { regular: 0.99 },
      tesco: { regular: 1.05 },
      tesco_express: { regular: 1.25 },
      sainsburys: { regular: 1.05 },
      aldi: { regular: 0.95 },
      lidl: { regular: 0.95 },
      waitrose: { regular: 1.40 },
    },
  },
  {
    id: 'avocados-2pk',
    name: 'Ripe & Ready Avocados',
    brand: 'Own Brand',
    isBranded: false,
    unit: '2 pack',
    category: 'Fresh Produce',
    emoji: '🥑',
    searchQuery: 'ripe avocados 2 pack',
    prices: {
      asda: { regular: 1.55 },
      tesco: { regular: 1.65, loyalty: 1.40, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 1.95, loyalty: 1.65, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 1.65, loyalty: 1.40, loyaltyTag: 'Nectar' },
      aldi: { regular: 1.39 },
      lidl: { regular: 1.39, loyalty: 1.19, loyaltyTag: 'Lidl Plus' },
      waitrose: { regular: 2.10, loyalty: 1.75, loyaltyTag: 'myWaitrose' },
    },
  },
  {
    id: 'chicken-breast-650g',
    name: 'British Chicken Breast Fillets',
    brand: 'Own Brand',
    isBranded: false,
    unit: '650g',
    category: 'Meat & Fish',
    emoji: '🍗',
    searchQuery: 'chicken breast fillets 650g',
    prices: {
      asda: { regular: 4.49 },
      tesco: { regular: 4.60, loyalty: 4.15, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 5.15, loyalty: 4.65, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 4.60, loyalty: 4.20, loyaltyTag: 'Nectar' },
      aldi: { regular: 4.19 },
      lidl: { regular: 4.19, loyalty: 3.89, loyaltyTag: 'Lidl Plus' },
      waitrose: { regular: 5.50 },
    },
  },
  {
    id: 'beef-mince-500g',
    name: 'Lean Beef Mince 5% Fat',
    brand: 'Own Brand',
    isBranded: false,
    unit: '500g',
    category: 'Meat & Fish',
    emoji: '🥩',
    searchQuery: 'lean beef mince 5% fat 500g',
    prices: {
      asda: { regular: 3.49 },
      tesco: { regular: 3.60, loyalty: 3.25, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 4.05, loyalty: 3.60, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 3.60, loyalty: 3.25, loyaltyTag: 'Nectar' },
      aldi: { regular: 3.29 },
      lidl: { regular: 3.29 },
      waitrose: { regular: 4.40 },
    },
  },
  {
    id: 'salmon-fillets-240g',
    name: 'Scottish Salmon Fillets',
    brand: 'Own Brand',
    isBranded: false,
    unit: '240g (2 pack)',
    category: 'Meat & Fish',
    emoji: '🐟',
    searchQuery: 'salmon fillets 2 pack',
    prices: {
      asda: { regular: 3.85, loyalty: 3.50, loyaltyTag: 'Asda Rewards' },
      tesco: { regular: 4.10, loyalty: 3.50, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 4.50, loyalty: 3.90, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 4.00, loyalty: 3.50, loyaltyTag: 'Nectar' },
      aldi: { regular: 3.49 },
      lidl: { regular: 3.49, loyalty: 3.19, loyaltyTag: 'Lidl Plus' },
      waitrose: { regular: 4.95, loyalty: 4.25, loyaltyTag: 'myWaitrose' },
    },
  },
  {
    id: 'bacon-300g',
    name: 'Smoked Back Bacon Rashers',
    brand: 'Own Brand',
    isBranded: false,
    unit: '300g',
    category: 'Meat & Fish',
    emoji: '🥓',
    searchQuery: 'smoked back bacon 300g',
    prices: {
      asda: { regular: 2.25 },
      tesco: { regular: 2.40, loyalty: 2.00, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 2.75, loyalty: 2.30, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 2.35, loyalty: 2.00, loyaltyTag: 'Nectar' },
      aldi: { regular: 1.99 },
      lidl: { regular: 1.99 },
      waitrose: { regular: 3.10 },
    },
  },
  {
    id: 'bread-800g',
    name: 'Thick Sliced White / Wholemeal Bread',
    brand: 'Own Brand',
    isBranded: false,
    unit: '800g',
    category: 'Bakery',
    emoji: '🍞',
    searchQuery: 'sliced bread 800g',
    prices: {
      asda: { regular: 0.75 },
      tesco: { regular: 0.75 },
      tesco_express: { regular: 0.95 },
      sainsburys: { regular: 0.75 },
      aldi: { regular: 0.74 },
      lidl: { regular: 0.74 },
      waitrose: { regular: 1.15 },
    },
  },
  {
    id: 'wraps-8pk',
    name: 'Plain Tortilla Wraps',
    brand: 'Own Brand',
    isBranded: false,
    unit: '8 pack',
    category: 'Bakery',
    emoji: '🌯',
    searchQuery: 'tortilla wraps 8 pack',
    prices: {
      asda: { regular: 1.10 },
      tesco: { regular: 1.15 },
      tesco_express: { regular: 1.35 },
      sainsburys: { regular: 1.15 },
      aldi: { regular: 0.99 },
      lidl: { regular: 0.99 },
      waitrose: { regular: 1.50 },
    },
  },
  {
    id: 'penne-pasta-500g',
    name: 'Penne Pasta',
    brand: 'Own Brand',
    isBranded: false,
    unit: '500g',
    category: 'Pantry & Tins',
    emoji: '🍝',
    searchQuery: 'penne pasta 500g',
    prices: {
      asda: { regular: 0.75 },
      tesco: { regular: 0.75 },
      tesco_express: { regular: 0.95 },
      sainsburys: { regular: 0.75 },
      aldi: { regular: 0.69 },
      lidl: { regular: 0.69 },
      waitrose: { regular: 1.05 },
    },
  },
  {
    id: 'chopped-tomatoes-400g',
    name: 'Chopped Tomatoes',
    brand: 'Own Brand',
    isBranded: false,
    unit: '400g',
    category: 'Pantry & Tins',
    emoji: '🥫',
    searchQuery: 'chopped tomatoes 400g',
    prices: {
      asda: { regular: 0.49 },
      tesco: { regular: 0.49 },
      tesco_express: { regular: 0.65 },
      sainsburys: { regular: 0.49 },
      aldi: { regular: 0.47 },
      lidl: { regular: 0.47 },
      waitrose: { regular: 0.70 },
    },
  },
  {
    id: 'olive-oil-500ml',
    name: 'Extra Virgin Olive Oil',
    brand: 'Own Brand',
    isBranded: false,
    unit: '500ml',
    category: 'Pantry & Tins',
    emoji: '🫒',
    searchQuery: 'extra virgin olive oil 500ml',
    prices: {
      asda: { regular: 5.25 },
      tesco: { regular: 5.50, loyalty: 4.75, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 6.10, loyalty: 5.25, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 5.50, loyalty: 4.75, loyaltyTag: 'Nectar' },
      aldi: { regular: 4.49 },
      lidl: { regular: 4.49 },
      waitrose: { regular: 6.25, loyalty: 5.25, loyaltyTag: 'myWaitrose' },
    },
  },
  {
    id: 'porridge-oats-1kg',
    name: 'Rolled Porridge Oats',
    brand: 'Own Brand',
    isBranded: false,
    unit: '1kg',
    category: 'Breakfast & Snacks',
    emoji: '🌾',
    searchQuery: 'porridge oats 1kg',
    prices: {
      asda: { regular: 0.90 },
      tesco: { regular: 0.90 },
      tesco_express: { regular: 1.25 },
      sainsburys: { regular: 0.90 },
      aldi: { regular: 0.89 },
      lidl: { regular: 0.89 },
      waitrose: { regular: 1.35 },
    },
  },
  {
    id: 'frozen-peas-900g',
    name: 'Garden Peas (Frozen)',
    brand: 'Own Brand',
    isBranded: false,
    unit: '900g',
    category: 'Frozen',
    emoji: '🫛',
    searchQuery: 'frozen garden peas 900g',
    prices: {
      asda: { regular: 1.15 },
      tesco: { regular: 1.20 },
      tesco_express: { regular: 1.50 },
      sainsburys: { regular: 1.20 },
      aldi: { regular: 0.99 },
      lidl: { regular: 0.99 },
      waitrose: { regular: 1.60 },
    },
  },
];

/**
 * Fetches official 640x640 studio-quality UK product packshot from Sainsbury's public catalog.
 */
async function fetchStudioPackshot(query) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const url = `https://www.sainsburys.co.uk/groceries-api/gol-services/product/v1/product?filter[keyword]=${encodeURIComponent(
      query
    )}&page_number=1&page_size=3`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        Accept: 'application/json',
      },
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json();
    const first = data?.products?.[0];
    const img = first?.image;
    if (!img || !img.startsWith('https://')) return null;

    // Upgrade `/gol/{id}/image.jpg` -> `/gol/{id}/1/640x640.jpg` for crisp HD studio quality
    const hdUrl = img.replace(/\/image\.jpg(\?.*)?$/i, '/1/640x640.jpg');
    try {
      const head = await fetch(hdUrl, { method: 'HEAD' });
      if (head.ok) return hdUrl;
    } catch {
      // fall back to standard image.jpg
    }
    return img;
  } catch {
    return null;
  }
}

/**
 * Fallback: fetches high-res (.400.jpg) product photo from Open Food Facts.
 */
async function fetchOpenFoodFactsImage(query) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    const url = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(
      query
    )}&search_simple=1&action=process&json=1&page_size=5&fields=product_name,image_front_url,image_front_small_url`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'UKBasketPriceCompare/1.0 (https://hazproject.github.io)',
        Accept: 'application/json',
      },
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json();
    const products = data?.products || [];
    for (const p of products) {
      const img = p.image_front_url || p.image_front_small_url;
      if (img && img.startsWith('https://')) {
        return img.replace(/\.200\.jpg$/i, '.400.jpg');
      }
    }
    return null;
  } catch {
    return null;
  }
}

// Comprehensive UK supermarket aisle queries (~1,000+ real products refreshed daily)
const LIVE_CATALOG_QUERIES = [
  // Meat & Fish
  { q: 'chicken', category: 'Meat & Fish', emoji: '🍗', limit: 24 },
  { q: 'beef', category: 'Meat & Fish', emoji: '🥩', limit: 16 },
  { q: 'pork', category: 'Meat & Fish', emoji: '🥓', limit: 16 },
  { q: 'lamb', category: 'Meat & Fish', emoji: '🥩', limit: 12 },
  { q: 'sausages', category: 'Meat & Fish', emoji: '🌭', limit: 12 },
  { q: 'bacon', category: 'Meat & Fish', emoji: '🥓', limit: 12 },
  { q: 'salmon', category: 'Meat & Fish', emoji: '🐟', limit: 16 },
  { q: 'cod', category: 'Meat & Fish', emoji: '🐟', limit: 12 },
  { q: 'prawns', category: 'Meat & Fish', emoji: '🦐', limit: 12 },
  { q: 'tuna', category: 'Meat & Fish', emoji: '🐟', limit: 12 },
  // Dairy & Eggs
  { q: 'milk', category: 'Dairy & Eggs', emoji: '🥛', limit: 16 },
  { q: 'oat milk', category: 'Dairy & Eggs', emoji: '🌾', limit: 12 },
  { q: 'butter', category: 'Dairy & Eggs', emoji: '🧈', limit: 16 },
  { q: 'cheddar', category: 'Dairy & Eggs', emoji: '🧀', limit: 16 },
  { q: 'mozzarella', category: 'Dairy & Eggs', emoji: '🧀', limit: 12 },
  { q: 'eggs', category: 'Dairy & Eggs', emoji: '🥚', limit: 12 },
  { q: 'yogurt', category: 'Dairy & Eggs', emoji: '🥣', limit: 16 },
  { q: 'cream', category: 'Dairy & Eggs', emoji: '🥛', limit: 12 },
  // Fresh Produce
  { q: 'apples', category: 'Fresh Produce', emoji: '🍎', limit: 12 },
  { q: 'bananas', category: 'Fresh Produce', emoji: '🍌', limit: 12 },
  { q: 'strawberries', category: 'Fresh Produce', emoji: '🍓', limit: 12 },
  { q: 'grapes', category: 'Fresh Produce', emoji: '🍇', limit: 12 },
  { q: 'potatoes', category: 'Fresh Produce', emoji: '🥔', limit: 16 },
  { q: 'tomatoes', category: 'Fresh Produce', emoji: '🍅', limit: 16 },
  { q: 'carrots', category: 'Fresh Produce', emoji: '🥕', limit: 12 },
  { q: 'broccoli', category: 'Fresh Produce', emoji: '🥦', limit: 12 },
  { q: 'onions', category: 'Fresh Produce', emoji: '🧅', limit: 12 },
  { q: 'salad', category: 'Fresh Produce', emoji: '🥗', limit: 16 },
  { q: 'mushrooms', category: 'Fresh Produce', emoji: '🍄', limit: 12 },
  { q: 'avocado', category: 'Fresh Produce', emoji: '🥑', limit: 12 },
  // Bakery
  { q: 'bread', category: 'Bakery', emoji: '🍞', limit: 16 },
  { q: 'wraps', category: 'Bakery', emoji: '🌯', limit: 12 },
  { q: 'bagels', category: 'Bakery', emoji: '🥯', limit: 12 },
  { q: 'croissants', category: 'Bakery', emoji: '🥐', limit: 12 },
  // Pantry & Tins
  { q: 'pasta', category: 'Pantry & Tins', emoji: '🍝', limit: 16 },
  { q: 'rice', category: 'Pantry & Tins', emoji: '🍚', limit: 16 },
  { q: 'noodles', category: 'Pantry & Tins', emoji: '🍜', limit: 12 },
  { q: 'baked beans', category: 'Pantry & Tins', emoji: '🥫', limit: 12 },
  { q: 'soup', category: 'Pantry & Tins', emoji: '🥣', limit: 12 },
  { q: 'olive oil', category: 'Pantry & Tins', emoji: '🫒', limit: 12 },
  { q: 'pasta sauce', category: 'Pantry & Tins', emoji: '🍝', limit: 12 },
  { q: 'ketchup', category: 'Pantry & Tins', emoji: '🍅', limit: 12 },
  // Breakfast & Snacks
  { q: 'cereal', category: 'Breakfast & Snacks', emoji: '🥣', limit: 16 },
  { q: 'porridge oats', category: 'Breakfast & Snacks', emoji: '🌾', limit: 12 },
  { q: 'crisps', category: 'Breakfast & Snacks', emoji: '🥔', limit: 16 },
  { q: 'chocolate', category: 'Breakfast & Snacks', emoji: '🍫', limit: 16 },
  { q: 'biscuits', category: 'Breakfast & Snacks', emoji: '🍪', limit: 16 },
  // Drinks
  { q: 'coffee', category: 'Drinks', emoji: '☕', limit: 16 },
  { q: 'tea bags', category: 'Drinks', emoji: '🫖', limit: 12 },
  { q: 'orange juice', category: 'Drinks', emoji: '🍊', limit: 12 },
  { q: 'cola', category: 'Drinks', emoji: '🥤', limit: 12 },
  { q: 'sparkling water', category: 'Drinks', emoji: '💧', limit: 12 },
  // Frozen
  { q: 'frozen pizza', category: 'Frozen', emoji: '🍕', limit: 16 },
  { q: 'frozen chips', category: 'Frozen', emoji: '🍟', limit: 12 },
  { q: 'ice cream', category: 'Frozen', emoji: '🍨', limit: 16 },
  { q: 'frozen vegetables', category: 'Frozen', emoji: '🫛', limit: 12 },
  // Household
  { q: 'toilet roll', category: 'Household', emoji: '🧻', limit: 12 },
  { q: 'kitchen roll', category: 'Household', emoji: '🧻', limit: 12 },
  { q: 'laundry', category: 'Household', emoji: '🧺', limit: 16 },
  { q: 'washing up liquid', category: 'Household', emoji: '🫧', limit: 12 },
  { q: 'dishwasher tablets', category: 'Household', emoji: '🍽️', limit: 12 },
  { q: 'shower gel', category: 'Household', emoji: '🧴', limit: 12 },
  { q: 'toothpaste', category: 'Household', emoji: '🪥', limit: 12 },
];

async function fetchLiveSainsburysBatch(query, limit = 12) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    const url = `https://www.sainsburys.co.uk/groceries-api/gol-services/product/v1/product?filter[keyword]=${encodeURIComponent(
      query
    )}&page_number=1&page_size=${limit}`;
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

async function fetchLiveAldiBatch(query, limit = 12) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    const url = `https://api.aldi.co.uk/v3/product-search?currency=GBP&serviceType=walk-in&q=${encodeURIComponent(
      query
    )}&limit=${limit}&offset=0`;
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

function makeEmptyPrices() {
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

/**
 * Optional live check against Sainsbury's public product search JSON endpoint.
 */
async function tryFetchSainsburysPrice(query) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const url = `https://www.sainsburys.co.uk/groceries-api/gol-services/product/v1/product?filter[keyword]=${encodeURIComponent(
      query
    )}&page_number=1&page_size=3`;
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        Accept: 'application/json',
      },
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = await res.json();
    const first = data?.products?.[0];
    const regular = Number(first?.retail_price?.price);
    if (!Number.isFinite(regular) || regular <= 0) return null;
    const nectar = Number(first?.nectar_price?.retail_price);
    return {
      regular: Number(regular.toFixed(2)),
      ...(Number.isFinite(nectar) && nectar > 0 && nectar < regular
        ? { loyalty: Number(nectar.toFixed(2)), loyaltyTag: 'Nectar' }
        : {}),
    };
  } catch {
    return null;
  }
}

async function main() {
  let previousData = null;
  if (fs.existsSync(PUBLIC_OUT)) {
    try {
      previousData = JSON.parse(fs.readFileSync(PUBLIC_OUT, 'utf8'));
    } catch {
      previousData = null;
    }
  }

  const prevMap = new Map();
  if (previousData?.products) {
    for (const p of previousData.products) {
      prevMap.set(p.id, p);
    }
  }

  const enableLiveFetch = process.env.ENABLE_LIVE_FETCH === '1';
  const fetchImages = process.env.FETCH_IMAGES === '1';
  let liveUpdatedCount = 0;
  let imagesFoundCount = 0;

  const products = [];
  for (const item of BASELINE_PRODUCTS) {
    const prevItem = prevMap.get(item.id);
    const nextPrices = {};

    for (const store of STORES) {
      const basePrice = item.prices[store.id];
      if (!basePrice) {
        // Explicitly unavailable at this store
        nextPrices[store.id] = null;
        continue;
      }

      const prevStorePrice = prevItem?.prices?.[store.id];
      const promoLabel = DAILY_PROMOS[item.id]?.[store.id];
      const entry = {
        regular: basePrice.regular,
        ...(basePrice.loyalty !== undefined ? { loyalty: basePrice.loyalty } : {}),
        ...(basePrice.loyaltyTag ? { loyaltyTag: basePrice.loyaltyTag } : {}),
        ...(promoLabel ? { promo: promoLabel } : {}),
      };

      if (enableLiveFetch && store.id === 'sainsburys') {
        const live = await tryFetchSainsburysPrice(item.searchQuery);
        if (live) {
          entry.regular = live.regular;
          if (live.loyalty) {
            entry.loyalty = live.loyalty;
            entry.loyaltyTag = live.loyaltyTag;
          }
          entry.liveSynced = true;
          liveUpdatedCount++;
        }
      }

      if (prevStorePrice && prevStorePrice.regular !== entry.regular) {
        entry.prevRegular = prevStorePrice.regular;
      } else if (prevStorePrice?.prevRegular) {
        entry.prevRegular = prevStorePrice.prevRegular;
      }

      nextPrices[store.id] = entry;
    }

    // Refresh or preserve high-res studio packshot imageUrl
    const forceStudioImages = process.env.FORCE_STUDIO_IMAGES === '1';
    let imageUrl = forceStudioImages ? null : prevItem?.imageUrl || null;

    if (!imageUrl && (fetchImages || forceStudioImages)) {
      const isOtherStoreExclusive = Boolean(item.isExclusive && !item.prices.sainsburys);
      if (!isOtherStoreExclusive) {
        imageUrl = await fetchStudioPackshot(item.searchQuery);
      }
      if (!imageUrl && (item.offQuery || item.isBranded)) {
        imageUrl = await fetchOpenFoodFactsImage(item.offQuery || item.searchQuery);
      }
      if (imageUrl) {
        imagesFoundCount++;
        console.log(`  [HD img] ${item.name} -> ${imageUrl}`);
      }
    } else if (imageUrl) {
      if (imageUrl.endsWith('.200.jpg')) {
        imageUrl = imageUrl.replace(/\.200\.jpg$/i, '.400.jpg');
      }
      imagesFoundCount++;
    }

    const { offQuery: _unused, ...cleanItem } = item;
    products.push({
      ...cleanItem,
      ...(imageUrl ? { imageUrl } : {}),
      prices: nextPrices,
    });
  }

  // Expand catalog with live Sainsbury's & Aldi UK products (when EXPAND_LIVE_CATALOG=1 or ENABLE_LIVE_FETCH=1)
  const expandLive = process.env.EXPAND_LIVE_CATALOG === '1' || enableLiveFetch;
  const seenIds = new Set(products.map((p) => p.id));
  const seenNames = new Set(products.map((p) => p.name.toLowerCase()));
  let liveCatalogAdded = 0;

  if (expandLive) {
    // Run in parallel chunks of 6 so all 60+ aisle queries finish in ~15-20s
    const CHUNK = 6;
    for (let i = 0; i < LIVE_CATALOG_QUERIES.length; i += CHUNK) {
      const slice = LIVE_CATALOG_QUERIES.slice(i, i + CHUNK);
      const batchResults = await Promise.all(
        slice.map(async (qItem) => {
          const [sBatch, aBatch] = await Promise.all([
            fetchLiveSainsburysBatch(qItem.q, qItem.limit),
            fetchLiveAldiBatch(qItem.q, qItem.limit),
          ]);
          return { qItem, sBatch, aBatch };
        })
      );

      for (const { qItem, sBatch, aBatch } of batchResults) {
      for (const p of sBatch.slice(0, qItem.limit)) {
        const retail = Number(p?.retail_price?.price);
        if (!Number.isFinite(retail) || retail <= 0 || !p?.name) continue;
        const id = `sainsburys-${p.product_uid || p.sainId}`;
        const nameKey = p.name.toLowerCase();
        if (seenIds.has(id) || seenNames.has(nameKey)) continue;
        seenIds.add(id);
        seenNames.add(nameKey);

        const nectar = Number(p?.nectar_price?.retail_price);
        const firstPromo = Array.isArray(p?.promotions) ? p.promotions[0] : null;
        const origPrice = Number(firstPromo?.original_price);
        const storeEntry = {
          regular: Number((Number.isFinite(origPrice) && origPrice > retail ? origPrice : retail).toFixed(2)),
          liveSynced: true,
        };
        if (Number.isFinite(nectar) && nectar > 0 && nectar < retail) {
          storeEntry.loyalty = Number(nectar.toFixed(2));
          storeEntry.loyaltyTag = 'Nectar';
          storeEntry.promo = firstPromo?.strap_line || 'Nectar Price';
        } else if (Number.isFinite(origPrice) && origPrice > retail) {
          storeEntry.loyalty = Number(retail.toFixed(2));
          storeEntry.loyaltyTag = 'Promo';
          storeEntry.promo = firstPromo?.strap_line || `Was £${origPrice.toFixed(2)}`;
        } else if (firstPromo?.strap_line) {
          storeEntry.promo = firstPromo.strap_line;
        }

        let img = p.image || null;
        if (img && img.startsWith('https://')) {
          img = img.replace(/\/image\.jpg(\?.*)?$/i, '/1/640x640.jpg');
        }
        const brandName = p.attributes?.brand?.[0] || "Sainsbury's";
        const prices = makeEmptyPrices();
        prices.sainsburys = storeEntry;

        products.push({
          id,
          name: p.name,
          brand: brandName,
          isBranded: !brandName.toLowerCase().includes('sainsbury'),
          isExclusive: brandName.toLowerCase().includes('sainsbury'),
          unit: p?.unit_price?.price
            ? `£${Number(p.unit_price.price).toFixed(2)}/${p.unit_price.measure || 'unit'}`
            : '1 item',
          category: qItem.category,
          emoji: qItem.emoji,
          searchQuery: p.name,
          ...(img ? { imageUrl: img } : {}),
          prices,
        });
        liveCatalogAdded++;
      }

      for (const p of aBatch.slice(0, qItem.limit)) {
        const pence = Number(p?.price?.amountRelevant ?? p?.price?.amount);
        if (!Number.isFinite(pence) || pence <= 0 || !p?.name) continue;
        const id = `aldi-${p.sku}`;
        const fullName =
          p.brandName && !String(p.name).toLowerCase().includes(String(p.brandName).toLowerCase())
            ? `${p.brandName} ${p.name}`
            : p.name;
        const nameKey = fullName.toLowerCase();
        if (seenIds.has(id) || seenNames.has(nameKey)) continue;
        seenIds.add(id);
        seenNames.add(nameKey);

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

        const prices = makeEmptyPrices();
        prices.aldi = {
          regular: Number((pence / 100).toFixed(2)),
          ...(promo ? { promo } : {}),
          liveSynced: true,
        };

        products.push({
          id,
          name: fullName,
          brand: p.brandName || 'Aldi',
          isBranded: Boolean(p.brandName),
          isExclusive: true,
          unit: p.sellingSize || p?.price?.comparisonDisplay || '1 item',
          category: qItem.category,
          emoji: qItem.emoji,
          searchQuery: fullName,
          ...(img ? { imageUrl: img } : {}),
          prices,
        });
        liveCatalogAdded++;
      }
      }
    }
  } else if (previousData?.products) {
    // Preserve previously synced live catalog items when running offline
    for (const prevP of previousData.products) {
      if (!seenIds.has(prevP.id)) {
        seenIds.add(prevP.id);
        products.push(prevP);
      }
    }
  }

  const now = new Date();
  const payload = {
    schemaVersion: 3,
    currency: 'GBP',
    symbol: '£',
    lastUpdated: now.toISOString(),
    updateSchedule: 'Daily 06:00 UK (GitHub Actions)',
    liveSyncedItems: liveUpdatedCount + liveCatalogAdded,
    stores: STORES,
    products,
  };

  for (const outPath of [PUBLIC_OUT, ROOT_OUT]) {
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, JSON.stringify(payload, null, 2) + '\n', 'utf8');
  }

  console.log(
    `[uk-grocery] Wrote ${products.length} products across ${STORES.length} stores (images: ${imagesFoundCount}, live synced: ${liveUpdatedCount}) at ${payload.lastUpdated}`
  );
  process.exit(0);
}

main().catch((err) => {
  console.error('[uk-grocery] Update failed:', err);
  process.exit(1);
});
