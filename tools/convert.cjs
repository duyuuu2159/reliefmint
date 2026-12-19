#!/usr/bin/env node
'use strict';
const fs=require('node:fs'),path=require('node:path'),R=require('../src/mesh.js'),F=require('../src/files.js');
const usage='Usage: reliefmint input.pgm|input.json output.stl|output.obj|output.json\n'+
  '  [--width 20..240] [--base 0.6..6] [--depth 0.2..12] [--gamma 0.4..2.5]\n'+
  '  [--blur 0..4] [--quality draft|standard|fine] [--rim|--no-rim] [--invert|--no-invert]';
function run(args) {
  if(args.includes('--help') || args.includes('-h'))return console.log(usage);
  const [input,output]=args;
  if(!input || !output)throw Error(usage);
  const ext=f=>path.extname(f).toLowerCase(),kind=ext(output);
  if(!['.stl','.obj','.json'].includes(kind) || !['.pgm','.json'].includes(ext(input)))throw Error(usage);
  const stat=fs.statSync(input);
  if(!stat.isFile()||stat.size>4194304)throw Error('Expected a regular file up to 4 MiB');
  const bytes=fs.readFileSync(input);
  const source=ext(input)==='.pgm'?{image:F.pgm(bytes),options:{}}:F.read(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
  const o={...source.options};
  for(let i=2;i<args.length;++i){
    const flag=args[i];
    if(['--invert','--no-invert','--rim','--no-rim'].includes(flag))o[flag.split('-').pop()]=!flag.startsWith('--no');
    else if(flag==='--quality'&&args[i+1])o.quality=args[++i];
    else if(flag.startsWith('--') && Object.hasOwn(R.range,flag.slice(2)) && args[i+1] && /^(?:\d+(?:\.\d*)?|\.\d+)$/.test(args[i+1]))o[flag.slice(2)]=Number(args[++i]);
    else throw Error(usage);
  }
  const mesh=R.mesh(source.image,o);
  const data=kind==='.stl'?R.stl(mesh):kind==='.obj'?R.obj(mesh):F.serialize(source.image,o);
  fs.writeFileSync(output,data,{flag:'wx'});
  const m=mesh.map;
  console.log(JSON.stringify({units:'mm',width:m.width,height:m.height,peak:m.high,minThickness:m.low,
    volume:mesh.volume,triangles:mesh.triangles.length/3,bytes:Buffer.byteLength(data)}));
}
try{run(process.argv.slice(2))}catch(e){console.error('reliefmint:',e.message);process.exitCode=2}
