import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkPaths } from './check.mjs';

const codes = (...paths) => checkPaths(paths).map(item => item.code);
const cli = fileURLToPath(new URL('check.mjs', import.meta.url));

function manifestRun(t, data, ...extra) {
  const cwd = mkdtempSync(join(tmpdir(), 'winpath-manifest-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  if (data !== undefined) writeFileSync(join(cwd, 'paths.json'), data);
  const result = spawnSync(process.execPath, [cli, '--json', '--paths', 'paths.json', ...extra],
    { cwd, encoding: 'utf8', env: { ...process.env, PATH: '' } });
  return { status: result.status, ...JSON.parse(result.stdout) };
}

test('documented example reports five distinct risks', () => {
  const file = fileURLToPath(new URL('example.json', import.meta.url));
  const res = spawnSync(process.execPath, [cli, '--paths', file, '--json'], { encoding: 'utf8' });
  assert.equal(res.status, 1);
  const report = JSON.parse(res.stdout);
  assert.equal(report.checked, 9);
  assert.deepEqual(report.issues.map(x => x.code),
    ['case-collision', 'reserved-name', 'file-directory', 'trailing-dot-space', 'invalid-char']);
});

test('manifest mode handles UTF-8 BOM and works without Git', t => {
  const paths = ['论文/摘要.tex', 'a/main.tex', 'b/Main.tex'];
  assert.deepEqual(manifestRun(t, '\uFEFF' + JSON.stringify(paths)),
    { status: 0, source: 'manifest', checked: 3, issues: [] });
});

test('manifest read errors and invalid paths return 2 without a partial report', t => {
  for (const data of [undefined, '{', '{}', '[1]', '["a","../b"]', '["/x"]', '["a//b"]', Buffer.of(255)]) {
    const result = manifestRun(t, data);
    assert.equal(result.status, 2);
    assert.ok(result.error);
    assert.equal(result.issues, undefined);
  }
});

test('manifest and HEAD cannot be selected together', t => {
  assert.equal(manifestRun(t, '[]', '--head').status, 2);
});

test('finds case variants in nested folders and shows both names', () => {
  assert.deepEqual(checkPaths(['Src/Main.tex', 'src/main.tex']), [{
    code: 'case-collision', path: 'src/main.tex', component: 'main.tex', other: 'Src/Main.tex',
  }]);
});
test('does not flag distinct destinations or repeated index records', () => {
  assert.deepEqual(codes('A/X.md', 'a/y.md', 'a/y.md', 'b/X.md', '中文/文 档.tex', '.github/ci.yml'), []);
});
test('detects file/directory conflicts in either order', () => {
  assert.deepEqual(codes('DOC', 'doc/a', 'Doc/b'), ['file-directory']);
  assert.deepEqual(codes('doc/a', 'DOC'), ['file-directory']);
});
test('catches reserved device names in any component but permits ordinary names', () => {
  for (const name of ['NUL.md', 'com1', 'LpT³.bak.txt', 'CON .txt', 'a/aux/readme', 'conout$']) {
    assert.deepEqual(codes(name), ['reserved-name'], name);
  }
  assert.deepEqual(codes('auxiliary', 'COM10', 'lpt0', '.con', 'about.con'), []);
});
test('checks invalid characters, newlines and trailing dots or spaces', () => {
  for (const char of '<>:"\\|?*\t\n') assert.deepEqual(codes('a' + char + 'b'), ['invalid-char']);
  assert.deepEqual(codes('x./y '), ['trailing-dot-space', 'trailing-dot-space']);
});
test('reports the same invalid parent only once', () => {
  assert.deepEqual(codes('nul/a', 'nul/b'), ['reserved-name']);
});
test('measures UTF-16 units per component', () => {
  assert.deepEqual(codes('x'.repeat(255) + '/ok'), []);
  assert.deepEqual(codes('文/'.repeat(180) + '😀'.repeat(128)), ['component-length']);
});
test('CLI scans the full index from a subdirectory and distinguishes HEAD', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'winpath-test-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true, maxRetries: 4 }));
  const env = { ...process.env, GIT_CONFIG_GLOBAL: join(cwd, 'no-global-config'), GIT_CONFIG_NOSYSTEM: '1' };
  for (const key of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_INDEX_FILE', 'GIT_CONFIG_COUNT']) delete env[key];
  const git = (...args) => execFileSync('git', args, { cwd, env, encoding: 'utf8' }).trim();
  const run = (...args) => spawnSync(process.execPath, [cli, ...args, '--json'], {
    cwd: join(cwd, 'sub'), env, encoding: 'utf8',
  });
  mkdirSync(join(cwd, 'sub'));
  assert.equal(run().status, 2);
  git('init', '-q');
  git('config', 'core.ignorecase', 'false');
  writeFileSync(join(cwd, 'Main.tex'), 'hello');
  writeFileSync(join(cwd, 'untracked'), 'skip');
  git('add', 'Main.tex');
  git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', 'commit', '-qm', 'fixture');
  const hash = git('rev-parse', 'HEAD:Main.tex');
  git('update-index', '--add', '--cacheinfo', '100644,' + hash + ',main.tex');
  const staged = run();
  assert.equal(staged.status, 1, staged.stdout + staged.stderr);
  assert.equal(JSON.parse(staged.stdout).issues[0].code, 'case-collision');
  assert.equal(JSON.parse(staged.stdout).checked, 2);
  const committed = run('--head');
  assert.equal(committed.status, 0);
  assert.deepEqual(JSON.parse(committed.stdout), { source: 'HEAD', checked: 1, issues: [] });
  const unusual = '论文, 草稿 Notes.txt';
  git('update-index', '--add', '--cacheinfo', '100644,' + hash + ',' + unusual);
  git('update-index', '--add', '--cacheinfo', '100644,' + hash + ',' + unusual.toLowerCase());
  const report = JSON.parse(run().stdout);
  assert.equal(report.checked, 4);
  assert.ok(report.issues.some(item => item.other === unusual && item.path === unusual.toLowerCase() && item.code === 'case-collision'));
  assert.equal(run('--typo').status, 2);
});

