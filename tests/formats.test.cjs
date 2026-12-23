'use strict';
const test=require('node:test'),a=require('node:assert/strict');
const R=require('../src/mesh.js'),F=require('../src/files.js');
const bytes=s=>Buffer.from(s,'ascii');
const image={width:2,height:3,data:Uint8Array.of(0,48,96,144,192,240)};
const options={...R.settings,width:66.5,rim:false,invert:true,quality:'draft'};
const raw=F.serialize(image,options);
const modify=delta=>JSON.stringify({...JSON.parse(raw),...delta});
test('projects retain the grayscale source and exact settings without metadata',()=>{
  const p=F.read(raw);a.deepEqual(p,{image,options});a.equal(F.serialize(p.image,p.options),raw);
  a.deepEqual(Object.keys(JSON.parse(raw)),['format','version','width','height','grayscale','settings']);
});
test('a BOM and CRLF in project JSON are allowed',()=>{
  a.deepEqual(F.read('\ufeff'+raw.replaceAll('\n','\r\n')).image,image);
});
test('unsupported project version, settings and format are rejected',()=>{
  for(const delta of [{version:2},{format:'other'},{settings:{}},{settings:{...options,width:0}},
    {height:4},{width:-2},{settings:{...options,quality:'__proto__'}}])a.throws(()=>F.read(modify(delta)));
});
test('broken projects cannot become blank reliefs',()=>{
  for(const text of ['null','{',raw.slice(0,-5),modify({grayscale:'AAA=='}),modify({grayscale:'!!!!!!!!'}),' '.repeat(900001)])a.throws(()=>F.read(text));
});
test('maximally sized project encodes and decodes through browser-compatible base64',()=>{
  const src={width:768,height:768,data:Uint8Array.from({length:768*768},(_,i)=>i*7%256)};
  const s=F.serialize(src,options);a.ok(s.length<900000);a.deepEqual(F.read(s).image,src);
});
test('ASCII PGM: comments, irregular spacing, integer scale',()=>{
  const p=F.pgm(bytes('P2\n# top\n2\t2\n 10\n 10   5  \n 4 0 # end'));
  a.deepEqual([...p.data],[255,128,102,0]);
});
test('P5 binary preserves a leading pixel that happens to be whitespace or a hash',()=>{
  for(const first of [9,10,13,32,35,0,255]){
    const p=F.pgm(Buffer.concat([bytes('P5\n2 2\n255\n'),Buffer.from([first,10,35,255])]));
    a.deepEqual([...p.data],[first,10,35,255]);
  }
});
test('P5 CRLF after max value and reduced depth scale',()=>{
  const p=F.pgm(Buffer.concat([bytes('P5\r\n2 2\r\n5\r\n'),Buffer.from([0,1,2,5])]));
  a.deepEqual([...p.data],[0,51,102,255]);
});
test('16-bit PGM scales big-endian P5 and full-range P2 values',()=>{
  const binary=F.pgm(Buffer.concat([bytes('P5\r\n2 2\r\n65535\r\n'),
    Buffer.from([0,0,0x0a,0x23,0xff,0xff,0x80,0x00])]));
  a.deepEqual([...binary.data],[0,10,255,128]);
  const ascii=F.pgm(bytes('P2\n2 2\n4095\n0 2048 4095 1024'));
  a.deepEqual([...ascii.data],[0,128,255,64]);
});
test('16-bit P5 rejects truncated payloads and samples above max value',()=>{
  a.throws(()=>F.pgm(Buffer.concat([bytes('P5\n2 2\n256\n'),
    Buffer.from([0,0,0,1,1,1,1])])),/pgm/);
  a.throws(()=>F.pgm(Buffer.concat([bytes('P5\n2 2\n256\n'),
    Buffer.from([1,1,0,0,0,0,0,0])])),/pgm/);
});
test('malformed PGM magic, payload, numeric tokens and depth fail closed',()=>{
  for(const text of ['','P4 2 2 1 0 0 1 1','P2 2 2 0 1 1 1 1','P2 2 2 256 257 0 0 0',
    'P2 2 2 3 0 0 0 4','P2 2 2 8 1 2 3','P5 2 2 255\nabcde','P5 2 2 255\nabc',
    'P2 2 2 65536 1 2 3 4','P2 2 2 8 1 2 3 4 5','P2 2 2 9 -3 0 0 0',
    'P2 2 2 9 7 4 5.5 1'])a.throws(()=>F.pgm(bytes(text)));
});
test('STL has a fixed 80-byte header and a complete 50-byte record per face',()=>{
  const m=R.mesh(image,options),binary=Buffer.from(R.stl(m));
  a.equal(binary.length,84+50*(m.triangles.length/3));
  a.equal(binary.readUInt32LE(80),m.triangles.length/3);
  a.match(binary.toString('utf8',0,80),/millimetres/);
  for(let k=84;k<binary.length;k+=50)a.equal(binary.readUInt16LE(k+48),0);
});
test('STL face normals agree with geometry, including bottom and sides',()=>{
  const m=R.mesh(image,options),b=Buffer.from(R.stl(m));
  let up=0,down=0,walls=0;
  for(let k=84;k<b.length;k+=50){
    const n=[0,4,8].map(j=>b.readFloatLE(k+j));
    a.ok(Math.abs(Math.hypot(...n)-1)<1e-6);
    if(n[2]>0)up++;else if(n[2]<0)down++;else walls++;
  }
  a.equal(up,2*96*64);a.equal(down,2*(96+64));a.equal(walls,2*down);
});
test('STL and OBJ regeneration from project is deterministic',()=>{
  const from=F.read(raw),one=R.mesh(image,options),two=R.mesh(from.image,from.options);
  a.deepEqual(R.stl(one),R.stl(two));a.equal(R.obj(one),R.obj(two));
});
test('OBJ has the expected one-based indices and exact vertex values',()=>{
  const m=R.mesh(image,options),lines=R.obj(m).split('\n');
  const v=lines.filter(s=>s.startsWith('v ')).flatMap(s=>s.split(' ').slice(1).map(Number));
  const f=lines.filter(s=>s.startsWith('f ')).flatMap(s=>s.split(' ').slice(1).map(t=>Number(t)-1));
  a.deepEqual(Float32Array.from(v),m.vertices);a.deepEqual(Uint32Array.from(f),m.triangles);
});
test('degenerate faces are not written to STL',()=>{
  a.throws(()=>R.stl({vertices:new Float32Array(3),triangles:Uint32Array.of(0,0,0)}),/geometry/);
});
