'use strict';
const test=require('node:test'),a=require('node:assert/strict');
const R=require('../src/mesh.js');
const small=(data=[255,0,0,255])=>({width:2,height:2,data:Uint8Array.from(data)});
const draft={quality:'draft',rim:false,blur:0};
const close=(x,y,tol=1e-5)=>a.ok(Math.abs(x-y)<tol,x+' vs '+y);

test('white, black, alpha and primary colors map to the documented grayscale',()=>{
  const colors=new Uint8Array([255,0,0,255,0,255,0,255,0,0,255,255,0,0,0,0,0,0,0,255,0,0,0,128]);
  a.deepEqual([...R.luminance(3,2,colors).data],[54,182,18,255,0,127]);
});
test('bilinear interpolation at the centre and clamped edges',()=>{
  const input=small();close(R.sample(input,.5,.5),.5);
  close(R.sample(input,-2,-1),1);close(R.sample(input,1.1,.5),.5);close(R.sample(input,.75,.25),.375);
});
test('image dimensions fail early on a truncated source or oversized side',()=>{
  for(const image of [{width:2,height:2,data:new Uint8Array(2)},{width:769,height:300},
    {width:3,height:13},{width:1,height:1},null])a.throws(()=>R.field(image));
  a.throws(()=>R.luminance(2,3,new Uint8Array(5)));
});
test('supported aspect ratios include both tall and wide extremes',()=>{
  const x=R.field({width:2,height:8,data:new Uint8Array(16)},draft);
  a.deepEqual([x.width,x.height,x.cols,x.rows],[90,360,25,97]);
  const y=R.field({width:8,height:2,data:new Uint8Array(16)},draft);
  a.deepEqual([y.width,y.height,y.cols,y.rows],[90,22.5,97,25]);
});
test('reject out-of-range, nonfinite, string, inherited or unknown controls',()=>{
  for(const options of [{blur:5},{base:0},{width:'90'},{width:Infinity},{gamma:NaN},
    {depth:-1},{quality:'toString'},{invert:0},{rim:undefined},{bias:0},null,[]])a.throws(()=>R.validOptions(options));
});
test('two opposite extremes remain legal',()=>{
  a.equal(R.validOptions({width:20,depth:.2,base:.6,blur:0,gamma:.4}).width,20);
  a.equal(R.validOptions({width:240,depth:12,base:6,blur:4,gamma:2.5}).depth,12);
});
test('image row zero is the top of the plate in world coordinates',()=>{
  const {map:m,vertices:v}=R.mesh(small([255,255,0,0]),draft);
  close(v[1],m.height);close(v[2],5);close(v[(m.cols*m.rows-1)*3+1],0);close(v[(m.cols*m.rows-1)*3+2],1.8);
});
test('invert preserves midtone complement when gamma equals one',()=>{
  const x=R.field(small(),draft),y=R.field(small(),{...draft,invert:true});
  for(let k=0;k<x.data.length;k+=29)close(x.data[k]+y.data[k],6.8);
});
test('high gamma darkens midtones while preserving black and white',()=>{
  const m=R.field(small(),{...draft,gamma:2});
  close(m.low,1.8);close(m.high,5);close(m.data[(m.data.length-1)/2],2.6);
});
test('smoothing retains constant values and attenuates a corner',()=>{
  const x=R.field(small([128,128,128,128]),{...draft,blur:4});close(x.low,x.high);
  a.ok(R.field(small(),{...draft,blur:4}).high<5);
});
test('raised rim does not depend on image inversion',()=>{
  const x=R.field(small(),{...draft,rim:true});
  const y=R.field(small(),{...draft,rim:true,invert:true});
  for(let i=0;i<x.cols;i++)close(x.data[i],y.data[i]);
  a.ok(x.data[2*x.cols+2]>x.data[0]);
});
test('resolution changes the number of triangles, not the physical scale',()=>{
  for(const [quality,n] of Object.entries(R.qualities)){
    const {map,triangles,vertices}=R.mesh(small(),{...draft,quality});
    a.equal(triangles.length/3,2*n*n+12*n);a.equal(vertices.length/3,(n+1)**2+4*n+1);a.equal(map.height,90);
  }
});
test('solid plate volume equals footprint times thickness',()=>{
  const black=R.mesh(small([0,0,0,0]),{...draft,width:62,base:2});
  const white=R.mesh(small([255,255,255,255]),{...draft,width:62,base:2,depth:4});
  close(black.volume,62*62*2);close(white.volume,62*62*6);
});
test('linear wedge volume is the integral of the height field',()=>{
  const m=R.mesh(small([255,0,255,0]),{...draft,width:72,base:2,depth:4});
  close(m.volume,72*72*4,.001);
});
test('every edge is incident to exactly two oppositely directed faces',()=>{
  const {triangles:f,vertices:v}=R.mesh(small(),draft),edges=new Map();
  const N=v.length/3;
  for(let i=0;i<f.length;i+=3)for(let j=0;j<3;j++){
    const from=f[i+j],to=f[i+(j+1)%3];
    a.ok(from<N && from!==to);
    const key=Math.min(from,to)*N+Math.max(from,to);
    const old=edges.get(key)||[0,0];
    edges.set(key,[old[0]+1,old[1]+(from<to?1:-1)]);
  }
  a.equal(N-edges.size+f.length/3,2);
  for(const [n,s] of edges.values()){a.equal(n,2);a.equal(s,0)}
});
test('independent tetrahedron volume and orientation for random source data',()=>{
  let seed=3;
  const rnd=()=>((seed=Math.imul(1103515245,seed)+12345)>>>16)&255;
  for(let i=0;i<8;i++){
    const width=rnd()%16+12,height=rnd()%16+12;
    const source={width,height,data:Uint8Array.from({length:width*height},rnd)};
    const m=R.mesh(source,{...draft,blur:i*.2,rim:!!(i%2),width:20+rnd()*.8,depth:.2+rnd()*.045});
    const v=m.vertices,f=m.triangles;
    let sum=0;
    for(let k=0;k<f.length;k+=3){
      const p=f[k]*3,q=f[k+1]*3,r=f[k+2]*3;
      sum+=v[p]*(v[q+1]*v[r+2]-v[q+2]*v[r+1])-v[p+1]*(v[q]*v[r+2]-v[q+2]*v[r])+v[p+2]*(v[q]*v[r+1]-v[q+1]*v[r]);
    }
    close(sum/6/m.volume,1,.00001);
  }
});
test('resampling a checker never exceeds the selected physical bounds',()=>{
  const input={width:723,height:532,data:Uint8Array.from({length:723*532},(_,i)=>i%2*255)};
  const m=R.field(input,{...draft,base:2,depth:10});
  a.ok(m.low>=2 && m.high<=12);a.ok(Math.abs(m.data[120]-7)<1);
});
test('height-map export is normalized to the user range, not auto-stretched',()=>{
  const m=R.field(small([32,64,128,255]),draft),out=R.shades(m);
  a.equal(out[0],32);a.equal(out[m.cols-1],64);a.equal(out.at(-1),255);
});
