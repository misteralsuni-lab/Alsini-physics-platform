import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const PLUGIN_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(PLUGIN_DIR, '../..');
const DEFAULT_BASELINE_PATH = path.join(REPO_ROOT, 'scripts', 'guardrails-baseline.json');

const ADR0005_PATTERNS = [
  { id: '50 Hz', re: /\b50\s*hz\b/i },
  { id: 'Hz', re: /(?<![A-Za-z])hz\b/i },
  { id: 'hertz', re: /\bhertz\b/i },
  { id: 'frequency', re: /\bfrequency\b/i },
  { id: 'ticker-timer', re: /\bticker[- ]?timer\b/i },
  { id: 'ticker tape', re: /\bticker\s+tape\b/i },
  { id: '10-space', re: /\b10-space\b/i },
  { id: 'dot-space', re: /\bdot[- ]?space\b/i },
  { id: 'overlapping start dots', re: /\boverlapping\s+start\s+dots\b/i },
  { id: 'tape-analysis', re: /\btape[- ]?analysis\b/i },
  { id: '0.02 s', re: /\b0\.02\s*s\b/i },
  { id: '0.20 s', re: /\b0\.20\s*s\b/i },
  { id: 'F = ma', re: /\bf\s*=\s*m\s*\*?\s*a\b/i },
  { id: 'resultant force', re: /\bresultant\s+force\b/i },
  { id: 'air resistance', re: /\bair\s+resistance\b/i },
  { id: 'terminal velocity', re: /\bterminal\s+velocity\b/i },
  { id: 'momentum', re: /\bmomentum\b/i },
  { id: 'kinetic energy', re: /\bkinetic\s+energy\b/i },
  { id: 'wavelength', re: /\bwavelength\b/i },
  { id: 'amplitude', re: /\bamplitude\b/i },
];

const SERVER_ONLY_ENV_NAMES = new Set([
  'SUPABASE_SERVICE_ROLE_KEY',
  'SUPABASE_SERVICE_KEY',
  'GEMINI_API_KEY',
  'NVIDIA_API_KEY',
  'OPENCODE_ZEN_API_KEY',
]);

const HARDCODED_SECRET_PATTERNS = [
  { id: 'Google API key', re: /\bAIza[0-9A-Za-z_-]{35,}\b/ },
  { id: 'OpenAI/generic sk- key', re: /\bsk-[A-Za-z0-9]{20,}\b/ },
  { id: 'NVIDIA nvapi- key', re: /\bnvapi-[A-Za-z0-9_-]{20,}\b/ },
  { id: 'GitHub PAT', re: /\bghp_[A-Za-z0-9]{20,}\b/ },
  { id: 'Supabase token', re: /\bsbp_[A-Za-z0-9]{20,}\b/ },
  { id: 'Private key block', re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
];

const BACKEND_LOCALHOST_RE = /https?:\/\/(?:localhost|127\.0\.0\.1):8000\b/i;

function normalizeSlashes(p) {
  return String(p || '').replace(/\\/g, '/');
}

function getRepoRelativePath(filename) {
  const norm = normalizeSlashes(filename);
  const normRoot = normalizeSlashes(REPO_ROOT).replace(/\/+$/, '') + '/';
  if (norm.toLowerCase().startsWith(normRoot.toLowerCase())) {
    return norm.slice(normRoot.length);
  }
  const idx = norm.lastIndexOf('/frontend/');
  if (idx !== -1) {
    return norm.slice(idx + 1);
  }
  return norm;
}

function countLines(text) {
  if (!text) return 0;
  const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const trimmed = normalized.endsWith('\n') ? normalized.slice(0, -1) : normalized;
  return trimmed ? trimmed.split('\n').length : 0;
}

function loadBaseline(customBaseline) {
  if (customBaseline && typeof customBaseline === 'object') {
    return customBaseline;
  }
  try {
    const raw = fs.readFileSync(DEFAULT_BASELINE_PATH, 'utf8');
    return JSON.parse(raw);
  } catch {
    return {
      defaults: { frontendSource: 500, frontendTest: 600 },
      fileLineLimits: {},
    };
  }
}

function getStaticText(node) {
  if (!node) return null;
  if (node.type === 'Literal' && typeof node.value === 'string') return node.value;
  if (node.type === 'TemplateElement') return node.value?.cooked ?? node.value?.raw ?? '';
  if (node.type === 'JSXText') return node.value;
  return null;
}

function isModuleSpecifierLiteral(node) {
  const p = node.parent;
  return (
    p &&
    (p.type === 'ImportDeclaration' ||
      p.type === 'ExportNamedDeclaration' ||
      p.type === 'ExportAllDeclaration') &&
    p.source === node
  );
}

const noAdr0005Leaks = {
  meta: {
    type: 'problem',
    docs: {
      description: 'Disallow Chapter 1 out-of-spec terms (ADR-0005) in student-facing frontend code.',
    },
    schema: [],
  },
  create(context) {
    function inspect(node) {
      if (isModuleSpecifierLiteral(node)) return;
      const text = getStaticText(node);
      if (!text) return;
      for (const { id, re } of ADR0005_PATTERNS) {
        if (re.test(text)) {
          context.report({
            node,
            message: `Out-of-spec ADR-0005 term ("${id}") found in frontend string/JSX. Keep future-unit terms out of student surfaces (see docs/adr/0005-strict-specification-boundary.md).`,
          });
          return;
        }
      }
    }
    return {
      Literal: inspect,
      TemplateElement: inspect,
      JSXText: inspect,
    };
  },
};

const noStudentEmDash = {
  meta: {
    type: 'problem',
    docs: {
      description: 'Disallow Unicode em dashes in frontend UI strings and JSX (ADR-0006).',
    },
    schema: [],
  },
  create(context) {
    function inspect(node) {
      if (isModuleSpecifierLiteral(node)) return;
      const text = getStaticText(node);
      if (text && text.includes('\u2014')) {
        context.report({
          node,
          message:
            'Unicode em dash ("—") is disallowed in student-facing UI copy (ADR-0006). Replace with a colon, comma, period, or bullet anchor.',
        });
      }
    }
    return {
      Literal: inspect,
      TemplateElement: inspect,
      JSXText: inspect,
    };
  },
};

const noUserMetadataAuthz = {
  meta: {
    type: 'problem',
    docs: {
      description: 'Disallow reading user_metadata for authorization; use app_metadata.role via authHelpers.',
    },
    schema: [],
  },
  create(context) {
    return {
      MemberExpression(node) {
        const propName =
          !node.computed && node.property?.type === 'Identifier'
            ? node.property.name
            : node.computed && node.property?.type === 'Literal'
              ? node.property.value
              : null;
        if (propName === 'user_metadata') {
          context.report({
            node,
            message:
              'Never read `user_metadata` in frontend code (students can mutate it via supabase.auth.updateUser). Use `app_metadata.role` via authHelpers.',
          });
        }
      },
      Property(node) {
        if (
          node.parent?.type === 'ObjectPattern' &&
          !node.computed &&
          node.key?.type === 'Identifier' &&
          node.key.name === 'user_metadata'
        ) {
          context.report({
            node,
            message:
              'Never destructure `user_metadata` in frontend code. Use `app_metadata.role` via authHelpers.',
          });
        }
      },
    };
  },
};

const noUnsafeDomSink = {
  meta: {
    type: 'problem',
    docs: {
      description: 'Disallow XSS-prone DOM sinks (dangerouslySetInnerHTML, innerHTML, document.write, javascript: URLs).',
    },
    schema: [],
  },
  create(context) {
    function checkJavascriptUri(node) {
      const text = getStaticText(node);
      if (text && /^\s*javascript:/i.test(text)) {
        context.report({
          node,
          message: 'Disallowed `javascript:` URI in frontend code.',
        });
      }
    }
    return {
      JSXAttribute(node) {
        if (node.name?.name === 'dangerouslySetInnerHTML') {
          context.report({
            node,
            message: 'Disallowed `dangerouslySetInnerHTML` sink; render safely via ScannableMarkdown or React JSX.',
          });
        }
      },
      AssignmentExpression(node) {
        if (
          node.left?.type === 'MemberExpression' &&
          !node.left.computed &&
          node.left.property?.type === 'Identifier' &&
          (node.left.property.name === 'innerHTML' || node.left.property.name === 'outerHTML')
        ) {
          context.report({
            node,
            message: `Disallowed \`${node.left.property.name}\` DOM sink; use React state/JSX instead.`,
          });
        }
      },
      CallExpression(node) {
        const callee = node.callee;
        if (callee?.type !== 'MemberExpression' || callee.computed) return;
        const prop = callee.property?.name;
        if (
          callee.object?.type === 'Identifier' &&
          callee.object.name === 'document' &&
          (prop === 'write' || prop === 'writeln')
        ) {
          context.report({
            node,
            message: `Disallowed \`document.${prop}()\` sink.`,
          });
        } else if (prop === 'insertAdjacentHTML') {
          context.report({
            node,
            message: 'Disallowed `insertAdjacentHTML()` sink.',
          });
        }
      },
      Literal: checkJavascriptUri,
      TemplateElement: checkJavascriptUri,
    };
  },
};

const noClientSecrets = {
  meta: {
    type: 'problem',
    docs: {
      description: 'Prevent server-only env keys or hardcoded API secrets from entering frontend bundles.',
    },
    schema: [],
  },
  create(context) {
    function checkEnvName(node, name) {
      if (typeof name !== 'string') return;
      if (SERVER_ONLY_ENV_NAMES.has(name)) {
        context.report({
          node,
          message: `Server-only credential \`${name}\` must never be referenced in frontend code.`,
        });
        return;
      }
      if (/^VITE_.*(?:SERVICE_ROLE|SECRET|PRIVATE_KEY)/i.test(name)) {
        context.report({
          node,
          message: `Privileged Vite env var \`${name}\` would be exposed in the public browser bundle.`,
        });
      }
    }
    function checkLiteralSecret(node) {
      const text = getStaticText(node);
      if (!text) return;
      for (const { id, re } of HARDCODED_SECRET_PATTERNS) {
        if (re.test(text)) {
          context.report({
            node,
            message: `Potential hardcoded ${id} detected in frontend code.`,
          });
          return;
        }
      }
    }
    return {
      MemberExpression(node) {
        if (node.computed && node.property?.type === 'Literal') {
          checkEnvName(node, node.property.value);
        }
      },
      Identifier(node) {
        checkEnvName(node, node.name);
      },
      Literal: checkLiteralSecret,
      TemplateElement: checkLiteralSecret,
    };
  },
};

const noHardcodedBackendUrl = {
  meta: {
    type: 'problem',
    docs: {
      description: 'Disallow hardcoded localhost:8000 backend URLs outside src/lib/apiClient.js.',
    },
    schema: [],
  },
  create(context) {
    function inspect(node) {
      const text = getStaticText(node);
      if (text && BACKEND_LOCALHOST_RE.test(text)) {
        context.report({
          node,
          message: 'Use `API_BASE` from `src/lib/apiClient.js` instead of hardcoding localhost:8000.',
        });
      }
    }
    return {
      Literal: inspect,
      TemplateElement: inspect,
    };
  },
};

const noBloatedOrShallowFile = {
  meta: {
    type: 'problem',
    docs: {
      description: 'Enforce file-size ratchet ceiling and disallow shallow single-export pass-through files.',
    },
    schema: [
      {
        type: 'object',
        properties: {
          baseline: { type: 'object' },
          maxLines: { type: 'integer', minimum: 1 },
        },
        additionalProperties: false,
      },
    ],
  },
  create(context) {
    return {
      Program(node) {
        const option = context.options?.[0] || {};
        const filename = context.filename || context.getFilename?.() || '';
        const relPath = getRepoRelativePath(filename);
        const baseline = loadBaseline(option.baseline);
        const isTest = /\.test\.[jt]sx?$/i.test(relPath);
        const defaultCap =
          option.maxLines ||
          (isTest
            ? baseline?.defaults?.frontendTest || 600
            : baseline?.defaults?.frontendSource || 500);
        const ceiling = baseline?.fileLineLimits?.[relPath] ?? defaultCap;

        const sourceCode = context.sourceCode || context.getSourceCode?.();
        const lineCount = countLines(sourceCode?.text || '');
        if (lineCount > ceiling) {
          context.report({
            node,
            message: `File "${relPath}" is ${lineCount} lines, exceeding ceiling ${ceiling}. Split into focused modules instead of growing oversized files.`,
          });
        }

        const isSrcFile = /(?:^|\/)src\//.test(relPath) && !isTest && !/(?:^|\/)src\/main\.jsx$/.test(relPath);
        if (isSrcFile && node.body.length === 1) {
          const stmt = node.body[0];
          const isSinglePassThrough =
            stmt.type === 'ExportAllDeclaration' ||
            (stmt.type === 'ExportNamedDeclaration' && stmt.source !== null && !stmt.declaration);
          if (isSinglePassThrough) {
            context.report({
              node: stmt,
              message: `Shallow pass-through wrapper "${relPath}" only re-exports a single module. Import directly from the target module instead.`,
            });
          }
        }
      },
    };
  },
};

export const eduvlePlugin = {
  meta: {
    name: 'eduvle-guardrails',
    version: '1.0.0',
  },
  rules: {
    'no-adr0005-leaks': noAdr0005Leaks,
    'no-student-em-dash': noStudentEmDash,
    'no-user-metadata-authz': noUserMetadataAuthz,
    'no-unsafe-dom-sink': noUnsafeDomSink,
    'no-client-secrets': noClientSecrets,
    'no-hardcoded-backend-url': noHardcodedBackendUrl,
    'no-bloated-or-shallow-file': noBloatedOrShallowFile,
  },
};

export default eduvlePlugin;
