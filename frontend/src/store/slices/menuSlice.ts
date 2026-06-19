import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { api } from '../../lib/api';
import { getMenuFromCache, saveMenuToCache } from '../../lib/offlineDb';
import type { MenuItem, MenuCategory } from '../../types/menu';

// Re-export for convenience
export type { MenuItem, MenuCategory };

interface MenuState {
  categories:        MenuCategory[];
  activeCategoryId:  string | null;
  searchQuery:       string;
  loading:           boolean;
  error:             string | null;
  lastFetched:       number | null;
}

const initial: MenuState = {
  categories:       [],
  activeCategoryId: null,
  searchQuery:      '',
  loading:          false,
  error:            null,
  lastFetched:      null,
};

export const fetchMenu = createAsyncThunk<MenuCategory[]>('menu/fetch', async (_, { rejectWithValue }) => {
  try {
    const { data } = await api.get('/menu');
    await saveMenuToCache(data.categories as MenuCategory[]);
    return data.categories as MenuCategory[];
  } catch {
    // Offline fallback
    const cached = await getMenuFromCache();
    if (cached) return cached;
    return rejectWithValue('Failed to load menu. Please check your connection.');
  }
});

const menuSlice = createSlice({
  name: 'menu',
  initialState: initial,
  reducers: {
    setActiveCategory(state, action: PayloadAction<string | null>) {
      state.activeCategoryId = action.payload;
    },
    setSearchQuery(state, action: PayloadAction<string>) {
      state.searchQuery = action.payload;
    },
  },
  extraReducers: (b) => {
    b.addCase(fetchMenu.pending, (s) => { s.loading = true; s.error = null; });
    b.addCase(fetchMenu.fulfilled, (s, a) => {
      s.loading = false;
      s.categories = a.payload;
      s.lastFetched = Date.now();
      if (!s.activeCategoryId && a.payload.length) {
        s.activeCategoryId = a.payload[0].id;
      }
    });
    b.addCase(fetchMenu.rejected, (s, a) => {
      s.loading = false;
      s.error   = a.payload as string;
    });
  },
});

export const { setActiveCategory, setSearchQuery } = menuSlice.actions;
export default menuSlice.reducer;
