import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { Linter } from 'eslint';
import { eduvlePlugin } from './eduvle-guardrails-plugin.js';

function lintSnippet(code, ruleName, { filename = 'frontend/src/components/Sample.jsx', options = [] } = {}) {
  const linter = new Linter({ configType: 'flat' });
  const ruleConfig = options.length > 0 ? ['error', ...options] : 'error';
  return linter.verify(
    code,
    [
      {
        files: ['**/*.{js,jsx}'],
        plugins: { eduvle: eduvlePlugin },
        languageOptions: {
          ecmaVersion: 'latest',
          sourceType: 'module',
          parserOptions: { ecmaFeatures: { jsx: true } },
        },
        rules: {
          [`eduvle/${ruleName}`]: ruleConfig,
        },
      },
    ],
    filename
  );
}

describe('eduvle-guardrails ESLint plugin', () => {
  it('eduvle/no-adr0005-leaks flags 50 Hz, frequency, ticker-timer, F = ma, and allows clean Spec 1.5 copy', () => {
    const bad1 = lintSnippet('export const msg = "Connect the 50 Hz ticker-timer";', 'no-adr0005-leaks');
    assert.equal(bad1.length, 1);
    const bad2 = lintSnippet('export const El = () => <p>Account for air resistance</p>;', 'no-adr0005-leaks');
    assert.equal(bad2.length, 1);
    const ok = lintSnippet('export const El = () => <p>Time the front of the toy car with light gates.</p>;', 'no-adr0005-leaks');
    assert.equal(ok.length, 0);
  });

  it('eduvle/no-student-em-dash rejects em dashes in literals, templates, and JSXText', () => {
    assert.equal(lintSnippet('const a = "Speed \u2014 steady";', 'no-student-em-dash').length, 1);
    assert.equal(lintSnippet('const a = `Speed \u2014 ${1}`;', 'no-student-em-dash').length, 1);
    assert.equal(lintSnippet('const El = () => <span>Done \u2014 saved</span>;', 'no-student-em-dash').length, 1);
    assert.equal(lintSnippet('const a = "Speed: steady";', 'no-student-em-dash').length, 0);
  });

  it('eduvle/no-user-metadata-authz blocks user_metadata reads and destructuring while allowing app_metadata', () => {
    assert.equal(lintSnippet('const r = user.user_metadata.role;', 'no-user-metadata-authz').length, 1);
    assert.equal(lintSnippet('const { user_metadata } = user;', 'no-user-metadata-authz').length, 1);
    assert.equal(lintSnippet('const r = user?.app_metadata?.role;', 'no-user-metadata-authz').length, 0);
  });

  it('eduvle/no-unsafe-dom-sink blocks dangerouslySetInnerHTML, innerHTML, document.write, and javascript: URIs', () => {
    assert.equal(lintSnippet('const El = () => <div dangerouslySetInnerHTML={{ __html: x }} />;', 'no-unsafe-dom-sink').length, 1);
    assert.equal(lintSnippet('el.innerHTML = raw;', 'no-unsafe-dom-sink').length, 1);
    assert.equal(lintSnippet('document.write(raw);', 'no-unsafe-dom-sink').length, 1);
    assert.equal(lintSnippet('const href = "javascript:alert(1)";', 'no-unsafe-dom-sink').length, 1);
    assert.equal(lintSnippet('const El = () => <div>{safeText}</div>;', 'no-unsafe-dom-sink').length, 0);
  });

  it('eduvle/no-client-secrets blocks server-only keys and hardcoded tokens', () => {
    assert.equal(lintSnippet('const k = import.meta.env.VITE_SUPABASE_SERVICE_ROLE_KEY;', 'no-client-secrets').length, 1);
    assert.equal(lintSnippet('const k = SUPABASE_SERVICE_ROLE_KEY;', 'no-client-secrets').length, 1);
    assert.equal(lintSnippet('const g = "AIzaSyD123456789012345678901234567890123";', 'no-client-secrets').length, 1);
    assert.equal(lintSnippet('const url = import.meta.env.VITE_SUPABASE_URL;', 'no-client-secrets').length, 0);
  });

  it('eduvle/no-hardcoded-backend-url blocks localhost:8000 in components', () => {
    assert.equal(lintSnippet('fetch("http://localhost:8000/api/tutor");', 'no-hardcoded-backend-url').length, 1);
    assert.equal(lintSnippet('fetch(`${API_BASE}/api/tutor`);', 'no-hardcoded-backend-url').length, 0);
  });

  it('eduvle/no-bloated-or-shallow-file blocks bloated files, grandfathered growth, and shallow 1-export wrappers', () => {
    const baseline = { defaults: { frontendSource: 5, frontendTest: 10 }, fileLineLimits: { 'frontend/src/OldBig.jsx': 6 } };
    const tooBig = lintSnippet('const a=1;\nconst b=2;\nconst c=3;\nconst d=4;\nconst e=5;\nconst f=6;\n', 'no-bloated-or-shallow-file', {
      filename: 'frontend/src/NewFile.jsx',
      options: [{ baseline }],
    });
    assert.equal(tooBig.length, 1);

    const grandfatheredOk = lintSnippet('const a=1;\nconst b=2;\nconst c=3;\nconst d=4;\nconst e=5;\nconst f=6;\n', 'no-bloated-or-shallow-file', {
      filename: 'frontend/src/OldBig.jsx',
      options: [{ baseline }],
    });
    assert.equal(grandfatheredOk.length, 0);

    const shallowWrapper = lintSnippet("export { default } from './RealComponent.jsx';\n", 'no-bloated-or-shallow-file', {
      filename: 'frontend/src/Wrapper.jsx',
      options: [{ baseline }],
    });
    assert.equal(shallowWrapper.length, 1);

    const multiBarrel = lintSnippet("export { A } from './A.js';\nexport { B } from './B.js';\n", 'no-bloated-or-shallow-file', {
      filename: 'frontend/src/studio/index.js',
      options: [{ baseline }],
    });
    assert.equal(multiBarrel.length, 0);
  });
});
