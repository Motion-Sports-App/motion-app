'use client';

import { useState, useEffect, useCallback } from 'react';
import { useLanguage } from '@/components/LanguageProvider';
import { supabase } from '@/lib/supabase';
import { X } from 'lucide-react';

export default function AuthModal({
  onClose,
  onSuccess,
}: {
  onClose: () => void;
  onSuccess: () => void;
}) {
  const { t, tData, tError } = useLanguage();
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    const frame = requestAnimationFrame(() => setIsVisible(true));
    return () => cancelAnimationFrame(frame);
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

  async function handleGoogleSignIn() {
    setErrorMsg('');
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo:
          typeof window !== 'undefined'
            ? `${window.location.origin}`
            : 'https://motion-starter.vercel.app',
      },
    });
    if (error) setErrorMsg(error.message);
  }

  async function handleAuth(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setErrorMsg('');

    if (isSignUp) {
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: { data: { full_name: fullName } },
      });
      if (error) setErrorMsg(error.message);
      else onSuccess();
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setErrorMsg(error.message);
      else onSuccess();
    }
    setLoading(false);
  }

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

        <h2 className="text-2xl font-black text-[#0B0B0C] dark:text-white">
          {isSignUp ? t('Create an account') : t('Welcome back')}
        </h2>
        <p className="mt-1 text-xs text-black/55 dark:text-white/60">
          {t('Save your details for instant 1-click booking.')}
        </p>

        {/* Google Sign-In Button */}
        <button
          type="button"
          onClick={handleGoogleSignIn}
          className="mt-5 flex w-full items-center justify-center gap-3 rounded-full border border-black/15 dark:border-white/15 bg-white dark:bg-[#0B0B0C] py-2.5 text-xs font-bold text-[#0B0B0C] dark:text-white transition hover:bg-black/5 dark:hover:bg-white/10"
        >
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
          {t('Continue with Google')}
        </button>

        <div className="relative my-4 text-center">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-black/10 dark:border-white/10"></div>
          </div>
          <span className="relative bg-white dark:bg-[#141416] px-3 text-[11px] font-bold text-black/40 dark:text-white/40">
            {t('OR')}
          </span>
        </div>

        <form onSubmit={handleAuth} className="space-y-3">
          {isSignUp && (
            <label className="block text-xs font-bold text-black/65 dark:text-white/70">
              {t('Full Name')}
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Alex Tan"
                className="mt-1 w-full rounded-xl border border-black/15 dark:border-white/15 bg-white dark:bg-[#0B0B0C] px-3 py-2 text-sm outline-none focus:border-[#FF5A36] text-[#0B0B0C] dark:text-white placeholder:text-black/35 dark:placeholder:text-white/35"
              />
            </label>
          )}
          <label className="block text-xs font-bold text-black/65 dark:text-white/70">
            {t('Email')}
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="alex@example.com"
              className="mt-1 w-full rounded-xl border border-black/15 dark:border-white/15 bg-white dark:bg-[#0B0B0C] px-3 py-2 text-sm outline-none focus:border-[#FF5A36] text-[#0B0B0C] dark:text-white placeholder:text-black/35 dark:placeholder:text-white/35"
            />
          </label>
          <label className="block text-xs font-bold text-black/65 dark:text-white/70">
            {t('Password')}
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="mt-1 w-full rounded-xl border border-black/15 dark:border-white/15 bg-white dark:bg-[#0B0B0C] px-3 py-2 text-sm outline-none focus:border-[#FF5A36] text-[#0B0B0C] dark:text-white placeholder:text-black/35 dark:placeholder:text-white/35"
            />
          </label>

          {errorMsg && (
            <p className="text-xs font-bold text-red-600 dark:text-red-400">{tError(errorMsg)}</p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-full bg-[#FF5A36] py-3 text-sm font-black text-white shadow-md shadow-[#FF5A36]/25 transition hover:bg-[#E54724] disabled:opacity-50"
          >
            {loading ? t('Processing...') : isSignUp ? t('Sign Up') : t('Sign In')}
          </button>
        </form>

        <div className="mt-4 text-center">
          <button
            type="button"
            onClick={() => setIsSignUp(!isSignUp)}
            className="btn-text-bounce text-xs font-semibold text-black/60 dark:text-white/60 underline hover:text-[#FF5A36]"
          >
            {isSignUp
              ? t('Already have an account? Sign In')
              : t("Don't have an account? Sign Up")}
          </button>
        </div>
      </div>
    </div>
  );
}