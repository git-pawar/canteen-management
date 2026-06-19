export interface MenuItem {
  id:                  string;
  name:                string;
  description:         string | null;
  imageUrl:            string | null;
  currentPrice:        number;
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
