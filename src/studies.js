/* Original grayscale relief studies. All shapes here paint heights, not colors. */
window.MintStudies=(function(){
  'use strict';
  const tone=v=>'rgb('+[v,v,v].join(',')+')';
  function study(key){
    const canvas=document.createElement('canvas');
    canvas.width=720;canvas.height=480;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    const gradient=(coords,stops)=>{
      const g=coords.length===4?ctx.createLinearGradient(...coords):ctx.createRadialGradient(...coords);
      stops.forEach(([p,v])=>g.addColorStop(p,tone(v)));return g;
    };
    const color=v=>typeof v==='number'?tone(v):v;
    function shape(path,fill,stroke,width=2){
      const p=typeof path==='string'?new Path2D(path):path;
      if(fill!=null){ctx.fillStyle=color(fill);ctx.fill(p)}
      if(stroke!=null){ctx.strokeStyle=color(stroke);ctx.lineWidth=width;ctx.stroke(p)}
    }
    const line=(d,v,w)=>shape(d,null,v,w);
    const circle=(x,y,r,v,s,w)=>{
      const p=new Path2D();p.arc(x,y,r,0,2*Math.PI);shape(p,v,s,w);
    };
    const bg=paint=>{ctx.fillStyle=color(paint);ctx.fillRect(0,0,720,480)};
    ctx.lineJoin='round';ctx.lineCap='round';
    if(key==='moon'){
      bg(gradient([0,0,0,400],[[0,9],[1,51]]));
      circle(336,204,153,gradient([310,154,30,334,202,165],[[0,74],[1,110]]),26,5);
      circle(336,204,163,null,103,4);
      for(let i=0;i<24;i++){
        const a=(i*137+19)%622+48, b=(i*173+23)%200+54;
        if(Math.hypot(a-336,b-204)>178)circle(a,b,2+(i%4),112);
      }
      for(const [x,y] of [[108,116],[578,77],[646,212],[169,219]]){
        ctx.save();ctx.translate(x,y);
        shape('M0 -21 Q2 -3 17 0 Q2 3 0 21 Q-2 3 -17 0 Q-2 -3 0 -21',155);
        ctx.restore();
      }
      // Distant crests behind the whale.
      shape('M0 308 Q83 251 172 327 T358 316 T529 302 Q654 242 720 296 V480 H0Z',74,32,5);
      line('M33 334 Q97 287 156 340 M540 324 Q612 275 688 305',117,6);
      const tail=gradient([473,118,586,286],[[0,224],[.6,165],[1,221]]);
      shape('M423 189 Q506 255 550 221 Q577 210 573 176 Q570 132 521 114 Q578 94 603 146 Q618 106 680 115 Q646 128 636 171 Q631 202 595 201 Q577 298 433 280Z',tail,27,7);
      line('M537 116 Q590 124 596 188 M662 121 Q621 137 609 183 M573 223 Q565 253 513 258',108,6);
      // The whale's body is a high rounded arc with incised ventral grooves.
      const body='M90 260 C99 187 177 129 254 119 Q312 101 380 126 Q397 109 450 138 L417 147 C475 170 506 227 541 225 Q560 225 577 212 Q549 277 456 283 C367 293 330 346 240 348 Q135 346 91 282 Q84 271 90 260Z';
      shape(body,gradient([255,220,32,249,240,251],[[0,250],[.47,222],[.87,157],[1,135]]),22,8);
      line('M109 227 Q190 123 306 132',241,7);
      const belly='M92 270 Q166 267 240 245 C314 222 383 224 444 259 C416 277 367 291 336 314 Q228 379 126 309 Q100 289 92 270Z';
      shape(belly,gradient([260,230,260,349],[[0,207],[.48,245],[1,154]]),118,4);
      ctx.save();ctx.clip(new Path2D(belly));
      for(let i=0;i<12;i++){
        const x=100+i*22;line('M'+x+' 230 Q'+(x+20)+' 318 '+(x+163)+' 357',143,5);
      }
      ctx.restore();
      line('M95 266 Q153 273 223 248 Q251 238 278 245',82,8);
      circle(231,215,15,177,245,5);circle(231,215,8,45);
      shape('M305 232 C356 227 399 302 445 339 Q454 357 419 354 Q340 348 290 266',gradient([323,249,396,345],[[0,210],[.5,254],[1,185]]),93,5);
      line('M318 257 Q364 328 419 341',165,5);
      for(const [x,y] of [[143,209],[156,191],[178,179],[201,169],[227,157],[255,151],[289,148],[325,151]])circle(x,y,4,155);
      for(let k=0;k<3;k++){
        const y=367+k*39;
        ctx.save();ctx.translate(k%2?-49:0,y);
        shape('M-8 -20 C54 -54 91 -30 132 -4 S222 33 278 -1 S366 -28 431 0 S520 8 559 -17 Q636 -70 739 0 L790 156 H-8Z',
          gradient([0,-39,0,42],[[0,214-k*8],[1,97+k*17]]),43+k*20,7);
        line('M28 -14 Q65 -28 116 2 T229 24 M276 15 Q336 -23 404 7 M540 20 Q616 -50 700 -8',225,5);
        ctx.restore();
      }
    } else if(key==='ridge'){
      bg(gradient([0,0,0,325],[[0,17],[1,74]]));
      circle(463,153,82,122);circle(463,153,93,null,81,5);
      for(let i=0;i<5;i++)line('M'+(82+i*21)+' '+(91+i*13)+'h'+(122-i*16),98,6);
      shape('M0 245L95 163L164 234L270 119L438 250L561 144L720 243V480H0Z',104,40,6);
      const main='M0 343L114 260L184 277L346 87L439 201L464 183L610 325L720 270V480H0Z';
      shape(main,gradient([214,164,315,332],[[0,218],[1,136]]),67,6);
      shape('M346 88L320 194L351 197L316 270L399 231L433 251L472 223L462 184L440 201Z',83);
      shape('M346 88L251 198L304 170L292 224L341 150L395 200Z',243);
      line('M204 284L268 212M221 303L281 235M343 224L369 179M377 226L390 207M480 223L534 295',105,6);
      for(let j=0;j<3;j++){
        ctx.save();ctx.translate(0,307+j*60);
        shape('M-5 -14 Q170 61 320 26 T720 -8 V177 H-5Z',155+j*31,71,7);
        for(let i=0;i<8;i++){
          const x=52+i*86+(j%2)*44,y=3+Math.sin(x/161)*25;
          ctx.save();ctx.translate(x,y);const s=.46+.07*((3*i+j)%5);ctx.scale(s,s);
          shape('M-6 8V-10L-41 -4L-18 -41L-33 -37L0 -112L34 -36L17 -40L42 -4L6 -10V8Z',215+j*16,95,6);ctx.restore();
        }
        ctx.restore();
      }
    } else {
      const p=ctx.createImageData(720,480);
      for(let y=0;y<480;y++)for(let x=0;x<720;x++){
        const i=4*(y*720+x),a=Math.hypot(x-203,y-236),b=Math.hypot(x-517,y-243);
        const c=Math.cos(a*.068+Math.sin(b*.019)*1.6),d=Math.sin(b*.068+Math.cos(a*.019)*1.6);
        const v=125+61*c+61*d;
        p.data[i]=p.data[i+1]=p.data[i+2]=v;p.data[i+3]=255;
      }
      ctx.putImageData(p,0,0);
    }
    return window.Relief.luminance(720,480,ctx.getImageData(0,0,720,480).data);
  }
  return study;
})();
