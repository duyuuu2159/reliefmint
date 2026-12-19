#!/usr/bin/env node
'use strict';
// Open the real offline app; edit a study, reopen its project and compare all geometry.
const fs=require('node:fs'),path=require('node:path'),a=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),{chromium}=require('playwright-core');
const R=require('../src/mesh.js'),F=require('../src/files.js');
const base=path.resolve(__dirname,'..'),entry=pathToFileURL(path.resolve(process.env.STUDIO_PATH||path.join(base,'index.html'))).href;
const dir=path.resolve(process.env.QA_OUT||path.join(base,'.qa','browser'));
const file=n=>path.join(dir,n);
const widths=[320,340,355,356,375,390,411,440,480,540,555,556,590,640,695,696,745,810,890,900,901,912,960,1024,1080,1081,1160,1230,1280,1366,1440,1660];
const errors=[],requests=[];
async function open(browser,touch=false){
  const context=await browser.newContext({viewport:touch?{width:390,height:844}:{width:1440,height:960},
    locale:'zh-CN',hasTouch:touch,isMobile:touch,acceptDownloads:true,offline:true,reducedMotion:'reduce'});
  context.setDefaultTimeout(12000);
  context.on('request',r=>{if(/^https?:|^wss?:/.test(r.url()))requests.push(r.url())});
  const p=await context.newPage();
  p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
  await p.goto(entry);await p.waitForFunction(()=>document.querySelector('#dimensions').textContent.length>3);
  return p;
}
const tick=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r()))));
const screenshot=async(p,n)=>{await tick(p);return p.screenshot({path:file(n+'.png'),fullPage:true,animations:'disabled'})};
const dimensions=p=>p.innerText('#dimensions');
const snapshot=async p=>{await tick(p);return p.locator('#preview').evaluate(el=>el.toDataURL().slice(-18000))};
async function save(p,id,name){
  const [d]=await Promise.all([p.waitForEvent('download'),p.click('#'+id)]);
  a.equal(await d.failure(),null);const f=file(name||d.suggestedFilename());await d.saveAs(f);return fs.readFileSync(f);
}
async function layout(p,w){
  await p.setViewportSize({width:w,height:w<695?860:960});await tick(p);
  const issues=await p.evaluate(()=>{
    const failures=[];
    if(document.body.scrollWidth>innerWidth)failures.push('width');
    const rect=e=>e.getBoundingClientRect();
    for(const n of document.querySelectorAll('.top,.nav,.setting,.material,.upper,.lower,.heading,#qualities,#samples,.actions,#checks,button,.wrap')){
      if(!n.clientWidth)continue;
      if(n.scrollWidth>n.clientWidth+2)failures.push((n.id||n.className||n.tagName)+' clipped '+(n.scrollWidth-n.clientWidth));
      const children=[...n.children].filter(e=>e.clientWidth && e.clientHeight);
      for(let i=1;i<children.length;i++){
        const a=rect(children[i-1]),b=rect(children[i]);
        if(a.left<b.right-2 && a.right>b.left+2 && a.top<b.bottom-2 && a.bottom>b.top+2)failures.push(n.id||n.className||n.tagName);
      }
    }
    const view=rect(document.querySelector('#preview'));
    if(view.height<167 || view.width<220)failures.push('preview too small');
    const unnamed=[...document.querySelectorAll('button,input')].filter(e=>e.clientWidth && !e.textContent.trim() && !e.getAttribute('aria-label') && !e.labels?.length);
    if(unnamed.length)failures.push('missing accessible names');
    return failures;
  });
  a.deepEqual(issues,[],w+' px: '+issues.join(', '));
}
async function desktop(browser){
  const p=await open(browser);
  try{
    a.equal(await dimensions(p),'90 × 60 × 5 mm');
    for(const lang of ['zh-CN','en']){
      a.equal(await p.getAttribute('html','lang'),lang);
      await screenshot(p,lang==='en'?'desktop-en':'desktop-zh');
      for(const w of widths)await layout(p,w);
      await layout(p,1440);await p.click('#language');
    }
    console.log('PASS '+widths.length+' viewports × 2 languages; bounds, labels, canvas and controls');
    const preview=p.locator('#preview');
    const start=await snapshot(p),b=await preview.boundingBox();
    await p.mouse.move(b.x+160,b.y+140);await p.mouse.down();await p.mouse.move(b.x+260,b.y+225,{steps:4});await p.mouse.up();
    a.notEqual(start,await snapshot(p));await p.click('#home');a.equal(start,await snapshot(p));
    await preview.focus();await p.keyboard.press('ArrowDown');a.notEqual(start,await snapshot(p));
    await p.keyboard.press('+');a.equal(await p.innerText('#sizeDisplay'),'120%');
    await p.keyboard.press('0');a.equal(start,await snapshot(p));
    await p.click('#flat');a.notEqual(start,await snapshot(p));a.ok(await p.isDisabled('#in'));
    await p.click('#mat1');a.notEqual(start,await snapshot(p));await p.click('#mat0');
    a.equal(start,await snapshot(p));
    console.log('PASS deterministic CPU raster, mouse orbit, keyboard, reset, zoom, map and finishes');
    await p.click('#more');
    const source=await save(p,'saveJSON');
    const state=F.read(source.toString('utf8')),mesh=R.mesh(state.image,state.options);
    const stl=await save(p,'saveSTL');a.deepEqual(stl,Buffer.from(R.stl(mesh)));
    a.equal(stl.readUInt32LE(80),51072);
    const obj=await save(p,'saveOBJ');a.equal(obj.toString(),R.obj(mesh));
    const map=await save(p,'savePNG'),art=await save(p,'savePhoto');
    a.deepEqual([map.readUInt32BE(16),map.readUInt32BE(20)],[193,129]);
    a.deepEqual([art.readUInt32BE(16),art.readUInt32BE(20)],[1800,1260]);
    await p.keyboard.press('Escape');
    a.deepEqual(await save(p,'stl','direct.stl'),stl);
    console.log('PASS 51,072 triangles; STL and OBJ equal independent Node regeneration; height and preview PNGs');
    await p.fill('#vwidth','120');await p.press('#vwidth','Enter');await tick(p);
    a.equal(await dimensions(p),'120 × 80 × 5 mm');
    await p.click('#undo');await tick(p);a.equal(await dimensions(p),'90 × 60 × 5 mm');
    await p.click('#redo');await tick(p);a.equal(await dimensions(p),'120 × 80 × 5 mm');
    await p.fill('#vwidth','-1');await p.press('#vwidth','Enter');
    a.equal(await p.inputValue('#vwidth'),'120');
    await p.click('label:has(#rim)');await p.click('label:has(#invert)');
    await p.click('#draft');await p.click('#sampleridge');await p.click('#sampleripple');
    await p.press('#depth','ArrowRight');a.equal(await p.inputValue('#vdepth'),'3.3');
    await p.click('#guide');await p.keyboard.press('Escape');
    const revised=F.read((await save(p,'save','revised.json')).toString());
    a.equal(revised.options.width,120);a.equal(revised.options.depth,3.3);a.equal(revised.options.invert,true);
    a.equal(revised.options.rim,false);a.equal(revised.options.quality,'draft');
    await p.setInputFiles('#input',file('panel.reliefmint.json'));
    await p.waitForFunction(()=>document.querySelector('#artName').textContent==='panel.reliefmint.json');
    a.deepEqual(await save(p,'save','reopened.json'),source);
    a.deepEqual(await save(p,'stl','reopened.stl'),stl);
    console.log('PASS parameter validation, history, three studies and exact project + mesh reopen');
    await p.setInputFiles('#input',{name:'bad.json',mimeType:'application/json',buffer:Buffer.from('{}')});
    await p.waitForSelector('#toast.error');a.equal(await p.innerText('#artName'),'panel.reliefmint.json');
    await p.setInputFiles('#input',{name:'bad.jpg',mimeType:'image/jpeg',buffer:Buffer.from('not a bitmap')});
    await p.waitForFunction(()=>document.querySelector('#toast').textContent.includes('无法读取'));
    a.deepEqual(await save(p,'save','after-error.json'),source);
    await p.setInputFiles('#input',path.join(base,'examples/ridges.pgm'));
    await p.waitForFunction(()=>document.querySelector('#artName').textContent==='ridges.pgm');
    const pgm=F.read((await save(p,'save','pgm.json')).toString());
    a.deepEqual(pgm.image,F.pgm(fs.readFileSync(path.join(base,'examples/ridges.pgm'))));
    await p.setInputFiles('#input',file('height.png'));
    await p.waitForFunction(()=>document.querySelector('#artName').textContent==='height.png');
    const png=F.read((await save(p,'save','png.json')).toString());
    a.deepEqual(png.image.data,R.shades(mesh.map));
    const photo=await p.evaluate(()=>{
      const c=document.createElement('canvas');c.width=1100;c.height=880;
      const ctx=c.getContext('2d');ctx.fillStyle='#366abb';ctx.fillRect(0,0,900,880);
      return ['image/jpeg','image/webp'].map(type=>c.toDataURL(type).split(',')[1]);
    });
    for(const [i,ext] of ['jpeg','webp'].entries()){
      const name='pic.'+ext;
      await p.setInputFiles('#input',{name,mimeType:'image/'+ext,buffer:Buffer.from(photo[i],'base64')});
      await p.waitForFunction(name=>document.querySelector('#artName').textContent===name,name);
      const state=F.read((await save(p,'save',ext+'.json')).toString());
      a.deepEqual([state.image.width,state.image.height],[768,614]);
    }
    await p.click('#fine');await tick(p);await p.click('#defaults');a.equal(await p.inputValue('#vblur'),'0.8');
    console.log('PASS atomic invalid inputs, PGM, pixel-exact height PNG, JPEG and WebP scaling, fine preview');
  }finally{await p.context().close()}
}
async function phone(browser){
  const p=await open(browser,true);
  try{
    await screenshot(p,'mobile-zh');
    await p.tap('#sampleridge');await p.tap('#mat2');a.match(await p.innerText('#artName'),/山间/);
    await p.evaluate(()=>scrollTo(0,0));
    const c=await p.context().newCDPSession(p),before=await snapshot(p);
    for(const [type,x] of [['touchStart',115],['touchMove',185],['touchMove',240],['touchEnd',0]]){
      await c.send('Input.dispatchTouchEvent',{type,touchPoints:x?[{x,y:247}]:[]});
    }
    await c.detach();a.notEqual(before,await snapshot(p));await p.tap('#home');
    await p.tap('#more');await layout(p,320);await p.tap('#exports .close');
    await p.tap('#language');a.equal(await p.innerText('#artName').then(s=>s.includes('Highland')),true);
    console.log('PASS phone touch orbit, study selection, export panel and locale switching');
  }finally{await p.context().close()}
}
(async()=>{
  fs.mkdirSync(dir,{recursive:true});
  const browser=await chromium.launch({executablePath:process.env.BROWSER_EXE||undefined,headless:true});
  try{await desktop(browser);await phone(browser);a.deepEqual(requests,[]);a.deepEqual(errors,[]);console.log('PASS no external requests, console errors or page exceptions')}
  finally{await browser.close()}
})().catch(e=>{console.error(String(e.stack||e).slice(0,1200));process.exitCode=1});
