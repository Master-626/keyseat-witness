#!/usr/bin/env node
// A desk and a bench can share a case without giving expected answers to the witness.
import {writeFile} from 'node:fs/promises';import {readText,loadCase} from '../src/case-file.mjs';import {analyze} from '../src/engine.mjs';
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const writeNew=(file,data)=>writeFile(file,data,{flag:'wx'}),columns=['seat','kind','row','column','reviewer','note','reviewChanges'];
async function run(){
 const [input,mode,pathOrBlank,out,...rest]=process.argv.slice(2);
 const usage='Use: bench-sheet.mjs case.json new-sheet.html|new-sheet.tsv [--unobserved-only]  OR  case.json --apply filled.tsv new-case.json';
 if(!input||!mode||rest.length)throw Error(usage);
 const unobservedOnly=mode!=='--apply'&&pathOrBlank==='--unobserved-only';
 if(mode==='--apply'){
  if([pathOrBlank,out].includes('--unobserved-only'))throw Error('--unobserved-only is only available when creating a worksheet');
 }else if(out!==undefined||(pathOrBlank!==undefined&&!unobservedOnly))throw Error(usage);
 const c=await loadCase(input),a=await analyze(c),ids=a.rows.filter(r=>!unobservedOnly||r.observations.length===0).map(r=>r.id),magic='Keyseat bench v1\t'+a.sourceId;
 if(unobservedOnly&&!ids.length)throw Error('No unobserved seats; no file written');
 if(mode==='--apply'){
  if(!pathOrBlank||!out)throw Error('Missing filled.tsv or new-case.json');
  // Retain trailing tab delimiters in the last row; remove only line endings.
  const raw=(await readText(pathOrBlank)).replace(/\r\n/g,'\n').replace(/\n+$/,'').split('\n');
  if(raw.shift()!==magic||raw.shift()!==columns.join('\t'))throw Error('Worksheet belongs to a different revision/unit, or the column header changed');
  const seen=new Set,prior=new Set((c.observations||[]).map(o=>o.seat)),adds=[];
  for(const [i,l] of raw.entries()){const f=l.split('\t');if(f.length!==7)throw Error('Wrong TSV column count at line '+(3+i));const [seat,kind,row,col,reviewer,note,review]=f.map(s=>s.trim());
   if(!ids.includes(seat)||seen.has(seat))throw Error('Unknown or repeated seat '+seat);seen.add(seat);
   if(!f.slice(1).some(x=>x.trim()))continue;if(prior.has(seat))throw Error('Existing observation at '+seat+'; resolve it in the workbench first');
   if(!['press','vacant'].includes(kind)||!reviewer||!note||!['','yes','no'].includes(review))throw Error('Incomplete evidence at '+seat);
   if(kind==='vacant'?(row!==''||col!==''):(!/^\d+$/.test(row)||!/^\d+$/.test(col)||!Number.isSafeInteger(+row)||!Number.isSafeInteger(+col)))throw Error('Invalid observed cell for '+seat);
   adds.push({seat,kind,cell:kind==='press'?[Number(row),Number(col)]:null,reviewer,note,reviewChanges:review==='yes',sourceId:a.sourceId});
  }
  if(!adds.length)throw Error('No newly witnessed rows; no file written');
  const next={...c,observations:[...(c.observations||[]),...adds]},report=await analyze(next);await writeNew(out,JSON.stringify(next,null,2)+'\n');
  for(const o of adds)console.log(o.seat+' → '+report.rows.find(r=>r.id===o.seat)?.status);return;
 }
 if(mode.toLowerCase().endsWith('.tsv')){
 await writeNew(mode,[magic,columns.join('\t'),...ids.map(id=>[id,'','','','','',''].join('\t'))].join('\n')+'\n');return;}
 if(!mode.toLowerCase().endsWith('.html'))throw Error('Create an HTML or TSV worksheet');
 const table=ids.map(s=>'<tr><th scope="row">'+esc(s)+'</th><td></td><td></td><td></td><td></td></tr>').join('');
 const html='<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Blind physical switch worksheet</title><style>*{box-sizing:border-box}body{max-width:880px;margin:2rem auto;padding:0 1rem;font:16px/1.4 system-ui;color:#1a2739}h1{font:600 2.5rem/1 Georgia}header{border-top:8px solid #1c324b}code{overflow-wrap:anywhere}table{width:100%;border-collapse:collapse}thead{display:table-header-group}td,th{border:1px solid #768395;padding:8px}tr{height:3.2rem;break-inside:avoid}td:last-child{width:35%}small{color:#485567}@media print{body{margin:0}header{border-top:2px solid}}</style><header><p>KEYSEAT WITNESS / BENCH COPY</p><h1>Blind switch worksheet</h1><p><b>Unit '+esc(a.unitId)+'</b> · '+esc(a.candidateVariant)+' · '+esc(a.title)+'</p><small>Revision binding: <code>'+esc(a.sourceId)+'</code></small></header><p>Locate each seat by its top-left x,y in layout units. Using your independent bench readout, write the observed row and column, or explicitly record a visual vacancy. An empty field means untested; do not fill from the design file. No expected addresses are printed.</p><p>Operator: _______________________ &nbsp; Date: _____________</p><table><thead><tr><th>Seat x,y</th><th>Press / vacant</th><th>Row</th><th>Column</th><th>Bench note</th></tr></thead><tbody>'+table+'</tbody></table></html>';
 await writeNew(mode,html+'\n');
}
run().catch(e=>{console.error(e.message);process.exitCode=2});
