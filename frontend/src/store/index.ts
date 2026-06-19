import { configureStore } from '@reduxjs/toolkit';
import authReducer   from './slices/authSlice';
import cartReducer   from './slices/cartSlice';
import menuReducer   from './slices/menuSlice';
import sessionReducer from './slices/sessionSlice';

export const store = configureStore({
  reducer: {
    auth:    authReducer,
    cart:    cartReducer,
    menu:    menuReducer,
    session: sessionReducer,
  },
  middleware: (getDefault) =>
    getDefault({
      serializableCheck: {
        // BigInt order numbers need serialization handling
        ignoredPaths: ['cart.order', 'session.rfidScanResult'],
      },
    }),
});

export type RootState   = ReturnType<typeof store.getState>;
export type AppDispatch = typeof store.dispatch;
