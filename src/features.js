// The 12 menus (shop feature switches, backend plan 18) in the order and words of ui-reference.html.
// A child works only while its parent is on (backend rule).
export const FEATURE_GROUPS = [
  {
    key: 'money', bn: 'টাকা', en: 'Money',
    items: [
      { key: 'expenses', bn: 'খরচ', en: 'Expenses' },
      { key: 'closing', bn: 'ক্যাশ মেলানো', en: 'Cash closing' },
      { key: 'reports', bn: 'রিপোর্ট', en: 'Reports' },
    ],
  },
  {
    key: 'goods', bn: 'মাল ও বিক্রি', en: 'Goods & sales',
    items: [
      { key: 'purchases', bn: 'মাল কেনা', en: 'Purchases' },
      { key: 'supplier_returns', bn: 'সাপ্লায়ারকে ফেরত', en: 'Supplier returns', parent: 'purchases', hint: 'Return goods to a supplier. Needs মাল কেনা on.' },
      { key: 'orders', bn: 'অর্ডার', en: 'Orders' },
      { key: 'delivery', bn: 'ডেলিভারি', en: 'Delivery' },
      { key: 'returns', bn: 'ফেরত', en: 'Returns' },
      { key: 'repairs', bn: 'মেরামত', en: 'Repairs', parent: 'returns' },
      { key: 'production', bn: 'মাল তৈরি', en: 'Production' },
      { key: 'lines', bn: 'লাইন', en: 'Lines / areas' },
      { key: 'imports', bn: 'Excel থেকে আনা', en: 'Excel import' },
    ],
  },
];

export const FEATURES = FEATURE_GROUPS.flatMap((g) => g.items);
export const FEATURE_KEYS = FEATURES.map((f) => f.key);
const PARENT = Object.fromEntries(FEATURES.filter((f) => f.parent).map((f) => [f.key, f.parent]));

// On = not switched off itself and its parent (if any) not switched off.
export const featureOn = (disabled, key) => !disabled.includes(key) && !(PARENT[key] && disabled.includes(PARENT[key]));
export const menuCount = (disabled = []) => FEATURE_KEYS.filter((k) => featureOn(disabled, k)).length;
export const MENU_TOTAL = FEATURE_KEYS.length;
