// Dependency-free lint: JavaScript syntax, JSON parsing and UTF-8 text hygiene.
// This deliberately does not claim semantic checks such as unused-variable analysis.
import {spawnSync} from 'node:child_process';
import {readdirSync, readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const ignored = new Set(['.git', 'node_modules', 'dist', 'test-results', '__pycache__']);
const javascript = new Set(['.js', '.mjs', '.cjs']);
const textExtensions = new Set([...javascript, '.json', '.py', '.yml', '.yaml', '.md', '.html', '.css']);

export function lint(root) {
  const errors = [];
  let files = 0;
  function visit(directory) {
    const entries = readdirSync(directory, {withFileTypes: true}).sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      if (ignored.has(entry.name)) continue;
      const file = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        visit(file);
        continue;
      }
      const extension = path.extname(entry.name);
      if (!textExtensions.has(extension)) continue;
      const name = path.relative(root, file).split(path.sep).join('/');
      if (!entry.isFile()) {
        errors.push(name + ': expected a regular source file');
        continue;
      }
      files++;
      let source;
      try {
        source = new TextDecoder('utf-8', {fatal: true}).decode(readFileSync(file));
      } catch (error) {
        errors.push(name + ': cannot read UTF-8 text: ' + error.message);
        continue;
      }
      if (source.includes('\0')) errors.push(name + ': NUL byte in text');
      if (source && !source.endsWith('\n')) errors.push(name + ': missing final newline');
      source.replace(/\r\n/g, '\n').split('\n').forEach((line, index) => {
        if (/[ \t]+$/.test(line)) errors.push(name + ':' + (index + 1) + ': trailing whitespace');
        if (/^(?:<{7}|>{7}|\|{7})(?: |$)/.test(line)) errors.push(name + ':' + (index + 1) + ': merge conflict marker');
      });
      if (extension === '.json') {
        try {
          JSON.parse(source);
        } catch (error) {
          errors.push(name + ': invalid JSON: ' + error.message);
        }
      }
      if (javascript.has(extension)) {
        const checked = spawnSync(process.execPath, ['--check', file], {encoding: 'utf8'});
        if (checked.error || checked.status !== 0) {
          errors.push(name + ': JavaScript syntax check failed\n' +
            (checked.error?.message || checked.stderr || 'Node exited without success').trim());
        }
      }
    }
  }
  visit(path.resolve(root));
  return {files, errors};
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const {files, errors} = lint(fileURLToPath(new URL('../', import.meta.url)));
    if (errors.length) {
      console.error(errors.join('\n'));
      process.exitCode = 1;
    } else {
      console.log('Lint passed: JavaScript syntax, JSON and UTF-8 text hygiene (' + files + ' files).');
    }
  } catch (error) {
    console.error('Lint failed: ' + error.message);
    process.exitCode = 1;
  }
}
