import { createSlice, PayloadAction } from '@reduxjs/toolkit';

export interface CartItem {
  itemId:               string;
  itemName:             string;
  unit:                 string;   // "1 Portion", "500 Gm", etc.
  unitPrice:            number;   // price per unit
  quantity:             number;
  imageUrl?:            string | null;
  dietaryType:          string;
  specialInstructions?: string;
}

interface CartState {
  items:           CartItem[];
  discountCode:    string;
  orderType:       'dine_in' | 'takeaway';
  specialInstructions: string;
}

const initial: CartState = {
  items:  [],
  discountCode: '',
  orderType: 'dine_in',
  specialInstructions: '',
};

const cartSlice = createSlice({
  name: 'cart',
  initialState: initial,
  reducers: {
    addItem(state, action: PayloadAction<CartItem>) {
      const existing = state.items.find((i) => i.itemId === action.payload.itemId);
      if (existing) {
        existing.quantity += action.payload.quantity;
      } else {
        state.items.push(action.payload);
      }
    },
    removeItem(state, action: PayloadAction<string>) {
      state.items = state.items.filter((i) => i.itemId !== action.payload);
    },
    updateQty(state, action: PayloadAction<{ itemId: string; quantity: number }>) {
      const item = state.items.find((i) => i.itemId === action.payload.itemId);
      if (item) {
        if (action.payload.quantity <= 0) {
          state.items = state.items.filter((i) => i.itemId !== action.payload.itemId);
        } else {
          item.quantity = action.payload.quantity;
        }
      }
    },
    setOrderType(state, action: PayloadAction<'dine_in' | 'takeaway'>) {
      state.orderType = action.payload;
    },
    setDiscountCode(state, action: PayloadAction<string>) {
      state.discountCode = action.payload;
    },
    setSpecialInstructions(state, action: PayloadAction<string>) {
      state.specialInstructions = action.payload;
    },
    clearCart(state) {
      state.items  = [];
      state.discountCode = '';
      state.specialInstructions = '';
    },
  },
});

// Selectors — Number() guards against any string Decimal that slips through
export const selectCartSubtotal = (items: CartItem[]) =>
  items.reduce((sum, i) => sum + Number(i.unitPrice) * i.quantity, 0);

export const selectCartCount = (items: CartItem[]) =>
  items.reduce((sum, i) => sum + i.quantity, 0);

export const { addItem, removeItem, updateQty, setOrderType, setDiscountCode, setSpecialInstructions, clearCart } = cartSlice.actions;
export default cartSlice.reducer;
