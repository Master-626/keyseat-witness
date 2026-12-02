'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {spawn}=require('node:child_process'),{createInterface}=require('node:readline'),{chromium}=require('playwright');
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
    await p.setViewportSize({width:375,height:812});for(const tab of ['bench','inputs','handoff']){await click('#tab-'+tab);assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Overflow at 375px: '+tab);}
    assert.deepEqual(errors,[]);assert.deepEqual(remote,[]);assert.deepEqual(bad,[]);assert(dialogs.some(s=>s.includes('observations')));
    console.log('ok - new physical unit, strict native JSON selections, shared-cell owners and held records, literal label rendering, phone layout, no external requests or page errors');
  }finally{if(browser)await browser.close();child.kill();}
})().catch(e=>{console.error(e);process.exitCode=1});
