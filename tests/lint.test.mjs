import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {lint} from '../tools/lint.mjs';

function fixture(t) {
  const root = mkdtempSync(path.join(tmpdir(), 'keyseat-lint-'));
  t.after(() => rmSync(root, {recursive: true, force: true}));
  return {root, write(name, source) {
    const file = path.join(root, name);
    mkdirSync(path.dirname(file), {recursive: true});
    writeFileSync(file, source);
  }};
}

test('lint accepts LF and CRLF, checks nested source, and ignores generated dependencies', t => {
  const f = fixture(t);
  f.write('src/lf.mjs', 'export const value = 1;\n');
  f.write('tests/crlf.cjs', "'use strict';\r\nmodule.exports = 1;\r\n");
  f.write('runtime.json', '{"port": 8802}\r\n');
  f.write('.github/workflows/verify.yml', 'name: Verify\n');
  for (const directory of ['.git', 'node_modules', 'dist', 'test-results', '__pycache__']) {
    f.write(directory + '/broken.mjs', 'const =');
  }
  assert.deepEqual(lint(f.root), {files: 4, errors: []});
});

test('lint reports syntax, JSON, conflict, whitespace and encoding failures together', t => {
  const f = fixture(t);
  f.write('src/broken.mjs', 'const = ;\n');
  f.write('runtime.json', '{"port":}\n');
  f.write('README.md', '<<<<<<< HEAD\nUnresolved merge\n>>>>>>> branch\n');
  f.write('src/style.css', 'body {} \n');
  f.write('docs/no-newline.md', 'Missing final newline');
  f.write('docs/nul.md', 'NUL\0byte\n');
  f.write('docs/invalid-utf8.md', Buffer.from([0xc3, 0x28, 0x0a]));
  const {files, errors} = lint(f.root);
  assert.equal(files, 7);
  const output = errors.join('\n');
  for (const expected of [
    'src/broken.mjs: JavaScript syntax check failed',
    'runtime.json: invalid JSON',
    'README.md:1: merge conflict marker',
    'README.md:3: merge conflict marker',
    'src/style.css:1: trailing whitespace',
    'docs/no-newline.md: missing final newline',
    'docs/nul.md: NUL byte in text',
    'docs/invalid-utf8.md: cannot read UTF-8 text'
  ]) assert.ok(output.includes(expected), output);
  f.write('tools/lint.mjs', readFileSync(new URL('../tools/lint.mjs', import.meta.url)));
  const checked = spawnSync(process.execPath, [path.join(f.root, 'tools/lint.mjs')], {encoding: 'utf8'});
  assert.equal(checked.status, 1, checked.stderr);
  assert.match(checked.stderr, /JavaScript syntax check failed/);
  assert.match(checked.stderr, /invalid JSON/);
  assert.equal(checked.stdout, '');
});

test('lint fails instead of reporting success when its source root cannot be read', t => {
  const f = fixture(t);
  assert.throws(() => lint(path.join(f.root, 'missing')), {code: 'ENOENT'});
});
