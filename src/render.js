/* A small orthographic software renderer. Z-buffered triangles, no WebGL or network. */
window.MintRender=(function(){
  'use strict';
  const swatches=[[239,233,218],[136,186,161],[202,143,99],[120,139,151]];
  const camera=Object.freeze({turn:12,tilt:31,scale:1,material:0});
  function grayscale(map) {
    const canvas=document.createElement('canvas');
    canvas.width=map.cols;canvas.height=map.rows;
    const c=canvas.getContext('2d'),p=c.createImageData(map.cols,map.rows);
    const data=window.Relief.shades(map);
    for(let i=0;i<data.length;i++){
      p.data[4*i]=p.data[4*i+1]=p.data[4*i+2]=data[i];p.data[4*i+3]=255;
    }
    c.putImageData(p,0,0);return canvas;
  }
  const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
  function illumination(map,turn) {
    const {data:d,cols:w,rows:h,width,height}=map;
    const dx=width/(w-1),dy=height/(h-1),light=new Float32Array(w*h);
    // Aim the key light from the upper left in screen space.
    const lx=-.63*Math.cos(turn)+.53*Math.sin(turn),ly=.53*Math.cos(turn)+.63*Math.sin(turn);
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const k=y*w+x;
      const left=x===0?k:k-1,right=x+1===w?k:k+1,up=y===0?k:k-w,down=y+1===h?k:k+w;
      const du=(d[left]-d[right])/(dx*(right-left)),dv=(d[down]-d[up])/(dy*((down-up)/w));
      const dot=(du*lx+dv*ly+.56)/Math.sqrt(du*du+dv*dv+1);
      let shade=.58+.52*dot;
      let blocked=0,ambient=0;
      for(let j=1;j<=8;j++){
        const u=Math.round(x+lx*j),v=Math.round(y-ly*j);
        if(u<0||v<0||u>=w||v>=h)break;
        blocked=Math.max(blocked,d[v*w+u]-d[k]-j*dx*.62);
      }
      for(const step of [2,5]){
        const du=d[y*w+Math.max(0,x-step)]+d[y*w+Math.min(w-1,x+step)];
        const dv=d[Math.max(0,y-step)*w+x]+d[Math.min(h-1,y+step)*w+x];
        ambient+=clamp((du+dv-4*d[k])/(step*dx*4),-.35,.65);
      }
      shade-=.12*ambient+.18*clamp(blocked/(dx*1.6),0,1);
      const elevation=(d[k]-map.low)/Math.max(.01,map.high-map.low);
      light[k]=clamp(shade+.115*elevation,.29,1.15);
    }
    return light;
  }

  function draw(canvas,model,view=camera,flat=false){
    const c=canvas.getContext('2d'),w=canvas.width,h=canvas.height;
    const {vertices:v,triangles:f,map}=model;
    c.clearRect(0,0,w,h);
    if(flat){
      const source=grayscale(map);
      const s=Math.min(w*.88/map.width,h*.88/map.height);
      const a=map.width*s,b=map.height*s;
      c.drawImage(source,(w-a)/2,(h-b)/2,a,b);
      return;
    }
    const material=swatches[view.material],turn=view.turn*Math.PI/180,tilt=view.tilt*Math.PI/180;
    const C=Math.cos(turn),S=Math.sin(turn),T=Math.cos(tilt),U=Math.sin(tilt);
    const px=Math.abs(C)*map.width+Math.abs(S)*map.height;
    const py=(Math.abs(S)*map.width+Math.abs(C)*map.height)*T+map.high*U;
    const s=Math.min(.91*w/px,.94*h/py)*view.scale;
    const screen=new Float32Array(v.length),light=illumination(map,turn);
    for(let k=0;k<v.length;k+=3){
      const x=v[k]-map.width/2,y=v[k+1]-map.height/2,z=v[k+2]-map.high/2;
      const a=x*C-y*S,b=x*S+y*C;
      screen[k]=w/2+s*a;screen[k+1]=h/2-s*(b*T+z*U);screen[k+2]=z*T-b*U;
    }
    const zBuf=new Float32Array(w*h);zBuf.fill(-Infinity);
    const img=c.createImageData(w,h),pixels=img.data;
    const topFaces=2*(map.cols-1)*(map.rows-1);
    for(let p=0;p<f.length;p+=3){
      const a=f[p]*3,b=f[p+1]*3,r=f[p+2]*3;
      const x=screen[a],y=screen[a+1],u=screen[b],j=screen[b+1],q=screen[r],t=screen[r+1];
      const det=(j-t)*(x-q)+(q-u)*(y-t);
      if(det>=-1e-9)continue;
      const xmin=Math.max(0,Math.floor(Math.min(x,u,q))),xmax=Math.min(w-1,Math.ceil(Math.max(x,u,q)));
      const ymin=Math.max(0,Math.floor(Math.min(y,j,t))),ymax=Math.min(h-1,Math.ceil(Math.max(y,j,t)));
      const i0=(j-t)/det,i1=(q-u)/det,i2=(t-y)/det,i3=(x-q)/det;
      const z0=screen[a+2],z1=screen[b+2],z2=screen[r+2];
      let l0,l1,l2;
      if(p<topFaces*3){l0=light[f[p]];l1=light[f[p+1]];l2=light[f[p+2]]}
      else {
        // Same illumination on both triangles of each vertical wall.
        const edge=(Math.floor((p/3-topFaces)/3))*9+topFaces*3;
        const n=f[edge]*3,m=f[edge+1]*3;
        const du=v[n]-v[m],dv=v[n+1]-v[m+1];
        const facing=(dv*C+du*S)/Math.hypot(du,dv);
        l0=l1=l2=.535-.17*facing;
      }
      for(let row=ymin;row<=ymax;row++){
        const A=(row+.5-t)*i1,B=(row+.5-t)*i3;
        for(let col=xmin;col<=xmax;col++){
          const dx=col+.5-q,alpha=dx*i0+A;
          if(alpha<-.000001)continue;
          const beta=dx*i2+B,gamma=1-alpha-beta;
          if(beta<-.000001 || gamma<-.000001)continue;
          const idx=row*w+col,z=z0*alpha+z1*beta+z2*gamma;
          if(z<zBuf[idx])continue;
          zBuf[idx]=z;
          const l=l0*alpha+l1*beta+l2*gamma, shine=Math.max(0,l-.96)*85;
          const offset=4*idx;
          pixels[offset]=l*material[0]+shine;
          pixels[offset+1]=l*material[1]+shine;
          pixels[offset+2]=l*material[2]+shine;
          pixels[offset+3]=255;
        }
      }
    }
    c.putImageData(img,0,0);
  }
  return {swatches,camera,draw,grayscale};
})();
