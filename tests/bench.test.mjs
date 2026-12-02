import {test} from 'node:test';import assert from 'node:assert/strict';import {mkdtempSync,readFileSync,writeFileSync,rmSync,existsSync} from 'node:fs';import path from 'node:path';import {tmpdir} from 'node:os';import {fileURLToPath} from 'node:url';import {spawnSync} from 'node:child_process';import {analyze} from '../src/engine.mjs';
test('a blind sheet records independent readings without prefills, overwrites or stale carry-over',()=>{
 const root=fileURLToPath(new URL('../',import.meta.url)),d=mkdtempSync(path.join(tmpdir(),'seat-witness-')),f=path.join(d,'case.json'),run=(...args)=>spawnSync(process.execPath,[path.join(root,'tools/bench-sheet.mjs'),f,...args],{encoding:'utf8',cwd:d});
 try{const c=JSON.parse(readFileSync(path.join(root,'examples/case.json'))),copy=structuredClone(c);writeFileSync(path.join(d,'old.json'),JSON.stringify(c.baseline));delete copy.baseline;copy.baselineFile='old.json';const original=JSON.stringify(copy);writeFileSync(f,original);
 assert.equal(run('blind.html').status,0);const html=readFileSync(path.join(d,'blind.html'),'utf8');assert.match(html,/No expected addresses are printed/);assert.match(html,/<td><\/td><td><\/td>/);assert.equal(html,readFileSync(path.join(root,'examples/PAD-07-blind.html'),'utf8').replace(/\r\n/g,'\n'));assert.equal(run('blind.html').status,2);
 assert.equal(run('blind.tsv').status,0);const sheet=readFileSync(path.join(d,'blind.tsv'),'utf8'),lines=sheet.trimEnd().split('\n');assert.ok(lines.length>3);
 for(const ln of sheet.split('\n').slice(2,-1)){const [seat,...blank]=ln.split('\t');assert.match(seat,/,/);assert.deepEqual(blank,Array(6).fill(''))}
 const filled=sheet.replace(/^0,0\t{6}$/m,['0,0','press','0','0','Test reviewer','Independent example reading','no'].join('\t'));assert.notEqual(filled,sheet);
 writeFileSync(path.join(d,'results.tsv'),filled);const p=run('--apply','results.tsv','reviewed.json');assert.equal(p.status,0,p.stderr);const recovered=JSON.parse(readFileSync(path.join(d,'reviewed.json')));assert.ok(recovered.baseline&&!recovered.baselineFile);const a=analyze(recovered);assert.equal(a.rows.find(r=>r.id==='0,0').status,'witnessed');assert.equal(readFileSync(f,'utf8'),original);
 for(const [n,data] of [['wrong',filled.replace(/bench v1\t/,'bench v1\tstale')],['duplicate',filled+'0,0\t\t\t\t\t\t\n'],['partial',filled.replace('Test reviewer','')],['empty',sheet]]){
 writeFileSync(path.join(d,n+'.tsv'),data);assert.equal(run('--apply',n+'.tsv',n+'.json').status,2,n);assert.equal(existsSync(path.join(d,n+'.json')),false)}
 }finally{rmSync(d,{force:true,recursive:true})}
});
