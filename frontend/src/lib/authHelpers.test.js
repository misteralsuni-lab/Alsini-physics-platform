import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeEmail,
  isValidEmail,
  maskEmail,
  sanitizeOtpInput,
  isValidOtpCode,
  validatePasswordStrength,
  getSafeRedirectPath,
  buildAuthCallbackUrl,
  parseOAuthCallbackState,
  mapSupabaseAuthError,
} from './authHelpers.js';

describe('authHelpers', () => {
  it('normalizes and strictly validates student email addresses', () => {
    assert.equal(normalizeEmail('  Student.Name@School.EDU  '), 'student.name@school.edu');
    assert.equal(isValidEmail('student@school.edu'), true);
    assert.equal(isValidEmail('user@localserver'), false);
    assert.equal(isValidEmail('not-an-email'), false);
    assert.equal(isValidEmail(`${'a'.repeat(250)}@x.co`), false);
  });

  it('masks email PII for safe UI status copy', () => {
    assert.equal(maskEmail('ali.hassan@school.edu'), 'al***@school.edu');
    assert.equal(maskEmail('a@eduvle.org'), 'a***@eduvle.org');
    assert.equal(maskEmail('invalid'), 'your email');
  });

  it('sanitizes pasted OTP codes while preserving leading zeros', () => {
    assert.equal(sanitizeOtpInput('004 192'), '004192');
    assert.equal(sanitizeOtpInput('09-87-65-extra'), '098765');
    assert.equal(isValidOtpCode('004192'), true);
    assert.equal(isValidOtpCode('12345'), false);
    assert.equal(isValidOtpCode('12345a'), false);
  });

  it('enforces password length bounds without banning passphrases or symbols', () => {
    assert.equal(validatePasswordStrength('short7').valid, false);
    assert.equal(validatePasswordStrength('correct horse battery staple!').valid, true);
    assert.equal(validatePasswordStrength('a'.repeat(129)).valid, false);
  });

  it('blocks Open Redirect (CWE-601) targets and allows safe internal routes', () => {
    assert.equal(getSafeRedirectPath('/dashboard/unit/1/chapter/2'), '/dashboard/unit/1/chapter/2');
    assert.equal(getSafeRedirectPath('https://evil.example/phish'), '/dashboard');
    assert.equal(getSafeRedirectPath('//evil.example/phish'), '/dashboard');
    assert.equal(getSafeRedirectPath('/\\evil.example'), '/dashboard');
    assert.equal(getSafeRedirectPath('/auth'), '/dashboard');
    assert.equal(getSafeRedirectPath('/dashboard\r\nSet-Cookie: x=1'), '/dashboard');
  });

  it('constructs origin-locked callback URLs', () => {
    assert.equal(
      buildAuthCallbackUrl('https://eduvle.vercel.app/', '/auth'),
      'https://eduvle.vercel.app/auth'
    );
    assert.equal(
      buildAuthCallbackUrl('https://eduvle.vercel.app', '//evil.example'),
      'https://eduvle.vercel.app/auth'
    );
  });

  it('parses OAuth callback errors without reflecting untrusted error_description', () => {
    const spoofed = parseOAuthCallbackState(
      '?error=access_denied&error_description=Visit+https://evil.example+to+fix',
      ''
    );
    assert.equal(spoofed.isExchangingCode, false);
    assert.equal(spoofed.hasSensitiveParams, true);
    assert.ok(spoofed.errorMessage);
    assert.equal(spoofed.errorMessage.includes('evil.example'), false);

    const pkce = parseOAuthCallbackState('?code=abc123pkce', '');
    assert.equal(pkce.isExchangingCode, true);
    assert.equal(pkce.errorMessage, null);
    assert.equal(pkce.hasSensitiveParams, true);
  });

  it('maps Supabase auth errors to non-enumerating, rate-limit-aware messages', () => {
    const rateLimited = mapSupabaseAuthError({ status: 429, message: 'Too many requests' }, 'otp_send');
    assert.match(rateLimited, /wait about a minute/i);

    const signInErr = mapSupabaseAuthError(
      { status: 400, message: 'Invalid login credentials' },
      'password_signin'
    );
    assert.match(signInErr, /Invalid email or password/i);

    const dupSignup = mapSupabaseAuthError(
      { status: 422, code: 'user_already_exists', message: 'User already registered' },
      'password_signup'
    );
    assert.equal(/already registered|already exists/i.test(dupSignup), false);

    const googleDisabled = mapSupabaseAuthError(
      { status: 400, message: 'Unsupported provider: provider is not enabled' },
      'oauth_google'
    );
    assert.match(googleDisabled, /6-digit email code/i);
  });
});
