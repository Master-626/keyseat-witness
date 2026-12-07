import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {analyze} from '../src/engine.mjs';

const tool=fileURLToPath(new URL('../tools/bench-sheet.mjs',import.meta.url));
const demo=()=>JSON.parse(readFileSync(new URL('../examples/case.json',import.meta.url),'utf8'));
const tsvIds=text=>text.split('\n').slice(2,-1).map(line=>line.split('\t')[0]);
const htmlIds=text=>Array.from(text.matchAll(/<th scope="row">([^<]+)<\/th>/g),match=>match[1]);

function fixture(t,c=demo()){
  const dir=mkdtempSync(path.join(tmpdir(),'keyseat-unobserved-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const put=(name,text)=>writeFileSync(path.join(dir,name),text);
  const get=name=>readFileSync(path.join(dir,name),'utf8');
  put('case.json',JSON.stringify(c));
  const run=(...args)=>spawnSync(process.execPath,[tool,...args],{cwd:dir,encoding:'utf8'});
  return {dir,c,get,put,run};
}

test('unobserved-only worksheets preserve the blind v1 format and leave the default unchanged',t=>{
  const {c,get,run}=fixture(t),report=analyze(c);
  const expected=['0,0','2,0','0,1','1,1','2.5,1','0,2','2,2','3,2'];
  for(const extension of ['tsv','html']){
    const all=run('case.json','all.'+extension);
    assert.equal(all.status,0,all.stderr);
    const filtered=run('case.json','remaining.'+extension,'--unobserved-only');
    assert.equal(filtered.status,0,filtered.stderr);
    const ids=extension==='tsv'?tsvIds:htmlIds;
    assert.deepEqual(ids(get('all.'+extension)),report.rows.map(row=>row.id));
    assert.deepEqual(ids(get('remaining.'+extension)),expected);
  }
  const sheet=get('remaining.tsv');
  assert.deepEqual(sheet.split('\n').slice(0,2),[
    'Keyseat bench v1\t'+report.sourceId,
    'seat\tkind\trow\tcolumn\treviewer\tnote\treviewChanges'
  ]);
  for(const line of sheet.split('\n').slice(2,-1))assert.deepEqual(line.split('\t').slice(1),Array(6).fill(''));
  assert.match(get('remaining.html'),/No expected addresses are printed/);
  assert.equal(get('all.html'),readFileSync(new URL('../examples/PAD-07-blind.html',import.meta.url),'utf8').replace(/\r\n/g,'\n'));
});

test('the filter excludes existing testimony regardless of whether it cleared the seat',t=>{
  const c=demo(),sourceId=analyze(c).sourceId;
  const observation=(seat,cell,extra={})=>({seat,sourceId,kind:'press',cell,reviewer:'Bench B',note:'Independent fixture reading',reviewChanges:false,...extra});
  c.observations.push(
    observation('0,0',[0,0],{sourceId:'previous-revision'}),
    observation('0,1',[1,0],{reviewer:''}),
    observation('1,1',[1,1])
  );
  const report=analyze(c);
  assert.deepEqual(['0,0','1,0','3,0','0,1','1,1'].map(id=>report.rows.find(row=>row.id===id).status),
    ['stale','mismatch','witnessed','blocked','changed']);
  const {get,run}=fixture(t,c);
  for(const extension of ['tsv','html']){
    const result=run('case.json','remaining.'+extension,'--unobserved-only');
    assert.equal(result.status,0,result.stderr);
    const ids=extension==='tsv'?tsvIds:htmlIds;
    assert.deepEqual(ids(get('remaining.'+extension)),['2,0','2.5,1','0,2','2,2','3,2']);
  }
});

test('a partial filtered return appends only new evidence and preserves the original case',t=>{
  const {c,get,put,run}=fixture(t),original=get('case.json');
  const generated=run('case.json','remaining.tsv','--unobserved-only');
  assert.equal(generated.status,0,generated.stderr);
  put('filled.tsv',get('remaining.tsv').replace(/^0,0\t{6}$/m,
    ['0,0','press','0','0','Second tester','Independent jig readout','no'].join('\t')));
  const applied=run('case.json','--apply','filled.tsv','checked.json');
  assert.equal(applied.status,0,applied.stderr);
  const next=JSON.parse(get('checked.json')),report=analyze(next);
  assert.deepEqual(next.observations.slice(0,c.observations.length),c.observations);
  assert.equal(next.observations.length,c.observations.length+1);
  assert.deepEqual(next.observations.at(-1).cell,[0,0]);
  assert.equal(report.rows.find(row=>row.id==='0,0').status,'witnessed');
  assert.equal(report.rows.find(row=>row.id==='1,0').status,'mismatch');
  assert.equal(report.rows.find(row=>row.id==='0,1').observation,null);
  assert.equal(get('case.json'),original);
  const regenerated=run('checked.json','next.tsv','--unobserved-only');
  assert.equal(regenerated.status,0,regenerated.stderr);
  assert.deepEqual(tsvIds(get('next.tsv')),['2,0','0,1','1,1','2.5,1','0,2','2,2','3,2']);
});

test('a fully observed case produces no empty filtered file and reports exit 2',t=>{
  const c=demo(),report=analyze(c);
  c.observations=report.rows.map(row=>({
    seat:row.id,sourceId:report.sourceId,kind:row.after?'press':'vacant',
    cell:row.after?row.after.matrix:null,reviewer:'Bench B',note:'Independent fixture reading',reviewChanges:true
  }));
  assert.equal(analyze(c).counts.witnessed,report.rows.length);
  const {dir,run}=fixture(t,c);
  for(const extension of ['tsv','html']){
    const result=run('case.json','empty.'+extension,'--unobserved-only');
    assert.equal(result.status,2);
    assert.match(result.stderr,/No unobserved seats; no file written/);
    assert.equal(existsSync(path.join(dir,'empty.'+extension)),false);
    assert.equal(run('case.json','all.'+extension).status,0,'Default generation remains available');
  }
});

test('invalid filter placement and repeated or unknown options cannot create output',t=>{
  const {dir,run}=fixture(t);
  const attempts=[
    ['case.json','bad.tsv','--unknown'],
    ['case.json','bad.tsv','--unobserved-only','--unobserved-only'],
    ['case.json','--unobserved-only','bad.tsv'],
    ['case.json','bad.tsv','--unobserved-only','extra'],
    ['case.json','--apply','filled.tsv','bad.json','--unobserved-only'],
    ['case.json','--apply','--unobserved-only','bad.json'],
    ['case.json','--apply','filled.tsv','--unobserved-only']
  ];
  for(const args of attempts){
    const result=run(...args);
    assert.equal(result.status,2,JSON.stringify(args));
    assert.match(result.stderr,/Use:|only available when creating/);
  }
  for(const name of ['bad.tsv','bad.json','--unobserved-only'])assert.equal(existsSync(path.join(dir,name)),false);
});

test('filtered generation retains exclusive writes and never overwrites an existing file',t=>{
  const {get,put,run}=fixture(t);
  for(const extension of ['tsv','html']){
    const name='existing.'+extension;
    put(name,'Preserve this original file.');
    const result=run('case.json',name,'--unobserved-only');
    assert.equal(result.status,2);
    assert.match(result.stderr,/EEXIST/);
    assert.equal(get(name),'Preserve this original file.');
  }
});
