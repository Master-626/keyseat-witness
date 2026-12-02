'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {spawn,spawnSync}=require('node:child_process'),{createInterface}=require('node:readline'),{tmpdir}=require('node:os'),{chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
async function localServer(){
  const child=spawn(process.execPath,['cli.mjs','serve','--port','0'],{cwd:root,stdio:['ignore','pipe','pipe'],windowsHide:true});
  let log='';child.stderr.on('data',b=>{log+=String(b).slice(0,400)});
  try{const url=await new Promise((resolve,reject)=>{
    const rl=createInterface({input:child.stdout}),timer=setTimeout(()=>done(reject,Error('Local server timeout: '+log)),15000);
    function done(fn,value){clearTimeout(timer);rl.close();fn(value);}
    rl.on('line',line=>{const m=line.match(/http:\/\/127\.0\.0\.1:\d+\//);if(m)done(resolve,m[0]);});
    child.once('error',e=>done(reject,e));child.once('exit',()=>done(reject,Error('Server exited: '+log)));
  });return {child,url};}catch(e){child.kill();throw e;}
}
(async()=>{
  const {child,url}=await localServer();let browser;
  try{
    browser=await chromium.launch(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'});
    const ctx=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true}),p=await ctx.newPage();
    p.setDefaultTimeout(8500);
    const errors=[],bad=[],remote=[],dialogs=[];let accept=true;
    p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});p.on('response',r=>{if(r.status()>=400)bad.push(r.url())});
    p.on('request',r=>{if(!r.url().startsWith(url)&&!r.url().startsWith('blob:')&&!r.url().startsWith('data:'))remote.push(r.url())});
    p.on('dialog',async d=>{dialogs.push(d.message());if(accept)await d.accept();else await d.dismiss()});
    const l=s=>p.locator(s),click=s=>l(s).click(),fill=(s,v)=>l(s).fill(v),pick=(s,v)=>l(s).selectOption(v);
    const msg=t=>p.waitForFunction(t=>document.getElementById('feedback').textContent.includes(t),t);
    const seat=id=>click('#board [data-seat="'+id+'"]'),cell=id=>click('#matrix [data-cell="'+id+'"]');
    const put=(id,file,data)=>l(id).setInputFiles({name:file,mimeType:'application/json',buffer:Buffer.from(data)});
    const dl=async id=>{const [d]=await Promise.all([p.waitForEvent('download'),click(id)]);assert.equal(await d.failure(),null);return fs.readFile(await d.path(),'utf8')};
    const input=async(r,c,who,note,review=false)=>{await fill('#obs-row',String(r));await fill('#obs-col',String(c));await fill('#reviewer',who);await fill('#note',note);if(review)await l('#changes').check();await click('#record');await msg('Observation saved');};
    const fixture=JSON.parse(await fs.readFile(path.join(root,'examples/case.json'),'utf8'));
    await p.goto(url);await l('#board [data-seat]').first().waitFor();assert.equal(await l('#board button').count(),10);assert.match(await l('#progress').innerText(),/1 \/ 10/);
    assert.equal(await l('#seat-picker').inputValue(),'1,0');assert.match(await l('#inspection .badge').innerText(),/Mismatch/);
    assert.equal(await l('#obs-row').inputValue(),'');assert.equal(await l('#obs-col').inputValue(),'');
    if(process.env.KEYSEAT_QA_SCREENSHOT)await p.screenshot({path:process.env.KEYSEAT_QA_SCREENSHOT});
    const active=()=>p.evaluate(()=>({id:document.activeElement.id,seat:document.activeElement.dataset.seat,cell:document.activeElement.dataset.cell}));
    const route=()=>p.evaluate(()=>{const svg=document.getElementById('wire'),line=document.getElementById('wire-base'),box=svg.parentElement.getBoundingClientRect(),s=document.querySelector('#board [aria-pressed=true]').getBoundingClientRect(),c=document.querySelector('#matrix [aria-pressed=true]').getBoundingClientRect();
      const pts=[line.getPointAtLength(0),line.getPointAtLength(line.getTotalLength())].map(pt=>({x:pt.x+box.x,y:pt.y+box.y}));if(svg.dataset.from==='cell')pts.reverse();
      const contains=(r,p)=>p.x>=r.left-1&&p.x<=r.right+1&&p.y>=r.top-1&&p.y<=r.bottom+1;return svg.dataset.connected==='true'&&contains(s,pts[0])&&contains(c,pts[1]);});
    await l('#tab-handoff').focus();await p.keyboard.press('Tab');assert.equal((await active()).seat,'1,0');
    await p.keyboard.press('ArrowRight');assert.equal((await active()).seat,'2,0');assert.equal(await l('#seat-picker').inputValue(),'2,0');
    assert(await route(),'Wire endpoints must hit the actual selected seat and declared matrix cell');
    assert(await l('#wire-pulse').evaluate(e=>e.getAnimations().some(a=>a.effect.getTiming().iterations===1)),'One-shot directional interaction');
    await p.keyboard.press('Tab');assert.equal((await active()).cell,'0,1');await p.keyboard.press('Home');assert.equal((await active()).cell,'0,0');assert.equal(await l('#seat-picker').inputValue(),'0,0');
    assert.equal(await l('#wire').getAttribute('data-from'),'cell');assert(await route());await p.keyboard.press('ArrowDown');assert.equal((await active()).cell,'1,0');
    await l('#trace-seat').focus();await p.keyboard.press('Enter');assert.equal((await active()).seat,'0,1');
    await p.keyboard.press('End');assert.equal((await active()).seat,'3,2');assert.match(await l('#link-fact').innerText(),/Retired anchor/);assert(await l('#trace-cell').isDisabled());assert.equal(await l('#wire').getAttribute('data-connected'),'false');
    await p.keyboard.press('Home');assert.equal((await active()).seat,'0,0');await p.keyboard.press('ArrowRight');assert.equal((await active()).seat,'1,0');
    const relation=await l('#link-fact').innerText();await p.emulateMedia({reducedMotion:'reduce'});await cell('0,2');
    assert.equal(await l('#link-fact').innerText(),relation);assert(await route());assert.equal(await l('#wire-pulse').evaluate(e=>e.getAnimations().length),0);
    await l('#note').focus();await p.keyboard.press('ArrowLeft');assert.equal((await active()).id,'note');assert.equal(await l('#seat-picker').inputValue(),'1,0');await p.emulateMedia({reducedMotion:'no-preference'});
    console.log('ok - keyboard group entry and focus continuity; geometry-aware arrows/Home/End and cross-focus; actual endpoint path, one-shot direction in both directions, reduced-motion parity, no global form interception');
    await cell('0,0');assert.equal(await l('#seat-picker').inputValue(),'0,0');assert.equal(await l('#obs-row').inputValue(),'');
    await cell('0,2');assert.equal(await l('#seat-picker').inputValue(),'1,0');await input(0,2,'Rin','Checked the marked stem with a separate bench reader.');
    assert.equal(await l('#inspection .badge').innerText(),'Review change');await input(0,2,'Rin','Swapped addresses reviewed and observed at the switch.',true);
    assert.equal(await l('#inspection .badge').innerText(),'Witnessed');await click('#full-evidence summary');assert.match(await l('#full-evidence pre').innerText(),/"seat": "1,0"/);
    await seat('3,2');assert.equal(await l('#kind').inputValue(),'vacant');assert(await l('#obs-row').isDisabled());await fill('#reviewer','Rin');await fill('#note','No switch at the former right-hand anchor.');await l('#changes').check();await click('#record');await msg('Observation saved');
    assert.equal(await l('#inspection .badge').innerText(),'Witnessed');await click('#tab-handoff');
    const report=JSON.parse(await dl('#export-report')),raw=JSON.parse(await dl('#export-case')),session=JSON.parse(await dl('#save-session')),csv=await dl('#export-open');
    assert.equal(report.counts.witnessed,3);assert.equal(raw.unitId,'PAD-07');assert.equal(raw.observations.find(o=>o.seat==='3,2').cell,null);assert(!csv.includes('"3,2"'));assert(csv.includes('"1,1"'));
    assert.equal(session.auditId,report.auditId);assert.deepEqual(session.case,raw);console.log('ok - layout↔matrix inspection, independent press entry, remap acknowledgement, visual vacancy, unresolved-only handoff, CLI case and bound session');
    await click('#tab-bench');await seat('1,0');await click('#clear-observation');await msg('observation cleared');assert.equal(await l('#inspection .badge').innerText(),'Review change');
    await click('#tab-handoff');await put('#session-file','return.json',JSON.stringify(session));await msg('Session restored');await seat('1,0');assert.match(await l('.history').innerText(),/Rin/);
    await click('#tab-handoff');const stale=structuredClone(session);stale.case.unitId='ANOTHER';await put('#session-file','tampered.json',JSON.stringify(stale));await msg('fingerprint mismatch');await put('#session-file','bad.json','{');await msg('Invalid session JSON');
    assert.deepEqual(JSON.parse(await dl('#export-report')),report);
    await click('#tab-inputs');await put('#candidate-file','invalid.json','{');await msg('Current job retained');await fill('#candidate','{');await click('#read-variants');
    assert.match(await l('#source-error').innerText(),/Current job retained/);await click('#revert');assert.equal(await l('#candidate-variant').inputValue(),'LAYOUT_split');
    await pick('#candidate-variant','LAYOUT_wide');accept=false;await click('#compare');assert(await l('#inputs').isVisible());accept=true;await click('#compare');await msg('not transferred');
    await click('#tab-handoff');let revised=JSON.parse(await dl('#export-case'));assert.deepEqual(revised.observations,[]);assert.equal(revised.candidateVariant,'LAYOUT_wide');assert.notEqual((JSON.parse(await dl('#export-report'))).sourceId,report.sourceId);
    console.log('ok - remove and restore a witness, retain live job on stale session and malformed metadata, cancelled variant change, confirmed change clears all observations');
    await click('#tab-inputs');await click('#new-job');assert.equal(await l('#unit-input').inputValue(),'');await fill('#unit-input','TEST-2');await fill('#title-input','Second assembly');
    const changed=structuredClone(fixture.candidate),layout=changed.layouts.LAYOUT_split.layout;layout[1].matrix=layout[0].matrix.slice();layout[0].label='<b>literal</b>';
    await put('#baseline-file','reference.json','\uFEFF'+JSON.stringify(fixture.baseline));await msg('reference.json loaded');
    await put('#candidate-file','candidate.json',JSON.stringify(changed));await msg('candidate.json loaded');assert.equal(await l('#candidate-variant').inputValue(),'');
    await pick('#baseline-variant','LAYOUT_split');await pick('#candidate-variant','LAYOUT_split');await click('#compare');await msg('not transferred');await cell('0,0');
    assert.equal(await l('#aliases button').count(),2);await l('#aliases button').first().click();assert.equal(await l('#inspection .badge').innerText(),'Blocked');assert.match(await l('#result').innerText(),/Duplicate selected matrix cell/);
    assert.match(await l('#board [data-seat="0,0"]').innerText(),/<b>literal<\/b>/);assert.equal(await l('#board [data-seat="0,0"] strong b').count(),0);
    await input(0,0,'Quinn','Duplicate declaration remains on the intake.');assert.equal(await l('#inspection .badge').innerText(),'Blocked');
    await click('#tab-handoff');assert.equal((JSON.parse(await dl('#export-case'))).unitId,'TEST-2');
    // Complete a native blind worksheet outside the browser. Import the wrong reading rather than replacing it with the design value.
    const dir=await fs.mkdtemp(path.join(tmpdir(),'keyseat-roundtrip-')),file=k=>path.join(dir,k),run=(script,args)=>{const x=spawnSync(process.execPath,[path.join(root,script),...args],{encoding:'utf8',cwd:dir});assert.equal(x.status,0,x.stderr);return x.stdout;};
    const names=['seed.json','blank.tsv','filled.tsv','returned.json','corrected.json'];
    try{const fresh={...fixture,observations:[]};await fs.writeFile(file('seed.json'),JSON.stringify(fresh));run('tools/bench-sheet.mjs',[file('seed.json'),file('blank.tsv')]);
      const tsv=await fs.readFile(file('blank.tsv'),'utf8');assert(tsv.includes('1,0\t\t\t\t\t\t'));await fs.writeFile(file('filled.tsv'),tsv.replace('1,0\t\t\t\t\t\t','1,0\tpress\t0\t1\tTess\tRead from labelled physical unit.\tyes'));
      assert.match(run('tools/bench-sheet.mjs',[file('seed.json'),'--apply',file('filled.tsv'),file('returned.json')]),/mismatch/);
      await put('#case-file','external.json',JSON.stringify({...fresh,candidateFile:'https://invalid.example/board'}));await msg('External file references');assert.equal(JSON.parse(await dl('#export-case')).unitId,'TEST-2');
      await put('#case-file','session.json',JSON.stringify(session));await msg('needs a raw case');await put('#session-file','raw.json',JSON.stringify(fresh));await msg('Not a version 1');
      await l('#case-file').setInputFiles(file('returned.json'));await msg('CLI case opened');assert.equal(await l('#seat-picker').inputValue(),'1,0');assert.equal(await l('.badge').innerText(),'Mismatch');assert.match(await l('.history').innerText(),/Tess/);
      assert.equal(await l('#obs-col').inputValue(),'');await input(0,2,'Tess','Reread on the same assembly and reviewed the swap.',true);assert.equal(await l('.badge').innerText(),'Witnessed');assert.equal((await active()).id,'record');
      await click('#tab-handoff');await fs.writeFile(file('corrected.json'),await dl('#export-case'));const checked=JSON.parse(run('cli.mjs',['audit',file('corrected.json')]));assert.equal(checked.rows.find(r=>r.id==='1,0').status,'witnessed');
      assert.deepEqual(checked.rows.find(r=>r.id==='1,0').observation.cell,[0,2]);assert.equal(checked.sourceId,report.sourceId);
    }finally{for(const n of names)await fs.rm(file(n),{force:true});await fs.rmdir(dir);}
    console.log('ok - CLI blind TSV --apply wrong address -> raw case import -> human correction -> CLI audit pass for that seat; external refs and envelope confusion rejected without changing current unit');
    await p.emulateMedia({reducedMotion:'reduce'});for(const width of [320,375,1024,320]){await p.setViewportSize({width,height:812});for(const tab of ['bench','inputs','handoff']){await click('#tab-'+tab);assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Overflow at '+width+'px: '+tab);}
      await click('#tab-bench');await cell('0,2');assert(await route(),'Live route after resize to '+width);assert.equal(await l('#wire-pulse').evaluate(e=>e.getAnimations().length),0);}
    if(process.env.KEYSEAT_NARROW_SCREENSHOT)await p.screenshot({path:process.env.KEYSEAT_NARROW_SCREENSHOT,fullPage:true});
    assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);assert.deepEqual(bad,[]);assert(dialogs.some(s=>s.includes('observations')));
    console.log('ok - new physical unit, strict native JSON selections, shared-cell owners and held records, literal label rendering, phone layout, no external requests or page errors');
  }finally{if(browser)await browser.close();child.kill();}
})().catch(e=>{console.error(e);process.exitCode=1});
