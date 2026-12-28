import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
export const DEFAULT_REPO_ROOT = path.resolve(SCRIPT_DIR, '..');

const SECRET_PATTERNS = [
  { id: 'Google API key', re: /\bAIza[0-9A-Za-z_-]{35,}\b/ },
  { id: 'OpenAI/sk- secret', re: /\bsk-[A-Za-z0-9]{20,}\b/ },
  { id: 'NVIDIA nvapi- key', re: /\bnvapi-[A-Za-z0-9_-]{20,}\b/ },
  { id: 'GitHub PAT', re: /\bghp_[A-Za-z0-9]{20,}\b/ },
  { id: 'Supabase access token', re: /\bsbp_[A-Za-z0-9]{20,}\b/ },
  { id: 'Private key block', re: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { id: 'Raw JWT secret', re: /\beyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9\.[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\b/ },
];

const RENDER_SECRET_KEYS = [
  'SUPABASE_URL',
  'SUPABASE_SERVICE_ROLE_KEY',
  'SUPABASE_ANON_KEY',
  'NVIDIA_API_KEY',
  'OPENCODE_ZEN_API_KEY',
  'GEMINI_API_KEY',
];

const BINARY_EXTS = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.ico', '.pdf', '.glb', '.gltf', '.mp4', '.zip', '.woff', '.woff2', '.pyc',
]);

export function countLines(text) {
  if (!text) return 0;
  const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const trimmed = normalized.endsWith('\n') ? normalized.slice(0, -1) : normalized;
  return trimmed ? trimmed.split('\n').length : 0;
}

function listRepoFiles(repoRoot) {
  if (fs.existsSync(path.join(repoRoot, '.git'))) {
    const raw = execFileSync('git', ['-C', repoRoot, 'ls-files'], { encoding: 'utf8' });
    return raw.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  }
  const results = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name === '.venv' || entry.name === '__pycache__' || entry.name === '.git') {
        continue;
      }
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else results.push(path.relative(repoRoot, full).replace(/\\/g, '/'));
    }
  }
  walk(repoRoot);
  return results;
}

function readTextSafe(filePath) {
  try {
    return fs.readFileSync(filePath, 'utf8');
  } catch {
    return null;
  }
}

export function checkTrackedArtifactsAndSecrets(repoRoot = DEFAULT_REPO_ROOT) {
  const failures = [];
  const files = listRepoFiles(repoRoot);

  for (const rel of files) {
    if (/(?:^|\/)\.vercel\//.test(rel)) failures.push(`Tracked .vercel artifact: ${rel}`);
    if (/^\.env(?:\..+)?$/i.test(path.basename(rel)) && path.basename(rel) !== '.env.example') {
      failures.push(`Tracked environment file: ${rel}`);
    }
    if (/^inputs\/edexcel\//i.test(rel)) failures.push(`Tracked raw Edexcel input: ${rel}`);
    if (/\.zip$/i.test(rel)) failures.push(`Tracked zip archive: ${rel}`);
    if (/^frontend\/dbg[^/]*\.mjs$/i.test(rel) || rel === 'frontend/build-log.txt') {
      failures.push(`Tracked debug/build artifact: ${rel}`);
    }

    const ext = path.extname(rel).toLowerCase();
    if (
      BINARY_EXTS.has(ext) ||
      rel.endsWith('package-lock.json') ||
      /\.test\.[mc]?[jt]sx?$/i.test(rel) ||
      /^backend\/tests\//.test(rel)
    ) {
      continue;
    }
    const text = readTextSafe(path.join(repoRoot, rel));
    if (!text) continue;
    for (const { id, re } of SECRET_PATTERNS) {
      if (re.test(text)) {
        failures.push(`Potential ${id} found in tracked file: ${rel}`);
        break;
      }
    }
  }

  const renderPath = path.join(repoRoot, 'render.yaml');
  if (fs.existsSync(renderPath)) {
    const renderText = fs.readFileSync(renderPath, 'utf8');
    for (const key of RENDER_SECRET_KEYS) {
      const blockMatch = renderText.match(new RegExp(`key:\\s*${key}\\b([\\s\\S]{0,160}?)(?:-\\s+key:|$)`));
      if (!blockMatch) {
        failures.push(`render.yaml missing secret key declaration: ${key}`);
        continue;
      }
      const block = blockMatch[1];
      if (!/sync:\s*false\b/.test(block) || /^\s*value:/m.test(block)) {
        failures.push(`render.yaml secret ${key} must set sync: false without a hardcoded value.`);
      }
    }
  }

  return { name: 'tracked-artifacts-and-secrets', passed: failures.length === 0, failures, tips: [] };
}

export function checkBackendSecurity(repoRoot = DEFAULT_REPO_ROOT) {
  const failures = [];
  const files = listRepoFiles(repoRoot).filter(
    (f) => /^backend\/.+\.py$/i.test(f) && !/^backend\/tests\//.test(f)
  );

  for (const rel of files) {
    const text = readTextSafe(path.join(repoRoot, rel));
    if (!text) continue;
    if (/\buser_metadata\b/.test(text)) {
      failures.push(`Insecure user_metadata reference in ${rel}; use app_metadata.`);
    }
    if (/allow_origins\s*=\s*\[\s*["']\*["']\s*\]/.test(text)) {
      failures.push(`Wildcard CORS allow_origins=["*"] disallowed in ${rel}.`);
    }
    if (/\b(?:eval|exec)\s*\(|pickle\.loads\s*\(|shell\s*=\s*True/.test(text)) {
      failures.push(`Dangerous dynamic execution/shell primitive in ${rel}.`);
    }
  }

  const mainPath = path.join(repoRoot, 'backend', 'main.py');
  if (fs.existsSync(mainPath)) {
    const mainText = fs.readFileSync(mainPath, 'utf8');
    if (!mainText.includes('safe_error_middleware')) {
      failures.push('backend/main.py must define safe_error_middleware.');
    }
    if (!mainText.includes('HTTPBearer')) {
      failures.push('backend/main.py must require HTTPBearer auth.');
    }
    if (!/normalized\s*==\s*["']\*["']/.test(mainText)) {
      failures.push('backend/main.py must strip wildcard "*" CORS origins.');
    }
  }

  return { name: 'backend-security', passed: failures.length === 0, failures, tips: [] };
}

const PYTHON_IMPORT_BOUNDARY_AST_SCRIPT = `
import ast, json, pathlib, re, sys

root = pathlib.Path(sys.argv[1])
files = sys.argv[2:]
violations = []
QUIZ_PRIVATE_RE = re.compile(r"^(?:backend\\.)?(?:quiz_bank_ch1_[^.]*|quiz_grader)(?:\\.|$)")

def _targets(node):
    if isinstance(node, ast.Import):
        return [alias.name for alias in node.names]
    if isinstance(node, ast.ImportFrom):
        mod = node.module or ""
        out = [mod] if mod else []
        for alias in node.names:
            out.append(f"{mod}.{alias.name}" if mod else alias.name)
        return out
    return []

for rel in files:
    p = root / rel
    try:
        tree = ast.parse(p.read_text(encoding="utf-8"), filename=rel)
    except SyntaxError as exc:
        violations.append(f"{rel}: Python AST syntax error on line {exc.lineno}: {exc.msg}")
        continue
    is_pipeline = rel.startswith("backend/pipeline/")
    is_main = rel == "backend/main.py"
    for node in ast.walk(tree):
        if not isinstance(node, (ast.Import, ast.ImportFrom)):
            continue
        for target in _targets(node):
            if is_pipeline and (
                target == "main"
                or target == "backend.main"
                or target.startswith("main.")
                or target.startswith("backend.main.")
            ):
                violations.append(f"{rel}:{node.lineno}: backend/pipeline/** must not import {target}.")
                break
            if is_main and QUIZ_PRIVATE_RE.match(target):
                violations.append(f"{rel}:{node.lineno}: backend/main.py must not bypass backend.quiz_subsystem by importing {target}.")
                break

print(json.dumps(violations))
`;

export function checkBackendImportBoundaries(repoRoot = DEFAULT_REPO_ROOT) {
  const files = listRepoFiles(repoRoot).filter(
    (f) => f === 'backend/main.py' || /^backend\/pipeline\/.+\.py$/i.test(f)
  );
  if (files.length === 0) {
    return { name: 'backend-import-boundaries', passed: true, failures: [], tips: [] };
  }

  const pyCmd = resolvePython(repoRoot);
  if (!pyCmd) {
    return {
      name: 'backend-import-boundaries',
      passed: false,
      failures: ['No Python interpreter found (py/python3/python) for AST import-boundary check.'],
      tips: [],
    };
  }

  const res = spawnSync(pyCmd, ['-c', PYTHON_IMPORT_BOUNDARY_AST_SCRIPT, repoRoot, ...files], {
    cwd: repoRoot,
    encoding: 'utf8',
    stdio: 'pipe',
  });
  if (res.status !== 0) {
    const output = `${res.stdout || ''}\n${res.stderr || ''}`.trim();
    return {
      name: 'backend-import-boundaries',
      passed: false,
      failures: [output || `Python AST import-boundary check exited ${res.status}`],
      tips: [],
    };
  }

  let violations = [];
  try {
    const parsed = JSON.parse((res.stdout || '').trim() || '[]');
    violations = Array.isArray(parsed) ? parsed : [`Unexpected AST check output: ${res.stdout}`];
  } catch {
    violations = [`Failed to parse AST check output: ${(res.stdout || '').trim()}`];
  }

  return { name: 'backend-import-boundaries', passed: violations.length === 0, failures: violations, tips: [] };
}

export function checkFrontendModuleBoundaries(repoRoot = DEFAULT_REPO_ROOT) {
  const frontendDir = path.join(repoRoot, 'frontend');
  const configPath = path.join(frontendDir, '.dependency-cruiser.cjs');
  const srcDir = path.join(frontendDir, 'src');

  if (!fs.existsSync(configPath) || !fs.existsSync(srcDir)) {
    return {
      name: 'frontend-boundaries',
      passed: false,
      failures: ['Missing frontend/.dependency-cruiser.cjs or frontend/src directory.'],
      tips: [],
    };
  }

  const candidateBins = [
    path.join(frontendDir, 'node_modules', 'dependency-cruiser', 'bin', 'dependency-cruiser.mjs'),
    path.join(DEFAULT_REPO_ROOT, 'frontend', 'node_modules', 'dependency-cruiser', 'bin', 'dependency-cruiser.mjs'),
  ];
  const depcruiseBin = candidateBins.find((p) => fs.existsSync(p));
  if (!depcruiseBin) {
    return {
      name: 'frontend-boundaries',
      passed: false,
      failures: ['dependency-cruiser is not installed in frontend/node_modules (run npm --prefix frontend ci).'],
      tips: [],
    };
  }

  const res = spawnSync(
    process.execPath,
    [depcruiseBin, 'src', '--config', '.dependency-cruiser.cjs', '--output-type', 'err'],
    {
      cwd: frontendDir,
      encoding: 'utf8',
      stdio: 'pipe',
    }
  );
  const ok = res.status === 0;
  const output = `${res.stdout || ''}\n${res.stderr || ''}`.trim();
  return {
    name: 'frontend-boundaries',
    passed: ok,
    failures: ok ? [] : [output || `dependency-cruiser exited ${res.status}`],
    tips: [],
  };
}

export function checkFileSizeRatchetAndShallowFiles(repoRoot = DEFAULT_REPO_ROOT) {
  const failures = [];
  const tips = [];
  const baselinePath = path.join(repoRoot, 'scripts', 'guardrails-baseline.json');
  const baseline = fs.existsSync(baselinePath)
    ? JSON.parse(fs.readFileSync(baselinePath, 'utf8'))
    : { defaults: { frontendSource: 500, frontendTest: 600, backendSource: 600, backendTest: 800, adrDoc: 60, agentsDoc: 150 }, fileLineLimits: {} };

  const defaults = baseline.defaults || {};
  const limits = baseline.fileLineLimits || {};
  const files = listRepoFiles(repoRoot);

  for (const rel of files) {
    const full = path.join(repoRoot, rel);
    const text = readTextSafe(full);
    if (text === null) continue;
    const lines = countLines(text);

    if (/^frontend\/src\/.+\.(js|jsx)$/i.test(rel)) {
      const isTest = /\.test\.[jt]sx?$/i.test(rel);
      const defaultCap = isTest ? (defaults.frontendTest || 600) : (defaults.frontendSource || 500);
      const cap = limits[rel] ?? defaultCap;
      if (lines > cap) {
        failures.push(`${rel}: ${lines} lines exceeds ratchet ceiling ${cap}.`);
      } else if (limits[rel] && limits[rel] - lines >= 20) {
        tips.push(`${rel} shrank to ${lines} lines (ceiling ${limits[rel]}); tighten guardrails-baseline.json.`);
      }

      if (!isTest && rel !== 'frontend/src/main.jsx') {
        const nonEmpty = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('//'));
        if (nonEmpty.length === 1 && /^export\s+(?:\*|\{[^}]+\})\s+from\s+['"][^'"]+['"];?$/.test(nonEmpty[0])) {
          failures.push(`Shallow single-export pass-through wrapper detected: ${rel}`);
        }
      }
    } else if (/^backend\/.+\.py$/i.test(rel)) {
      const isTest = /^backend\/tests\//.test(rel);
      const defaultCap = isTest ? (defaults.backendTest || 800) : (defaults.backendSource || 600);
      const cap = limits[rel] ?? defaultCap;
      if (lines > cap) {
        failures.push(`${rel}: ${lines} lines exceeds ratchet ceiling ${cap}.`);
      } else if (limits[rel] && limits[rel] - lines >= 20) {
        tips.push(`${rel} shrank to ${lines} lines (ceiling ${limits[rel]}); tighten guardrails-baseline.json.`);
      }

      if (!isTest && path.basename(rel) !== '__init__.py') {
        const codeLines = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#'));
        if (codeLines.length < 5) {
          failures.push(`Shallow stub Python file (<5 code lines): ${rel}`);
        }
      }
    } else if (/^docs\/adr\/[^/]+\.md$/i.test(rel)) {
      const adrCap = defaults.adrDoc || 60;
      if (lines > adrCap) failures.push(`${rel}: ${lines} lines exceeds ADR cap ${adrCap}.`);
    } else if (rel === 'AGENTS.md') {
      const agentsCap = defaults.agentsDoc || 150;
      if (lines > agentsCap) failures.push(`AGENTS.md: ${lines} lines exceeds cap ${agentsCap}.`);
    }
  }

  return { name: 'file-size-ratchet-and-shallow-files', passed: failures.length === 0, failures, tips };
}

export function checkStandardsHygiene(repoRoot = DEFAULT_REPO_ROOT) {
  const failures = [];
  const required = [
    'AGENTS.md',
    'docs/STANDARDS.md',
    'docs/adr/0005-strict-specification-boundary.md',
    'docs/adr/0006-student-scannability-standard.md',
  ];
  for (const rel of required) {
    if (!fs.existsSync(path.join(repoRoot, rel))) {
      failures.push(`Missing required standards doc: ${rel}`);
    }
  }

  const files = listRepoFiles(repoRoot);
  for (const rel of files) {
    if (/^HANDOFF_SESSION_.*\.md$/i.test(rel) || /^docs\/HANDOFF_SESSION_.*\.md$/i.test(rel) || rel === 'docs/gemini.md') {
      failures.push(`Unarchived historical doc must live under docs/archive/: ${rel}`);
    }
  }

  return { name: 'standards-hygiene', passed: failures.length === 0, failures, tips: [] };
}

function runCommand(label, cmd, args, cwd) {
  const useShell = process.platform === 'win32' && (cmd === 'npm' || cmd === 'npx');
  const res = spawnSync(cmd, args, {
    cwd,
    encoding: 'utf8',
    shell: useShell,
    stdio: 'pipe',
  });
  const ok = res.status === 0;
  const output = `${res.stdout || ''}\n${res.stderr || ''}`.trim();
  return { name: label, passed: ok, failures: ok ? [] : [output || `${cmd} ${args.join(' ')} exited ${res.status}`], tips: [] };
}

function resolvePython(repoRoot) {
  for (const candidate of process.platform === 'win32' ? ['py', 'python', 'python3'] : ['python3', 'python']) {
    const check = spawnSync(candidate, ['--version'], { cwd: repoRoot, encoding: 'utf8' });
    if (check.status === 0) return candidate;
  }
  return null;
}

function runBackendPytest(repoRoot) {
  const uvCheck = spawnSync('uv', ['--version'], { cwd: repoRoot, encoding: 'utf8' });
  if (uvCheck.status === 0) {
    return runCommand(
      'backend-pytest',
      'uv',
      ['run', '--python', '3.11', '--with', 'pytest', '--with', 'fastapi', '--with', 'pydantic', '--with', 'requests', '--with', 'python-dotenv', '--with', 'openai', '--with', 'google-genai', 'pytest', 'backend/tests', '-q'],
      repoRoot
    );
  }
  return runCommand('backend-pytest', 'pytest', ['backend/tests', '-q'], repoRoot);
}

export function runGuardrails({ mode = 'full', jsonOutput = false, repoRoot = DEFAULT_REPO_ROOT } = {}) {
  const results = [
    checkTrackedArtifactsAndSecrets(repoRoot),
    checkBackendSecurity(repoRoot),
    checkBackendImportBoundaries(repoRoot),
    checkFileSizeRatchetAndShallowFiles(repoRoot),
    checkStandardsHygiene(repoRoot),
    runCommand('guardrails-unit-tests', 'node', ['--test', 'scripts/guardrails.test.mjs'], repoRoot),
  ];

  if (mode !== 'backend') {
    results.push(
      checkFrontendModuleBoundaries(repoRoot),
      runCommand('frontend-eslint', 'npm', ['--prefix', 'frontend', 'run', 'lint'], repoRoot),
      runCommand('frontend-unit-tests', 'npm', ['--prefix', 'frontend', 'run', 'test:unit'], repoRoot)
    );
  }

  if (mode === 'ci-frontend') {
    results.push(runCommand('frontend-build', 'npm', ['--prefix', 'frontend', 'run', 'build'], repoRoot));
  } else {
    const pyCmd = resolvePython(repoRoot);
    if (!pyCmd) {
      results.push({ name: 'content-gate-ch1', passed: false, failures: ['No Python interpreter found (py/python3/python).'], tips: [] });
    } else {
      results.push(
        runCommand(
          'content-gate-ch1',
          pyCmd,
          ['backend/pipeline/content_gate.py', '--source', 'content/lessons/G9-T1-W1-movement-and-position-slides.md'],
          repoRoot
        )
      );
    }
    if (mode === 'full') {
      results.push(runBackendPytest(repoRoot));
    }
  }

  const passed = results.every((r) => r.passed);
  if (jsonOutput) {
    console.log(JSON.stringify({ mode, passed, results }, null, 2));
  } else {
    for (const r of results) {
      console.log(`[${r.passed ? 'PASS' : 'FAIL'}] ${r.name}`);
      for (const tip of r.tips) console.log(`  [TIP] ${tip}`);
      for (const fail of r.failures) console.error(`  ${fail}`);
    }
  }
  return { passed, results };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const args = new Set(process.argv.slice(2));
  const mode = args.has('--fast')
    ? 'fast'
    : args.has('--backend')
      ? 'backend'
      : args.has('--ci-frontend')
        ? 'ci-frontend'
        : 'full';
  const jsonOutput = args.has('--json');
  const { passed } = runGuardrails({ mode, jsonOutput });
  process.exit(passed ? 0 : 1);
}
