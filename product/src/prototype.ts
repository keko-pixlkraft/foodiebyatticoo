export const nutritionFields = [
  { key: 'kcal', label: 'Energy', unit: 'kcal', max: 10000, step: 1 },
  { key: 'protein', label: 'Protein', unit: 'g', max: 1000, step: 0.1 },
  { key: 'carbs', label: 'Carbohydrates', unit: 'g', max: 1000, step: 0.1 },
  { key: 'fat', label: 'Fat', unit: 'g', max: 1000, step: 0.1 },
] as const;

export const publicGuestOrigin = 'https://foodiebyatticoo.vercel.app';
export const guestFeedbackCategories = ['service','food','waiting','bill','other'] as const;
export const guestFeedbackStatuses = ['new','review','resolved'] as const;
export type GuestFeedback = {
  id: string; restaurantId: string; table: number | null; visitId: string | null;
  createdAt: string; rating: number; category: typeof guestFeedbackCategories[number] | null;
  message: string; status: typeof guestFeedbackStatuses[number];
};

export function createGuestFeedback(rating: number, category: string, message: string, context: Pick<GuestFeedback,'id'|'restaurantId'|'table'|'visitId'|'createdAt'>): GuestFeedback {
  if (!Number.isInteger(rating) || rating < 1 || rating > 5 || message.length > 500) throw new RangeError('Invalid feedback');
  const selected = guestFeedbackCategories.find(item => item === category) ?? null;
  return {...context, rating, category:selected, message:message.trim(), status:'new'};
}

export function summarizeGuestFeedback(records: readonly GuestFeedback[]) {
  const distribution = [0, 0, 0, 0, 0];
  const categories = new Map(guestFeedbackCategories.map(key => [key, 0]));
  let sum = 0;
  for (const record of records) {
    distribution[record.rating - 1]++;
    sum += record.rating;
    if (record.category) categories.set(record.category, (categories.get(record.category) ?? 0) + 1);
  }
  return { total:records.length, average:records.length ? sum / records.length : null, distribution,
    categories:[...categories].filter(([,count])=>count>0).sort((a,b)=>b[1]-a[1]) };
}

export type TableVisit = {
  id: string; restaurantId: string; table: number; currency: string;
  updatedAt: number; lastActivityAt?: number; items: Record<string,number>;
};
export const tableVisitLifetime = 30 * 60_000;

export function tableVisitLastActivity(visit: Pick<TableVisit,'updatedAt'|'lastActivityAt'>) {
  return visit.lastActivityAt ?? visit.updatedAt;
}

export function tableVisitIsActive(visit: Pick<TableVisit,'updatedAt'|'lastActivityAt'>, now: number) {
  const idle = now - tableVisitLastActivity(visit);
  return idle >= 0 && idle < tableVisitLifetime;
}

export function legacyTableItems(cart: Record<string,number> | undefined, saved: readonly string[], knownDishes: readonly string[]) {
  const items = Object.fromEntries(Object.entries(cart??{}).filter(([id,quantity])=>knownDishes.includes(id)&&Number.isSafeInteger(quantity)&&quantity>0));
  for (const id of saved) if (knownDishes.includes(id)&&!Object.hasOwn(items,id)) items[id]=1;
  return items;
}

export function selectionTotal(items: Record<string,number>, prices: ReadonlyMap<string,number>, currency: string) {
  const digits = new Intl.NumberFormat('en',{style:'currency',currency}).resolvedOptions().maximumFractionDigits ?? 2;
  const scale = 10 ** digits;
  const minor = Object.entries(items).reduce((total,[id,quantity])=>total+Math.round((prices.get(id)??0)*scale)*quantity,0);
  return minor / scale;
}
export function guestLink(origin: string, restaurant: string, options: {table?: number; dish?: string; lang?: string} = {}): string {
  const url = new URL('/guest', origin);
  url.searchParams.set('restaurant', restaurant);
  if (options.dish) {
    url.searchParams.set('dish', options.dish);
    if (options.lang && ['en', 'de', 'es'].includes(options.lang)) url.searchParams.set('lang', options.lang);
  } else if (Number.isInteger(options.table) && options.table! > 0) {
    url.searchParams.set('table', String(options.table));
  }
  return url.href;
}


type TranslatableDish = {
  id: string;
  name: string;
  translations?: Record<string, { name?: string; summary?: string }>;
};

// Upgrade former English placeholders while preserving restaurant-authored content.
export function refreshDefaultDishNames<T extends TranslatableDish>(dishes: T[], defaults: readonly TranslatableDish[]): T[] {
  const seeds = new Map(defaults.map(dish => [dish.id, dish]));
  return dishes.map(dish => {
    const seed = seeds.get(dish.id);
    if (!seed || dish.name !== seed.name) return dish;
    const translations = { ...dish.translations };
    for (const [language, translation] of Object.entries(seed.translations ?? {})) {
      const saved = translations[language];
      if (translation.name && (!saved?.name?.trim() || saved.name === seed.name)) {
        translations[language] = { ...translation, ...saved, name: translation.name };
      }
    }
    return { ...dish, translations };
  });
}

type Nutrient = (typeof nutritionFields)[number]['key'];
type Nutrition = Partial<Record<Nutrient, number>> & {
  serving?: string;
  source: 'sample' | 'entered';
};

export function parseNutrition(input: Partial<Record<Nutrient | 'serving' | 'source', string>>): Nutrition | null {
  const values: Partial<Record<Nutrient, number>> = {};
  for (const { key, max, step } of nutritionFields) {
    const raw = input[key]?.trim();
    if (!raw) continue;
    const number = Number(raw);
    const format = step === 1 ? /^\d+$/ : /^\d+(?:\.\d)?$/;
    if (!format.test(raw) || !Number.isFinite(number) || number > max) throw new RangeError(key);
    values[key] = number;
  }
  const serving = input.serving?.trim();
  if (serving && serving.length > 48) throw new RangeError('serving');
  if (!Object.keys(values).length && !serving) return null;
  return {
    ...values,
    ...(serving ? { serving } : {}),
    source: input.source === 'sample' ? 'sample' : 'entered',
  };
}

export function matchesCalorieLimit(nutrition: Nutrition | null | undefined, limit: number | null): boolean {
  if (limit === null) return true;
  const kcal = nutrition?.kcal;
  return typeof kcal === 'number' && Number.isFinite(kcal) && kcal >= 0 && kcal < limit;
}

export function matchesDishPriceLimit(price: unknown, limit: number | null): boolean {
  if (limit === null) return true;
  return typeof price === 'number' && Number.isFinite(price) && price >= 0 && price <= limit;
}

export function formatGuestPriceLimit(limit: number | null, currency: string, locale: string, anyLabel: string): string {
  return limit === null ? anyLabel : '≤ ' + new Intl.NumberFormat(locale, {style:'currency',currency,minimumFractionDigits:0,maximumFractionDigits:2}).format(limit);
}

type DeclaredFilterDish = {
  price?: unknown;
  allergens?: readonly string[];
  allergensVerified?: boolean;
  allergensComplete?: boolean;
  dietaryVerified?: boolean;
  dietary?: Record<string, boolean | number | undefined>;
  nutrition?: Nutrition | null;
};
type DeclaredGuestFilters = {
  preferences: readonly string[];
  exclude: readonly string[];
  spice: number | null;
  calorie: number | null;
  price: number | null;
};
export function hasVerifiedAllergenDeclaration(dish: DeclaredFilterDish, knownAllergens: readonly string[]): boolean {
  return dish.allergensVerified === true && dish.allergensComplete !== false && Array.isArray(dish.allergens) &&
    dish.allergens.every(key => knownAllergens.includes(key));
}
export function matchesDeclaredGuestFilters(dish: DeclaredFilterDish, filters: DeclaredGuestFilters, knownAllergens: readonly string[]): boolean {
  if (filters.preferences.length && (dish.dietaryVerified !== true || filters.preferences.some(key => dish.dietary?.[key] !== true))) return false;
  if (filters.exclude.length) {
    if (!hasVerifiedAllergenDeclaration(dish, knownAllergens) || filters.exclude.some(key => !knownAllergens.includes(key) || dish.allergens!.includes(key))) return false;
  }
  if (filters.spice !== null) {
    const spice = dish.dietary?.spice;
    if (typeof spice !== 'number' || !Number.isFinite(spice) || spice < 0 || spice > filters.spice) return false;
  }
  return matchesCalorieLimit(dish.nutrition, filters.calorie) && matchesDishPriceLimit(dish.price, filters.price);
}

type GuestTheme = { accent: string; surface: string; button: 'pill' | 'rounded' | 'outline' };
export const defaultTheme: Readonly<GuestTheme> = { accent: '#d6a46f', surface: '#fcf2e3', button: 'pill' };
export const themePresets: ReadonlyArray<{ name: string; theme: Readonly<GuestTheme> }> = [
  { name: 'Aurel House', theme: defaultTheme },
  { name: 'Olive Grove', theme: { accent: '#53694e', surface: '#f0f2e7', button: 'rounded' } },
  { name: 'Coastal Blue', theme: { accent: '#426479', surface: '#edf4f7', button: 'outline' } },
];

export function normalizeTheme(input?: { accent?: unknown; surface?: unknown; button?: unknown } | null): GuestTheme {
  const hex = (value: unknown, fallback: string): string =>
    typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : fallback;
  return {
    accent: hex(input?.accent, defaultTheme.accent),
    surface: hex(input?.surface, defaultTheme.surface),
    button: input?.button === 'rounded' || input?.button === 'outline' ? input.button : 'pill',
  };
}

export function readableInk(hex: string): '#000000' | '#ffffff' {
  const channels = [1, 3, 5].map((offset) => {
    const s = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  const luminance = channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
  return luminance >= 0.17913 ? '#000000' : '#ffffff';
}

type MediaStatus = 'ready' | 'requested' | 'production' | 'approved';
export function mediaStatus(value: unknown): MediaStatus {
  return value === 'requested' || value === 'production' || value === 'approved' ? value : 'ready';
}

export function nextMediaStatus(status: MediaStatus): MediaStatus {
  const next: Record<MediaStatus, MediaStatus> = {
    ready: 'requested', requested: 'production', production: 'approved', approved: 'requested',
  };
  return next[status];
}

export function viewCartRate(views: number, viewsWithAdd: number): number | null {
  if (!Number.isFinite(views) || !Number.isFinite(viewsWithAdd) || views <= 0 || viewsWithAdd < 0 || viewsWithAdd > views) return null;
  return viewsWithAdd / views * 100;
}
export const mediaChangeTypes = ['lighting', 'crop', 'background', 'presentation', 'color', 'retouching', 'motion'] as const;
type MediaChange = typeof mediaChangeTypes[number];
export type LocalMediaRequest = {
  restaurantId: string; dishId: string; mediaId: string; requestedChanges: MediaChange[];
  note: string; priority: 'normal' | 'high'; createdAt: string; status: 'requested';
};
export function createMediaRequest(input: {
  restaurantId: string; dishId: string; mediaId: string; requestedChanges: string[];
  note: string; priority: string; createdAt: string;
}): LocalMediaRequest {
  if (!input.restaurantId || !input.dishId || !input.mediaId || !input.requestedChanges.length ||
      input.requestedChanges.some(value => !mediaChangeTypes.includes(value as MediaChange)) ||
      input.note.trim().length > 600 || !['normal', 'high'].includes(input.priority) ||
      !Number.isFinite(Date.parse(input.createdAt))) throw new RangeError('Invalid media request');
  return {restaurantId: input.restaurantId, dishId: input.dishId, mediaId: input.mediaId,
    requestedChanges: [...new Set(input.requestedChanges)] as MediaChange[], note: input.note.trim(),
    priority: input.priority as 'normal' | 'high', createdAt: input.createdAt, status: 'requested'};
}

export function eventPhase(date: string, today: string): 'upcoming' | 'today' | 'past' {
  const parsed = new Date(date + 'T12:00:00');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(parsed.getTime()) ||
      `${parsed.getFullYear()}-${String(parsed.getMonth()+1).padStart(2,'0')}-${String(parsed.getDate()).padStart(2,'0')}` !== date) throw new RangeError('Invalid date');
  return date === today ? 'today' : date > today ? 'upcoming' : 'past';
}

