import { createSlice, PayloadAction } from '@reduxjs/toolkit';

// Tracks kiosk RFID session state
interface SessionState {
  employeeId:     string | null;
  employeeName:   string | null;
  photoUrl:       string | null;
  walletBalance:  number;
  rfidCardId:     string | null;
  isActive:       boolean;
  lastActivityAt: number; // epoch ms
}

const initial: SessionState = {
  employeeId:     null,
  employeeName:   null,
  photoUrl:       null,
  walletBalance:  0,
  rfidCardId:     null,
  isActive:       false,
  lastActivityAt: Date.now(),
};

const sessionSlice = createSlice({
  name: 'session',
  initialState: initial,
  reducers: {
    startSession(state, action: PayloadAction<{
      employeeId: string;
      employeeName: string;
      photoUrl?: string | null;
      walletBalance: number;
      rfidCardId?: string;
    }>) {
      state.employeeId    = action.payload.employeeId;
      state.employeeName  = action.payload.employeeName;
      state.photoUrl      = action.payload.photoUrl ?? null;
      state.walletBalance = action.payload.walletBalance;
      state.rfidCardId    = action.payload.rfidCardId ?? null;
      state.isActive      = true;
      state.lastActivityAt = Date.now();
    },
    updateBalance(state, action: PayloadAction<number>) {
      state.walletBalance = action.payload;
    },
    touchSession(state) {
      state.lastActivityAt = Date.now();
    },
    endSession(state) {
      Object.assign(state, initial);
    },
  },
});

export const { startSession, updateBalance, touchSession, endSession } = sessionSlice.actions;
export default sessionSlice.reducer;
