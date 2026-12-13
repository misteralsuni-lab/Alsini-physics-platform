import React, { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import { EduvleBrandMark } from './Navbar';
import {
  MAX_EMAIL_LENGTH,
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  OTP_LENGTH,
  OTP_RESEND_COOLDOWN_SECONDS,
  buildAuthCallbackUrl,
  getSafeRedirectPath,
  isValidEmail,
  isValidOtpCode,
  mapSupabaseAuthError,
  maskEmail,
  normalizeEmail,
  parseOAuthCallbackState,
  sanitizeOtpInput,
  validatePasswordStrength,
} from '../lib/authHelpers';
import { useFormValidation } from '../lib/useFormValidation';

function GoogleMark() {
  return (
    <svg
      className="w-5 h-5 shrink-0"
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
    >
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.45a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.56-5.15 3.56-8.65Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.87-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.1A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.28a12 12 0 0 0 0 10.8l4-3.1Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.76 0 3.35.61 4.6 1.8l3.45-3.45C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.6l4 3.1c.95-2.84 3.6-4.95 6.72-4.95Z"
      />
    </svg>
  );
}

/**
 * EDUVLE student authentication surface.
 *
 * Flow hierarchy (minimal cognitive load):
 *  1. 1-Tap Google Sign-In (Supabase Auth PKCE OAuth)
 *  2. Unified Email 6-Digit Code (OTP) — handles both new & returning students
 *  3. Quiet fallback toggle for Email + Password (Sign In / Create Account / Reset)
 */
const Auth = () => {
  const navigate = useNavigate();
  const location = useLocation();

  // 'otp-email' | 'otp-verify' | 'password-signin' | 'password-signup' | 'password-reset'
  const [view, setView] = useState('otp-email');
  const [email, setEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [loadingAction, setLoadingAction] = useState(null);
  const [exchangingOAuth, setExchangingOAuth] = useState(false);
  const [error, setError] = useState(null);
  const [statusMessage, setStatusMessage] = useState(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  const formRef = useRef(null);
  const headingRef = useRef(null);
  const otpInputRef = useRef(null);
  const previousViewRef = useRef('otp-email');

  const isPasswordView = view.startsWith('password-');
  const safePostAuthPath = getSafeRedirectPath(location.state?.from, '/dashboard');

  // Synchronize :user-invalid with aria-invalid, aria-describedby, and polite live announcements
  useFormValidation(formRef, view);

  // Inspect OAuth / PKCE callback parameters on mount and scrub sensitive params from URL
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;

    const { isExchangingCode, errorMessage, hasSensitiveParams } = parseOAuthCallbackState(
      window.location.search,
      window.location.hash
    );

    if (errorMessage) {
      setError(errorMessage);
    }

    if (hasSensitiveParams && !isExchangingCode) {
      window.history.replaceState({}, document.title, window.location.pathname);
    }

    if (!isExchangingCode) return undefined;

    setExchangingOAuth(true);
    const timeoutId = window.setTimeout(() => {
      setExchangingOAuth(false);
      setError(
        'Google Sign-In took too long or the link expired. Please try again or use a 6-digit email code.'
      );
      window.history.replaceState({}, document.title, window.location.pathname);
    }, 8000);

    return () => window.clearTimeout(timeoutId);
  }, []);

  // Countdown timer for OTP resend rate-limit protection
  useEffect(() => {
    if (resendCooldown <= 0) return undefined;
    const timer = window.setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldown]);

  // Focus management when transitioning between steps (WCAG & Modern Web Guidance)
  useEffect(() => {
    if (previousViewRef.current === view) return;
    previousViewRef.current = view;

    if (view === 'otp-verify' && otpInputRef.current) {
      otpInputRef.current.focus();
    } else if (headingRef.current) {
      headingRef.current.focus();
    }
  }, [view]);

  const switchView = (nextView) => {
    setView(nextView);
    setError(null);
    setStatusMessage(null);
    setShowPassword(false);
    if (nextView !== 'otp-verify') {
      setOtpCode('');
    }
    if (!nextView.startsWith('password-')) {
      setPassword('');
    }
  };

  const handleGoogleSignIn = async () => {
    if (loadingAction || exchangingOAuth) return;
    setLoadingAction('google');
    setError(null);
    setStatusMessage(null);

    try {
      const redirectTo = buildAuthCallbackUrl(window.location.origin, '/auth');
      const { error: oauthError } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo,
          queryParams: {
            prompt: 'select_account',
          },
        },
      });
      if (oauthError) throw oauthError;
    } catch (err) {
      setError(mapSupabaseAuthError(err, 'oauth_google'));
      setLoadingAction(null);
    }
  };

  const requestEmailOtp = async (normalizedEmail) => {
    setLoadingAction('otp-send');
    setError(null);
    setStatusMessage(null);

    try {
      const { error: otpError } = await supabase.auth.signInWithOtp({
        email: normalizedEmail,
        options: {
          shouldCreateUser: true,
          emailRedirectTo: buildAuthCallbackUrl(window.location.origin, '/auth'),
        },
      });
      if (otpError) throw otpError;

      setEmail(normalizedEmail);
      setOtpCode('');
      setResendCooldown(OTP_RESEND_COOLDOWN_SECONDS);
      setView('otp-verify');
      setStatusMessage(
        `We sent a 6-digit sign-in code to ${maskEmail(normalizedEmail)}. Check your inbox or spam folder.`
      );
    } catch (err) {
      setError(mapSupabaseAuthError(err, 'otp_send'));
    } finally {
      setLoadingAction(null);
    }
  };

  const handleSendOtp = async (e) => {
    e.preventDefault();
    if (loadingAction) return;

    const normalizedEmail = normalizeEmail(email);
    if (!isValidEmail(normalizedEmail)) {
      setError('Enter an email address in the format you@example.com.');
      return;
    }

    await requestEmailOtp(normalizedEmail);
  };

  const handleResendOtp = async () => {
    if (loadingAction || resendCooldown > 0) return;
    const normalizedEmail = normalizeEmail(email);
    if (!isValidEmail(normalizedEmail)) {
      switchView('otp-email');
      return;
    }
    await requestEmailOtp(normalizedEmail);
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    if (loadingAction) return;

    const normalizedEmail = normalizeEmail(email);
    const cleanedCode = sanitizeOtpInput(otpCode);

    if (!isValidEmail(normalizedEmail)) {
      switchView('otp-email');
      setError('Enter your email address to request a fresh 6-digit code.');
      return;
    }

    if (!isValidOtpCode(cleanedCode)) {
      setError('Enter all 6 digits from the email we sent you.');
      otpInputRef.current?.focus();
      return;
    }

    setLoadingAction('otp-verify');
    setError(null);
    setStatusMessage(null);

    try {
      const { data, error: verifyError } = await supabase.auth.verifyOtp({
        email: normalizedEmail,
        token: cleanedCode,
        type: 'email',
      });
      if (verifyError) throw verifyError;

      if (data?.session) {
        navigate(safePostAuthPath, { replace: true });
      }
    } catch (err) {
      setError(mapSupabaseAuthError(err, 'otp_verify'));
      otpInputRef.current?.focus();
    } finally {
      setLoadingAction(null);
    }
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    if (loadingAction) return;

    const normalizedEmail = normalizeEmail(email);
    if (!isValidEmail(normalizedEmail)) {
      setError('Enter an email address in the format you@example.com.');
      return;
    }

    setError(null);
    setStatusMessage(null);

    if (view === 'password-reset') {
      setLoadingAction('password-reset');
      try {
        const { error: resetError } = await supabase.auth.resetPasswordForEmail(normalizedEmail, {
          redirectTo: buildAuthCallbackUrl(window.location.origin, '/update-password'),
        });
        if (resetError) throw resetError;

        // Generic non-enumerating confirmation with masked email
        setStatusMessage(
          `If an account matches ${maskEmail(normalizedEmail)}, a password reset link is on its way.`
        );
      } catch (err) {
        setError(mapSupabaseAuthError(err, 'password_reset'));
      } finally {
        setLoadingAction(null);
      }
      return;
    }

    if (view === 'password-signup') {
      const strength = validatePasswordStrength(password);
      if (!strength.valid) {
        setError(strength.message);
        return;
      }

      setLoadingAction('password-signup');
      try {
        const { data, error: signUpError } = await supabase.auth.signUp({
          email: normalizedEmail,
          password,
          options: {
            emailRedirectTo: buildAuthCallbackUrl(window.location.origin, '/auth'),
          },
        });
        if (signUpError) throw signUpError;

        if (data?.session) {
          navigate(safePostAuthPath, { replace: true });
        } else {
          setStatusMessage(
            `Account setup started for ${maskEmail(normalizedEmail)}. Check your email to confirm and continue.`
          );
          setPassword('');
        }
      } catch (err) {
        setError(mapSupabaseAuthError(err, 'password_signup'));
      } finally {
        setLoadingAction(null);
      }
      return;
    }

    // Default password fallback: Sign in
    if (!password) {
      setError('Enter your password to sign in.');
      return;
    }

    setLoadingAction('password-signin');
    try {
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email: normalizedEmail,
        password,
      });
      if (signInError) throw signInError;

      if (data?.session) {
        navigate(safePostAuthPath, { replace: true });
      }
    } catch (err) {
      setError(mapSupabaseAuthError(err, 'password_signin'));
    } finally {
      setLoadingAction(null);
    }
  };

  const headingCopy = {
    'otp-email': {
      title: 'Sign in to EDUVLE',
      subtitle: 'One place for new and returning IGCSE Physics students.',
    },
    'otp-verify': {
      title: 'Enter your 6-digit code',
      subtitle: `Sent to ${maskEmail(email)}. Valid for a single sign-in.`,
    },
    'password-signin': {
      title: 'Sign in with password',
      subtitle: 'Use your student email and password to open Physics Studio.',
    },
    'password-signup': {
      title: 'Create student account',
      subtitle: 'Set a password or let your browser generate and save a strong one.',
    },
    'password-reset': {
      title: 'Reset your password',
      subtitle: 'We will email a secure recovery link to set a new password.',
    },
  }[view];

  return (
    <main className="min-h-screen bg-[#050505] text-[#F5F5F5] flex flex-col justify-center px-4 py-8 sm:py-12">
      <div className="w-full max-w-[420px] mx-auto">
        {/* Compact brand header */}
        <div className="flex items-center justify-between mb-6">
          <Link
            to="/"
            className="inline-flex items-center gap-2.5 min-h-[44px] pr-2 rounded-md text-[#F5F5F5] hover:text-[#00D4AA] transition-colors duration-150"
          >
            <EduvleBrandMark className="w-6 h-6" />
            <span className="font-display font-bold text-base tracking-[0.08em] uppercase">
              EDUVLE
            </span>
          </Link>

          <Link
            to="/"
            className="inline-flex items-center gap-1.5 min-h-[44px] px-2.5 rounded-md text-xs font-medium text-[#9CA3AF] hover:text-[#F5F5F5] hover:bg-[#141414] transition-colors duration-150"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back to home</span>
          </Link>
        </div>

        {/* Auth Card — DESIGN.md dark surface (#0D0D0D), 1px #1F1F1F border, max 8px radius */}
        <section
          aria-labelledby="auth-heading"
          className="bg-[#0D0D0D] border border-[#1F1F1F] rounded-lg overflow-hidden"
        >
          {/* 2px physics-green precision accent line */}
          <div className="h-[2px] w-full bg-[#1A1A1A] overflow-hidden" aria-hidden="true">
            <div
              className={`h-full bg-[#00D4AA] transition-all duration-300 ${
                loadingAction || exchangingOAuth ? 'w-full opacity-100' : 'w-1/3 opacity-85'
              }`}
            />
          </div>

          <div className="p-6 sm:p-8">
            {/* Step Heading */}
            <header className="mb-6">
              <h1
                ref={headingRef}
                id="auth-heading"
                tabIndex={-1}
                className="font-display text-2xl font-semibold text-[#F5F5F5] tracking-tight focus:outline-none"
              >
                {headingCopy.title}
              </h1>
              <p className="mt-1.5 text-sm text-[#9CA3AF] leading-relaxed">
                {headingCopy.subtitle}
              </p>
            </header>

            {/* PKCE OAuth Completion Banner */}
            {exchangingOAuth && (
              <div
                role="status"
                aria-live="polite"
                className="mb-5 flex items-center gap-3 p-3.5 rounded-md bg-[#00D4AA]/10 border border-[#00D4AA]/30 text-sm text-[#F5F5F5]"
              >
                <ShieldCheck className="w-4 h-4 text-[#00D4AA] shrink-0" aria-hidden="true" />
                <span>Completing secure Google Sign-In…</span>
              </div>
            )}

            {/* Form-level Error Alert */}
            {error && (
              <div
                role="alert"
                className="mb-5 flex items-start gap-2.5 p-3.5 rounded-md bg-[#EF4444]/10 border border-[#EF4444]/35 text-sm text-[#FCA5A5]"
              >
                <AlertCircle className="w-4 h-4 text-[#EF4444] shrink-0 mt-0.5" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            {/* Form-level Status Message */}
            {statusMessage && (
              <div
                role="status"
                aria-live="polite"
                className="mb-5 flex items-start gap-2.5 p-3.5 rounded-md bg-[#22C55E]/10 border border-[#22C55E]/35 text-sm text-[#BBF7D0]"
              >
                <CheckCircle2 className="w-4 h-4 text-[#22C55E] shrink-0 mt-0.5" aria-hidden="true" />
                <span>{statusMessage}</span>
              </div>
            )}

            {/* Primary 1-Tap Google Sign-In (shown on main entry screen) */}
            {view === 'otp-email' && (
              <>
                <button
                  type="button"
                  onClick={handleGoogleSignIn}
                  disabled={loadingAction !== null || exchangingOAuth}
                  className="w-full min-h-[48px] px-4 py-3 rounded-md bg-[#F5F5F5] text-[#050505] hover:bg-white font-display text-sm font-semibold flex items-center justify-center gap-3 transition-colors duration-150 disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <GoogleMark />
                  <span>
                    {loadingAction === 'google' ? 'Redirecting to Google…' : 'Continue with Google'}
                  </span>
                </button>

                {/* Subtle divider */}
                <div className="my-6 flex items-center gap-3" role="separator">
                  <span className="h-px flex-1 bg-[#1F1F1F]" />
                  <span className="font-mono text-[11px] uppercase tracking-[0.08em] text-[#6B7280]">
                    or email code
                  </span>
                  <span className="h-px flex-1 bg-[#1F1F1F]" />
                </div>

                {/* Step 1: Email for 6-Digit OTP */}
                <form
                  ref={formRef}
                  method="post"
                  onSubmit={handleSendOtp}
                  aria-labelledby="auth-heading"
                  className="space-y-4"
                >
                  <div className="auth-field">
                    <label htmlFor="auth-email" className="auth-label">
                      Email address
                    </label>
                    <p id="auth-email-hint" className="auth-hint">
                      We’ll email a 6-digit code, no password needed.
                    </p>
                    <input
                      id="auth-email"
                      name="email"
                      type="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (error) setError(null);
                      }}
                      autoComplete="email"
                      inputMode="email"
                      spellCheck={false}
                      autoCapitalize="none"
                      autoCorrect="off"
                      enterKeyHint="send"
                      maxLength={MAX_EMAIL_LENGTH}
                      placeholder="you@school.edu"
                      aria-describedby="auth-email-hint"
                      data-error="auth-email-error"
                      className="auth-input"
                      required
                    />
                    <div id="auth-email-error" className="auth-error-msg">
                      <span role="img" aria-label="Error">
                        !
                      </span>
                      <span>Enter an email address in the format you@example.com.</span>
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={loadingAction !== null || exchangingOAuth}
                    className="w-full min-h-[48px] px-4 py-3 rounded-md bg-[#00D4AA] text-[#050505] hover:bg-[#00E5B8] font-display text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors duration-150 disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    <Mail className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>
                      {loadingAction === 'otp-send' ? 'Sending 6-digit code…' : 'Send 6-digit code'}
                    </span>
                  </button>
                </form>
              </>
            )}

            {/* Step 2: Single-Input 6-Digit OTP Verification */}
            {view === 'otp-verify' && (
              <form
                ref={formRef}
                method="post"
                onSubmit={handleVerifyOtp}
                aria-labelledby="auth-heading"
                className="space-y-5"
              >
                <div className="flex items-center justify-between gap-3 px-3 py-2 rounded-md bg-[#050505] border border-[#1F1F1F]">
                  <span className="font-mono text-xs text-[#9CA3AF] truncate">
                    {maskEmail(email)}
                  </span>
                  <button
                    type="button"
                    onClick={() => switchView('otp-email')}
                    className="shrink-0 text-xs font-medium text-[#00D4AA] hover:underline underline-offset-4 min-h-[32px] px-1.5"
                  >
                    Change email
                  </button>
                </div>

                <div className="auth-field">
                  <label htmlFor="auth-otp" className="auth-label">
                    6-digit verification code
                  </label>
                  <p id="auth-otp-hint" className="auth-hint">
                    Enter or paste the 6-digit code from your email.
                  </p>
                  <input
                    ref={otpInputRef}
                    id="auth-otp"
                    name="one-time-code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="\d{6}"
                    maxLength={OTP_LENGTH}
                    spellCheck={false}
                    autoCapitalize="none"
                    autoCorrect="off"
                    enterKeyHint="done"
                    value={otpCode}
                    onChange={(e) => {
                      e.target.setCustomValidity('');
                      setOtpCode(sanitizeOtpInput(e.target.value));
                      if (error) setError(null);
                    }}
                    onInvalid={(e) => {
                      e.target.setCustomValidity('Please enter all 6 digits from your email.');
                    }}
                    placeholder="000000"
                    aria-describedby="auth-otp-hint"
                    data-error="auth-otp-error"
                    className="auth-input auth-otp-input"
                    required
                  />
                  <div id="auth-otp-error" className="auth-error-msg">
                    <span role="img" aria-label="Error">
                      !
                    </span>
                    <span>Enter all 6 digits from the email we sent you.</span>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loadingAction !== null}
                  className="w-full min-h-[48px] px-4 py-3 rounded-md bg-[#00D4AA] text-[#050505] hover:bg-[#00E5B8] font-display text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors duration-150 disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>
                    {loadingAction === 'otp-verify' ? 'Verifying code…' : 'Verify code & sign in'}
                  </span>
                </button>

                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={handleResendOtp}
                    disabled={resendCooldown > 0 || loadingAction !== null}
                    className="inline-flex items-center gap-1.5 min-h-[40px] text-xs font-medium text-[#9CA3AF] hover:text-[#F5F5F5] disabled:text-[#6B7280] disabled:cursor-not-allowed transition-colors"
                  >
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {resendCooldown > 0
                        ? `Resend code in ${resendCooldown}s`
                        : 'Resend 6-digit code'}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => switchView('otp-email')}
                    className="min-h-[40px] text-xs text-[#9CA3AF] hover:text-[#F5F5F5] transition-colors"
                  >
                    Use Google instead
                  </button>
                </div>
              </form>
            )}

            {/* Quiet Fallback: Email + Password (Sign In / Create Account / Reset) */}
            {isPasswordView && (
              <div id="auth-password-section">
                <form
                  ref={formRef}
                  method="post"
                  onSubmit={handlePasswordSubmit}
                  aria-labelledby="auth-heading"
                  className="space-y-4"
                >
                  <div className="auth-field">
                    <label htmlFor="auth-password-email" className="auth-label">
                      Email address
                    </label>
                    <input
                      id="auth-password-email"
                      name="email"
                      type="email"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (error) setError(null);
                      }}
                      autoComplete="username"
                      inputMode="email"
                      spellCheck={false}
                      autoCapitalize="none"
                      autoCorrect="off"
                      enterKeyHint={view === 'password-reset' ? 'send' : 'next'}
                      maxLength={MAX_EMAIL_LENGTH}
                      placeholder="you@school.edu"
                      data-error="auth-password-email-error"
                      className="auth-input"
                      required
                    />
                    <div id="auth-password-email-error" className="auth-error-msg">
                      <span role="img" aria-label="Error">
                        !
                      </span>
                      <span>Enter an email address in the format you@example.com.</span>
                    </div>
                  </div>

                  {view !== 'password-reset' && (
                    <div className="auth-field">
                      <div className="flex items-center justify-between gap-2">
                        <label htmlFor="auth-password" className="auth-label">
                          {view === 'password-signup' ? 'New password' : 'Password'}
                        </label>
                        {view === 'password-signin' && (
                          <button
                            type="button"
                            onClick={() => switchView('password-reset')}
                            className="text-xs text-[#9CA3AF] hover:text-[#00D4AA] transition-colors min-h-[32px] px-1"
                          >
                            Forgot password?
                          </button>
                        )}
                      </div>

                      {view === 'password-signup' && (
                        <p id="auth-password-hint" className="auth-hint">
                          At least {MIN_PASSWORD_LENGTH} characters (12+ or a password manager is
                          recommended).
                        </p>
                      )}

                      <div className="relative">
                        <input
                          id="auth-password"
                          name="password"
                          type={showPassword ? 'text' : 'password'}
                          value={password}
                          onChange={(e) => {
                            setPassword(e.target.value);
                            if (error) setError(null);
                          }}
                          autoComplete={
                            view === 'password-signup' ? 'new-password' : 'current-password'
                          }
                          minLength={view === 'password-signup' ? MIN_PASSWORD_LENGTH : undefined}
                          maxLength={MAX_PASSWORD_LENGTH}
                          enterKeyHint="done"
                          placeholder={
                            view === 'password-signup' ? 'Create a strong password' : 'Enter password'
                          }
                          aria-describedby={
                            view === 'password-signup' ? 'auth-password-hint' : undefined
                          }
                          data-error="auth-password-error"
                          className="auth-input pr-12"
                          required
                        />
                        <button
                          type="button"
                          onClick={() => setShowPassword((prev) => !prev)}
                          aria-pressed={showPassword}
                          aria-label={showPassword ? 'Hide password' : 'Show password'}
                          aria-describedby="auth-password-visibility-warning"
                          className="absolute inset-y-0 right-0 min-w-[44px] px-3 inline-flex items-center justify-center text-[#9CA3AF] hover:text-[#F5F5F5] rounded-r-md transition-colors"
                        >
                          {showPassword ? (
                            <EyeOff className="w-4 h-4" aria-hidden="true" />
                          ) : (
                            <Eye className="w-4 h-4" aria-hidden="true" />
                          )}
                        </button>
                        <span id="auth-password-visibility-warning" className="visually-hidden">
                          Warning: this will display your password on the screen.
                        </span>
                      </div>

                      <div id="auth-password-error" className="auth-error-msg">
                        <span role="img" aria-label="Error">
                          !
                        </span>
                        <span>
                          {view === 'password-signup'
                            ? `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`
                            : 'Enter your password.'}
                        </span>
                      </div>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={loadingAction !== null}
                    className="w-full min-h-[48px] px-4 py-3 rounded-md bg-[#00D4AA] text-[#050505] hover:bg-[#00E5B8] font-display text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors duration-150 disabled:opacity-60 disabled:cursor-not-allowed"
                  >
                    <KeyRound className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>
                      {view === 'password-reset'
                        ? loadingAction === 'password-reset'
                          ? 'Sending reset link…'
                          : 'Send reset link'
                        : view === 'password-signup'
                          ? loadingAction === 'password-signup'
                            ? 'Creating account…'
                            : 'Create account'
                          : loadingAction === 'password-signin'
                            ? 'Signing in…'
                            : 'Sign in'}
                    </span>
                  </button>
                </form>

                {/* Sub-mode switch inside password fallback */}
                <div className="mt-4 flex items-center justify-between text-xs text-[#9CA3AF]">
                  {view === 'password-signin' && (
                    <button
                      type="button"
                      onClick={() => switchView('password-signup')}
                      className="min-h-[40px] hover:text-[#F5F5F5] hover:underline underline-offset-4 transition-colors"
                    >
                      Need an account? Create one
                    </button>
                  )}
                  {view === 'password-signup' && (
                    <button
                      type="button"
                      onClick={() => switchView('password-signin')}
                      className="min-h-[40px] hover:text-[#F5F5F5] hover:underline underline-offset-4 transition-colors"
                    >
                      Already have a password? Sign in
                    </button>
                  )}
                  {view === 'password-reset' && (
                    <button
                      type="button"
                      onClick={() => switchView('password-signin')}
                      className="min-h-[40px] hover:text-[#F5F5F5] hover:underline underline-offset-4 transition-colors"
                    >
                      Back to password sign-in
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Quiet Toggle between Primary (Google / 6-digit OTP) and Email + Password Fallback */}
            <div className="mt-6 pt-5 border-t border-[#1F1F1F] flex items-center justify-between gap-3">
              <button
                type="button"
                aria-expanded={isPasswordView}
                aria-controls="auth-password-section"
                onClick={() => switchView(isPasswordView ? 'otp-email' : 'password-signin')}
                className="min-h-[44px] text-xs font-medium text-[#9CA3AF] hover:text-[#F5F5F5] underline-offset-4 hover:underline transition-colors"
              >
                {isPasswordView ? 'Back to Google & 6-digit email code' : 'Use password instead'}
              </button>

              <span className="font-mono text-[11px] text-[#6B7280]">PKCE · TLS</span>
            </div>
          </div>
        </section>

        {/* Student & Parent Privacy Notice */}
        <p className="mt-5 text-center text-xs text-[#9CA3AF] leading-relaxed">
          No ads, no student tracking. Read our{' '}
          <Link
            to="/privacy"
            className="inline-flex items-center min-h-[44px] px-1 text-[#00D4AA] hover:underline underline-offset-4 font-medium"
          >
            Privacy Policy
          </Link>
          .
        </p>
      </div>
    </main>
  );
};

export default Auth;
