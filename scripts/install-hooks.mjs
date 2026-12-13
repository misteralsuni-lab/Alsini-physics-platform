import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_DIR, '..');
const HOOK_PATH = path.join(REPO_ROOT, '.githooks', 'pre-commit');

execFileSync('git', ['-C', REPO_ROOT, 'config', 'core.hooksPath', '.githooks'], {
  stdio: 'inherit',
});

try {
  fs.chmodSync(HOOK_PATH, 0o755);
} catch {
  // Ignore on Windows filesystems without POSIX mode bits.
}

console.log('[EDUVLE Guardrails] Installed Git core.hooksPath -> .githooks');
