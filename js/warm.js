// Mapa em cores quentes do modo vivid. Só pinta por cima: o piso clássico continua igual no render.js.
// Tudo entra nos chunks já cacheados (sem custo por frame) e sem ler pixels, então funciona também abrindo o arquivo direto.
const Warm=(()=>{
  const on=()=>VISUAL.mode==='vivid'&&VISUAL.scene==='warm';
  // gerador próprio: não mexe na sequência aleatória do cenário
  let seed=4242;const rnd=(a=0,b=1)=>a+(seed=(seed*48271)%2147483647)/2147483647*(b-a);
  const one=list=>list[Math.floor(rnd(0,list.length))%list.length];
  let extra=null;
  // tom quente: luz âmbar sobre o frio e um pouco da matiz, preservando claro e escuro
  const grade=(c,draw)=>{c.globalCompositeOperation='soft-light';c.globalAlpha=.7;draw('#eaa85c');
    c.globalCompositeOperation='color';c.globalAlpha=.13;draw('#8f8448');
    c.globalCompositeOperation='screen';c.globalAlpha=1;draw('#170e05');};
  const spotGlow=(c,x,y,r,rgb,a,flat=.5)=>{c.save();c.translate(x,y);c.scale(1,flat);const f=c.createRadialGradient(0,0,0,0,0,r);
    f.addColorStop(0,`rgba(${rgb},${a})`);f.addColorStop(.65,`rgba(${rgb},${a*.7})`);f.addColorStop(1,`rgba(${rgb},0)`);c.fillStyle=f;c.fillRect(-r,-r,r*2,r*2);c.restore();};
  const blades=(c,x,y,s,col)=>{c.strokeStyle=col;c.lineWidth=1.5*s;c.lineCap='round';c.beginPath();
    for(let i=-2;i<=2;i++){c.moveTo(x+i*2*s,y);c.quadraticCurveTo(x+i*3*s,y-6*s,x+i*5*s,y-(11-Math.abs(i)*2)*s);}c.stroke();};
  function build(W,H){
    const R=G.R,cx=R+20,cy=R/2+40,bottom=cy+R/2+4,items=[];
    const diamond=(c,r)=>{c.beginPath();c.moveTo(cx-r,cy);c.lineTo(cx,cy-r/2);c.lineTo(cx+r,cy);c.lineTo(cx,cy+r/2);c.closePath();};
    const put=(x,y,rx,ry,draw)=>items.push([x-rx,y-ry,x+rx,y+ry,c=>{diamond(c,R-4);c.clip();draw(c);}]);
    const land=()=>{for(let i=0;i<40;i++){const x=rnd(-R,R),z=rnd(-R,R);if(Math.abs(x)+Math.abs(z)<R-60&&MAP.sdf(x,z)>45)return [x,z,cx+x,cy+z/2];}return null;};
    // o piso inteiro (e o muro da frente) passa para o tom quente
    items.push([0,0,W,H,c=>{c.beginPath();c.moveTo(cx-R-4,cy);c.lineTo(cx,cy-R/2-4);c.lineTo(cx+R+4,cy);c.lineTo(cx+R+4,cy+80);c.lineTo(cx,cy+R/2+84);c.lineTo(cx-R-4,cy+80);c.closePath();c.clip();
      grade(c,col=>{c.fillStyle=col;c.fillRect(0,0,W,H);});}]);
    // a água volta ao azul-esverdeado por cima do filtro, senão fica barrenta
    const shore=MAP.paint(W,bottom,cx,cy);
    items.push([0,0,W,bottom,c=>{diamond(c,R);c.clip();c.globalAlpha=.6;c.drawImage(shore,0,0,shore.width*4,shore.height*4);}]);
    const area=(R/620)**2,n=v=>Math.round(v*area);
    // clareiras de terra e de capim seco, com bordas suaves
    for(let i=0;i<n(70);i++){const p=land();if(!p)continue;const rx=rnd(34,90),rgb=one(['176,132,78','122,126,58','150,104,66']),a=rnd(.16,.3);put(p[2],p[3],rx,rx*.5,c=>spotGlow(c,p[2],p[3],rx,rgb,a));}
    // acostamento de areia irregular e capim ao longo da avenida e das estradas
    const verge=(wx,wz)=>{if(MAP.sdf(wx,wz)<30)return;const x=cx+wx+rnd(-9,9),y=cy+wz/2+rnd(-5,5),r=rnd(13,24);
      put(x,y,r,r*.6,c=>spotGlow(c,x,y,r,'206,168,112',.5));
      if(rnd()>.45){const u=x+rnd(-12,12),v=y+rnd(-4,8),s=rnd(.55,.95),col=one(['#8d9150','#a5994f','#6f7d46']);put(u,v,14,16,c=>blades(c,u,v,s,col));}};
    for(let z=-420;z<=520;z+=26)for(const x of [-104,104])if(!(Math.abs(x)>80&&z>-70&&z<150))verge(x,z);
    for(const [x0,x1,z] of WORLD.roads)for(let x=x0;x<=x1;x+=28)for(const dz of [-48,48])verge(x,z+dz);
    // tufos com luz em cima
    for(let i=0;i<n(230);i++){const p=land();if(!p||Math.abs(p[0])<110)continue;const [,,x,y]=p,s=rnd(.6,1.1);
      put(x,y,18,20,c=>{c.fillStyle='rgba(30,18,10,.28)';c.beginPath();c.ellipse(x+3,y+1,11*s,3.4*s,0,0,7);c.fill();blades(c,x,y,s,'#62703c');blades(c,x+1,y-1,s*.72,'#b3a85c');});}
    // flores em pequenos grupos
    for(let i=0;i<n(46);i++){const p=land();if(!p||Math.abs(p[0])<110)continue;const [,,x,y]=p,col=one(['#e58a5c','#f4e2bd','#d97757']),dots=Array.from({length:5},()=>[rnd(-13,13),rnd(-7,7),rnd(1.3,2.4)]);
      put(x,y,18,12,c=>{for(const [u,v,r] of dots){c.fillStyle='rgba(30,18,10,.35)';c.beginPath();c.arc(x+u+1,y+v+1.5,r,0,7);c.fill();c.fillStyle=col;c.beginPath();c.arc(x+u,y+v,r,0,7);c.fill();}});}
    // sol baixo vindo do alto/esquerda
    items.push([0,0,W,bottom,c=>{diamond(c,R);c.clip();const g=c.createLinearGradient(cx-R*.7,cy-R*.45,cx+R*.7,cy+R*.45);
      g.addColorStop(0,'rgba(255,208,138,.17)');g.addColorStop(.5,'rgba(255,208,138,.03)');g.addColorStop(1,'rgba(52,22,14,.16)');c.fillStyle=g;c.fillRect(0,0,W,H);}]);
    return items;
  }
  const paintChunks=chunked;
  chunked=(w,h,size,items)=>paintChunks(w,h,size,on()?[...items,...(extra||(extra=build(w,h)))]:items);
  // árvores, arbustos e construções: cópia aquecida de cada imagem, feita uma vez
  const tinted=new WeakMap();
  const warmImage=img=>{let k=tinted.get(img);if(!k){k=sprite(img.width,img.height,c=>{c.drawImage(img,0,0);
    grade(c,col=>{const m=sprite(img.width,img.height,x=>{x.drawImage(img,0,0);x.globalCompositeOperation='source-in';x.fillStyle=col;x.fillRect(0,0,img.width,img.height);});c.drawImage(m,0,0);});});tinted.set(img,k);}return k;};
  const prop=Scenery.drawProp;
  Scenery.drawProp=function(c,p,hero){if(!on())return prop.call(this,c,p,hero);const cold=p.img;p.img=warmImage(cold);try{prop.call(this,c,p,hero);}finally{p.img=cold;}};
  // céu, névoa, feixe de sol e bordas
  let cold=null,hot=null;
  const skin=()=>({
    fog:sprite(256,128,c=>{c.scale(1,.5);const f=c.createRadialGradient(128,128,0,128,128,128);f.addColorStop(0,'rgba(232,196,150,.24)');f.addColorStop(1,'rgba(232,196,150,0)');c.fillStyle=f;c.fillRect(0,0,256,256);}),
    sun:sprite(256,256,c=>{const f=c.createRadialGradient(0,0,0,0,0,340);f.addColorStop(0,'rgba(255,206,134,.22)');f.addColorStop(.5,'rgba(255,206,134,.07)');f.addColorStop(1,'rgba(255,206,134,0)');c.fillStyle=f;c.fillRect(0,0,256,256);
      c.globalCompositeOperation='destination-out';c.rotate(.75);for(let i=-3;i<4;i++){c.fillStyle='rgba(0,0,0,.35)';c.fillRect(0,i*56,420,22);}}),
    shade:sprite(256,256,c=>{const f=c.createRadialGradient(128,128,80,128,128,182);f.addColorStop(0,'rgba(44,18,12,0)');f.addColorStop(1,'rgba(44,18,12,.46)');c.fillStyle=f;c.fillRect(0,0,256,256);})
  });
  const sky=Scenery.sky;
  Scenery.sky=function(){
    const b=this.backdrop;if(!on())return sky.call(this);
    if(b&&b.warm&&b.vw===G.w&&b.vh===G.h)return b;
    const s=sprite(Math.max(1,G.w),Math.max(1,G.h),c=>{const f=c.createLinearGradient(0,0,0,G.h);f.addColorStop(0,'#c99a72');f.addColorStop(.45,'#7d5a54');f.addColorStop(1,'#2e2230');c.fillStyle=f;c.fillRect(0,0,G.w,G.h);});
    s.vw=G.w;s.vh=G.h;s.warm=true;return this.backdrop=s;
  };
  function apply(){
    if(cold){Object.assign(Scenery,on()?(hot||(hot=skin())):cold);Scenery.backdrop=null;Scenery.rechunk();}
  }
  const make=Scenery.build;
  Scenery.build=function(){make.call(this);cold={fog:this.fog,sun:this.sun,shade:this.shade};extra=null;if(on())apply();};
  return {apply};
})();
