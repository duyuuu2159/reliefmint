/* ReliefMint geometry. Indexed millimetre coordinates, Z up. Public API: CommonJS or window.Relief. */
(function (factory) {
  const api=factory();
  if(typeof module==='object' && module.exports)module.exports=api;
  else globalThis.Relief=api;
})(function(){
  'use strict';
  const settings=Object.freeze({width:90,base:1.8,depth:3.2,blur:0.8,gamma:1,rim:true,invert:false,quality:'standard'});
  const qualities=Object.freeze({draft:96,standard:192,fine:336});
  const range=Object.freeze({width:[20,240],base:[.6,6],depth:[.2,12],blur:[0,4],gamma:[.4,2.5]});
  function check(ok,message){if(!ok)throw new Error(message)}
  function validOptions(raw={}){
    check(raw && typeof raw==='object' && !Array.isArray(raw),'settings');
    const options={...settings,...raw};
    check(Object.keys(options).every(key=>Object.hasOwn(settings,key)),'settings');
    for(const [key,[min,max]] of Object.entries(range))
      check(Number.isFinite(options[key]) && options[key]>=min && options[key]<=max,'settings');
    check(typeof options.quality==='string' && Object.hasOwn(qualities,options.quality),'settings');
    check(typeof options.invert==='boolean' && typeof options.rim==='boolean','settings');
    return options;
  }
  function dimensions(w,h){
    check(Number.isInteger(w) && Number.isInteger(h) && Math.min(w,h)>=2 && Math.max(w,h)<=768,'dimensions');
    check(Math.max(w/h,h/w)<=4,'aspect');
  }
  function validate(image){
    check(image && typeof image==='object','image');
    dimensions(image.width,image.height);
    check(image.data instanceof Uint8Array && image.data.length===image.width*image.height,'image');
    return image;
  }
  function luminance(width,height,rgba) {
    dimensions(width,height);
    check((rgba instanceof Uint8ClampedArray || rgba instanceof Uint8Array) && rgba.length===width*height*4,'image');
    const data=new Uint8Array(width*height);
    for(let i=0,j=0;i<data.length;++i,j+=4){
      const opacity=rgba[j+3]/255;
      data[i]=Math.round((rgba[j]*.2126+rgba[j+1]*.7152+rgba[j+2]*.0722)*opacity+255*(1-opacity));
    }
    return {width,height,data};
  }
  const bound=(v,min,max)=>Math.max(min,Math.min(max,v));
  function sample(image,x,y) {
    const {data,width:w,height:h}=image, u=bound(x,0,1)*(w-1), v=bound(y,0,1)*(h-1);
    const i=Math.floor(u),j=Math.floor(v),a=u-i,b=v-j;
    const p=j*w+i,q=j*w+Math.min(w-1,i+1);
    const d=j<h-1?w:0;
    return ((1-b)*((1-a)*data[p]+a*data[q])+b*((1-a)*data[p+d]+a*data[q+d]))/255;
  }
  // At most 4x4 supersampling on downsample, followed by a separable Gaussian.
  function field(image,opts={}){
    validate(image);
    const o=validOptions(opts),long=qualities[o.quality],aspect=image.width/image.height;
    const nx=Math.round(long*Math.min(aspect,1)),ny=Math.round(long*Math.min(1/aspect,1));
    const cols=nx+1,rows=ny+1,width=o.width,height=o.width/aspect;
    const data=new Float32Array(cols*rows);
    const kx=bound(Math.ceil((image.width-1)/nx),1,4),ky=bound(Math.ceil((image.height-1)/ny),1,4);
    for(let j=0;j<=ny;++j)for(let i=0;i<=nx;++i){
      let sum=0;
      for(let y=0;y<ky;++y)for(let x=0;x<kx;++x)
        sum+=sample(image,(i+(x+.5)/kx-.5)/nx,(j+(y+.5)/ky-.5)/ny);
      const v=bound(sum/(kx*ky),0,1);
      data[j*cols+i]=(o.invert?1-v:v)**o.gamma;
    }
    if(o.blur>0) {
      const r=Math.ceil(3*o.blur),kernel=[];
      for(let k=-r;k<=r;k++)kernel.push(Math.exp(-.5*(k/o.blur)**2));
      const sum=kernel.reduce((s,v)=>s+v,0), temp=new Float32Array(data.length);
      for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
        let v=0;
        for(let k=-r;k<=r;k++)v+=data[j*cols+bound(i+k,0,nx)]*kernel[k+r];
        temp[j*cols+i]=v/sum;
      }
      for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
        let v=0;
        for(let k=-r;k<=r;k++)v+=temp[bound(j+k,0,ny)*cols+i]*kernel[k+r];
        data[j*cols+i]=v/sum;
      }
    }
    let low=Infinity,high=0;
    const lip=Math.max(1.7,Math.min(nx,ny)*.043);
    for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
      const k=j*cols+i;
      let v=data[k];
      if(o.rim) {
        const d=Math.min(i,j,nx-i,ny-j)/lip;
        if(d<=1.15){
          const a=bound((d-.78)/.37,0,1),ridge=.64+.36*bound(Math.min(d/.28,(.8-d)/.28),0,1);
          v=a*v+(1-a)*ridge;
        }
      }
      data[k]=o.base+o.depth*bound(v,0,1);
      low=Math.min(low,data[k]);high=Math.max(high,data[k]);
    }
    return {width,height,cols,rows,data,low,high,options:o};
  }
  function mesh(image,opts={}) {
    const map=field(image,opts);
    const {width,height,cols,rows,data}=map;
    const nx=cols-1,ny=rows-1,top=rows*cols,count=2*(nx+ny);
    const vertices=new Float32Array((top+count+1)*3);
    const triangles=new Uint32Array(3*(2*nx*ny+3*count));
    const edge=[];
    for(let j=0;j<ny;j++)edge.push(j*cols);
    for(let i=0;i<nx;i++)edge.push(ny*cols+i);
    for(let j=ny;j>0;j--)edge.push(j*cols+nx);
    for(let i=nx;i>0;i--)edge.push(i);
    let index=0, volume=0;
    function face(i,j,k){triangles[index++]=i;triangles[index++]=j;triangles[index++]=k}
    for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
      const k=j*cols+i;
      vertices[k*3]=i*width/nx;
      vertices[k*3+1]=(ny-j)*height/ny;
      vertices[k*3+2]=data[k];
      if(i<nx && j<ny) {
        const b=k+cols;
        face(k,b,b+1);face(k,b+1,k+1);
        volume+=(2*data[k]+data[b]+2*data[b+1]+data[k+1]);
      }
    }
    volume*=width*height/(6*nx*ny);
    // Mirror only the perimeter at z=0. A centre fan closes the back with
    // the very same edge vertices as the walls; there are no T-junctions.
    const center=top+count;
    vertices[3*center]=width/2;vertices[3*center+1]=height/2;
    for(let i=0;i<count;i++) {
      const next=(i+1)%count, a=edge[i], b=edge[next], lo=top+i, hi=top+next;
      vertices[lo*3]=vertices[a*3];vertices[lo*3+1]=vertices[a*3+1];
      face(b,a,lo);face(b,lo,hi);face(center,hi,lo);
    }
    return {map,vertices,triangles,volume};
  }

  function stl(model) {
    const v=model.vertices,f=model.triangles;
    const out=new Uint8Array(84+50*f.length/3),d=new DataView(out.buffer);
    out.set(new TextEncoder().encode('ReliefMint | millimetres | Z up | closed relief'));
    d.setUint32(80,f.length/3,true);let offset=84;
    function put(n){d.setFloat32(offset,n,true);offset+=4}
    for(let i=0;i<f.length;i+=3){
      const a=3*f[i],b=3*f[i+1],c=3*f[i+2];
      const u=v[b]-v[a],p=v[b+1]-v[a+1],r=v[b+2]-v[a+2];
      const x=v[c]-v[a],y=v[c+1]-v[a+1],z=v[c+2]-v[a+2];
      const nx=p*z-r*y,ny=r*x-u*z,nz=u*y-p*x,len=Math.hypot(nx,ny,nz);
      check(len>0,'geometry');
      put(nx/len);put(ny/len);put(nz/len);
      for(let j=0;j<3;j++){const k=3*f[i+j];put(v[k]);put(v[k+1]);put(v[k+2])}
      offset+=2;
    }
    return out;
  }
  function obj(model) {
    const v=model.vertices,f=model.triangles,lines=['# ReliefMint | millimetres | Z up','o relief'];
    for(let i=0;i<v.length;i+=3)lines.push('v '+v[i]+' '+v[i+1]+' '+v[i+2]);
    for(let i=0;i<f.length;i+=3)lines.push('f '+(f[i]+1)+' '+(f[i+1]+1)+' '+(f[i+2]+1));
    return lines.join('\n')+'\n';
  }
  function shades(map) {
    const {base,depth}=map.options;
    return Uint8Array.from(map.data,x=>Math.round(255*bound((x-base)/depth,0,1)));
  }
  return Object.freeze({settings,qualities,range,validOptions,validate,dimensions,luminance,sample,field,mesh,stl,obj,shades});
});
