import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { api } from '../../lib/api';

export interface AuthUser {
  id:       string;
  fullName: string;
  email:    string;
  role:     'admin' | 'operator' | 'employee';
  photoUrl: string | null;
}

interface AuthState {
  user:         AuthUser | null;
  accessToken:  string | null;
  refreshToken: string | null;
  loading:      boolean;
  error:        string | null;
}

const stored = localStorage.getItem('cms_auth');
const initial: AuthState = stored
  ? { ...JSON.parse(stored), loading: false, error: null }
  : { user: null, accessToken: null, refreshToken: null, loading: false, error: null };

export const loginThunk = createAsyncThunk(
  'auth/login',
  async (payload: { email: string; password: string; mfaToken?: string }, { rejectWithValue }) => {
    try {
      const { data } = await api.post('/auth/login', payload);
      return data;
    } catch (err: any) {
      return rejectWithValue(err.response?.data?.message ?? 'Login failed');
    }
  },
);

export const logoutThunk = createAsyncThunk('auth/logout', async (_, { getState }) => {
  const { auth } = getState() as { auth: AuthState };
  if (auth.accessToken) {
    await api.post('/auth/logout').catch(() => {});
  }
});

const authSlice = createSlice({
  name: 'auth',
  initialState: initial,
  reducers: {
    setTokens(state, action: PayloadAction<{ accessToken: string; refreshToken?: string }>) {
      state.accessToken  = action.payload.accessToken;
      if (action.payload.refreshToken) state.refreshToken = action.payload.refreshToken;
      persistAuth(state);
    },
    clearAuth(state) {
      state.user = null;
      state.accessToken = null;
      state.refreshToken = null;
      localStorage.removeItem('cms_auth');
    },
  },
  extraReducers: (b) => {
    b.addCase(loginThunk.pending, (s) => { s.loading = true; s.error = null; });
    b.addCase(loginThunk.fulfilled, (s, a) => {
      s.loading = false;
      s.user         = a.payload.user;
      s.accessToken  = a.payload.accessToken;
      s.refreshToken = a.payload.refreshToken;
      persistAuth(s);
    });
    b.addCase(loginThunk.rejected, (s, a) => {
      s.loading = false;
      s.error   = a.payload as string;
    });
    b.addCase(logoutThunk.fulfilled, (s) => {
      s.user = null; s.accessToken = null; s.refreshToken = null;
      localStorage.removeItem('cms_auth');
    });
  },
});

function persistAuth(state: AuthState) {
  localStorage.setItem('cms_auth', JSON.stringify({
    user: state.user,
    accessToken: state.accessToken,
    refreshToken: state.refreshToken,
  }));
}

export const { setTokens, clearAuth } = authSlice.actions;
export default authSlice.reducer;
