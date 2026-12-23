(function(factory) {
  if(typeof module==='object' && module.exports)module.exports=factory(require('./mesh.js'));
  else globalThis.MintFiles=factory(globalThis.Relief);
})(function(R){
  'use strict';
  function check(ok,reason='project'){if(!ok)throw new Error(reason)}
  function encode(bytes){
    let s='';
    for(let start=0;start<bytes.length;start+=8192)s+=String.fromCharCode(...bytes.subarray(start,start+8192));
    return btoa(s);
  }
  function serialize(image,options) {
    R.validate(image);
    return JSON.stringify({format:'reliefmint',version:1,width:image.width,height:image.height,
      grayscale:encode(image.data),settings:R.validOptions(options)},null,2)+'\n';
  }
  function read(text) {
    check(typeof text==='string' && text.length<=900000);
    let v;try{v=JSON.parse(text.replace(/^\ufeff/,''))}catch{throw Error('project')}
    check(v && v.format==='reliefmint' && v.version===1 && v.settings && typeof v.grayscale==='string');
    R.dimensions(v.width,v.height);
    check(Object.keys(R.settings).every(k=>Object.hasOwn(v.settings,k)));
    const o=R.validOptions(v.settings);
    check(v.grayscale.length===4*Math.ceil(v.width*v.height/3));
    let s;try{s=atob(v.grayscale)}catch{throw Error('project')}
    check(s.length===v.width*v.height && btoa(s)===v.grayscale);
    const data=Uint8Array.from(s,c=>c.charCodeAt(0));
    return {image:{width:v.width,height:v.height,data},options:o};
  }
  function pgm(bytes) {
    check(bytes instanceof Uint8Array && bytes.length<=4*1024*1024,'pgm');
    let p=0;
    const ws=c=>[9,10,11,12,13,32].includes(c);
    function skip(){
      while(p<bytes.length){
        if(ws(bytes[p]))p++;
        else if(bytes[p]===35){while(p<bytes.length && bytes[p]!==10 && bytes[p]!==13)p++}
        else break;
      }
    }
    function token(){
      skip();
      let s='';
      while(p<bytes.length && !ws(bytes[p]) && bytes[p]!==35) {
        if(s.length>10)throw Error('pgm');
        s+=String.fromCharCode(bytes[p++]);
      }
      return s;
    }
    const num=()=>{const s=token();check(/^\d+$/.test(s),'pgm');return Number(s)};
    const kind=token();check(kind==='P2'||kind==='P5','pgm');
    const width=num(),height=num(),m=num();R.dimensions(width,height);
    check(m>0 && m<=65535,'pgm');
    const bytesPerSample=m>255?2:1;
    const data=new Uint8Array(width*height);
    if(kind==='P5'){
      check(ws(bytes[p]),'pgm');
      const payloadBytes=data.length*bytesPerSample;
      if(bytes[p]===13 && bytes[p+1]===10 && bytes.length-p===payloadBytes+2)p+=2;
      else p++;
      check(bytes.length-p===payloadBytes,'pgm');
    }
    for(let i=0;i<data.length;i++){
      const x=kind==='P5'?(bytesPerSample===1?bytes[p++]:bytes[p++]*256+bytes[p++]):num();
      check(x<=m,'pgm');data[i]=Math.round(x*255/m);
    }
    if(kind==='P2')skip();
    check(bytes.length===p,'pgm');
    return {width,height,data};
  }
  return Object.freeze({serialize,read,pgm});
});
