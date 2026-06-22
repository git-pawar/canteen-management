// Predefined unit options — the value stored is the display string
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

export type UnitOption = typeof UNIT_OPTIONS[number] | string; // allow custom text too

/**
 * Prisma returns Decimal fields as objects that JSON.stringify as strings.
 * These helpers coerce them to JS numbers so the frontend receives proper
 * numeric types in every API response.
 */

export interface SerialisedMenuItem {
  id:                  string;
  categoryId:          string;
  name:                string;
  description:         string | null;
  imageUrl:            string | null;
  unit:                string;
  basePrice:           number;
  currentPrice:        number;
  dietaryType:         string;
  allergens:           string[];
  preparationTimeMins: number;
  status:              string;
  isFeatured:          boolean;
  displayOrder:        number;
  sku:                 string | null;
  createdById:         string | null;
  createdAt:           Date;
  updatedAt:           Date;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function serialiseItem(item: any): SerialisedMenuItem {
  return {
    ...item,
    unit:         item.unit ?? '1 Portion',
    basePrice:    Number(item.basePrice),
    currentPrice: Number(item.currentPrice),
  };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function serialiseCategory(cat: any) {
  return {
    ...cat,
    items: (cat.items ?? []).map(serialiseItem),
  };
}
