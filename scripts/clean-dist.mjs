// Removes dist/ before every build (npm `prebuild`).
// Astro 7 empties outDir itself, but on Windows with OneDrive/antivirus holding handles it can
// silently leave old folders behind — and a deleted or draft page would then survive in dist/.
// Deleting the whole folder ourselves (with retries, and a loud error if it still fails) keeps
// "what is in src/content is what is in dist" true on every platform.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.resolve(projectRoot, process.env.DIST_DIR || 'dist');

function removeDir(dir) {
  let lastError;
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    try {
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 6, retryDelay: 150 });
      if (!fs.existsSync(dir)) return;
    } catch (error) {
      lastError = error;
      if (error.code === 'ENOENT') return;
    }
    // Brief synchronous pause between attempts (rarely needed; keeps the script dependency-free).
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 250 * attempt);
  }
  throw lastError ?? new Error(`directory still exists after removing: ${dir}`);
}

try {
  removeDir(distDir);
} catch (error) {
  console.error(`\n✖ clean-dist: could not remove ${distDir}`);
  console.error(`  ${error.message}`);
  console.error('  Close any program that has files in dist/ open (preview server, Explorer preview, sync tool) and build again.\n');
  process.exit(1);
}
