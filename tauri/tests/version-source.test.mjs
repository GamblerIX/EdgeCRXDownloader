import { execFileSync } from 'node:child_process';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const tauriDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const repoDir = path.resolve(tauriDir, '..');
const packageJson = JSON.parse(fs.readFileSync(path.join(tauriDir, 'package.json'), 'utf8'));
const tauriConfig = JSON.parse(
  fs.readFileSync(path.join(tauriDir, 'src-tauri', 'tauri.conf.json'), 'utf8'),
);
const cargoToml = fs.readFileSync(path.join(tauriDir, 'src-tauri', 'Cargo.toml'), 'utf8');
const ciWorkflow = fs.readFileSync(
  path.join(repoDir, '.github', 'workflows', 'CI.yml'),
  'utf8',
);
const cdWorkflow = fs.readFileSync(
  path.join(repoDir, '.github', 'workflows', 'CD.yml'),
  'utf8',
);
const versionToolsPath = path.join(tauriDir, 'scripts', 'version-tools.mjs');

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

test('tauri config reads app version from package.json', () => {
  assert.equal(tauriConfig.version, '../package.json');
});

test('cargo package version stays aligned with package.json', () => {
  assert.match(
    cargoToml,
    new RegExp(`^version = "${escapeRegExp(packageJson.version)}"$`, 'm'),
  );
});

test('CI and CD workflows reuse the shared setup action', () => {
  assert.match(ciWorkflow, /uses: \.\/\.github\/actions\/setup-project/);
  assert.match(cdWorkflow, /uses: \.\/\.github\/actions\/setup-project/);
});

test('CD workflow reads the release version from package.json instead of a placeholder', () => {
  assert.match(cdWorkflow, /id: package_version/);
  assert.match(cdWorkflow, /node scripts\/version-tools\.mjs print/);
  assert.match(cdWorkflow, /tagName: v\$\{\{ steps\.package_version\.outputs\.value \}\}/);
  assert.doesNotMatch(cdWorkflow, /__VERSION__/);
});

test('version sync is idempotent and keeps one trailing newline', () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'edge-crx-version-'));
  const tempScriptPath = path.join(tempDir, 'scripts', 'version-tools.mjs');
  const tempCargoPath = path.join(tempDir, 'src-tauri', 'Cargo.toml');

  try {
    fs.mkdirSync(path.dirname(tempScriptPath), { recursive: true });
    fs.mkdirSync(path.dirname(tempCargoPath), { recursive: true });
    fs.copyFileSync(versionToolsPath, tempScriptPath);
    fs.writeFileSync(
      path.join(tempDir, 'package.json'),
      `${JSON.stringify({ version: packageJson.version })}\n`,
    );
    fs.writeFileSync(tempCargoPath, `${cargoToml.trimEnd()}\n\n\n`);

    const runSync = () =>
      execFileSync(process.execPath, [tempScriptPath, 'sync'], {
        cwd: tempDir,
        encoding: 'utf8',
      });

    runSync();
    const normalized = fs.readFileSync(tempCargoPath, 'utf8');
    assert.equal(normalized.endsWith('\n\n'), false);

    runSync();
    assert.equal(fs.readFileSync(tempCargoPath, 'utf8'), normalized);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
