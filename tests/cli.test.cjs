'use strict';
const test=require('node:test'),a=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),{spawnSync}=require('node:child_process');
const R=require('../src/mesh.js'),F=require('../src/files.js');
const folder=fs.mkdtempSync(path.join(os.tmpdir(),'relief 打印 '));
const example=path.resolve(__dirname,'../examples/ridges.pgm'),file=f=>path.join(folder,f);
const app=path.resolve(__dirname,'../tools/convert.cjs');
test.after(()=>fs.rmSync(folder,{recursive:true,force:true}));
const run=(...args)=>spawnSync(process.execPath,[app,...args],{encoding:'utf8',cwd:folder,timeout:10000});
test('command usage is available offline',()=>{
  const r=run('--help');a.equal(r.status,0);a.match(r.stdout,/--quality/);
});
test('PGM to STL has the same measure and bytes as the library',()=>{
  const r=run(example,'示例.stl','--quality','draft');a.equal(r.status,0,r.stderr);
  const mesh=R.mesh(F.pgm(fs.readFileSync(example)),{quality:'draft'});
  a.deepEqual(fs.readFileSync(file('示例.stl')),Buffer.from(R.stl(mesh)));
  const report=JSON.parse(r.stdout);a.equal(report.volume,mesh.volume);a.equal(report.triangles,13248);
});
test('project to OBJ keeps the custom settings',()=>{
  const r=run(example,'p.json','--width','75.5','--no-rim','--invert','--quality','draft');
  a.equal(r.status,0,r.stderr);
  const state=F.read(fs.readFileSync(file('p.json'),'utf8'));
  a.equal(state.options.width,75.5);a.equal(state.options.rim,false);a.equal(state.options.invert,true);
  const obj=run('p.json','mesh.obj');a.equal(obj.status,0);
  a.equal(fs.readFileSync(file('mesh.obj'),'utf8'),R.obj(R.mesh(state.image,state.options)));
});
test('existing files are never overwritten',()=>{
  fs.writeFileSync(file('existing.stl'),'original');const r=run(example,'existing.stl');
  a.equal(r.status,2);a.equal(fs.readFileSync(file('existing.stl'),'utf8'),'original');
});
test('unknown options and invalid settings yield status 2 with no output',()=>{
  for(const args of [['--width','1'],['--quality','max'],['--invert','no'],['--bad'],['--blur'],['--base','NaN']]){
    const r=run(example,'refused.json',...args);a.equal(r.status,2);a.equal(r.stdout,'');a.equal(fs.existsSync(file('refused.json')),false);
  }
});
test('a corrupt input cannot produce a partial model',()=>{
  fs.writeFileSync(file('broken.pgm'),'P2 2 2 12 0 1 2');
  const r=run('broken.pgm','x.obj');a.equal(r.status,2);a.ok(!fs.existsSync(file('x.obj')));
});
test('unsupported extensions are rejected',()=>{
  a.equal(run(example,'image.png').status,2);a.equal(run('x.png','job.stl').status,2);
});
test('builder produces one HTML page with a license and refuses a second write',()=>{
  const builder=path.resolve(__dirname,'../tools/inline.cjs');
  const write=()=>spawnSync(process.execPath,[builder,file('studio.html')],{encoding:'utf8'});
  const r=write();a.equal(r.status,0,r.stderr);
  const s=fs.readFileSync(file('studio.html'),'utf8');a.ok(s.includes('MIT License'));a.ok(!s.includes('src="src/'));
  a.equal(s.match(/<script>/g).length,5);a.notEqual(write().status,0);
});
