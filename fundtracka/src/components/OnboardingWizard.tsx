import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  MailCheck,
  Sparkles,
} from 'lucide-react';
import {
  checkSlugAvailability,
  registerOrganization,
  sendEmailOtpApi,
  setOrgToken,
  verifyEmailOtpApi,
} from '../services/api';
import type { Organization, OrgUser, PlatformSettings } from '../types/fundtracka';
import { formatKes } from '../utils/fees';
import type { AppRoute } from './TopBar';

interface OnboardingWizardProps {
  settings?: PlatformSettings | null;
  onRegistered: (org: Organization, user: OrgUser) => void;
  onNavigate: (route: AppRoute) => void;
}

function toSlug(v: string) {
  return v
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 48);
}

export function OnboardingWizard({ settings, onRegistered, onNavigate }: OnboardingWizardProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const otpInputRef = useRef<HTMLInputElement | null>(null);

  const [orgName, setOrgName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [slugAvailable, setSlugAvailable] = useState<boolean | null>(null);
  const [ownerName, setOwnerName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Email OTP state
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpBusy, setOtpBusy] = useState(false);
  const [otpNotice, setOtpNotice] = useState<string | null>(null);
  const [otpCooldown, setOtpCooldown] = useState(0);
  const [verifiedEmail, setVerifiedEmail] = useState<string | null>(null);
  const [otpVerificationToken, setOtpVerificationToken] = useState<string | null>(null);

  const startingPlanKes = settings?.eventPlanKes ?? 800;

  const isEmailVerified =
    Boolean(otpVerificationToken) && verifiedEmail === email.trim().toLowerCase();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  useEffect(() => {
    if (otpCooldown <= 0) return;
    const t = window.setInterval(() => setOtpCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearInterval(t);
  }, [otpCooldown]);

  useEffect(() => {
    const candidate = slug || toSlug(orgName);
    if (candidate.length < 3) {
      setSlugAvailable(null);
      return;
    }
    const timer = window.setTimeout(() => {
      checkSlugAvailability(candidate)
        .then((res) => setSlugAvailable(res.available))
        .catch(() => setSlugAvailable(null));
    }, 300);
    return () => window.clearTimeout(timer);
  }, [slug, orgName]);

  const handleSendOtp = async () => {
    setError(null);
    setOtpNotice(null);
    const clean = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
      setError('Enter a valid email address before requesting a verification code.');
      return;
    }
    setOtpBusy(true);
    try {
      const res = await sendEmailOtpApi(clean);
      setOtpSent(true);
      setOtpCooldown(30);
      setOtpNotice(res.message);
      if (res.previewOtp) {
        setOtpCode(res.previewOtp);
      }
      window.setTimeout(() => otpInputRef.current?.focus(), 60);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send verification code.');
    } finally {
      setOtpBusy(false);
    }
  };

  const handleVerifyOtp = async () => {
    setError(null);
    const clean = email.trim().toLowerCase();
    if (!/^\d{6}$/.test(otpCode.trim())) {
      setError('Enter the 6-digit verification code.');
      return;
    }
    setOtpBusy(true);
    try {
      const res = await verifyEmailOtpApi(clean, otpCode.trim());
      setVerifiedEmail(clean);
      setOtpVerificationToken(res.verificationToken);
      setOtpNotice('Email verified! Complete your password and sign up.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setOtpBusy(false);
    }
  };

  const handleCreateAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!orgName.trim()) {
      setError('Enter your business, group, or workspace name.');
      return;
    }
    const finalSlug = slug || toSlug(orgName);
    if (finalSlug.length < 3) {
      setError('Choose a short link with at least 3 letters or numbers.');
      return;
    }
    if (slugAvailable === false) {
      setError('That short link is already taken. Try adding your town or estate name.');
      return;
    }
    if (!ownerName.trim() || !phone.trim()) {
      setError('Enter your full name and Kenyan phone number.');
      return;
    }
    if (!isEmailVerified) {
      setError('Verify your email address with the 6-digit code first.');
      return;
    }
    if (password.length < 6) {
      setError('Choose a password with at least 6 characters.');
      return;
    }

    setBusy(true);
    try {
      const res = await registerOrganization({
        orgName: orgName.trim(),
        slug: finalSlug,
        ownerName: ownerName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        password,
        otpVerificationToken,
      });
      setOrgToken(res.token);
      onRegistered(res.organization, res.user);
      onNavigate({ name: 'dashboard' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create your account.');
    } finally {
      setBusy(false);
    }
  };

  const effectiveSlug = slug || toSlug(orgName) || 'your-name';
  const inputClass =
    'w-full min-w-0 px-3.5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-[#F7F8FC] dark:bg-[#0B1122] text-sm text-[#0B1026] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB] focus:border-transparent';

  return (
    <main className="max-w-2xl mx-auto px-4 sm:px-8 py-8 lg:py-14">
      <div className="mb-6">
        <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#2563EB] dark:text-[#60A5FA] mb-1">
          <Sparkles className="w-3.5 h-3.5" />
          Quick Free Sign Up
        </p>
        <h1 className="font-display text-2xl sm:text-4xl font-bold text-[#0B1026] dark:text-white tracking-tight">
          Create your free FundTracka account
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          Start with just your account details. Once signed in, use the <strong className="text-[#0B1026] dark:text-white">Setup</strong> menu inside your dashboard to build and preview your payment page for free—only pay for a plan when you are ready to go live.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-5 p-3.5 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-sm text-red-700 dark:text-red-300"
        >
          {error}
        </div>
      )}

      <form
        onSubmit={handleCreateAccount}
        className="bg-white dark:bg-[#0F1629] border border-slate-200 dark:border-slate-800 rounded-3xl p-5 sm:p-8 space-y-5 ft-snap-view shadow-sm min-w-0"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="min-w-0">
            <label className="block text-xs font-semibold text-[#0B1026] dark:text-slate-200 mb-1.5">
              Business, Organization, or Page Name
            </label>
            <input
              type="text"
              required
              value={orgName}
              onChange={(e) => {
                const val = e.target.value;
                setOrgName(val);
                if (!slugTouched) setSlug(toSlug(val));
              }}
              placeholder="e.g. Zuri Collections or Grace Chapel"
              className={inputClass}
            />
          </div>

          <div className="min-w-0">
            <label className="block text-xs font-semibold text-[#0B1026] dark:text-slate-200 mb-1.5">
              Your Page Link
            </label>
            <input
              type="text"
              value={slug}
              onChange={(e) => {
                const next = toSlug(e.target.value);
                setSlug(next);
                setSlugTouched(next.length > 0);
              }}
              placeholder="your-name"
              className={`${inputClass} font-mono-num`}
            />
            <p className="mt-1 text-xs break-all">
              <span className="text-slate-500 dark:text-slate-400">
                fundtracka.store/c/{effectiveSlug}
              </span>
              {slugAvailable === true && (
                <span className="ml-2 text-[#0D9488] dark:text-[#2DD4BF] font-semibold">· Available</span>
              )}
              {slugAvailable === false && (
                <span className="ml-2 text-red-600 dark:text-red-400 font-semibold">· Taken</span>
              )}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-200 dark:border-slate-800">
          <div className="min-w-0">
            <label className="block text-xs font-semibold text-[#0B1026] dark:text-slate-200 mb-1.5">
              Your Full Name
            </label>
            <input
              type="text"
              required
              value={ownerName}
              onChange={(e) => setOwnerName(e.target.value)}
              placeholder="Full name"
              className={inputClass}
            />
          </div>

          <div className="min-w-0">
            <label className="block text-xs font-semibold text-[#0B1026] dark:text-slate-200 mb-1.5">
              Phone Number (Kenya)
            </label>
            <input
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="0712 345 678"
              className={`${inputClass} font-mono-num`}
            />
          </div>

          {/* Email + 6-Digit OTP Verification */}
          <div className="sm:col-span-2 rounded-2xl p-4 bg-[#F7F8FC] dark:bg-[#0B1122] border border-slate-200 dark:border-slate-800 space-y-3 min-w-0">
            <div className="flex flex-col sm:flex-row sm:items-end gap-2.5">
              <div className="flex-1 min-w-0">
                <label className="block text-xs font-semibold text-[#0B1026] dark:text-slate-200 mb-1">
                  Email Address
                </label>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-1.5">
                  We&rsquo;ll send a 6-digit verification code to confirm it&rsquo;s you.
                </p>
                <input
                  type="email"
                  required
                  value={email}
                  disabled={isEmailVerified}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (verifiedEmail !== e.target.value.trim().toLowerCase()) {
                      setOtpVerificationToken(null);
                    }
                  }}
                  placeholder="you@domain.ke"
                  className={`${inputClass} bg-white dark:bg-[#0F1629]`}
                />
              </div>
              {!isEmailVerified ? (
                <button
                  type="button"
                  disabled={otpBusy || otpCooldown > 0}
                  onClick={handleSendOtp}
                  className="px-4 py-2.5 rounded-xl bg-[#0B1026] dark:bg-[#2563EB] hover:bg-[#1E293B] dark:hover:bg-[#1D4ED8] disabled:opacity-60 text-white text-xs font-bold whitespace-nowrap cursor-pointer shrink-0"
                >
                  {otpBusy
                    ? 'Sending...'
                    : otpCooldown > 0
                    ? `Resend (${otpCooldown}s)`
                    : otpSent
                    ? 'Resend Code'
                    : 'Send Code'}
                </button>
              ) : (
                <span className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#0D9488]/15 text-[#0F766E] dark:text-[#2DD4BF] text-xs font-bold shrink-0">
                  <MailCheck className="w-4 h-4" />
                  Verified
                </span>
              )}
            </div>

            {otpSent && !isEmailVerified && (
              <div className="flex flex-col sm:flex-row gap-2.5 pt-1 animate-ft-fade">
                <input
                  ref={otpInputRef}
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/[^\d]/g, '').slice(0, 6))}
                  placeholder="Enter 6-digit code"
                  className={`${inputClass} bg-white dark:bg-[#0F1629] font-mono-num tracking-[0.25em] text-center font-bold`}
                />
                <button
                  type="button"
                  disabled={otpBusy || otpCode.length !== 6}
                  onClick={handleVerifyOtp}
                  className="px-5 py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] disabled:opacity-60 text-white text-xs font-bold whitespace-nowrap cursor-pointer shrink-0"
                >
                  Verify Code
                </button>
              </div>
            )}

            {otpNotice && (
              <p
                className={`text-xs font-medium break-words ${
                  isEmailVerified
                    ? 'text-[#0F766E] dark:text-[#2DD4BF]'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {otpNotice}
              </p>
            )}
          </div>

          <div className="sm:col-span-2 min-w-0">
            <label className="block text-xs font-semibold text-[#0B1026] dark:text-slate-200 mb-1.5">
              Create a Password
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                className={`${inputClass} pr-11`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#0B1026] dark:hover:text-white cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>

        <div className="rounded-2xl bg-[#F7F8FC] dark:bg-[#0B1122] border border-slate-200 dark:border-slate-800 p-3.5 text-xs text-slate-600 dark:text-slate-300 space-y-1">
          <p className="font-semibold text-[#0B1026] dark:text-white flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-[#0D9488] dark:text-[#2DD4BF] shrink-0" />
            Set up everything inside your account before paying
          </p>
          <p>
            Free to sign up (starts with KES 0.00 wallet). Paid plans start at {formatKes(startingPlanKes)} to go live, plus prepaid Service Wallet top-ups (from KES 200) for M-Pesa transaction costs.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            onClick={() => onNavigate({ name: 'login' })}
            className="text-sm font-medium text-slate-500 dark:text-slate-400 hover:text-[#0B1026] dark:hover:text-white cursor-pointer"
          >
            Already registered? Sign in
          </button>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-60 text-white text-sm font-semibold shadow-sm cursor-pointer"
          >
            {busy ? 'Creating Account...' : 'Sign Up Free'}
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </form>
    </main>
  );
}
