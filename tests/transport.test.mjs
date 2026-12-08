import {test} from 'node:test';import assert from 'node:assert/strict';import {mkdtempSync,readFileSync,writeFileSync,rmSync,readdirSync} from 'node:fs';import {tmpdir} from 'node:os';import path from 'node:path';import {fileURLToPath} from 'node:url';import {spawnSync} from 'node:child_process';
const cli=fileURLToPath(new URL('../cli.mjs',import.meta.url));const manifest=JSON.parse(readFileSync(new URL('../runtime.json',import.meta.url)));
test('portable example, external files, no overwrite, recovery and machine exit status',()=>{
 const dir=mkdtempSync(path.join(tmpdir(),'review-'));const run=(...args)=>spawnSync(process.execPath,[cli,...args],{cwd:dir,encoding:'utf8',maxBuffer:48*1024*1024});
 try{assert.equal(run('demo','case.json').status,0);assert.equal(run('demo','case.json').status,2);
 const source=readFileSync(path.join(dir,'case.json'),'utf8'),c=JSON.parse(source);
 const control=run('audit','case.json');assert.equal(control.status,0,control.stderr);const result=JSON.parse(control.stdout);assert.ok(result.rows.length);
 for(const [name,type] of Object.entries(manifest.fileFields)){if(!Object.hasOwn(c,name))continue;const f=name+'.input';writeFileSync(path.join(dir,f),type==='json'?JSON.stringify(c[name]):c[name]);delete c[name];c[name+'File']=f}
 writeFileSync(path.join(dir,'files.json'),JSON.stringify(c));
 const ext=run('audit','files.json','--out','evidence.json','--fail-on-findings');assert.equal(ext.status,3,ext.stderr);assert.deepEqual(JSON.parse(readFileSync(path.join(dir,'evidence.json'))),result);
 assert.equal(run('audit','case.json','--out','case.json').status,2);assert.equal(readFileSync(path.join(dir,'case.json'),'utf8'),source);
 writeFileSync(path.join(dir,'bad.json'),'{');assert.equal(run('audit','bad.json').status,2);assert.equal(run('audit','case.json').status,0)
 }finally{rmSync(dir,{recursive:true,force:true})}
});

test('audit rejects missing output paths without swallowing strict flags or writing files',()=>{
 const dir=mkdtempSync(path.join(tmpdir(),'keyseat-args-'));
 const source=fileURLToPath(new URL('../examples/case.json',import.meta.url));
 const run=(...args)=>spawnSync(process.execPath,[cli,'audit',source,...args],{cwd:dir,encoding:'utf8'});
 try{
  for(const args of [['--out'],['--out',''],['--out','--fail-on-findings'],['--out','--out'],
   ['--out','--unknown'],['--fail-on-findings','--out','--fail-on-findings'],
   ['--out','report.json','--out','second.json']]){
   const result=run(...args);
   assert.equal(result.status,2,JSON.stringify(args)+'\n'+result.stderr);
   assert.match(result.stderr,/Invalid or missing argument: --out/);
   assert.equal(result.stdout,'');
   assert.deepEqual(readdirSync(dir),[],'Invalid arguments must not create any output');
  }
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test('strict audit accepts either option order and explicit paths with flag-like filenames',()=>{
 const dir=mkdtempSync(path.join(tmpdir(),'keyseat-strict-'));
 const source=fileURLToPath(new URL('../examples/case.json',import.meta.url));
 const run=(...args)=>spawnSync(process.execPath,[cli,'audit',source,...args],{cwd:dir,encoding:'utf8'});
 try{
  const cases=[
   ['report-first.json',['--out','report-first.json','--fail-on-findings']],
   ['strict-first.json',['--fail-on-findings','--out','strict-first.json']],
   ['--fail-on-findings',['--out','./--fail-on-findings','--fail-on-findings']]
  ];
  let expected;
  for(const [file,args] of cases){
   const result=run(...args);
   assert.equal(result.status,3,result.stderr);
   assert.equal(result.stdout,'');
   const report=JSON.parse(readFileSync(path.join(dir,file),'utf8'));
   assert.ok(report.rows.some(row=>row.status!=='witnessed'));
   if(expected)assert.deepEqual(report,expected);else expected=report;
  }
  const original=readFileSync(path.join(dir,'report-first.json'),'utf8');
  assert.equal(run('--out','report-first.json','--fail-on-findings').status,2);
  assert.equal(readFileSync(path.join(dir,'report-first.json'),'utf8'),original);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
