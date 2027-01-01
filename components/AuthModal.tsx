'use client';

import { useState, useEffect, useCallback } from 'react';
import { useLanguage } from '@/components/LanguageProvider';
import { supabase, supabaseKey, supabaseUrl } from '@/lib/supabase';
import type { Phrase } from '@/lib/i18n';
import { CircleCheck, MailCheck, X } from 'lucide-react';

type AuthMode = 'sign-in' | 'sign-up' | 'email-link' | 'reset' | 'new-password';
type Provider = 'google' | 'facebook' | 'discord';

const TITLES: Record<AuthMode, Phrase> = {
  'sign-in': 'Welcome back',
  'sign-up': 'Create an account',
  'email-link': 'Sign in with an email link',
  reset: 'Reset your password',
  'new-password': 'Choose a new password',
};

const SUBMIT_LABELS: Record<AuthMode, Phrase> = {
  'sign-in': 'Sign In',
  'sign-up': 'Sign Up',
  'email-link': 'Email me a link',
  reset: 'Email me a link',
  'new-password': 'Save password',
};

const PROVIDERS: { id: Provider; label: Phrase; icon: React.ReactNode }[] = [
  {
    id: 'google',
    label: 'Continue with Google',
    icon: (
      <svg className="h-4 w-4" viewBox="0 0 24 24">
        <path
          fill="#4285F4"
          d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
        />
        <path
          fill="#34A853"
          d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
        />
        <path
          fill="#FBBC05"
          d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
        />
        <path
          fill="#EA4335"
          d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
        />
      </svg>
    ),
  },
  {
    id: 'facebook',
    label: 'Continue with Facebook',
    icon: (
      <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
        <circle cx="12" cy="12" r="12" fill="#1877F2" />
        <path
          fill="#ffffff"
          d="M13.4 24v-9h3l.6-3.5h-3.6V9.2c0-1 .5-1.9 2-1.9H17v-3s-1.4-.2-2.7-.2c-2.8 0-4.6 1.7-4.6 4.7v2.7H6.6V15h3.1v9z"
        />
      </svg>
    ),
  },
  {
    id: 'discord',
    label: 'Continue with Discord',
    icon: (
      <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
        <path
          fill="#5865F2"
          d="M20.317 4.37a19.79 19.79 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028 14.09 14.09 0 0 0 1.226-1.994.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128c.126-.094.252-.192.372-.291a.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.009c.12.1.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"
        />
      </svg>
    ),
  },
];

const INPUT_CLASS =
  "mt-1 w-full rounded-xl border border-black/15 dark:border-white/15 bg-white dark:bg-[#0B0B0C] px-3 py-2 text-sm outline-none focus:border-[#FF5A36] text-[#0B0B0C] dark:text-white placeholder:text-black/35 dark:placeholder:text-white/35";

/** The providers switched on in Supabase, so turning one on there adds its button here. */
async function getEnabledProviders(): Promise<Provider[]> {
  const res = await fetch(`${supabaseUrl}/auth/v1/settings`, {
    headers: { apikey: supabaseKey! },
  });
  if (!res.ok) throw new Error(`Auth settings: ${res.status}`);
  const { external } = await res.json();
  return PROVIDERS.map((p) => p.id).filter((id) => external?.[id]);
}

export default function AuthModal({
  initialMode = 'sign-in',
  initialError = '',
  onClose,
  onSuccess,
}: {
  initialMode?: AuthMode;
  initialError?: string;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const { t, tError } = useLanguage();
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [sent, setSent] = useState(false);
  const [passwordSaved, setPasswordSaved] = useState(false);
  const [maybeGoogleOnly, setMaybeGoogleOnly] = useState(false);
  const [needsConfirmation, setNeedsConfirmation] = useState(false);
  const [providers, setProviders] = useState<Provider[]>(['google']);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState(initialError);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const frame = requestAnimationFrame(() => setIsVisible(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    getEnabledProviders()
      .then(setProviders)
      .catch((err) => console.error('Sign-in options error:', err)); // Google stays
  }, []);

  const triggerClose = useCallback(() => {
    setIsVisible(false);
    setTimeout(() => {
      onClose();
    }, 190);
  }, [onClose]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') triggerClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [triggerClose]);

  function switchMode(next: AuthMode) {
    setMode(next);
    setSent(false);
    setMaybeGoogleOnly(false);
    setNeedsConfirmation(false);
    setErrorMsg('');
  }

  async function handleProviderSignIn(provider: Provider) {
    setErrorMsg('');
    const { error } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: window.location.origin },
    });
    if (error) setErrorMsg(error.message);
  }

  /** Runs the current form; true means an email is on its way instead of a sign-in. */
  async function submit(): Promise<boolean> {
    const address = email.trim();
    const redirect = window.location.origin;

    if (mode === 'sign-up') {
      const { data, error } = await supabase.auth.signUp({
        email: address,
        password,
        options: { data: { full_name: fullName.trim() }, emailRedirectTo: redirect },
      });
      if (error) throw error;
      // The email already has an account, perhaps made with Google. Supabase sends
      // nothing then, so send a link to choose a password for that account. Opening
      // it proves the address is theirs; both ways of signing in work afterwards.
      if (data.user?.identities?.length === 0) {
        const reset = await supabase.auth.resetPasswordForEmail(address, {
          redirectTo: redirect,
        });
        if (reset.error) throw reset.error;
        return true;
      }
      return !data.session; // no session until they confirm their email
    }
    if (mode === 'email-link') {
      const { error } = await supabase.auth.signInWithOtp({
        email: address,
        options: { emailRedirectTo: redirect },
      });
      if (error) throw error;
      return true;
    }
    if (mode === 'reset') {
      const { error } = await supabase.auth.resetPasswordForEmail(address, {
        redirectTo: redirect,
      });
      if (error) throw error;
      return true;
    }
    const { error } =
      mode === 'new-password'
        ? await supabase.auth.updateUser({ password })
        : await supabase.auth.signInWithPassword({ email: address, password });
    if (error) throw error;
    return false;
  }

  async function run(action: () => Promise<boolean>) {
    setLoading(true);
    setErrorMsg('');
    setMaybeGoogleOnly(false);
    setNeedsConfirmation(false);
    try {
      if (await action()) setSent(true);
      else if (mode === 'new-password') setPasswordSaved(true);
      else onSuccess();
    } catch (err: any) {
      setErrorMsg(err?.message || 'Something went wrong. Please try again.');
      setNeedsConfirmation(err?.code === 'email_not_confirmed');
      setMaybeGoogleOnly(err?.code === 'invalid_credentials');
    } finally {
      setLoading(false);
    }
  }

  async function resendConfirmation(): Promise<boolean> {
    const { error } = await supabase.auth.resend({
      type: 'signup',
      email: email.trim(),
      options: { emailRedirectTo: window.location.origin },
    });
    if (error) throw error;
    return true;
  }

  const isSignUp = mode === 'sign-up';
  const usesPassword = mode !== 'email-link' && mode !== 'reset';
  const linkClass =
    'btn-text-bounce text-xs font-semibold text-black/60 dark:text-white/60 underline hover:text-[#FF5A36]';

  return (
    <div
      onClick={triggerClose}
      className={`fixed inset-0 z-50 flex items-center justify-center p-4 transition-all duration-200 ease-out ${
        isVisible
          ? 'bg-black/60 backdrop-blur-xs opacity-100'
          : 'bg-black/0 backdrop-blur-none opacity-0'
      }`}
      role="dialog"
      aria-modal="true"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`relative w-full max-w-md rounded-3xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#141416] p-6 sm:p-8 shadow-2xl transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isVisible
            ? 'translate-y-0 scale-100 opacity-100'
            : 'translate-y-4 scale-95 opacity-0'
        }`}
      >
        <button
          type="button"
          onClick={triggerClose}
          aria-label={t('Close modal')}
          className="btn-text-bounce absolute right-4 top-4 text-black/50 dark:text-white/50 hover:text-black dark:hover:text-white"
        >
          <X size={20} />
        </button>

        {passwordSaved ? (
          <div className="py-4 text-center" role="status">
            <CircleCheck size={36} className="mx-auto text-[#FF5A36]" />
            <h2 className="mt-3 text-2xl font-black text-[#0B0B0C] dark:text-white">
              {t('Password saved')}
            </h2>
            <p className="mt-2 text-sm text-black/60 dark:text-white/65">
              {t('You can now sign in with your email and password, or with Google if it uses the same email.')}
            </p>
            <button
              type="button"
              onClick={onSuccess}
              className="mt-5 w-full rounded-full bg-[#FF5A36] py-3 text-sm font-black text-white transition hover:bg-[#E54724]"
            >
              {t('Done')}
            </button>
          </div>
        ) : sent ? (
          <div className="py-4 text-center" role="status">
            <MailCheck size={36} className="mx-auto text-[#FF5A36]" />
            <h2 className="mt-3 text-2xl font-black text-[#0B0B0C] dark:text-white">
              {t('Check your inbox')}
            </h2>
            <p className="mt-2 text-sm text-black/60 [overflow-wrap:anywhere] dark:text-white/65">
              {t('Open the link we emailed to {email} to continue.', { email: email.trim() })}
            </p>
            <p className="mt-2 text-xs text-black/50 dark:text-white/55">
              {isSignUp
                ? t('Nothing there? Check your spam folder. If you already have an account, the link lets you choose a password for it.')
                : t('Nothing there? Check your spam folder.')}
            </p>
            <button
              type="button"
              onClick={() => switchMode('sign-in')}
              className={`mt-5 ${linkClass}`}
            >
              {t('Back to sign in')}
            </button>
          </div>
        ) : (
          <>
            <h2 className="pr-6 text-2xl font-black text-[#0B0B0C] dark:text-white">
              {t(TITLES[mode])}
            </h2>
            {(mode === 'sign-in' || isSignUp) && (
              <>
                <p className="mt-1 text-xs text-black/55 dark:text-white/60">
                  {t('Save your details for instant 1-click booking.')}
                </p>

                <div className="mt-5 space-y-2">
                  {PROVIDERS.filter((p) => providers.includes(p.id)).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleProviderSignIn(p.id)}
                      className="flex w-full items-center justify-center gap-3 rounded-full border border-black/15 dark:border-white/15 bg-white dark:bg-[#0B0B0C] py-2.5 text-xs font-bold text-[#0B0B0C] dark:text-white transition hover:bg-black/5 dark:hover:bg-white/10"
                    >
                      {p.icon}
                      {t(p.label)}
                    </button>
                  ))}
                </div>

                <div className="relative my-4 text-center">
                  <div className="absolute inset-0 flex items-center">
                    <div className="w-full border-t border-black/10 dark:border-white/10"></div>
                  </div>
                  <span className="relative bg-white dark:bg-[#141416] px-3 text-[11px] font-bold text-black/40 dark:text-white/40">
                    {t('OR')}
                  </span>
                </div>
              </>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                run(submit);
              }}
              className="mt-4 space-y-3"
            >
              {isSignUp && (
                <label className="block text-xs font-bold text-black/65 dark:text-white/70">
                  {t('Full Name')}
                  <input
                    type="text"
                    required
                    autoComplete="name"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Alex Tan"
                    className={INPUT_CLASS}
                  />
                </label>
              )}
              {mode !== 'new-password' && (
                <label className="block text-xs font-bold text-black/65 dark:text-white/70">
                  {t('Email')}
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="alex@example.com"
                    className={INPUT_CLASS}
                  />
                </label>
              )}
              {usesPassword && (
                <label className="block text-xs font-bold text-black/65 dark:text-white/70">
                  {mode === 'new-password' ? t('New password') : t('Password')}
                  <input
                    type="password"
                    required
                    minLength={mode === 'sign-in' ? undefined : 6}
                    autoComplete={mode === 'sign-in' ? 'current-password' : 'new-password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className={INPUT_CLASS}
                  />
                </label>
              )}

              {errorMsg && (
                <p role="alert" className="text-xs font-bold text-red-600 dark:text-red-400">
                  {tError(errorMsg)}
                </p>
              )}
              {maybeGoogleOnly && (
                <p className="text-xs text-black/60 dark:text-white/65">
                  {t('Signed up with Google? Continue with Google, or use "Forgot password?" to add a password.')}
                </p>
              )}
              {needsConfirmation && (
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => run(resendConfirmation)}
                  className={linkClass}
                >
                  {t('Send the confirmation email again')}
                </button>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-full bg-[#FF5A36] py-3 text-sm font-black text-white shadow-md shadow-[#FF5A36]/25 transition hover:bg-[#E54724] disabled:opacity-50"
              >
                {loading ? t('Processing...') : t(SUBMIT_LABELS[mode])}
              </button>
            </form>

            {mode === 'sign-in' && (
              <div className="mt-4 flex flex-wrap justify-center gap-x-5 gap-y-2">
                <button type="button" onClick={() => switchMode('email-link')} className={linkClass}>
                  {t('Sign in without a password')}
                </button>
                <button type="button" onClick={() => switchMode('reset')} className={linkClass}>
                  {t('Forgot password?')}
                </button>
              </div>
            )}
            {mode !== 'new-password' && (
              <div className="mt-4 text-center">
                <button
                  type="button"
                  onClick={() => switchMode(mode === 'sign-in' ? 'sign-up' : 'sign-in')}
                  className={linkClass}
                >
                  {mode === 'sign-in'
                    ? t("Don't have an account? Sign Up")
                    : isSignUp
                    ? t('Already have an account? Sign In')
                    : t('Back to sign in')}
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}