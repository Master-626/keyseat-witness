import {analyze,inspectBoard} from './engine.mjs';
const $=id=>document.getElementById(id),el=(t,s,c)=>{const n=document.createElement(t);if(s!==undefined&&s!==null)n.textContent=String(s);if(c)n.className=c;return n;};
const btn=(s,f,c)=>{const b=el('button',s,c);b.type='button';b.onclick=f;return b;},name=(t,id)=>Object.assign(el(t),{id}),opt=(v,s)=>{const o=el('option',s);o.value=v;return o;};
const statuses={missing:'Not observed',changed:'Review change',blocked:'Blocked',mismatch:'Mismatch',stale:'Stale witness',witnessed:'Witnessed'};
const views={bench:['Switch bench','Check the seat you see against the cell you observed.'],inputs:['Board files','Bind the comparison to a named physical assembly and two explicit variants.'],handoff:['Bench handoff','Take the bench evidence or just the unresolved seats to the next shift.']};
let current=null,report=null,selected='',focusCell=null,dirty=false,example=false,busy=false,newDraft=false;
let sharedUnchosen=false,dir='seat';
const sourceKeys=['baseline','candidate'],coord=c=>Array.isArray(c)?c.join(','):null,label=r=>r.after?.label||r.before?.label||'Unlabelled seat',addr=c=>Array.isArray(c)?'R'+c[0]+' · C'+c[1]:'No cell';
function say(s='',bad=false){const n=$('feedback');n.textContent=s;n.hidden=!s;n.classList.toggle('bad',bad);}
function srcError(s=''){const n=$('source-error');n.textContent=s;n.hidden=!s;}
function go(k){const previous=document.activeElement,wasInView=Object.keys(views).some(v=>$(v).contains(previous));for(const v of Object.keys(views)){$(v).hidden=v!==k;if(v===k)$('tab-'+v).setAttribute('aria-current','page');else $('tab-'+v).removeAttribute('aria-current');}[$('view-title').textContent,$('sub').textContent]=views[k];if(wasInView&&!$(k).contains(previous))$('tab-'+k).focus();if(k==='bench'&&report)wire();}
for(const k of Object.keys(views))$('tab-'+k).onclick=()=>go(k);$('brand').onclick=e=>{e.preventDefault();go('bench');};
function locked(fn){return async(...args)=>{if(busy)return;busy=true;try{await fn(...args);}catch(e){say(e.message+' Current job retained.',true);}finally{busy=false;}};}
function output(file,data,mime='application/json'){const blob=new Blob([typeof data==='string'?data:JSON.stringify(data,null,2)+'\n'],{type:mime}),u=URL.createObjectURL(blob),a=el('a');a.download=file;a.href=u;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),30000);}
function options(k,variants,chosen=''){const s=$(k+'-variant');s.replaceChildren(opt('','Choose a variant…'),...variants.map(v=>opt(v,v)));s.value=variants.includes(chosen)?chosen:'';}
function fillSources(){if(!current)return;newDraft=false;$('title-input').value=current.title;$('unit-input').value=current.unitId;for(const k of sourceKeys){$(k).value=JSON.stringify(current[k],null,2);options(k,report.variants[k],current[k+'Variant']);}srcError();}
function commit(c,r,{keep=null,sample=false,reset=false}={}){current=c;report=r;example=sample;$('job-title').textContent=c.title;$('unit-name').textContent=c.unitId;$('demo-badge').hidden=!sample;
 const row=r.rows.find(x=>x.id===keep)||r.rows.find(x=>x.status==='mismatch')||r.rows.find(x=>x.status!=='witnessed')||r.rows[0];selected=row?.id||'';focusCell=coord(row?.after?.matrix);sharedUnchosen=false;dir='seat';if(reset)fillSources();draw();}
const sample=locked(async(initial=false)=>{if(!initial&&dirty&&!confirm('Replace this job? Save your session first to keep bench observations.'))return;
 const res=await fetch('./examples/case.json',{cache:'no-store'});if(!res.ok)throw Error('Sample job unavailable.');const c=await res.json();commit(c,analyze(c),{sample:true,reset:true});dirty=false;go('bench');say(initial?'':'Sample unit loaded.');});$('demo').onclick=()=>sample();
function focus(r,cell=coord(r.after?.matrix),from='seat'){selected=r.id;focusCell=cell;sharedUnchosen=false;dir=from;draw(true);}
function draw(animate=false){
 const was=document.activeElement,id=was.id,ds={...was.dataset};
 const rows=report.rows,r=rows.find(x=>x.id===selected);$('layout-name').textContent=report.candidateVariant;$('progress').textContent=(report.counts.witnessed||0)+' / '+rows.length+' witnessed';$('seat-picker').replaceChildren(...rows.map(x=>opt(x.id,x.id+' · '+label(x))));$('seat-picker').value=selected;plate(rows);matrix(rows);detail(r);handoff(rows);
 for(const [box,key,val] of [[$('board'),'seat',selected],[$('matrix'),'cell',focusCell]]){const bs=[...box.querySelectorAll('button:not(:disabled)')],entry=bs.find(b=>b.dataset[key]===val)||bs[0];for(const b of bs)b.tabIndex=b===entry?0:-1;}
 if(!was.isConnected){const b=ds.seat?end('seat',ds.seat):ds.cell?end('cell',ds.cell):ds.owner?[...$('aliases').children].find(x=>x.dataset.owner===ds.owner):$(id)||((id==='clear-observation')?$('record'):null);if(b)b.focus({preventScroll:true});}
 updateLink(r);wire(animate);
}
$('seat-picker').onchange=()=>{const r=report.rows.find(x=>x.id===$('seat-picker').value);if(r)focus(r);};
function plate(rows){const b=$('board');b.replaceChildren();b.style.cssText='';
 const geom=rows.map(r=>({r,g:r.after||r.before})).filter(o=>o.g),right=Math.max(...geom.map(({g})=>g.x+g.w)),bottom=Math.max(...geom.map(({g})=>g.y+g.h)),left=Math.min(...geom.map(({g})=>g.x)),top=Math.min(...geom.map(({g})=>g.y)),w=right-left,h=bottom-top;
 if(!geom.length||!(w>0&&h>0)||w>44||h>16){b.append(el('p','Layout envelope not drawable at bench scale. Select a named anchor from Seat inspection.','diagram-note'));return;}
 b.style.width='min(100%, '+(w*66)+'px)';b.style.aspectRatio=w+' / '+h;
 for(const {r,g} of geom){const x=btn('',()=>focus(r),'key'+(!r.after?' retired':''));x.dataset.seat=r.id;x.dataset.status=r.status;x.dataset.changed=String(!!r.changes.length);x.setAttribute('aria-pressed',String(r.id===selected));
  const unscaled=r.issues.some(s=>/rotat|ISO-style|nonrectangular|unsupported/i.test(s));x.setAttribute('aria-label',label(r)+', anchor '+r.id+', '+statuses[r.status]+(unscaled?', approximate anchor only':''));
  x.title=x.getAttribute('aria-label');Object.assign(x.style,{left:(100*(g.x-left)/w)+'%',top:(100*(g.y-top)/h)+'%',width:'calc('+100*(unscaled?Math.min(1,g.w):g.w)/w+'% - 3px)',height:'calc('+100*(unscaled?Math.min(1,g.h):g.h)/h+'% - 3px)'});x.append(el('strong',label(r)),el('small',unscaled?'Anchor only':!r.after?'Retired':g.matrix?g.matrix.join(' · '):'?'));b.append(x);}
}
function matrix(rows){const n=$('matrix'),a=$('aliases'),map=new Map();n.replaceChildren();a.replaceChildren();a.className='';const {rows:rr,cols:cc}=report.matrix;$('matrix-size').textContent=rr+' × '+cc;
 for(const r of rows)for(const d of r.afterEntries||[r.after]){const c=coord(d?.matrix);if(!c)continue;if(!map.has(c))map.set(c,[]);if(!map.get(c).includes(r))map.get(c).push(r);}
 const make=(id,compact)=>{const rs=map.get(id)||[],b=btn(compact?'R'+id.replace(',',' C'):rs.length?String(rs.length===1?'●':rs.length+'!'):'—',()=>{focusCell=id;sharedUnchosen=rs.length>1;if(rs.length===1)selected=rs[0].id;dir='cell';draw(true);},'cell'+(rs.length?' used':'')+(rs.length>1?' dupe':''));b.dataset.cell=id;b.disabled=!rs.length;b.setAttribute('aria-label','Cell '+id+' · '+(rs.map(label).join(', ')||'No declared seat'));b.title=b.getAttribute('aria-label');b.setAttribute('aria-pressed',String(focusCell===id));return b;};
 if(rr*cc<=192&&cc<=18){n.style.gridTemplateColumns='auto repeat('+cc+',minmax(34px,1fr))';n.append(el('span','R/C','mini-head'));for(let c=0;c<cc;c++)n.append(el('span','C'+c,'mini-head'));for(let r=0;r<rr;r++){n.append(el('span','R'+r,'mini-head'));for(let c=0;c<cc;c++)n.append(make(r+','+c,false));}}
 else{n.style.gridTemplateColumns='repeat(4, auto)';for(const k of map.keys())n.append(make(k,true));}
 const matches=map.get(focusCell)||[];if(matches.length>1){a.className='alias';a.append(el('b','Shared cell: inspect each assignment. '));for(const r of matches){const b=btn(label(r)+' ('+r.id+')',()=>focus(r,focusCell,'cell'));b.dataset.owner=r.id;a.append(b);}}
}
const end=(which,value)=>[...$(which==='seat'?'board':'matrix').querySelectorAll('button')].find(b=>b.dataset[which]===value),reduced=matchMedia('(prefers-reduced-motion: reduce)');
function updateLink(r){
 const key=end('seat',selected),cell=end('cell',focusCell),owners=r?.afterEntries||[r?.after],has=!!r&&owners.some(g=>g&&coord(g.matrix)===focusCell);
 $('trace-seat').disabled=!key||sharedUnchosen;$('trace-cell').disabled=!cell||cell.disabled;
 let t;if(sharedUnchosen)t='Shared cell '+addr(focusCell.split(',').map(Number))+': choose an owner above to see its declared link.';
 else if(!r)t='No anchor selected.';else if(!r.after)t='Retired anchor '+r.id+': no cell in the selected candidate layout.';
 else if(!has||!focusCell)t='Anchor '+r.id+': no usable declared address for this selection.';
 else t='Declared link: '+label(r)+' at '+r.id+' ↔ '+addr(focusCell.split(',').map(Number))+'.'+(r.issues.length?' Declaration has a hold.':'')+' Not a bench reading.';
 $('link-fact').textContent=t;
}
// The overlay follows the real endpoints, not a simulated press. No animation runs at idle.
function wire(animate=false){
 const svg=$('wire'),base=$('wire-base'),pulse=$('wire-pulse'),seatButton=end('seat',selected),cellButton=end('cell',focusCell);
 const stop=()=>pulse.getAnimations().forEach(a=>a.cancel());
 const hide=()=>{stop();svg.style.display='none';svg.dataset.connected='false';};
 if(!report||$('bench').hidden||sharedUnchosen||!seatButton||!cellButton||cellButton.disabled)return hide();
 const r=report.rows.find(r=>r.id===selected);if(!(r?.afterEntries||[r?.after]).some(s=>s&&coord(s.matrix)===focusCell))return hide();
 const box=svg.parentElement.getBoundingClientRect(),a=seatButton.getBoundingClientRect(),b=cellButton.getBoundingClientRect(),visible=$('matrix').parentElement.getBoundingClientRect();
 if(!box.width||b.x<visible.x-1||b.right>visible.right+1||b.top<visible.top-1||b.bottom>visible.bottom+1)return hide();
 const x=a.right-box.left-3,y=a.bottom-box.top-1,X=b.left-box.left+b.width*.5,Y=b.top-box.top+1;
 const edge=Math.min(box.width-7,Math.max($('board').getBoundingClientRect().right,$('matrix').getBoundingClientRect().right)-box.left+14);
 const points=[[x,y],[edge,y],[edge,Y-4],[X,Y-4],[X,Y]];if(dir==='cell')points.reverse();
 const d=points.map(([u,v],i)=>(i?'L':'M')+u.toFixed(1)+' '+v.toFixed(1)).join(' ');for(const path of [base,pulse])path.setAttribute('d',d);
 for(const [id,u,v] of [['source-pin',x,y],['cell-pin',X,Y]]){$(id).setAttribute('cx',u);$(id).setAttribute('cy',v);}
 svg.style.display='block';svg.dataset.connected='true';svg.dataset.from=dir;
 if(animate){stop();if(!reduced.matches)pulse.animate([{strokeDasharray:'0.08 1',strokeDashoffset:0.08,opacity:1},{strokeDasharray:'0.08 1',strokeDashoffset:-1,opacity:1}],{duration:820,easing:'ease-in-out',iterations:1});}
}
function updateGeometry(){wire(false);}
new ResizeObserver(updateGeometry).observe($('wire').parentElement);$('matrix').parentElement.addEventListener('scroll',updateGeometry,{passive:true});$('board').parentElement.addEventListener('scroll',updateGeometry,{passive:true});reduced.addEventListener('change',()=>{if(reduced.matches)$('wire-pulse').getAnimations().forEach(a=>a.cancel());});
for(const which of ['seat','cell'])$('trace-'+which).onclick=()=>{const next=end(which,which==='seat'?selected:focusCell);if(!next)return;dir=which==='seat'?'cell':'seat';next.focus();wire(true);};
// Keyboard handling is confined to these two navigation groups; form fields and the rest of the page are untouched.
for(const [box,field] of [[$('board'),'seat'],[$('matrix'),'cell']])box.addEventListener('keydown',e=>{
 const src=e.target.closest('button');if(!src||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||!['Home','End','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
 e.preventDefault();const all=[...box.querySelectorAll('button:not(:disabled)')];let next;
 if(e.key==='Home'||e.key==='End')next=all[e.key==='Home'?0:all.length-1];
 else{const [a,b]=src.dataset[field].split(',').map(Number),horizontal=e.key==='ArrowLeft'||e.key==='ArrowRight',sign=['ArrowUp','ArrowLeft'].includes(e.key)?-1:1;
  const [u,v]=field==='cell'?[b,a]:[a,b];const scored=all.filter(x=>x!==src).map(btn=>{const [a,b]=btn.dataset[field].split(',').map(Number),[x,y]=field==='cell'?[b,a]:[a,b],along=(horizontal?x-u:y-v)*sign,across=Math.abs(horizontal?y-v:x-u);return {btn,along,across};})
   .filter(z=>z.along>0&&(field!=='cell'||z.across===0)).sort((x,y)=>(x.across===0?0:1)-(y.across===0?0:1)||((x.along+2*x.across)-(y.along+2*y.across))||x.across-y.across);next=scored[0]?.btn;}
 if(next&&next!==src){const value=next.dataset[field];next.click();end(field,value)?.focus();}
});
function part(s,t){const p=el('div',null,'part');p.append(el('small',t),el('strong',s?addr(s.matrix):'Absent'),el('span',s?(s.w+' × '+s.h+' u · array #'+s.index):'Not in this selection'));return p;}
function labelled(t,i){const l=el('label',t);l.append(i);return l;}
function detail(r){const n=$('inspection');n.replaceChildren();if(!r){n.append(el('p','No declared seat to inspect.'));return;}const d=el('div',null,'detail'),top=el('div',null,'rowtitle');top.append(el('h3',label(r)),el('span',statuses[r.status]||r.status,'badge '+r.status));const path=el('p','Anchor x '+r.x+' · y '+r.y+'  /  layout units','position');
 const parts=el('div',null,'parts');parts.append(part(r.before,'Reference declaration'),part(r.after,'Candidate declaration'));const result=name('p','result');result.textContent=r.reason;d.append(top,path,parts,result);
 if(r.changes.length){const c=el('div',r.changes.join(' · '),'path');d.append(c);}
 if(r.observations?.length){const h=el('div',null,'history');h.append(el('strong','On the bench record'));for(const o of r.observations)h.append(el('p',(o.kind==='press'?addr(o.cell):o.kind)+' · '+(o.reviewer||'Unnamed')+' — '+o.note));d.append(h);}
 const form=el('form',null,'claim'),kind=name('select','kind');kind.append(opt('press','Switch press'),opt('vacant','Visual vacancy'));kind.value=r.after?'press':'vacant';
 const rr=name('input','obs-row'),cc=name('input','obs-col');for(const v of [rr,cc]){v.type='number';v.min='0';v.max='10000';v.step='1';v.placeholder='Enter';}
 const toggle=()=>{for(const v of [rr,cc]){v.disabled=kind.value==='vacant';v.required=!v.disabled;if(v.disabled)v.value='';}};kind.onchange=toggle;toggle();
 const fields=el('div',null,'fields');fields.append(labelled('Observation',kind),labelled('Read row',rr),labelled('Read column',cc));
 const fields2=el('div',null,'fields names'),who=name('input','reviewer'),note=name('input','note');who.maxLength=256;who.required=true;who.placeholder='Name or initials';note.maxLength=2048;note.required=true;note.placeholder='What did you check?';fields2.append(labelled('Reviewer',who),labelled('Bench note',note));form.append(el('h3','Record a bench observation'),el('p','Enter what you saw on this unit. The declared address is never filled in for you.'),fields,fields2);
 const ack=name('input','changes');ack.type='checkbox';const al=el('label',null,'check');al.append(ack,document.createTextNode(' I separately reviewed the listed revision changes.'));al.hidden=!r.changes.length;form.append(al);
 const actions=el('div',null,'claim-action'),save=name('button','record');save.type='submit';save.className='primary';save.textContent=r.observations?.length?'Replace observation':'Record observation';actions.append(save);
 if(r.observations?.length){const clear=btn('Clear record',()=>{if(!confirm('Remove all observations for this physical seat?'))return;saveObs(r,null);});clear.id='clear-observation';actions.append(clear);}
 form.append(actions);form.onsubmit=e=>{e.preventDefault();if(!who.value.trim()||!note.value.trim()){say('Enter a named reviewer and a bench note.',true);return;}
 const o={seat:r.id,sourceId:report.sourceId,kind:kind.value,cell:kind.value==='press'?[Number(rr.value),Number(cc.value)]:null,reviewer:who.value.trim(),note:note.value.trim(),reviewChanges:ack.checked};
 saveObs(r,o);};
 const raw=el('details',null,'raw');raw.id='full-evidence';raw.append(el('summary','Inspect complete anchor evidence'));raw.ontoggle=()=>{if(raw.open&&!raw.querySelector('pre'))raw.append(el('pre',JSON.stringify({sourceId:report.sourceId,...r},null,2)));};d.append(form,raw);n.append(d);
}
function saveObs(r,o){try{const obs=(current.observations||[]).filter(x=>x.seat!==r.id);if(o)obs.push(o);const c={...current,observations:obs},res=analyze(c);commit(c,res,{sample:example,keep:r.id});dirty=true;say(o?'Observation saved · '+statuses[res.rows.find(x=>x.id===r.id).status]+'.':'Seat observation cleared.');}catch(e){say(e.message+' Previous evidence retained.',true);}}
function handoff(rows){const open=rows.filter(r=>r.status!=='witnessed');$('open-count').textContent=open.length+' unresolved / '+rows.length+' seats';const list=$('queue');list.replaceChildren();
 for(const r of open){const li=el('li'),b=btn(r.id,()=>{go('bench');focus(r);});li.append(b,document.createTextNode(label(r)+' · '+statuses[r.status]+' — '+r.reason));list.append(li);}
 if(!open.length)list.append(el('li','No open seats in this audit. This is not a hardware certification.'));}
function parse(s){return JSON.parse(s.replace(/^\uFEFF/,''));}
function discover(k){const doc=parse($(k).value);const v=inspectBoard(doc).variants;options(k,v,$(k+'-variant').value);return doc;}
for(const k of sourceKeys){$(k).oninput=()=>{options(k,[]);srcError();};$(k+'-file').onchange=locked(async()=>{const f=$(k+'-file').files[0];$(k+'-file').value='';if(!f)return;if(f.size>10*1024*1024)throw Error('Board file exceeds 10 MiB.');const text=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer()),obj=parse(text),v=inspectBoard(obj).variants;$(k).value=text;options(k,v);srcError();say(f.name+' loaded. Select the actual variant.');});}
$('read-variants').onclick=()=>{try{const vs=sourceKeys.map(k=>inspectBoard(parse($(k).value)).variants);sourceKeys.forEach((k,i)=>options(k,vs[i],$(k+'-variant').value));srcError();say('Variants read. Choose the actual reference and candidate, then compare.');}catch(e){srcError('Draft error: '+e.message+' Current job retained.');}};
$('revert').onclick=()=>{fillSources();say('Draft reverted to the open job.');};
$('new-job').onclick=()=>{newDraft=true;for(const k of sourceKeys){$(k).value='';options(k,[]);}$('title-input').value='';$('unit-input').value='';srcError();say('New job draft. Import both boards. The current job stays open until comparison succeeds.');$('title-input').focus();};
$('source-form').onsubmit=e=>{e.preventDefault();try{const c={title:$('title-input').value.trim(),unitId:$('unit-input').value.trim(),observations:[]};for(const k of sourceKeys){c[k]=parse($(k).value);c[k+'Variant']=$(k+'-variant').value;}let res=analyze(c);const changed=newDraft||res.sourceId!==report?.sourceId;
 if(changed&&current?.observations?.length&&!confirm('The selected assembly or board definitions changed. Discard the current observations and start a new witness set?'))return;
 if(!changed){c.observations=current.observations||[];res=analyze(c);}commit(c,res,{sample:!changed&&example,reset:true});dirty=dirty||changed;go('bench');say(changed?'New assembly comparison. Previous observations were not transferred.':'Same comparison retained with its observations.');}catch(e){srcError('Draft not applied. '+e.message+' Open job retained.');}};
$('export-case').onclick=()=>{if(current)output('keyseat-case.json',current);};$('export-report').onclick=()=>{if(report)output('keyseat-evidence.json',{format:'keyseat-evidence',version:1,...report});};
$('save-session').onclick=()=>{if(!report)return;output('keyseat-session.json',{format:'keyseat-session',version:1,sourceId:report.sourceId,auditId:report.auditId,case:current});dirty=false;say('Session download requested. Keep the file to resume.');};
const csv=v=>{let s=String(v??'');if(/^\s*[=+@-]|^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};
$('case-file').onchange=locked(async()=>{
 const f=$('case-file').files[0];$('case-file').value='';if(!f)return;if(f.size>40*1024*1024)throw Error('Case exceeds 40 MiB.');
 let data;try{data=parse(new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer()));}catch{throw Error('Invalid UTF-8 CLI case JSON.');}
 if(!data||Array.isArray(data)||typeof data!=='object'||data.format||data.case)throw Error('Open CLI case needs a raw case, not a session or report. Use Open session for a bound job.');
 if(Object.keys(data).some(k=>k.endsWith('File')))throw Error('External file references are not followed. Use a standalone case with embedded definitions.');
 const allowed=new Set(['title','unitId','baselineVariant','candidateVariant','baseline','candidate','observations']);
 if(Object.keys(data).some(k=>!allowed.has(k)))throw Error('Unsupported case fields. Use a standalone bench-sheet case.');
 const c={...data,observations:data.observations??[]},r=analyze(c);
 if(dirty&&!confirm('Replace this unsaved job with the standalone CLI case?'))return;commit(c,r,{reset:true});dirty=false;go('bench');say('CLI case opened. Observations re-evaluated against the embedded boards and unit.');
});
$('export-open').onclick=()=>{if(!report)return;const out=[['unit','seat','label','status','reason','before_matrix','after_matrix','observations_json','source_id','audit_id']];for(const r of report.rows.filter(r=>r.status!=='witnessed'))out.push([current.unitId,r.id,label(r),r.status,r.reason,coord(r.before?.matrix),coord(r.after?.matrix),JSON.stringify(r.observations),report.sourceId,report.auditId]);output('keyseat-unresolved.csv','\uFEFF'+out.map(row=>row.map(csv).join(',')).join('\r\n'),'text/csv;charset=utf-8');};
$('session-file').onchange=locked(async()=>{const f=$('session-file').files[0];$('session-file').value='';if(!f)return;if(f.size>40*1024*1024)throw Error('Session exceeds 40 MiB.');let s;try{s=parse(await f.text());}catch{throw Error('Invalid session JSON.');}if(s?.format!=='keyseat-session'||s.version!==1||!s.case||!Array.isArray(s.case.observations))throw Error('Not a version 1 Keyseat Witness session.');const r=analyze(s.case);if(r.sourceId!==s.sourceId||r.auditId!==s.auditId)throw Error('Session fingerprint mismatch.');if(dirty&&!confirm('Replace this unsaved bench job with the selected session?'))return;commit(s.case,r,{reset:true});dirty=false;go('bench');say('Session restored; source and audit fingerprints checked.');});
window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue='';}});go('bench');await sample(true);
