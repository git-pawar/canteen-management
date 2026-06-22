// ─── Unit options ──────────────────────────────────────────────
// Must stay in sync with backend UNIT_OPTIONS in serialise.ts
export const UNIT_OPTIONS = [
  '1 Portion',
  '1 Plate',
  '1 Pkt',
  '1 Piece',
  '1 Cup',
  '1 Bowl',
  '1 Glass',
  '1 Kg',
  '500 Gm',
  '250 Gm',
  '100 Gm',
  '50 Gm',
  '25 Gm',
  '1 Ltr',
  '500 Ml',
  '250 Ml',
] as const;

export type UnitOption = typeof UNIT_OPTIONS[number] | string;

// ─── Menu types ────────────────────────────────────────────────

export interface MenuItem {
  id:                  string;
  name:                string;
  description:         string | null;
  imageUrl:            string | null;
  unit:                string;          // e.g. "1 Portion", "500 Gm", "1 Pkt"
  currentPrice:        number;          // price is PER UNIT
  basePrice:           number;
  dietaryType:         'veg' | 'non_veg' | 'vegan' | 'contains_egg';
  allergens:           string[];
  status:              'available' | 'out_of_stock' | 'discontinued';
  preparationTimeMins: number;
  isFeatured:          boolean;
  categoryId:          string;
}

export interface MenuCategory {
  id:           string;
  name:         string;
  imageUrl:     string | null;
  displayOrder: number;
  items:        MenuItem[];
}
