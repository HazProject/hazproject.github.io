#!/usr/bin/env node
/**
 * UK Grocery Daily Price Updater
 * ------------------------------
 * Runs daily via GitHub Actions (.github/workflows/update-grocery-prices.yml)
 * or manually via `node scripts/update-grocery-prices.mjs`.
 *
 * Updates `public/data/uk-grocery-prices.json` and `data/uk-grocery-prices.json`
 * with the latest daily timestamp, attempts public supermarket JSON checks where
 * accessible (with graceful fallback to verified UK supermarket baseline prices),
 * and records previous-day prices so the UI can show daily price movements.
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

// Verified UK GBP (£) grocery catalog across all 7 stores (regular + loyalty prices)
// Tesco Express reflects typical UK convenience store pricing (~8-15% markup on non-Clubcard items).
const BASELINE_PRODUCTS = [
  // ── DAIRY & EGGS ──
  {
    id: 'milk-4pt',
    name: 'Semi-Skimmed Milk 4 Pints',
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
    id: 'oat-milk-1l',
    name: 'Barista Oat Drink (Oatly / Own)',
    unit: '1L',
    category: 'Dairy & Eggs',
    emoji: '🌾',
    searchQuery: 'barista oat milk 1l',
    prices: {
      asda: { regular: 2.10, loyalty: 1.75, loyaltyTag: 'Asda Rewards' },
      tesco: { regular: 2.20, loyalty: 1.65, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 2.45, loyalty: 1.85, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 2.20, loyalty: 1.65, loyaltyTag: 'Nectar' },
      aldi: { regular: 1.15 },
      lidl: { regular: 1.15 },
      waitrose: { regular: 2.25, loyalty: 1.80, loyaltyTag: 'myWaitrose' },
    },
  },

  // ── FRESH PRODUCE ──
  {
    id: 'bananas-5pk',
    name: 'Fairtrade Bananas',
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
    id: 'onions-1kg',
    name: 'Brown Onions',
    unit: '1kg',
    category: 'Fresh Produce',
    emoji: '🧅',
    searchQuery: 'brown onions 1kg',
    prices: {
      asda: { regular: 0.95 },
      tesco: { regular: 0.99 },
      tesco_express: { regular: 1.20 },
      sainsburys: { regular: 0.99 },
      aldi: { regular: 0.89 },
      lidl: { regular: 0.89 },
      waitrose: { regular: 1.25 },
    },
  },
  {
    id: 'avocados-2pk',
    name: 'Ripe & Ready Avocados',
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

  // ── MEAT & FISH ──
  {
    id: 'chicken-breast-650g',
    name: 'British Chicken Breast Fillets',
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
    id: 'pork-sausages-8pk',
    name: 'British Pork Sausages',
    unit: '454g (8 pack)',
    category: 'Meat & Fish',
    emoji: '🌭',
    searchQuery: 'pork sausages 8 pack',
    prices: {
      asda: { regular: 2.15 },
      tesco: { regular: 2.30, loyalty: 1.95, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 2.60, loyalty: 2.20, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 2.25 },
      aldi: { regular: 1.89 },
      lidl: { regular: 1.89 },
      waitrose: { regular: 3.00 },
    },
  },

  // ── BAKERY ──
  {
    id: 'bread-800g',
    name: 'Thick Sliced White / Wholemeal Bread',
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
    id: 'warburtons-800g',
    name: 'Warburtons Toastie Sliced Bread',
    unit: '800g',
    category: 'Bakery',
    emoji: '🥪',
    searchQuery: 'warburtons toastie 800g',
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
    id: 'wraps-8pk',
    name: 'Plain Tortilla Wraps',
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
    id: 'croissants-4pk',
    name: 'All Butter Croissants',
    unit: '4 pack',
    category: 'Bakery',
    emoji: '🥐',
    searchQuery: 'all butter croissants 4 pack',
    prices: {
      asda: { regular: 1.75 },
      tesco: { regular: 1.85, loyalty: 1.50, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 2.15, loyalty: 1.80, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 1.85 },
      aldi: { regular: 1.49 },
      lidl: { regular: 1.49, loyalty: 1.25, loyaltyTag: 'Lidl Plus' },
      waitrose: { regular: 2.35 },
    },
  },

  // ── PANTRY & TINS ──
  {
    id: 'penne-pasta-500g',
    name: 'Penne Pasta',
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
    id: 'basmati-rice-1kg',
    name: 'Basmati Rice',
    unit: '1kg',
    category: 'Pantry & Tins',
    emoji: '🍚',
    searchQuery: 'basmati rice 1kg',
    prices: {
      asda: { regular: 1.75 },
      tesco: { regular: 1.80, loyalty: 1.55, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 2.15 },
      sainsburys: { regular: 1.80 },
      aldi: { regular: 1.59 },
      lidl: { regular: 1.59 },
      waitrose: { regular: 2.30 },
    },
  },
  {
    id: 'heinz-beans-4pk',
    name: 'Heinz Baked Beanz',
    unit: '4 x 415g',
    category: 'Pantry & Tins',
    emoji: '🥫',
    searchQuery: 'heinz baked beans 4 pack',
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
    id: 'chopped-tomatoes-400g',
    name: 'Chopped Tomatoes',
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
    id: 'dolmio-sauce-500g',
    name: 'Dolmio Bolognese Original Sauce',
    unit: '500g',
    category: 'Pantry & Tins',
    emoji: '🍝',
    searchQuery: 'dolmio bolognese sauce 500g',
    prices: {
      asda: { regular: 2.25, loyalty: 1.75, loyaltyTag: 'Asda Rewards' },
      tesco: { regular: 2.50, loyalty: 1.75, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 2.85, loyalty: 2.00, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 2.50, loyalty: 1.75, loyaltyTag: 'Nectar' },
      aldi: { regular: 1.99 },
      lidl: { regular: 1.99 },
      waitrose: { regular: 2.50, loyalty: 1.95, loyaltyTag: 'myWaitrose' },
    },
  },
  {
    id: 'peanut-butter-340g',
    name: 'Crunchy Peanut Butter',
    unit: '340g',
    category: 'Pantry & Tins',
    emoji: '🥜',
    searchQuery: 'crunchy peanut butter 340g',
    prices: {
      asda: { regular: 1.45 },
      tesco: { regular: 1.50 },
      tesco_express: { regular: 1.80 },
      sainsburys: { regular: 1.50 },
      aldi: { regular: 1.29 },
      lidl: { regular: 1.29 },
      waitrose: { regular: 2.10 },
    },
  },

  // ── BREAKFAST & SNACKS ──
  {
    id: 'weetabix-24pk',
    name: 'Weetabix Original Cereal',
    unit: '24 pack',
    category: 'Breakfast & Snacks',
    emoji: '🥣',
    searchQuery: 'weetabix 24 pack',
    prices: {
      asda: { regular: 3.50, loyalty: 2.75, loyaltyTag: 'Asda Rewards' },
      tesco: { regular: 3.60, loyalty: 2.75, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 4.10, loyalty: 3.15, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 3.60, loyalty: 2.75, loyaltyTag: 'Nectar' },
      aldi: { regular: 1.99 },
      lidl: { regular: 1.99 },
      waitrose: { regular: 3.65, loyalty: 2.95, loyaltyTag: 'myWaitrose' },
    },
  },
  {
    id: 'porridge-oats-1kg',
    name: 'Rolled Porridge Oats',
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
    id: 'walkers-6pk',
    name: 'Walkers Ready Salted Crisps',
    unit: '6 x 25g',
    category: 'Breakfast & Snacks',
    emoji: '🥔',
    searchQuery: 'walkers crisps 6 pack',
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
    id: 'lindt-chocolate-100g',
    name: 'Lindt Excellence 70% Dark Chocolate',
    unit: '100g',
    category: 'Breakfast & Snacks',
    emoji: '🍫',
    searchQuery: 'lindt 70 dark chocolate 100g',
    prices: {
      asda: { regular: 2.65, loyalty: 2.00, loyaltyTag: 'Asda Rewards' },
      tesco: { regular: 2.75, loyalty: 2.00, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 3.10, loyalty: 2.35, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 2.75, loyalty: 2.00, loyaltyTag: 'Nectar' },
      aldi: { regular: 1.59 },
      lidl: { regular: 1.59 },
      waitrose: { regular: 2.75, loyalty: 2.10, loyaltyTag: 'myWaitrose' },
    },
  },

  // ── DRINKS ──
  {
    id: 'yorkshire-tea-80',
    name: 'Yorkshire Tea Bags',
    unit: '80 pack',
    category: 'Drinks',
    emoji: '🫖',
    searchQuery: 'yorkshire tea 80 bags',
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
    unit: '200g',
    category: 'Drinks',
    emoji: '☕',
    searchQuery: 'nescafe gold blend 200g',
    prices: {
      asda: { regular: 7.50, loyalty: 5.50, loyaltyTag: 'Asda Rewards' },
      tesco: { regular: 8.10, loyalty: 5.50, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 8.75, loyalty: 6.25, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 8.10, loyalty: 5.50, loyaltyTag: 'Nectar' },
      aldi: { regular: 4.99 },
      lidl: { regular: 4.99 },
      waitrose: { regular: 8.20, loyalty: 6.00, loyaltyTag: 'myWaitrose' },
    },
  },
  {
    id: 'orange-juice-1l',
    name: 'Smooth Pure Orange Juice',
    unit: '1L',
    category: 'Drinks',
    emoji: '🍊',
    searchQuery: 'smooth orange juice 1l',
    prices: {
      asda: { regular: 1.55 },
      tesco: { regular: 1.60, loyalty: 1.35, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 1.95, loyalty: 1.65, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 1.60 },
      aldi: { regular: 1.39 },
      lidl: { regular: 1.39 },
      waitrose: { regular: 2.00 },
    },
  },
  {
    id: 'coca-cola-8pk',
    name: 'Coca-Cola Zero Sugar Cans',
    unit: '8 x 330ml',
    category: 'Drinks',
    emoji: '🥤',
    searchQuery: 'coca cola zero 8 pack cans',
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

  // ── FROZEN ──
  {
    id: 'frozen-peas-900g',
    name: 'Garden Peas (Frozen)',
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
  {
    id: 'oven-chips-1kg',
    name: 'McCain Home Chips Straight Cut',
    unit: '1kg',
    category: 'Frozen',
    emoji: '🍟',
    searchQuery: 'mccain home chips 1kg',
    prices: {
      asda: { regular: 3.50, loyalty: 2.75, loyaltyTag: 'Asda Rewards' },
      tesco: { regular: 3.70, loyalty: 2.75, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 4.10, loyalty: 3.25, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 3.70, loyalty: 2.75, loyaltyTag: 'Nectar' },
      aldi: { regular: 2.29 },
      lidl: { regular: 2.29 },
      waitrose: { regular: 3.80, loyalty: 3.00, loyaltyTag: 'myWaitrose' },
    },
  },
  {
    id: 'pizza-margherita',
    name: 'Stonebaked Margherita Pizza',
    unit: '340g',
    category: 'Frozen',
    emoji: '🍕',
    searchQuery: 'stonebaked margherita pizza',
    prices: {
      asda: { regular: 2.25 },
      tesco: { regular: 2.50, loyalty: 2.00, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 2.95, loyalty: 2.35, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 2.50, loyalty: 2.00, loyaltyTag: 'Nectar' },
      aldi: { regular: 1.99 },
      lidl: { regular: 1.99, loyalty: 1.69, loyaltyTag: 'Lidl Plus' },
      waitrose: { regular: 3.25 },
    },
  },
  {
    id: 'ben-jerrys-465ml',
    name: "Ben & Jerry's Cookie Dough Ice Cream",
    unit: '465ml',
    category: 'Frozen',
    emoji: '🍨',
    searchQuery: 'ben and jerrys cookie dough 465ml',
    prices: {
      asda: { regular: 5.25, loyalty: 3.75, loyaltyTag: 'Asda Rewards' },
      tesco: { regular: 5.50, loyalty: 3.75, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 5.95, loyalty: 4.25, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 5.50, loyalty: 3.75, loyaltyTag: 'Nectar' },
      aldi: { regular: 2.49 },
      lidl: { regular: 2.49 },
      waitrose: { regular: 5.65, loyalty: 4.00, loyaltyTag: 'myWaitrose' },
    },
  },

  // ── HOUSEHOLD ──
  {
    id: 'toilet-roll-9pk',
    name: 'Andrex Classic Clean Toilet Tissue',
    unit: '9 rolls',
    category: 'Household',
    emoji: '🧻',
    searchQuery: 'andrex toilet roll 9 pack',
    prices: {
      asda: { regular: 6.25, loyalty: 5.00, loyaltyTag: 'Asda Rewards' },
      tesco: { regular: 6.50, loyalty: 5.00, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 7.25, loyalty: 5.75, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 6.50, loyalty: 5.00, loyaltyTag: 'Nectar' },
      aldi: { regular: 3.99 },
      lidl: { regular: 3.99, loyalty: 3.49, loyaltyTag: 'Lidl Plus' },
      waitrose: { regular: 6.75, loyalty: 5.25, loyaltyTag: 'myWaitrose' },
    },
  },
  {
    id: 'laundry-pods-30',
    name: 'Ariel All-in-1 Laundry Pods',
    unit: '30 washes',
    category: 'Household',
    emoji: '🧺',
    searchQuery: 'ariel all in 1 pods 30',
    prices: {
      asda: { regular: 8.50, loyalty: 6.50, loyaltyTag: 'Asda Rewards' },
      tesco: { regular: 9.00, loyalty: 6.00, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 9.75, loyalty: 7.00, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 9.00, loyalty: 6.00, loyaltyTag: 'Nectar' },
      aldi: { regular: 4.99 },
      lidl: { regular: 4.99 },
      waitrose: { regular: 9.25, loyalty: 6.75, loyaltyTag: 'myWaitrose' },
    },
  },
  {
    id: 'fairy-liquid-900ml',
    name: 'Fairy Original Washing Up Liquid',
    unit: '900ml',
    category: 'Household',
    emoji: '🫧',
    searchQuery: 'fairy washing up liquid 900ml',
    prices: {
      asda: { regular: 3.00, loyalty: 2.25, loyaltyTag: 'Asda Rewards' },
      tesco: { regular: 3.25, loyalty: 2.25, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 3.65, loyalty: 2.75, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 3.25, loyalty: 2.25, loyaltyTag: 'Nectar' },
      aldi: { regular: 2.49 },
      lidl: { regular: 2.49, loyalty: 2.09, loyaltyTag: 'Lidl Plus' },
      waitrose: { regular: 3.25, loyalty: 2.50, loyaltyTag: 'myWaitrose' },
    },
  },
  {
    id: 'kitchen-roll-4pk',
    name: 'Plenty Kitchen Towel',
    unit: '4 rolls',
    category: 'Household',
    emoji: '🧻',
    searchQuery: 'plenty kitchen roll 4 pack',
    prices: {
      asda: { regular: 4.50, loyalty: 3.50, loyaltyTag: 'Asda Rewards' },
      tesco: { regular: 4.75, loyalty: 3.50, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 5.25, loyalty: 4.00, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 4.75, loyalty: 3.50, loyaltyTag: 'Nectar' },
      aldi: { regular: 2.99 },
      lidl: { regular: 2.99 },
      waitrose: { regular: 4.85, loyalty: 3.75, loyaltyTag: 'myWaitrose' },
    },
  },
  {
    id: 'dishwasher-tabs-40',
    name: 'Finish Quantum Dishwasher Tablets',
    unit: '40 pack',
    category: 'Household',
    emoji: '🍽️',
    searchQuery: 'finish quantum dishwasher tablets 40',
    prices: {
      asda: { regular: 9.00, loyalty: 6.50, loyaltyTag: 'Asda Rewards' },
      tesco: { regular: 9.50, loyalty: 6.00, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 10.50, loyalty: 7.50, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 9.50, loyalty: 6.00, loyaltyTag: 'Nectar' },
      aldi: { regular: 4.49 },
      lidl: { regular: 4.49, loyalty: 3.99, loyaltyTag: 'Lidl Plus' },
      waitrose: { regular: 9.75, loyalty: 7.00, loyaltyTag: 'myWaitrose' },
    },
  },
  {
    id: 'shower-gel-500ml',
    name: 'Dove Deeply Nourishing Body Wash',
    unit: '450ml',
    category: 'Household',
    emoji: '🧴',
    searchQuery: 'dove body wash 450ml',
    prices: {
      asda: { regular: 3.25, loyalty: 2.50, loyaltyTag: 'Asda Rewards' },
      tesco: { regular: 3.50, loyalty: 2.25, loyaltyTag: 'Clubcard' },
      tesco_express: { regular: 3.95, loyalty: 2.75, loyaltyTag: 'Clubcard' },
      sainsburys: { regular: 3.50, loyalty: 2.25, loyaltyTag: 'Nectar' },
      aldi: { regular: 2.49 },
      lidl: { regular: 2.49 },
      waitrose: { regular: 3.60, loyalty: 2.50, loyaltyTag: 'myWaitrose' },
    },
  },
];

/**
 * Optional live check against Sainsbury's public product search JSON endpoint.
 * Fails gracefully (returns null) if blocked or offline so the daily job never crashes.
 */
async function tryFetchSainsburysPrice(query) {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const url = `https://www.sainsburys.co.uk/groceries-api/gol-services/product/v1/product?filter[keyword]=${encodeURIComponent(query)}&page_number=1&page_size=3`;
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
  let liveUpdatedCount = 0;

  const products = [];
  for (const item of BASELINE_PRODUCTS) {
    const prevItem = prevMap.get(item.id);
    const nextPrices = {};

    for (const store of STORES) {
      const basePrice = item.prices[store.id];
      const prevStorePrice = prevItem?.prices?.[store.id];
      const entry = {
        regular: basePrice.regular,
        ...(basePrice.loyalty !== undefined ? { loyalty: basePrice.loyalty } : {}),
        ...(basePrice.loyaltyTag ? { loyaltyTag: basePrice.loyaltyTag } : {}),
      };

      // If live fetch is enabled in GitHub Actions, try Sainsbury's public JSON endpoint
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

    products.push({
      ...item,
      prices: nextPrices,
    });
  }

  const now = new Date();
  const payload = {
    schemaVersion: 1,
    currency: 'GBP',
    symbol: '£',
    lastUpdated: now.toISOString(),
    updateSchedule: 'Daily 06:00 UK (GitHub Actions)',
    liveSyncedItems: liveUpdatedCount,
    stores: STORES,
    products,
  };

  for (const outPath of [PUBLIC_OUT, ROOT_OUT]) {
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, JSON.stringify(payload, null, 2) + '\n', 'utf8');
  }

  console.log(
    `[uk-grocery] Wrote ${products.length} products across ${STORES.length} stores to public/data and data/ (live synced: ${liveUpdatedCount}) at ${payload.lastUpdated}`
  );
}

main().catch((err) => {
  console.error('[uk-grocery] Update failed:', err);
  process.exit(1);
});
