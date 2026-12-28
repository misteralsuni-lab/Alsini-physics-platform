import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  checkTrackedArtifactsAndSecrets,
  checkBackendSecurity,
  checkBackendImportBoundaries,
  checkFrontendModuleBoundaries,
  checkFileSizeRatchetAndShallowFiles,
  checkStandardsHygiene,
} from './guardrails.mjs';

function makeTempRepo(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'eduvle-guardrails-'));
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(dir, rel);
    fs.mkdirSync(path.dirname(full), { recursive: true });
    fs.writeFileSync(full, content, 'utf8');
  }
  return dir;
}

function validStandardsFiles() {
  return {
    'AGENTS.md': '# Agents\n',
    'docs/STANDARDS.md': '# Standards\n',
    'docs/adr/0005-strict-specification-boundary.md': '# ADR-0005\n',
    'docs/adr/0006-student-scannability-standard.md': '# ADR-0006\n',
  };
}

describe('scripts/guardrails.mjs', () => {
  it('checkTrackedArtifactsAndSecrets passes on clean repo and fails on secret leak, debug file, or insecure render.yaml', () => {
    const clean = makeTempRepo({
      'render.yaml': [
        '      - key: SUPABASE_URL',
        '        sync: false',
        '      - key: SUPABASE_SERVICE_ROLE_KEY',
        '        sync: false',
        '      - key: SUPABASE_ANON_KEY',
        '        sync: false',
        '      - key: NVIDIA_API_KEY',
        '        sync: false',
        '      - key: OPENCODE_ZEN_API_KEY',
        '        sync: false',
        '      - key: GEMINI_API_KEY',
        '        sync: false',
      ].join('\n'),
      '.env.example': 'SUPABASE_URL=\n',
    });
    assert.equal(checkTrackedArtifactsAndSecrets(clean).passed, true);

    const dirtySecret = makeTempRepo({
      'frontend/src/leak.js': 'export const k = "AIzaSyD123456789012345678901234567890123";\n',
      'frontend/dbglogin.mjs': 'console.log(1);\n',
      'render.yaml': '      - key: GEMINI_API_KEY\n        value: "oops"\n',
    });
    const res = checkTrackedArtifactsAndSecrets(dirtySecret);
    assert.equal(res.passed, false);
    assert.ok(res.failures.some((f) => f.includes('Google API key')));
    assert.ok(res.failures.some((f) => f.includes('dbglogin.mjs')));
    assert.ok(res.failures.some((f) => f.includes('GEMINI_API_KEY')));
  });

  it('checkBackendSecurity blocks user_metadata, wildcard CORS, and eval/shell=True', () => {
    const clean = makeTempRepo({
      'backend/main.py': 'safe_error_middleware\nHTTPBearer()\nif normalized == "*": continue\n',
    });
    assert.equal(checkBackendSecurity(clean).passed, true);

    const dirty = makeTempRepo({
      'backend/main.py': 'allow_origins=["*"]\nrole = user.get("user_metadata")\neval("1+1")\n',
    });
    const res = checkBackendSecurity(dirty);
    assert.equal(res.passed, false);
    assert.ok(res.failures.some((f) => f.includes('user_metadata')));
    assert.ok(res.failures.some((f) => f.includes('CORS')));
    assert.ok(res.failures.some((f) => f.includes('Dangerous')));
  });

  it('checkFileSizeRatchetAndShallowFiles enforces default caps, baseline ratchet, and shallow wrapper detection', () => {
    const baseline = JSON.stringify({
      defaults: { frontendSource: 5, frontendTest: 10, backendSource: 5, backendTest: 10, adrDoc: 5, agentsDoc: 5 },
      fileLineLimits: { 'frontend/src/OldBig.jsx': 6 },
    });

    const okDir = makeTempRepo({
      'scripts/guardrails-baseline.json': baseline,
      'frontend/src/OldBig.jsx': 'a\nb\nc\nd\ne\nf\n',
      'backend/mod.py': 'a = 1\nb = 2\nc = 3\nd = 4\ne = 5\n',
    });
    assert.equal(checkFileSizeRatchetAndShallowFiles(okDir).passed, true);

    const badDir = makeTempRepo({
      'scripts/guardrails-baseline.json': baseline,
      'frontend/src/OldBig.jsx': 'a\nb\nc\nd\ne\nf\ng\n',
      'frontend/src/NewBig.jsx': 'a\nb\nc\nd\ne\nf\n',
      'frontend/src/Wrapper.jsx': "export { default } from './Real.jsx';\n",
      'backend/stub.py': 'x = 1\n',
    });
    const res = checkFileSizeRatchetAndShallowFiles(badDir);
    assert.equal(res.passed, false);
    assert.ok(res.failures.some((f) => f.includes('OldBig.jsx')));
    assert.ok(res.failures.some((f) => f.includes('NewBig.jsx')));
    assert.ok(res.failures.some((f) => f.includes('Wrapper.jsx')));
    assert.ok(res.failures.some((f) => f.includes('stub.py')));
  });

  it('checkStandardsHygiene requires active standards and blocks unarchived handoffs', () => {
    const clean = makeTempRepo(validStandardsFiles());
    assert.equal(checkStandardsHygiene(clean).passed, true);

    const dirty = makeTempRepo({
      ...validStandardsFiles(),
      'HANDOFF_SESSION_4B_FINAL.md': 'stale\n',
      'docs/gemini.md': 'stale\n',
    });
    const res = checkStandardsHygiene(dirty);
    assert.equal(res.passed, false);
    assert.equal(res.failures.length, 2);
  });

  it('checkBackendImportBoundaries allows clean subsystem imports and ignores comments/strings', () => {
    const clean = makeTempRepo({
      'backend/main.py': [
        '# Never import backend.quiz_grader or backend.quiz_bank_ch1_a directly',
        'from backend.quiz_subsystem import grade_quiz_submission',
        'NOTE = "from backend.quiz_bank_ch1_b import CHAPTER1_QUIZ_BANK_BLOCKS_3_4"',
      ].join('\n'),
      'backend/pipeline/content_gate.py': [
        '# Must never import backend.main or from main import app',
        'from backend.chapter_context import ACTIVE_EMBEDDING_MODEL',
        'DOC = "import main"',
      ].join('\n'),
    });
    const res = checkBackendImportBoundaries(clean);
    assert.equal(res.passed, true);
    assert.deepEqual(res.failures, []);
  });

  it('checkBackendImportBoundaries blocks pipeline imports of main and main imports of private quiz internals', () => {
    const dirtyPipeline = makeTempRepo({
      'backend/pipeline/a.py': 'import backend.main\n',
      'backend/pipeline/b.py': 'from main import app\n',
      'backend/pipeline/c.py': 'from backend import main\n',
      'backend/pipeline/d.py': 'from .. import main\n',
    });
    const pRes = checkBackendImportBoundaries(dirtyPipeline);
    assert.equal(pRes.passed, false);
    assert.equal(pRes.failures.length, 4);
    assert.ok(pRes.failures.every((f) => f.includes('backend/pipeline/** must not import')));

    const dirtyMain = makeTempRepo({
      'backend/main.py': [
        'from backend.quiz_grader import _grade_mcq',
        'import quiz_bank_ch1_a',
        'from backend.quiz_bank_ch1_b import CHAPTER1_QUIZ_BANK_BLOCKS_3_4',
        'from backend import quiz_grader',
        'from . import quiz_bank_ch1_a',
      ].join('\n'),
    });
    const mRes = checkBackendImportBoundaries(dirtyMain);
    assert.equal(mRes.passed, false);
    assert.equal(mRes.failures.length, 5);
    assert.ok(mRes.failures.every((f) => f.includes('must not bypass backend.quiz_subsystem')));
  });

  it('checkFrontendModuleBoundaries passes on clean layers and blocks lib->UI, component->page, prod->dev, and cycles', () => {
    const configSource = fs.readFileSync(
      path.resolve('frontend/.dependency-cruiser.cjs'),
      'utf8'
    );

    const clean = makeTempRepo({
      'frontend/.dependency-cruiser.cjs': configSource,
      'frontend/src/lib/eduvleGraphMath.js': 'export const scale = 1;\n',
      'frontend/src/components/Graph.jsx': "import { scale } from '../lib/eduvleGraphMath.js';\nexport const Graph = () => scale;\n",
      'frontend/src/pages/Studio.jsx': "import { Graph } from '../components/Graph.jsx';\nexport const Studio = () => Graph();\n",
    });
    const cleanRes = checkFrontendModuleBoundaries(clean);
    assert.equal(cleanRes.passed, true, cleanRes.failures.join('\n'));

    const dirty = makeTempRepo({
      'frontend/.dependency-cruiser.cjs': configSource,
      'frontend/src/lib/eduvleGraphMath.js': "import { Graph } from '../components/Graph.jsx';\nexport const x = [Graph];\n",
      'frontend/src/components/Graph.jsx': "import { Studio } from '../pages/Studio.jsx';\nexport const Graph = () => Studio;\n",
      'frontend/src/pages/Studio.jsx': "import { DevDemo } from './dev/DevDemo.jsx';\nexport const Studio = () => DevDemo;\n",
      'frontend/src/pages/dev/DevDemo.jsx': 'export const DevDemo = 1;\n',
    });
    const dirtyRes = checkFrontendModuleBoundaries(dirty);
    assert.equal(dirtyRes.passed, false);
    assert.equal(dirtyRes.name, 'frontend-boundaries');
    const combined = dirtyRes.failures.join('\n');
    assert.ok(combined.includes('pure-lib-no-react-or-ui'), combined);
    assert.ok(combined.includes('components-no-pages-imports'), combined);
    assert.ok(combined.includes('no-dev-imports-in-prod'), combined);
  });
});
