import { useState } from 'react';
import { AlertCircle, ArrowRight, Eye, EyeOff, Lock, RotateCcw } from 'lucide-react';
import { loginOrg, setOrgToken } from '../services/api';
import type { Organization, OrgUser } from '../types/fundtracka';
import type { AppRoute } from './TopBar';

interface OrgLoginViewProps {
  onSignedIn: (org: Organization, user: OrgUser) => void;
  onNavigate: (route: AppRoute) => void;
}

const DEMO_ACCOUNTS = [
  { label: 'Church Owner', org: 'Grace Chapel', email: 'pastor@gracechapel.ke' },
  { label: 'Treasurer', org: 'Grace Chapel', email: 'treasurer@gracechapel.ke' },
  { label: 'Landlord', org: 'Acacia Court', email: 'manager@acaciacourt.ke' },
  { label: 'Event Host', org: 'Impact Gala', email: 'events@nairobiimpact.ke' },
];

export function OrgLoginView({ onSignedIn, onNavigate }: OrgLoginViewProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorTitle, setErrorTitle] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setErrorTitle(null);

    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setErrorTitle('Missing details');
      setError('Please enter both your email address and password to continue.');
      return;
    }

    setBusy(true);
    try {
      const res = await loginOrg(cleanEmail, password);
      const resolvedOrg = res.organization || res.org;
      if (!res.token || !resolvedOrg || !res.user) {
        throw new Error('Sign-in succeeded on the server, but your workspace profile could not be loaded. Please try again.');
      }
      setOrgToken(res.token);
      onSignedIn(resolvedOrg, res.user);
      onNavigate({ name: 'dashboard' });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in failed. Please try again.';
      if (/cannot reach|network|internet|server error/i.test(msg)) {
        setErrorTitle('Connection problem');
      } else if (/too many/i.test(msg)) {
        setErrorTitle('Too many attempts');
      } else if (/incorrect|invalid/i.test(msg)) {
        setErrorTitle('Email or password did not match');
      } else {
        setErrorTitle('Could not sign you in');
      }
      setError(msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="max-w-md mx-auto px-5 py-14 sm:py-16">
      <div className="bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-3xl p-7 shadow-sm ft-snap-view">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#2563EB] dark:text-[#60A5FA] mb-2">
          <Lock className="w-3.5 h-3.5" />
          <span>Multi-account login</span>
        </div>
        <h1 className="font-display text-2xl font-bold text-[#0B1026] dark:text-white">
          Sign in to FundTracka
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
          Owners, pastors, treasurers, managers, and auditors each get their own login and access rules.
        </p>

        {error && (
          <div
            role="alert"
            className="mt-5 rounded-2xl border border-red-200 dark:border-red-800/80 bg-red-50 dark:bg-red-950/40 p-4 space-y-2.5"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
              <div className="min-w-0">
                <p className="text-sm font-bold text-red-900 dark:text-red-200">
                  {errorTitle || 'Could not sign you in'}
                </p>
                <p className="text-xs text-red-700 dark:text-red-300 mt-0.5 leading-relaxed">
                  {error}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setError(null);
                  setErrorTitle(null);
                  setPassword('');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white dark:bg-[#0B1122] border border-red-200 dark:border-red-800 text-xs font-semibold text-red-700 dark:text-red-300 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Try Again
              </button>
              <button
                type="button"
                onClick={() => onNavigate({ name: 'onboarding' })}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline cursor-pointer"
              >
                Create Free Account
              </button>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="login-email" className="block text-xs font-semibold text-[#0B1026] dark:text-slate-200 mb-1.5">
              Email
            </label>
            <input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (error) {
                  setError(null);
                  setErrorTitle(null);
                }
              }}
              placeholder="pastor@gracechapel.ke"
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#0B1122] text-sm text-[#0B1026] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
            />
          </div>
          <div>
            <label htmlFor="login-password" className="block text-xs font-semibold text-[#0B1026] dark:text-slate-200 mb-1.5">
              Password
            </label>
            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (error) {
                    setError(null);
                    setErrorTitle(null);
                  }
                }}
                placeholder="Your password"
                className="w-full pl-3.5 pr-10 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#0B1122] text-sm text-[#0B1026] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
              <button
                type="button"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-[#0B1026] dark:hover:text-white cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="ft-tap w-full py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer shadow-sm"
          >
            {busy ? 'Signing in...' : 'Open Workspace'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2.5">
            Try demo accounts (password: <span className="font-mono-num font-semibold text-[#0B1026] dark:text-white">fundtracka123</span>)
          </p>
          <div className="grid grid-cols-2 gap-2">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.email}
                type="button"
                onClick={() => {
                  setEmail(acc.email);
                  setPassword('fundtracka123');
                  setError(null);
                  setErrorTitle(null);
                }}
                className="ft-tap p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#0B1122] hover:border-[#2563EB]/50 text-left cursor-pointer"
              >
                <p className="text-xs font-semibold text-[#0B1026] dark:text-white">{acc.label}</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{acc.org}</p>
              </button>
            ))}
          </div>
        </div>

        <p className="mt-5 text-center text-xs text-slate-500 dark:text-slate-400">
          New here?{' '}
          <button
            type="button"
            onClick={() => onNavigate({ name: 'onboarding' })}
            className="font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline cursor-pointer"
          >
            Sign Up Free
          </button>
        </p>
      </div>
    </main>
  );
}
