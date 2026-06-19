import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppDispatch, useAppSelector } from '../../store/hooks';
import { loginThunk } from '../../store/slices/authSlice';

export default function LoginScreen() {
  const dispatch  = useAppDispatch();
  const navigate  = useNavigate();
  const { loading, error } = useAppSelector((s) => s.auth);

  const [email,     setEmail]     = useState('');
  const [password,  setPassword]  = useState('');
  const [mfaToken,  setMfaToken]  = useState('');
  const [needsMfa,  setNeedsMfa]  = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const result = await dispatch(loginThunk({ email, password, mfaToken: needsMfa ? mfaToken : undefined }));

    if (loginThunk.fulfilled.match(result)) {
      if ((result.payload as any).requiresMfa) {
        setNeedsMfa(true);
        return;
      }
      const role = (result.payload as any).user?.role;
      navigate(role === 'admin' ? '/admin' : role === 'operator' ? '/operator' : '/');
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-100 dark:bg-gray-900 p-6">
      <div className="card w-full max-w-md">
        <h1 className="text-3xl font-bold text-gray-900 dark:text-white mb-6 text-center">
          CMS Login
        </h1>

        {error && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 rounded-xl text-base" role="alert">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-base font-medium text-gray-700 dark:text-gray-300 mb-1" htmlFor="email">
              Email
            </label>
            <input
              id="email" type="email" autoComplete="email" required
              value={email} onChange={(e) => setEmail(e.target.value)}
              className="w-full px-4 py-3 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-base focus:ring-2 focus:ring-brand-500 outline-none"
            />
          </div>

          <div>
            <label className="block text-base font-medium text-gray-700 dark:text-gray-300 mb-1" htmlFor="password">
              Password
            </label>
            <input
              id="password" type="password" autoComplete="current-password" required
              value={password} onChange={(e) => setPassword(e.target.value)}
              className="w-full px-4 py-3 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-base focus:ring-2 focus:ring-brand-500 outline-none"
            />
          </div>

          {needsMfa && (
            <div>
              <label className="block text-base font-medium text-gray-700 dark:text-gray-300 mb-1" htmlFor="mfa">
                Authenticator Code
              </label>
              <input
                id="mfa" type="text" inputMode="numeric" maxLength={6}
                value={mfaToken} onChange={(e) => setMfaToken(e.target.value)}
                className="w-full px-4 py-3 rounded-xl border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-700 text-base tracking-widest text-center font-mono focus:ring-2 focus:ring-brand-500 outline-none"
                placeholder="000000"
              />
            </div>
          )}

          <button type="submit" disabled={loading} className="btn-primary w-full mt-2">
            {loading ? 'Signing in…' : needsMfa ? 'Verify & Sign In' : 'Sign In'}
          </button>
        </form>
      </div>
    </div>
  );
}
