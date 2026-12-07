import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {analyze,inspectBoard,sha256} from '../src/engine.mjs';

const demo=()=>JSON.parse(readFileSync(new URL('../examples/case.json',import.meta.url),'utf8'));
const blank=()=>({...demo(),observations:[]});
const at=(q,id)=>q.rows.find(r=>r.id===id);
const records=(c,which='candidate')=>c[which].layouts[c[which+'Variant']].layout;
const say=(c,seat='0,0',over={})=>({seat,sourceId:analyze({...c,observations:[]}).sourceId,kind:'press',cell:[0,0],reviewer:'Ari',note:'Observed on the labelled fixture.',reviewChanges:false,...over});
const withObs=(c,...observations)=>analyze({...c,observations});
test('demo represents two physical variants, an address swap, increased width, moved anchor and a recorded contradiction',()=>{
  const c=demo(),original=JSON.stringify(c),q=analyze(c);assert.equal(JSON.stringify(c),original);
  assert.deepEqual(inspectBoard(c.candidate).variants,['LAYOUT_split','LAYOUT_wide']);
  assert.deepEqual(q.matrix,{rows:3,cols:4});assert.deepEqual(q.counts,{missing:4,changed:4,blocked:0,mismatch:1,stale:0,witnessed:1});
  assert.equal(at(q,'0,0').observation,null);assert.deepEqual(at(q,'1,0').before.matrix,[0,1]);assert.deepEqual(at(q,'1,0').after.matrix,[0,2]);assert.match(at(q,'1,0').reason,/anchor 2,0/);
  assert.equal(at(q,'1,1').after.w,1.25);assert.equal(at(q,'3,2').after,null);assert.equal(at(q,'2,2').before,null);
});
test('all ten anchors close only with separately identified bench records, including one visual vacancy',()=>{
  const c=blank(),obs=[['0,0',[0,0]],['1,0',[0,2]],['2,0',[0,1]],['3,0',[0,3]],
    ['0,1',[1,0]],['1,1',[1,1]],['2.5,1',[1,2]],['0,2',[2,0]],['2,2',[2,2]],['3,2',null]]
    .map(([seat,cell])=>say(c,seat,{kind:cell?'press':'vacant',cell,reviewChanges:true}));
  const q=withObs(c,...obs);assert.equal(q.rows.length,10);assert.equal(q.counts.witnessed,10);
  const reopened=withObs(c,...obs.slice(1));assert.equal(reopened.counts.witnessed,9);assert.equal(at(reopened,'0,0').status,'missing');
  assert.equal(q.sourceId,reopened.sourceId);assert.notEqual(q.auditId,reopened.auditId);
});
test('presses with matching numbers must not outrun the revision review, nor close a retirement',()=>{
  const c=blank();
  assert.equal(at(withObs(c,say(c,'1,0',{cell:[0,2]})),'1,0').status,'changed');
  assert.equal(at(withObs(c,say(c,'1,1',{cell:[1,1]})),'1,1').status,'changed');
  assert.equal(at(withObs(c,say(c,'3,2',{cell:[2,2],reviewChanges:true})),'3,2').status,'mismatch');
  assert.equal(at(withObs(c,say(c,'0,0',{cell:null,kind:'vacant'})),'0,0').status,'blocked');
  for(const over of [{reviewer:''},{note:''},{cell:[3,4]},{cell:[-1,0]},{kind:'inferred'}])
    assert.equal(at(withObs(c,say(c,'0,0',over)),'0,0').status,'blocked');
});
test('assembly, variant, title and native revision changes invalidate existing witness records',()=>{
  const c=blank(),o=say(c);for(const changes of [{unitId:'PAD-08'},{candidateVariant:'LAYOUT_wide'},
    {baselineVariant:'LAYOUT_wide'},{title:'Different inspection'},{candidate:{...c.candidate,usb:{device_version:'1.1.0'}}},
    {baseline:{...c.baseline,keyboard_name:'Different work order'}}]){
    const q=withObs({...c,...changes},o);assert.equal(at(q,'0,0').status,'stale');assert.equal(q.counts.witnessed,0);
  }
  assert.equal(at(withObs(c,{...o,sourceId:''}),'0,0').status,'stale');
});
test('a changed layout order cannot secretly carry a witness; changing unused variants conservatively changes the pair',()=>{
  const c=blank(),o=say(c);records(c).reverse();let q=withObs(c,o);assert.equal(at(q,'0,0').status,'stale');assert.match(at(q,'0,0').changes.join(';'),/array position/);
  const d=blank();d.candidate.layouts.LAYOUT_wide.layout[0].label='Alternate legend';assert.equal(at(withObs(d,o),'0,0').status,'stale');
});
test('mutually exclusive variants legitimately share cells, while duplicates on the selected variant hold every participant',()=>{
  const c=blank();assert.equal(analyze(c).counts.blocked,0);
  c.candidate.layouts.LAYOUT_wide.layout[0].matrix=[0,1];assert.equal(analyze(c).counts.blocked,0);
  records(c)[0].matrix=[0,2];let q=withObs(c,say(c,'0,0',{cell:[0,2],reviewChanges:true}));
  assert.deepEqual(['0,0','1,0'].map(id=>at(q,id).status),['blocked','blocked']);assert.match(at(q,'0,0').reason,/Duplicate selected/);
  const b=blank();records(b,'baseline')[1].matrix=[0,0];q=analyze(b);assert.match(at(q,'0,0').reason,/Baseline: Duplicate/);
});
test('duplicate anchors retain both source records and overlapping positive-area rectangles hold both',()=>{
  const c=blank();records(c)[1].x=0;let q=analyze(c);
  assert.equal(at(q,'0,0').afterEntries.length,2);assert.match(at(q,'0,0').reason,/Duplicate physical anchor/);
  const d=blank();records(d)[0].w=1.5;q=analyze(d);assert.ok(['0,0','1,0'].every(id=>at(q,id).status==='blocked'));
  assert.equal(at(analyze(blank()),'0,0').status,'missing','touching edges are not overlaps');
});
test('retired visual check cannot clear space occupied by an enlarged envelope or obscured by unsupported geometry',()=>{
  for(const change of [c=>{records(c).at(-1).w=2},c=>{records(c)[0].r=12},c=>{delete c.candidate.matrix_pins}]){
    const c=blank();change(c);const o=say(c,'3,2',{kind:'vacant',cell:null,reviewChanges:true});const r=at(withObs(c,o),'3,2');assert.equal(r.status,'blocked');
  }
});
test('two physical locations claiming the same observed cell conflict symmetrically, not first- or last-write-wins',()=>{
  const c=blank(),a=say(c,'0,0'),b=say(c,'1,0',{cell:[0,0],reviewChanges:true});
  for(const obs of [[a,b],[b,a]]){const q=withObs(c,...obs);for(const id of ['0,0','1,0'])assert.match(at(q,id).reason,/multiple anchors/);assert.equal(q.counts.witnessed,0);}
  const q=withObs(c,a,{...a,note:'another report'});assert.equal(at(q,'0,0').observations.length,2);assert.match(at(q,'0,0').reason,/Multiple observations/);
  // Stale observations must not corrupt fresh ownership at unrelated physical seats.
  const stale=withObs(c,a,{...b,sourceId:'old'});assert.equal(at(stale,'0,0').status,'witnessed');assert.equal(at(stale,'1,0').status,'stale');
});
test('no logical matrix size is guessed from selected keys; explicit sane native bounds work',()=>{
  for(const changes of [b=>{delete b.matrix_pins},b=>{b.matrix_size={rows:2,cols:4}},b=>{b.split={enabled:true}},
    b=>{b.matrix_pins.direct=[['P0']]},b=>{b.matrix_pins.rows[0]=null},b=>{b.matrix_pins.cols[0]=b.matrix_pins.rows[0]},b=>{b.features={custom_matrix:true}}]){
    const c=blank();changes(c.candidate);assert.equal(at(withObs(c,say(c)),'0,0').status,'blocked');
  }
  const c=blank();delete c.candidate.matrix_pins;c.candidate.matrix_size={rows:3,cols:4};
  assert.equal(at(withObs(c,say(c)),'0,0').status,'witnessed');
  delete records(c)[0].matrix;assert.match(at(analyze(c),'0,0').reason,/Missing or invalid/);
  records(c)[0].matrix=[3,0];assert.match(at(analyze(c),'0,0').reason,/outside declared bounds/);
});
test('lite custom scanning blocks matching presses on either side of a revision comparison',()=>{
  for(const side of ['baseline','candidate']){
    const c=blank();c[side].matrix_pins.custom_lite=true;
    const q=withObs(c,say(c)),r=at(q,'0,0');
    assert.equal(r.status,'blocked',side+' lite custom scanning must not become witnessed');
    assert.match(r.reason,/custom scanning is outside this simple matrix bench/);
    assert.ok(q.matrices[side].issues.some(s=>s.includes('custom scanning')));
    assert.equal(q.counts.witnessed,0);
  }
});
test('absent or explicitly disabled lite custom scanning preserves ordinary matrix witnesses',()=>{
  for(const enabled of [undefined,false]){
    const c=blank();
    for(const side of ['baseline','candidate']){
      if(enabled!==undefined)c[side].matrix_pins.custom_lite=enabled;
    }
    const q=withObs(c,say(c));
    assert.equal(at(q,'0,0').status,'witnessed');
    assert.deepEqual(q.matrices.baseline.issues,[]);
    assert.deepEqual(q.matrices.candidate.issues,[]);
  }
});
test('a retired vacancy cannot bypass a candidate lite custom scanning hold',()=>{
  const c=blank();c.candidate.matrix_pins.custom_lite=true;
  const r=at(withObs(c,say(c,'3,2',{kind:'vacant',cell:null,reviewChanges:true})),'3,2');
  assert.equal(r.after,null);
  assert.equal(r.status,'blocked');
  assert.match(r.reason,/Candidate: Split, direct or custom scanning/);
});
test('rotation, complex ISO-style outlines, encoder and stepped shapes do not become rectangular witnesses',()=>{
  for(const mod of [{r:10},{ry:4},{w2:1},{w:1.25,h:2},{encoder:0},{stepped:true},{decal:true}]){
    const c=blank();Object.assign(records(c)[0],mod);
    assert.equal(at(withObs(c,say(c,'0,0',{reviewChanges:true})),'0,0').status,'blocked');
  }
});
test('stale orphan evidence survives a source change; current unrecognized anchor remains held',()=>{
  const c=blank(),a=say(c,'9,9',{sourceId:'archived'});let q=withObs(c,a);
  assert.equal(at(q,'9,9').status,'stale');assert.equal(at(q,'9,9').before,null);assert.equal(at(q,'9,9').after,null);
  q=withObs(c,say(c,'9,9'));assert.equal(at(q,'9,9').status,'blocked');
});
test('strict concrete variants and finite bounded records; do not resolve aggregate, alias, or missing coordinates',()=>{
  const c=blank();assert.throws(()=>analyze({...c,unitId:''}),/unitId/);assert.throws(()=>analyze({...c,candidateVariant:'LAYOUT_guess'}),/concrete variant/);
  c.candidate.layouts.LAYOUT_all=c.candidate.layouts.LAYOUT_split;assert.throws(()=>analyze({...c,candidateVariant:'LAYOUT_all'}),/aggregate/);
  assert.throws(()=>analyze({...c,observations:[{seat:'00,0'}]}),/canonical/);assert.throws(()=>analyze({...c,observations:[{seat:'0,0',kind:'press',cell:['0','0']}]}),/integer indices/);
  records(c)[0].x=Infinity;assert.throws(()=>analyze(c),/Unusable physical anchor/);
  const b=blank();records(b)[0].w=null;assert.throws(()=>analyze(b),/Invalid key dimensions/);
  const d=blank();d.candidate.layouts.LAYOUT_split.layout=[];assert.throws(()=>analyze(d),/1–512/);
});
test('fingerprints are independent of JSON property order, not array order; SHA-256 matches Node',()=>{
  const c=blank(),q=analyze(c);const f=v=>v&&typeof v==='object'?Array.isArray(v)?v.map(f):Object.fromEntries(Object.keys(v).sort().map(k=>[k,f(v[k])])):v;
  assert.equal(q.fingerprints.candidate,createHash('sha256').update(JSON.stringify(f(c.candidate))).digest('hex'));
  const d={...c,baseline:Object.fromEntries(Object.entries(c.baseline).reverse())};assert.equal(analyze(d).sourceId,q.sourceId);
  for(const s of ['','Key 0.25u 🗝','a'.repeat(65)])assert.equal(sha256(s),createHash('sha256').update(s).digest('hex'));
});
