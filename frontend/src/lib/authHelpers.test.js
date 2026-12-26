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
  canUseTeacherDevMode,
  resolveTeacherDevMode,
  isOpenPreviewMode,
  isPreviewGuestSession,
  canAccessStudio,
  canAccessRampLabRoute,
  resolveHomeRoute,
  getHeroPrimaryCta,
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

  it('locks Teacher / Dev Mode strictly to app_metadata.role or local DEV override', () => {
    // Null / missing user is denied in production
    assert.equal(canUseTeacherDevMode(null, false), false);
    assert.equal(canUseTeacherDevMode(undefined, false), false);

    // Standard student account is denied in production
    const standardStudent = {
      id: 'stu-1',
      email: 'student@school.edu',
      app_metadata: { provider: 'email' },
      user_metadata: { full_name: 'Student One' },
    };
    assert.equal(canUseTeacherDevMode(standardStudent, false), false);
    assert.equal(
      canUseTeacherDevMode({ app_metadata: { role: 'student' } }, false),
      false
    );

    // Student spoofing user_metadata.role = "admin" / "teacher" MUST be denied
    const spoofingStudent = {
      id: 'stu-spoof',
      email: 'spoof@school.edu',
      app_metadata: { provider: 'google', role: 'student' },
      user_metadata: { role: 'admin' },
    };
    assert.equal(canUseTeacherDevMode(spoofingStudent, false), false);
    assert.equal(
      canUseTeacherDevMode({ user_metadata: { role: 'admin' } }, false),
      false
    );
    assert.equal(
      canUseTeacherDevMode({ user_metadata: { role: 'teacher' } }, false),
      false
    );
    // Non-boolean truthy isDev argument must not bypass production check
    assert.equal(canUseTeacherDevMode(spoofingStudent, 'true'), false);

    // Legitimate server-managed app_metadata roles (case-insensitive) are allowed
    assert.equal(
      canUseTeacherDevMode({ app_metadata: { role: 'teacher' } }, false),
      true
    );
    assert.equal(
      canUseTeacherDevMode({ app_metadata: { role: 'Teacher' } }, false),
      true
    );
    assert.equal(
      canUseTeacherDevMode({ app_metadata: { role: 'admin' } }, false),
      true
    );
    assert.equal(
      canUseTeacherDevMode({ app_metadata: { role: ' ADMIN ' } }, false),
      true
    );

    // Local DEV override allows Teacher / Dev Mode regardless of user claim
    assert.equal(canUseTeacherDevMode(null, true), true);
    assert.equal(canUseTeacherDevMode(standardStudent, true), true);

    // resolveTeacherDevMode forces Student Mode even if stale localStorage requests teacher mode
    assert.equal(resolveTeacherDevMode(standardStudent, false, true), false);
    assert.equal(resolveTeacherDevMode(spoofingStudent, false, true), false);
    assert.equal(
      resolveTeacherDevMode({ app_metadata: { role: 'admin' } }, false, true),
      true
    );
    assert.equal(
      resolveTeacherDevMode({ app_metadata: { role: 'admin' } }, false, false),
      false
    );
    assert.equal(resolveTeacherDevMode(standardStudent, true, true), true);
  });

  it('parses VITE_OPEN_PREVIEW_MODE fail-closed via isOpenPreviewMode(env) and enforces preview route boundaries', () => {
    // Fail-closed parsing: ONLY exact env.VITE_OPEN_PREVIEW_MODE === 'true' enables preview
    assert.equal(isOpenPreviewMode(undefined), false);
    assert.equal(isOpenPreviewMode(null), false);
    assert.equal(isOpenPreviewMode({}), false);
    assert.equal(isOpenPreviewMode({ VITE_OPEN_PREVIEW_MODE: '' }), false);
    assert.equal(isOpenPreviewMode({ VITE_OPEN_PREVIEW_MODE: 'false' }), false);
    assert.equal(isOpenPreviewMode({ VITE_OPEN_PREVIEW_MODE: '0' }), false);
    assert.equal(isOpenPreviewMode({ VITE_OPEN_PREVIEW_MODE: '1' }), false);
    assert.equal(isOpenPreviewMode({ VITE_OPEN_PREVIEW_MODE: 'TRUE' }), false);
    assert.equal(isOpenPreviewMode({ VITE_OPEN_PREVIEW_MODE: ' true ' }), false);
    assert.equal(isOpenPreviewMode({ VITE_OPEN_PREVIEW_MODE: true }), false);
    assert.equal(isOpenPreviewMode({ VITE_OPEN_PREVIEW_MODE: 'true' }), true);

    const studentSession = { user: { id: 'stu-1', app_metadata: { role: 'student' } } };
    const adminSession = { user: { id: 'adm-1', app_metadata: { role: 'admin' } } };

    // Preview guest detection
    assert.equal(isPreviewGuestSession(null, false), false);
    assert.equal(isPreviewGuestSession(null, true), true);
    assert.equal(isPreviewGuestSession(studentSession, true), false);
    assert.equal(isPreviewGuestSession(null, 'true'), false);

    // Studio access
    assert.equal(canAccessStudio(null, false), false);
    assert.equal(canAccessStudio(null, 'true'), false);
    assert.equal(canAccessStudio(null, true), true);
    assert.equal(canAccessStudio(studentSession, false), true);

    // Ramp Lab route access
    assert.equal(canAccessRampLabRoute(null, false, false), false);
    assert.equal(canAccessRampLabRoute(studentSession, false, false), false);
    assert.equal(canAccessRampLabRoute(adminSession, false, false), true);
    assert.equal(canAccessRampLabRoute(null, true, false), true);
    assert.equal(canAccessRampLabRoute(null, false, true), true);
    assert.equal(canAccessRampLabRoute(null, false, 'true'), false);

    // Security invariant: Open Preview NEVER escalates into Teacher / Dev Mode
    assert.equal(canUseTeacherDevMode(null, false), false);
    assert.equal(resolveTeacherDevMode(null, false, true), false);
  });

  it('always resolves / to Hero and routes primary CTA directly to /dashboard for guests in Open Preview or signed-in users', () => {
    const studentSession = { user: { id: 'stu-1', app_metadata: { role: 'student' } } };

    // `/` always renders the Calm Hero page regardless of session or preview flag
    assert.equal(resolveHomeRoute(), 'hero');

    // Guest with VITE_OPEN_PREVIEW_MODE=true -> /dashboard ("Try Chapter 1 Free")
    assert.deepEqual(getHeroPrimaryCta(null, true), {
      to: '/dashboard',
      label: 'Try Chapter 1 Free',
    });

    // Guest without Open Preview -> /auth ("Try Chapter 1 Free")
    assert.deepEqual(getHeroPrimaryCta(null, false), {
      to: '/auth',
      label: 'Try Chapter 1 Free',
    });

    // Signed-in learner -> /dashboard ("Open Studio")
    assert.deepEqual(getHeroPrimaryCta(studentSession, false), {
      to: '/dashboard',
      label: 'Open Studio',
    });
    assert.deepEqual(getHeroPrimaryCta(studentSession, true), {
      to: '/dashboard',
      label: 'Open Studio',
    });
  });
});
