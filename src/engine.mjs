/** Keyseat Witness: compare selected physical variants and bind independent bench observations. */
const K = [
  0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,
  0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,
  0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,
  0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,
  0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,
  0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,
  0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,
  0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
const rotr = (x,n) => (x >>> n) | (x << (32-n));

/** Synchronous SHA-256 over UTF-8; used identically in file://, workers & Node. */
export function sha256(text) {
  const src = new TextEncoder().encode(text);
  const bytes = new Uint8Array(Math.ceil((src.length+9)/64)*64);
  bytes.set(src); bytes[src.length]=128;
  const dv=new DataView(bytes.buffer);
  dv.setUint32(bytes.length-8,Math.floor(src.length/2**29));
  dv.setUint32(bytes.length-4,src.length*8);
  const h=Uint32Array.from([0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19]);
  const w=new Uint32Array(64);
  for (let offset=0; offset<bytes.length; offset+=64) {
    for(let i=0;i<16;i++) w[i]=dv.getUint32(offset+i*4);
    for(let i=16;i<64;i++){
      const a=w[i-15], b=w[i-2];
      w[i]=(rotr(a,7)^rotr(a,18)^(a>>>3))+w[i-16]+(rotr(b,17)^rotr(b,19)^(b>>>10))+w[i-7];
    }
    let [a,b,c,d,e,f,g,q]=h;
    for(let i=0;i<64;i++){
      const t1=q+(rotr(e,6)^rotr(e,11)^rotr(e,25))+((e&f)^((~e)&g))+K[i]+w[i];
      const t2=(rotr(a,2)^rotr(a,13)^rotr(a,22))+((a&b)^(a&c)^(b&c));
      q=g;g=f;f=e;e=(d+t1)>>>0;d=c;c=b;b=a;a=(t1+t2)>>>0;
    }
    const v=[a,b,c,d,e,f,g,q];
    for(let i=0;i<8;i++) h[i]+=v[i];
  }
  return Array.from(h,n=>n.toString(16).padStart(8,'0')).join('');
}
const bad=msg=>{throw new Error(msg)};
const own=(o,k)=>Object.hasOwn(o,k);
const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const coord=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=256;
const size=x=>typeof x==='number'&&Number.isFinite(x)&&x>0&&x<=32;
const index=x=>Number.isInteger(x)&&x>=0&&x<64;
const count=x=>Number.isInteger(x)&&x>=1&&x<=64;
const pair=x=>Array.isArray(x)&&x.length===2&&x.every(index);
const key=p=>p.join(',');
const seat=(x,y)=>String(x)+','+String(y);
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const field=(s,n,max=256,empty=false)=>{
  if(typeof s!=='string'||s.length>max||s!==s.trim()||(!empty&&!s)||/[\0]/.test(s))bad(n+' must be trimmed text up to '+max+' characters');return s;
};
function canonical(v){
  let visits=0,bytes=0;
  function walk(x,d){if(d>64||++visits>200000)bad('Metadata exceeds supported JSON nesting or element count');
    if(x===null||typeof x==='boolean')return JSON.stringify(x);
    if(typeof x==='number'){if(!Number.isFinite(x))bad('Non-finite metadata number');return JSON.stringify(x);}
    if(typeof x==='string'){if((bytes+=x.length)>4*1024*1024)bad('Metadata exceeds supported text size');return JSON.stringify(x);}
    if(Array.isArray(x))return '['+x.map(a=>walk(a,d+1)).join(',')+']';
    if(!obj(x))bad('Expected JSON data only');
    return '{'+Object.keys(x).sort().map(k=>walk(k,d+1)+':'+walk(x[k],d+1)).join(',')+'}';
  }return walk(v,0);
}
export function inspectBoard(board){
  if(!obj(board)||!obj(board.layouts))bad('Expected standalone QMK keyboard JSON with named layouts');
  const variants=Object.keys(board.layouts);
  if(!variants.length||variants.length>512)bad('Expected 1–512 concrete QMK layout definitions');
  return {variants,keyboard:typeof board.keyboard_name==='string'?board.keyboard_name:''};
}
function matrixBounds(board){
  const issues=[];let rows=null,cols=null;
  const ms=board.matrix_size,pins=board.matrix_pins;
  if(ms!==undefined){
    if(!obj(ms)||!count(ms.rows)||!count(ms.cols))issues.push('Invalid matrix_size: expected 1–64 rows and columns');
    else {rows=ms.rows;cols=ms.cols;}
  }
  if(obj(pins)&&(pins.rows!==undefined||pins.cols!==undefined)){
    if(!Array.isArray(pins.rows)||!Array.isArray(pins.cols)||!count(pins.rows.length)||!count(pins.cols.length))
      issues.push('Incomplete or out-of-range matrix_pins row/column declarations');
    else{
      const a=pins.rows.length,b=pins.cols.length;
      const addresses=[...pins.rows,...pins.cols];
      if(addresses.some(p=>typeof p!=='string'||!p.trim()||p==='NO_PIN')||new Set(addresses).size!==addresses.length)
        issues.push('Missing or repeated GPIO pin in this simple row/column matrix');
      if(rows!==null&&(rows!==a||cols!==b))issues.push('matrix_size conflicts with matrix_pins dimensions');
      if(rows===null){rows=a;cols=b;}
    }
  }
  if(rows===null)issues.push('No supported declared matrix bounds; do not infer them from the highest switch coordinate');
  if(board.split?.enabled===true||board.split===true||board.features?.split===true||pins?.direct!==undefined||board.custom_matrix===true||
    (board.matrix_pins?.custom!==undefined&&board.matrix_pins.custom!==false)||board.features?.custom_matrix===true)
    issues.push('Split, direct or custom scanning is outside this simple matrix bench');
  return {rows,cols,issues};
}
const touching=(a,b)=>a.x<b.x+b.w-1e-9 && b.x<a.x+a.w-1e-9 && a.y<b.y+b.h-1e-9 && b.y<a.y+a.h-1e-9;
function by(list,fn){const map=new Map();for(const x of list){const k=fn(x),l=map.get(k)||[];l.push(x);map.set(k,l);}return map;}
function loadLayout(board,name){
  const {variants}=inspectBoard(board);
  if(!variants.includes(name))bad('Select a concrete variant present in this metadata: '+String(name));
  if(name.toUpperCase()==='LAYOUT_ALL')bad('LAYOUT_all can be an aggregate, not a declared physical build; select a concrete variant');
  const layouts=board.layouts[name]?.layout;
  if(!Array.isArray(layouts)||!layouts.length||layouts.length>512)bad('Selected variant must have 1–512 key records');
  const bounds=matrixBounds(board);
  const list=layouts.map((s,index)=>{
    if(!obj(s)||!coord(s.x)||!coord(s.y))bad('Unusable physical anchor in '+name+' seat index '+index+'; expected x and y in 0–256u');
    const w=s.w??1,h=s.h??1,id=seat(s.x,s.y),issues=[...bounds.issues];
    if(own(s,'w')&&!size(s.w)||own(s,'h')&&!size(s.h))bad('Invalid key dimensions at '+id+' (0 < w,h <= 32u)');
    const matrix=pair(s.matrix)?s.matrix.slice():null;
    if(!matrix)issues.push('Missing or invalid matrix coordinate: two integers in 0–63 required');
    else if(bounds.rows!==null&&(matrix[0]>=bounds.rows||matrix[1]>=bounds.cols))issues.push('Seat matrix coordinate outside declared bounds');
    if(['r','rx','ry'].some(k=>own(s,k)&&s[k]!==0))issues.push('Rotation or pivot unsupported; shown at the unrotated metadata anchor only');
    if(['x2','y2','w2','h2','shape'].some(k=>own(s,k))||(w===1.25&&h===2))
      issues.push('Nonrectangular or ISO-style footprint cannot be verified with this rectangular bench');
    if(own(s,'encoder')||s.decal===true||s.stepped===true)issues.push('Encoder, decal or stepped geometry is not a plain switch seat');
    return {id,x:s.x,y:s.y,w,h,matrix,label:typeof s.label==='string'?s.label:'',index,issues};
  });
  for(const [name,group] of by(list,s=>s.id))if(group.length>1)group.forEach(s=>s.issues.push('Duplicate physical anchor '+name+' in this selected variant'));
  for(const [cell,group] of by(list.filter(s=>s.matrix),s=>key(s.matrix)))if(group.length>1)group.forEach(s=>s.issues.push('Duplicate selected matrix cell '+cell));
  for(let i=0;i<list.length;i++)for(let j=i+1;j<list.length;j++)if(touching(list[i],list[j])){
    list[i].issues.push('Selected rectangles overlap '+list[j].id+' (index '+j+')');
    list[j].issues.push('Selected rectangles overlap '+list[i].id+' (index '+i+')');
  }
  return {list,seats:by(list,s=>s.id),bounds};
}
function observations(c){
  const input=c.observations??[];
  if(!Array.isArray(input)||input.length>2048)bad('Expected up to 2048 explicit bench observations');
  return input.map((o,i)=>{
    if(!obj(o))bad('Invalid observation '+i);
    const id=field(o.seat,'observation seat',64),s=id.split(',').map(Number);
    if(s.length!==2||s.some(x=>!coord(x))||seat(...s)!==id)bad('Observation seat is not a canonical x,y anchor: '+id);
    const kind=field(o.kind,'kind',32,true),sourceId=field(o.sourceId??'','sourceId',128,true);
    const reviewer=field(o.reviewer??'','reviewer',256,true),note=field(o.note??'','note',2048,true);
    // Keep an invalid measurement visible but bounded. Never coerce text to row/column.
    if(o.cell!==null&&o.cell!==undefined&&(!Array.isArray(o.cell)||o.cell.length!==2||o.cell.some(n=>!Number.isInteger(n)||Math.abs(n)>10000)))bad('Observed cell must be a pair of integer indices or null');
    if(own(o,'reviewChanges')&&typeof o.reviewChanges!=='boolean')bad('reviewChanges must be boolean');
    return {seat:id,sourceId,kind,cell:o.cell?.slice()??null,reviewer,note,reviewChanges:o.reviewChanges===true};
  });
}
function delta(b,a){
  if(!b&&!a)return [];
  if(!b)return ['Added seat'];if(!a)return ['Retired anchor'];
  const ds=[];if(!same(b.matrix,a.matrix))ds.push('Matrix address changed');
  if(b.w!==a.w||b.h!==a.h)ds.push('Key envelope changed');
  if(a.index!==b.index)ds.push('Layout array position changed');
  if(a.label!==b.label)ds.push('Reference label changed');
  return ds;
}
export function analyze(c){
  if(!obj(c))bad('Expected a Keyseat Witness case object');
  const title=field(c.title,'title',512),unitId=field(c.unitId,'physical unitId',128);
  const baselineVariant=field(c.baselineVariant,'baselineVariant'),candidateVariant=field(c.candidateVariant,'candidateVariant');
  const variants={baseline:inspectBoard(c.baseline).variants,candidate:inspectBoard(c.candidate).variants};
  const before=loadLayout(c.baseline,baselineVariant),after=loadLayout(c.candidate,candidateVariant);
  const fingerprints={baseline:sha256(canonical(c.baseline)),candidate:sha256(canonical(c.candidate))};
  const sourceId=sha256(canonical(['keyseat-v1',title,unitId,baselineVariant,candidateVariant,fingerprints]));
  const obs=observations(c),auditId=sha256(canonical([sourceId,obs]));
  const seen=by(obs,o=>o.seat),duplicateReadings=new Map();
  for(const [cell,o] of by(obs.filter(o=>o.kind==='press'&&pair(o.cell)&&o.sourceId===sourceId),o=>key(o.cell))){
    const locations=[...new Set(o.map(x=>x.seat))];if(locations.length>1)for(const s of locations){
      const arr=duplicateReadings.get(s)||[];arr.push('One observed cell '+cell+' was claimed at multiple anchors: '+locations.join(' / '));duplicateReadings.set(s,arr);
    }
  }
  const rows=[],counts={missing:0,changed:0,blocked:0,mismatch:0,stale:0,witnessed:0};
  const anchors=[...new Set([...after.seats.keys(),...before.seats.keys(),...seen.keys()])].sort((a,b)=>{
    const [x,y]=a.split(',').map(Number),[u,v]=b.split(',').map(Number);return y-v||x-u;
  });
  for(const id of anchors){
    const old=before.seats.get(id)||[],now=after.seats.get(id)||[],b=old[0]||null,a=now[0]||null;
    const [x,y]=id.split(',').map(Number),entries=seen.get(id)||[],o=entries.length===1?entries[0]:null;
    const changes=delta(b,a),issues=[...new Set([...old.flatMap(s=>s.issues.map(x=>'Baseline: '+x)),...now.flatMap(s=>s.issues.map(x=>'Candidate: '+x))])];
    if(b&&!a&&after.list.some(s=>touching(s,b)))issues.push('Retired envelope overlaps a currently occupied seat; vacancy cannot resolve this geometry');
    if(b&&!a&&after.list.some(s=>s.issues.some(t=>/Rotation|Nonrectangular|stepped geometry/.test(t))))
      issues.push('Unsupported candidate geometry prevents confirming an empty retired area');
    if(b&&!a)issues.push(...after.bounds.issues.map(t=>'Candidate: '+t));
    if(!a&&!b&&(!o||o.sourceId===sourceId))issues.push('Observed anchor does not exist in either selected layout');
    if(entries.length>1)issues.push('Multiple observations at one seat: resolve and replace the record; no last-write-wins');
    issues.push(...(duplicateReadings.get(id)||[]));
    let status='missing',reason='No physical observation recorded for this assembly.';
    if(issues.length){status='blocked';reason=issues.join('; ');}
    else if(o&&o.sourceId!==sourceId){status='stale';reason='Observation belongs to another metadata pair, variant selection or physical assembly.';}
    else if(!o&&changes.length){status='changed';reason='Revision delta needs a new physical observation and explicit change review.';}
    else if(o){
      if(!o.reviewer||!o.note){status='blocked';reason='A named reviewer and physical observation note are required.';}
      else if(a&&(o.kind!=='press'||!pair(o.cell)||o.cell[0]>=after.bounds.rows||o.cell[1]>=after.bounds.cols)){
        status='blocked';reason='An assembled seat requires a pressed-switch observation with a cell inside the candidate matrix.';
      }else if(!a&&(o.kind!=='vacant'||o.cell!==null)){
        status='mismatch';reason='The retired anchor requires a separate visual vacancy check; do not report a matrix press.';
      }else if(a&&!same(a.matrix,o.cell)){status='mismatch';const owners=after.list.filter(s=>same(s.matrix,o.cell)).map(s=>s.id);
        reason='Observed '+key(o.cell)+' instead of '+key(a.matrix)+'. '+(owners.length?'Candidate maps that cell to anchor '+owners.join(' / ')+'.':'That cell has no selected seat.');}
      else if(changes.length&&!o.reviewChanges){status='changed';reason='Bench reading recorded, but the listed revision changes have not been explicitly reviewed.';}
      else {status='witnessed';reason=a?'Named physical press agrees with the declared matrix; this is not a keycode or electrical certification.':'Named visual observation reports no distinct switch at the retired anchor.';}
    }
    counts[status]++;rows.push({id,x,y,before:b,after:a,beforeEntries:old,afterEntries:now,changes,issues,status,reason,observation:o,observations:entries});
  }
  return {title,unitId,baselineVariant,candidateVariant,variants,sourceId,auditId,fingerprints,counts,rows,
    matrix:{rows:after.bounds.rows,cols:after.bounds.cols},matrices:{baseline:before.bounds,candidate:after.bounds},
    basis:'Operator-recorded switch coordinates for one declared physical assembly and selected layout pair. Only axis-aligned rectangular keys on bounded simple matrices are supported. No device, firmware, keycode or electrical test is performed.'};
}

