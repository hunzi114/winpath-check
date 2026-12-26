#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { readFileSync, realpathSync } from 'node:fs';

const device = /^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³]|conin\$|conout\$)$/i;
const messages = {
  'invalid-char': 'Remove Windows-invalid characters or control bytes',
  'reserved-name': 'Rename this Windows device name, including when it has an extension',
  'trailing-dot-space': 'Remove the trailing dot or space',
  'component-length': 'Shorten the name to at most 255 UTF-16 code units',
  'case-collision': 'Rename one file so the paths differ beyond letter case',
  'file-directory': 'Rename the file or the directory that would replace it',
};

// Record a sample descendant for every directory. A separate file map makes
// file/directory conflicts detectable in either traversal order.
export function checkPaths(paths) {
  const files = new Map();
  const dirs = new Map();
  const issues = [];
  const reported = new Set();

  for (const path of paths) {
    const parts = path.split('/');
    let key = '';
    for (const [i, part] of parts.entries()) {
      const leaf = i === parts.length - 1;
      key += (i ? '/' : '') + part.toLowerCase();
      const flag = (code, other) => {
        const id = JSON.stringify([code, key, other ? path : part]);
        if (reported.has(id)) return;
        reported.add(id);
        issues.push({ code, path, component: part, ...(other && { other }) });
      };
      if (/[<>:"\\|?*\x00-\x1f]/.test(part)) flag('invalid-char');
      if (device.test(part.split('.')[0].replace(/ +$/, ''))) flag('reserved-name');
      if (/[. ]$/.test(part)) flag('trailing-dot-space');
      if (part.length > 255) flag('component-length');

      if (leaf) {
        if (dirs.has(key)) flag('file-directory', dirs.get(key));
        if (files.has(key) && files.get(key) !== path) flag('case-collision', files.get(key));
        if (!files.has(key)) files.set(key, path);
      } else {
        if (!dirs.has(key) && files.has(key)) flag('file-directory', files.get(key));
        if (!dirs.has(key)) dirs.set(key, path);
      }
    }
  }
  return issues;
}

export function readPaths(head) {
  const args = head
    ? ['ls-tree', '-rz', '--full-tree', '--name-only', 'HEAD']
    : ['ls-files', '--cached', '--deduplicate', '--full-name', '-z', '--', ':/'];
  const result = spawnSync('git', args, { maxBuffer: 128 * 1024 * 1024 });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(result.stderr.toString().trim() || 'Git failed');
  const data = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(result.stdout);
  return data.split('\0').filter(Boolean);
}

function readManifest(file) {
  const text = new TextDecoder('utf-8', { fatal: true }).decode(readFileSync(file));
  const paths = JSON.parse(text);
  if (!Array.isArray(paths)) throw new Error('Expected a JSON array of paths.');
  for (const [index, path] of paths.entries()) {
    if (typeof path !== 'string' || path.includes('\0') ||
        path.split('/').some(part => !part || part === '.' || part === '..')) {
      throw new Error('Expected a relative file path at array index ' + index + '.');
    }
  }
  return paths;
}

function main(args) {
  const json = args.includes('--json');
  try {
    if (args.includes('--help')) {
      console.log('Usage: node check.mjs [--head | --paths FILE] [--json]\n' +
        'Default: Git index. --head: latest commit. --paths: JSON array of relative file paths.');
      return 0;
    }
    const rest = args.filter(arg => arg !== '--json');
    let source = 'index';
    if (rest.length === 1 && rest[0] === '--head') source = 'HEAD';
    else if (rest.length === 2 && rest[0] === '--paths' && !rest[1].startsWith('-')) source = 'manifest';
    else if (rest.length) throw new Error('Invalid arguments. Try --help.');
    const paths = source === 'manifest' ? readManifest(rest[1]) : readPaths(source === 'HEAD');
    const issues = checkPaths(paths);
    if (json) {
      console.log(JSON.stringify({ source, checked: paths.length, issues }, null, 2));
    } else {
      for (const { code, path, component, other } of issues) {
        const ref = other ? ' <-> ' + JSON.stringify(other) : ' in ' + JSON.stringify(component);
        console.log('[' + code + '] ' + JSON.stringify(path) + ref + '\n  ' + messages[code]);
      }
      console.log(source + ' | ' + paths.length + ' paths | ' + issues.length + ' issues');
    }
    return issues.length ? 1 : 0;
  } catch (error) {
    if (json) console.log(JSON.stringify({ error: error.message }));
    else console.error('winpath-check: ' + JSON.stringify(error.message));
    return 2;
  }
}

if (process.argv[1] && realpathSync(process.argv[1]) === import.meta.filename) {
  process.exitCode = main(process.argv.slice(2));
}
