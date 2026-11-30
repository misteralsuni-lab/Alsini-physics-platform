import React, { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, Eye, EyeOff, Lock } from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import { EduvleBrandMark } from './Navbar';
import {
  MAX_PASSWORD_LENGTH,
  MIN_PASSWORD_LENGTH,
  mapSupabaseAuthError,
  validatePasswordStrength,
} from '../lib/authHelpers';
import { useFormValidation } from '../lib/useFormValidation';

const UpdatePassword = () => {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState(null);

  const formRef = useRef(null);
  const navigate = useNavigate();

  useFormValidation(formRef, 'update-password');

  const handleUpdatePassword = async (e) => {
    e.preventDefault();
    if (loading) return;

    setError(null);
    setStatusMessage(null);

    const strength = validatePasswordStrength(password);
    if (!strength.valid) {
      setError(strength.message);
      return;
    }

    setLoading(true);
    try {
      const { error: updateError } = await supabase.auth.updateUser({
        password,
      });
      if (updateError) throw updateError;

      setPassword('');
      setStatusMessage('Password updated. Opening your Physics Studio…');
      window.setTimeout(() => {
        navigate('/dashboard', { replace: true });
      }, 1500);
    } catch (err) {
      setError(mapSupabaseAuthError(err, 'password_update'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#050505] text-[#F5F5F5] flex flex-col justify-center px-4 py-8 sm:py-12">
      <div className="w-full max-w-[420px] mx-auto">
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
            to="/auth"
            className="inline-flex items-center gap-1.5 min-h-[44px] px-2.5 rounded-md text-xs font-medium text-[#9CA3AF] hover:text-[#F5F5F5] hover:bg-[#141414] transition-colors duration-150"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back to sign in</span>
          </Link>
        </div>

        <section
          aria-labelledby="update-password-heading"
          className="bg-[#0D0D0D] border border-[#1F1F1F] rounded-lg overflow-hidden"
        >
          <div className="h-[2px] w-full bg-[#1A1A1A] overflow-hidden" aria-hidden="true">
            <div
              className={`h-full bg-[#00D4AA] transition-all duration-300 ${
                loading ? 'w-full' : 'w-1/3 opacity-85'
              }`}
            />
          </div>

          <div className="p-6 sm:p-8">
            <header className="mb-6">
              <h1
                id="update-password-heading"
                className="font-display text-2xl font-semibold text-[#F5F5F5] tracking-tight"
              >
                Set a new password
              </h1>
              <p className="mt-1.5 text-sm text-[#9CA3AF] leading-relaxed">
                Choose a strong password for your student account. You can paste from a password
                manager.
              </p>
            </header>

            {error && (
              <div
                role="alert"
                className="mb-5 flex items-start gap-2.5 p-3.5 rounded-md bg-[#EF4444]/10 border border-[#EF4444]/35 text-sm text-[#FCA5A5]"
              >
                <AlertCircle className="w-4 h-4 text-[#EF4444] shrink-0 mt-0.5" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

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

            <form
              ref={formRef}
              method="post"
              onSubmit={handleUpdatePassword}
              aria-labelledby="update-password-heading"
              className="space-y-5"
            >
              <div className="auth-field">
                <label htmlFor="new-password" className="auth-label">
                  New password
                </label>
                <p id="new-password-hint" className="auth-hint">
                  At least {MIN_PASSWORD_LENGTH} characters (12+ recommended). All characters
                  allowed.
                </p>

                <div className="relative">
                  <input
                    id="new-password"
                    name="new-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError(null);
                    }}
                    autoComplete="new-password"
                    minLength={MIN_PASSWORD_LENGTH}
                    maxLength={MAX_PASSWORD_LENGTH}
                    enterKeyHint="done"
                    placeholder="Enter new password"
                    aria-describedby="new-password-hint"
                    data-error="new-password-error"
                    className="auth-input pr-12"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-pressed={showPassword}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    aria-describedby="new-password-visibility-warning"
                    className="absolute inset-y-0 right-0 min-w-[44px] px-3 inline-flex items-center justify-center text-[#9CA3AF] hover:text-[#F5F5F5] rounded-r-md transition-colors"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <Eye className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>
                  <span id="new-password-visibility-warning" className="visually-hidden">
                    Warning: this will display your password on the screen.
                  </span>
                </div>

                <div id="new-password-error" className="auth-error-msg">
                  <span role="img" aria-label="Error">
                    !
                  </span>
                  <span>Password must be at least {MIN_PASSWORD_LENGTH} characters.</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full min-h-[48px] px-4 py-3 rounded-md bg-[#00D4AA] text-[#050505] hover:bg-[#00E5B8] font-display text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors duration-150 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <Lock className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{loading ? 'Updating password…' : 'Set new password'}</span>
              </button>
            </form>
          </div>
        </section>
      </div>
    </main>
  );
};

export default UpdatePassword;
