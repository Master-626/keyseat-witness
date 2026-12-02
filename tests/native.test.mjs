import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { analyze } from '../src/engine.mjs';

const source = process.env.KEYSEAT_NATIVE_JSON;
const digest = 'df6af473e81b6c9f9db62d7723c29f75a54734ee009fee11e2b984ab674eb815';
const sha = buf => createHash('sha256').update(buf).digest('hex');
test('QMK KBDPAD-MKII: variants share cells; no observed presses means none witnessed', { skip: !source }, () => {
  const bytes = readFileSync(source);
  assert.equal(bytes.length, 4188);
  assert.equal(sha(bytes), digest, 'Use the pinned upstream control described in docs/keyboard-control.md');
  const board = JSON.parse(bytes);
  const variants = ['LAYOUT_numpad_6x4','LAYOUT_ortho_6x4'];
  const shape = variants.map(k => board.layouts[k].layout);
  assert.deepEqual(shape.map(seats => seats.length), [21, 24]);
  assert.deepEqual([board.matrix_pins.rows.length, board.matrix_pins.cols.length], [6,4]);
  const circuits = shape.map(seats => new Set(seats.map(s=>s.matrix.join(','))));
  assert.equal([...circuits[0]].filter(c => circuits[1].has(c)).length,21);
  const build = v => analyze({title:'Upstream JSON format control', unitId:'Metadata only',
    baseline:board,candidate:board,baselineVariant:v,candidateVariant:v,observations:[]});
  for (const [i,v] of variants.entries()) {
    const report = build(v);
    assert.equal(report.matrix.rows,6);
    assert.equal(report.matrix.cols,4);
    assert.equal(report.rows.length,shape[i].length);
    assert.deepEqual(report.rows.map(s => s.status), Array(shape[i].length).fill('missing'));
    assert.equal(sha(readFileSync(source)), digest);
  }
});
