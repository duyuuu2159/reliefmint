(() => {
  'use strict';
  const R=window.Relief,F=window.MintFiles,D=window.MintRender,study=window.MintStudies;
  const $=id=>document.getElementById(id);
  const canvas=$('preview');
  const make=(tag,cls='',label='')=>{const e=document.createElement(tag);e.className=cls;e.textContent=label;return e};
  const title=(e,text)=>{e.title=text;e.setAttribute('aria-label',text)};
  const linkedLocale = new URLSearchParams(location.search).get("lang")?.toLowerCase();
  const linkedLanguage = ["zh", "zh-cn", "zh-hans"].includes(linkedLocale) ? "zh"
    : linkedLocale === "en" ? "en" : null;
  let zh=linkedLanguage ? linkedLanguage === 'zh' : navigator.language.startsWith('zh');
  const t=(a,b)=>zh?b:a;
  const captions=[...document.querySelectorAll('[data-cn]')].map(e=>[e,e.textContent,e.dataset.cn]);
  const controls={width:['Width','宽度','mm',1],base:['Base thickness','底厚','mm',.1],
    depth:['Relief depth','浮雕深度','mm',.1],blur:['Smoothing','平滑','px',.1],gamma:['Gamma','伽马','γ',.05]};
  const presets={moon:['Moonfall','鲸跃月夜'],ridge:['Highland','山间松林'],ripple:['Interference','交叠涟漪']};
  const finishes=[['Chalk','石膏白'],['Jade','青玉'],['Copper','赤铜'],['Slate','板岩']];
  const labels={home:['Reset view','重置视角'],more:['More export formats','更多导出格式'],in:['Zoom in','放大'],
    out:['Zoom out','缩小'],sizeDisplay:['Actual preview scale','原始预览缩放'],undo:['Undo','撤销'],redo:['Redo','重做'],
    input:['Open image or project','打开图片或工程'],preview:['Relief preview; drag to rotate','浮雕预览，拖动旋转']};
  const samples={};
  let state,model,past=[],future=[],pending=null,flat=false,cam={...D.camera},drag=null;
  let drawId=0,updateGeometry=false,timer,readSequence=0;
  const nice=v=>Number(v.toFixed(2)).toString();
  function toast(s,error=false){
    clearTimeout(timer);const n=$('toast');n.textContent=s;n.classList.toggle('error',error);n.hidden=false;
    timer=setTimeout(()=>{n.hidden=true},error?6400:2800);
  }
  function translate(){
    document.documentElement.lang=t('en','zh-CN');
    document.title='ReliefMint · '+t('Image to printable relief','图片转浮雕');
    $('language').textContent=t('中文','EN');
    for(const [e,en,cn] of captions)e.textContent=t(en,cn);
    for(const [id,name] of Object.entries(labels))title($(id),t(...name));
    for(const [key,[en,cn]] of Object.entries(controls)){
      $('caption'+key).textContent=t(en,cn);title($('v'+key),t(en,cn));
      title($(key),t(en,cn));
    }
    for(const [key,name] of Object.entries(presets))$('label'+key).textContent=t(...name);
    finishes.forEach((f,i)=>title($('mat'+i),t(...f)));
    document.querySelectorAll('.close').forEach(e=>title(e,t('Close','关闭')));
  }
  function createUI(){
    for(const [key,def] of Object.entries(controls)){
      const [min,max]=R.range[key];
      const field=make('div','field'),setting=make('div','setting'),box=make('div','box');
      const name=make('label');name.htmlFor='v'+key;name.id='caption'+key;
      const range=make('input'),num=make('input');
      range.type='range';range.id=key;num.type='number';num.id='v'+key;
      for(const e of [range,num]){e.min=min;e.max=max;e.step=def[3]}
      num.inputMode='decimal';
      range.oninput=()=>{
        if(!pending)pending=state;
        state={...state,options:{...state.options,[key]:Number(range.value)}};
        showField(key);request(true);
      };
      range.onchange=range.onblur=()=>commitPending();
      num.onchange=()=>{
        const v=num.valueAsNumber;
        if(!Number.isFinite(v) || v<min || v>max){
          toast(t('Choose a value from ','输入范围：')+min+' – '+max,true);showField(key);return;
        }
        const value=Number((Math.round(v/def[3])*def[3]).toFixed(4));
        patch({[key]:value});
      };
      num.onkeydown=e=>{
        if(e.key==='Enter')num.blur();
        if(e.key==='Escape'){showField(key);num.blur()}
      };
      box.append(num,make('span','',def[2]));setting.append(name,box);field.append(setting,range);$('controls').append(field);
    }
    for(const id of ['invert','rim'])$(id).onchange=()=>patch({[id]:$(id).checked});
    for(const quality of Object.keys(R.qualities))$(quality).onclick=()=>patch({quality});
    for(const key of Object.keys(presets)){
      const image=study(key);samples[key]=image;
      const b=make('button'),thumb=make('canvas'),name=make('span');
      b.id='sample'+key;name.id='label'+key;thumb.width=240;thumb.height=146;
      D.draw(thumb,R.mesh(image,{quality:'draft',blur:.45}),{...D.camera,tilt:14,turn:0,scale:1.09});
      b.append(thumb,name);$('samples').append(b);
      b.onclick=()=>{readSequence++;switchImage({key,image,options:state.options})};
    }
    D.swatches.forEach((rgb,i)=>{
      const b=make('button');b.id='mat'+i;
      b.style.backgroundColor='rgb('+rgb.join(',')+')';
      b.onclick=()=>{flat=false;cam.material=i;syncView();request()};
      $('swatches').append(b);
    });
  }
  function showField(key){
    const v=state.options[key],range=$(key);
    range.value=v;$('v'+key).value=v;
    range.style.setProperty('--pos',(v-Number(range.min))/(Number(range.max)-Number(range.min))*100+'%');
  }
  function history(){
    $('undo').disabled=!past.length;$('redo').disabled=!future.length;
  }
  function syncView(){
    for(let i=0;i<finishes.length;i++)$('mat'+i).setAttribute('aria-pressed',String(i===cam.material));
    $('flat').setAttribute('aria-pressed',String(flat));$('solid').setAttribute('aria-pressed',String(!flat));
    $('sizeDisplay').textContent=Math.round(cam.scale*100)+'%';
    $('sizeDisplay').disabled=flat;$('in').disabled=flat||cam.scale>=2.5;$('out').disabled=flat||cam.scale<=.5;
    $('drag').hidden=flat;canvas.classList.toggle('flat',flat);
  }
  function sync(){
    for(const key of Object.keys(controls))showField(key);
    for(const id of ['invert','rim'])$(id).checked=state.options[id];
    for(const q of Object.keys(R.qualities))$(q).setAttribute('aria-pressed',String(q===state.options.quality));
    for(const k of Object.keys(presets))$('sample'+k).setAttribute('aria-pressed',String(state.key===k));
    const label=$('artName');
    if(state.key){
      const prefix=make('span','','0'+(Object.keys(presets).indexOf(state.key)+1)+' /');
      label.replaceChildren(prefix,document.createTextNode(t(...presets[state.key])));
    }else label.textContent=state.name;
    label.title=label.textContent;
    history();syncView();
  }
  function describe(){
    const {width,height,high}=model.map;
    $('dimensions').textContent=[width,height,high].map(nice).join(' × ')+' mm';
    $('metric').textContent=(model.triangles.length/3).toLocaleString('en-US')+t(' triangles',' 个三角面')+
      '  ·  '+nice(model.volume/1000)+' cm³';
    $('stats').textContent=$('dimensions').textContent+' · '+$('metric').textContent+
      ' · '+t('Min thickness ','最薄处 ')+nice(model.map.low)+' mm';
  }
  function flush(){
    if(updateGeometry || !model){
      model=R.mesh(state.image,state.options);
      updateGeometry=false;describe();
    }
  }
  function request(rebuild=false){
    updateGeometry=updateGeometry||rebuild;
    if(drawId)return;
    drawId=requestAnimationFrame(()=>{
      drawId=0;flush();
      const w=canvas.clientWidth,h=canvas.clientHeight;
      if(!w || !h)return;
      const scale=Math.min(drag||pending?1:Math.max(1.4,devicePixelRatio),1800/w,1340/h);
      canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
      D.draw(canvas,model,cam,flat);
    });
  }
  function remember(previous){
    past.push(previous);if(past.length>32)past.shift();future=[];history();
  }
  function commitPending(){
    if(pending){if(JSON.stringify(state.options)!==JSON.stringify(pending.options))remember(pending);pending=null;request()}
  }
  function patch(delta) {
    commitPending();
    const options=R.validOptions({...state.options,...delta});
    if(JSON.stringify(options)!==JSON.stringify(state.options)){remember(state);state={...state,options};request(true)}
    sync();
  }
  function switchImage(next){
    commitPending();
    if(state)remember(state);
    state=next;flat=false;cam={...D.camera,material:cam.material};
    sync();request(true);
  }
  function step(back) {
    commitPending();const from=back?past:future,to=back?future:past;
    if(!from.length)return;
    to.push(state);state=from.pop();sync();request(true);
  }
  function original(){flat=false;cam={...D.camera,material:cam.material};syncView();request()}
  function zoom(by){
    if(flat)return;
    cam.scale=by===0?1:Math.min(2.5,Math.max(.5,Math.round((cam.scale+by)*10)/10));syncView();request();
  }

  // Read bitmap files through the local decoder. Drop metadata and colors.
  async function decode(file){
    if(file.size>16*1024*1024)throw Error('size');
    if(/\.json$/i.test(file.name)){
      if(file.size>900000)throw Error('project');
      const data=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
      return {key:null,name:file.name,...F.read(data)};
    }
    let image;
    if(/\.pgm$/i.test(file.name))image=F.pgm(new Uint8Array(await file.arrayBuffer()));
    else{
      if(!/\.(?:png|jpg|jpeg|webp)$/i.test(file.name))throw Error('image');
      const head=new Uint8Array(await file.slice(0,16).arrayBuffer());
      const magic=(...seq)=>seq.every((n,i)=>head[i]===n);
      if(!magic(137,80,78,71,13,10,26,10) && !magic(255,216,255) &&
        !(magic(82,73,70,70) && String.fromCharCode(...head.slice(8,12))==='WEBP'))throw Error('image');
      const bitmap=await createImageBitmap(file,{imageOrientation:'from-image'});
      try {
        const {width:w,height:h}=bitmap;
        if(w*h>32000000)throw Error('size');
        if(Math.max(w/h,h/w)>4)throw Error('aspect');
        const factor=Math.min(1,768/Math.max(w,h));
        const c=make('canvas');c.width=Math.round(w*factor);c.height=Math.round(h*factor);
        const context=c.getContext('2d');
        context.imageSmoothingEnabled=true;context.imageSmoothingQuality='high';
        context.drawImage(bitmap,0,0,c.width,c.height);
        image=R.luminance(c.width,c.height,context.getImageData(0,0,c.width,c.height).data);
      }finally{bitmap.close()}
    }
    return {key:null,name:file.name,image,options:{...state.options}};
  }
  async function open(file) {
    if(!file)return;
    const token=++readSequence;
    try{
      const next=await decode(file);
      if(token!==readSequence)return;
      switchImage(next);toast(t('Loaded ','已打开：')+file.name);
    }catch(e){
      if(token!==readSequence)return;
      const errors={
        size:['Maximum: 16 MiB and 32 megapixels.','上限为 16 MiB 和 3,200 万像素。'],
        aspect:['Use a ratio between 1:4 and 4:1.','请使用长宽比 1:4 至 4:1 的图片。'],
        dimensions:['Use at least 2 × 2 pixels. PGM is limited to 768 pixels per side.','至少需要 2 × 2 像素。PGM 每边上限 768 像素。'],
        project:['Not a valid ReliefMint project.','不是有效的 ReliefMint 工程。'],
        settings:['Invalid project settings.','工程参数无效。'],
        pgm:['Expected 8-bit P2 or P5.','需要 8 位 P2 或 P5 格式。']
      };
      toast(t(...(Object.hasOwn(errors,e.message)?errors[e.message]:['Could not read that image or project.','无法读取该图片或工程。'])),true);
    }
  }
  function save(name,data,mime) {
    const blob=data instanceof Blob?data:new Blob([data],{type:mime});
    const url=URL.createObjectURL(blob),link=make('a');link.href=url;link.download=name;
    document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
    if(!$('exports').open)toast(t('Download requested: ','已请求下载：')+name);
  }
  function png(c,name){c.toBlob(b=>{if(b)save(name,b)},'image/png')}
  $('open').onclick=()=>$('input').click();
  $('input').onchange=e=>{open(e.target.files[0]);e.target.value=''};
  $('flat').onclick=()=>{flat=true;syncView();request()};
  $('solid').onclick=()=>{flat=false;syncView();request()};
  $('home').onclick=original;
  $('out').onclick=()=>zoom(-.2);$('in').onclick=()=>zoom(.2);$('sizeDisplay').onclick=()=>zoom(0);
  $('defaults').onclick=()=>patch(R.settings);
  $('undo').onclick=()=>step(true);$('redo').onclick=()=>step(false);
  $('language').onclick=()=>{zh=!zh;translate();sync();flush();describe()};
  $('guide').onclick=()=>$('help').showModal();
  $('more').onclick=()=>{flush();$('exports').showModal()};
  for(const b of document.querySelectorAll('.close'))b.onclick=()=>b.closest('dialog').close();
  $('save').onclick=$('saveJSON').onclick=()=>save('panel.reliefmint.json',F.serialize(state.image,state.options),'application/json');
  $('stl').onclick=$('saveSTL').onclick=()=>{flush();save('panel.stl',R.stl(model),'model/stl')};
  $('saveOBJ').onclick=()=>{flush();save('panel.obj',R.obj(model),'text/plain')};
  $('savePNG').onclick=()=>{flush();png(D.grayscale(model.map),'height.png')};
  $('savePhoto').onclick=()=>{
    flush();const c=make('canvas');c.width=1800;c.height=1260;
    D.draw(c,model,{...cam,scale:1},false);png(c,'preview.png');
  };
  canvas.onpointerdown=e=>{
    if(flat||drag||e.button!==0)return;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,tilt:cam.tilt,turn:cam.turn};
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove=e=>{
    if(!drag || e.pointerId!==drag.id)return;
    cam.turn=drag.turn+(drag.x-e.clientX)*.48;
    cam.tilt=Math.min(83,Math.max(0,drag.tilt+(e.clientY-drag.y)*.4));request();
  };
  canvas.onlostpointercapture=canvas.onpointercancel=e=>{
    if(drag?.id===e.pointerId){drag=null;request()}
  };
  canvas.ondblclick=original;
  document.addEventListener('keydown',e=>{
    if(document.querySelector('dialog[open]')||e.target.tagName==='INPUT')return;
    if(e.metaKey || e.ctrlKey) {
      if(e.key.toLowerCase()==='z'){e.preventDefault();step(!e.shiftKey)}
      return;
    }
    if(e.key==='0')original();
    if(e.key==='+' || e.key==='=')zoom(.2);if(e.key==='-')zoom(-.2);
    if(e.target===canvas && !flat && e.key.startsWith('Arrow')){
      e.preventDefault();
      if(e.key==='ArrowLeft')cam.turn+=5;
      if(e.key==='ArrowRight')cam.turn-=5;
      if(e.key==='ArrowUp')cam.tilt=Math.max(0,cam.tilt-5);
      if(e.key==='ArrowDown')cam.tilt=Math.min(83,cam.tilt+5);
      request();
    }
  });
  window.addEventListener('dragover',e=>{e.preventDefault();$('drop').hidden=false});
  window.addEventListener('dragleave',e=>{if(!e.relatedTarget)$('drop').hidden=true});
  window.addEventListener('drop',e=>{e.preventDefault();$('drop').hidden=true;open(e.dataTransfer.files[0])});
  createUI();translate();switchImage({key:'moon',image:samples.moon,options:{...R.settings}});
  new ResizeObserver(()=>request()).observe(canvas);
})();
