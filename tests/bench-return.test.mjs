import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,writeFileSync,existsSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';

test('a returned blind mismatch survives in the open queue; resubmission never overwrites it',()=>{
  const root=fileURLToPath(new URL('../',import.meta.url));
  const dir=mkdtempSync(path.join(tmpdir(),'keyseat-shift-'));
  const get=f=>readFileSync(path.join(dir,f),'utf8');
  const put=(f,s)=>writeFileSync(path.join(dir,f),s);
  const run=(script,...args)=>spawnSync(process.execPath,[path.join(root,script),...args],{cwd:dir,encoding:'utf8'});
  const bench=(...args)=>run('tools/bench-sheet.mjs',...args);
  try{
    assert.equal(run('cli.mjs','demo','shift-start.json').status,0);
    const original=get('shift-start.json'),prior=JSON.parse(original).observations;
    assert.equal(bench('shift-start.json','blind.tsv').status,0);
    const sheet=get('blind.tsv'), lines=sheet.trimEnd().split('\n');
    for(const s of sheet.split('\n').slice(2,-1))assert.deepEqual(s.split('\t').slice(1),Array(6).fill(''));
    // Use a valid but incorrect, otherwise unused matrix cell. Do not derive this value from the key definition.
    const measure=(s,r,c)=>[s,'press',r,c,'Bench B','Independent jig readout','no'].join('\t');
    put('returned.tsv',sheet.replace(/^0,0\t{6}$/m,measure('0,0',2,3)).replace(/\r?\n/g,'\r\n'));
    const apply=bench('shift-start.json','--apply','returned.tsv','shift-return.json');
    assert.equal(apply.status,0,apply.stderr);assert.match(apply.stdout,/0,0.*mismatch/);
    const returned=get('shift-return.json'), next=JSON.parse(returned);
    assert.deepEqual(next.observations.slice(0,prior.length),prior);
    assert.deepEqual(next.observations.at(-1).cell,[2,3]);assert.equal(next.observations.at(-1).seat,'0,0');
    assert.equal(get('shift-start.json'),original);
    const audit=run('cli.mjs','audit','shift-return.json','--out','queue.json','--fail-on-findings');
    assert.equal(audit.status,3,audit.stderr);const report=JSON.parse(get('queue.json')),held=report.rows.find(r=>r.id==='0,0');
    assert.equal(held.status,'mismatch');assert.equal(held.observation.sourceId,report.sourceId);
    assert.deepEqual(held.observation.cell,[2,3]);assert.match(held.reason,/Observed 2,3 instead of 0,0/);
    // Two rows in one handback: even an otherwise-valid NEW seat cannot partially apply if a later
    // row tries to replace a prior record. Conservatively preserve the whole shift packet.
    const header=lines.slice(0,2).join('\n');
    put('retry.tsv',[header,measure('0,1',1,0),measure('0,0',0,0),''].join('\n'));
    const forbidden=bench('shift-return.json','--apply','retry.tsv','replacement.json');
    assert.equal(forbidden.status,2);assert.match(forbidden.stderr,/Existing observation at 0,0/);
    assert.equal(existsSync(path.join(dir,'replacement.json')),false);
    assert.equal(get('shift-return.json'),returned);assert.equal(get('shift-start.json'),original);
  }finally{rmSync(dir,{recursive:true,force:true});}
});
