// Formas com contorno, cenário em cache offscreen, partículas, marcadores de chão e efeitos
let OUTLINE=INK; // o cenário troca por um tom suave enquanto pinta o cache
function blob(c,x,y,rx,ry,fill,line=2.5){c.beginPath();c.ellipse(x,y,rx,ry,0,0,7);c.fillStyle=fill;c.fill();if(line){c.lineWidth=line;c.strokeStyle=OUTLINE;c.stroke();}}
function poly(c,pts,fill,line=2.5){c.beginPath();pts.forEach((p,i)=>i?c.lineTo(p[0],p[1]):c.moveTo(p[0],p[1]));c.closePath();c.fillStyle=fill;c.fill();if(line){c.lineJoin='round';c.lineWidth=line;c.strokeStyle=OUTLINE;c.stroke();}}
function limb(c,pts,w,col){c.lineCap=c.lineJoin='round';for(const [lw,s] of [[w+4.5,OUTLINE],[w,col]]){c.beginPath();pts.forEach((p,i)=>i?c.lineTo(p.x,p.y):c.moveTo(p.x,p.y));c.lineWidth=lw;c.strokeStyle=s;c.stroke();}}
// Uma só luz (alto, à esquerda): sombra suave, alongada para baixo/direita, mais densa no contato
const LIGHT={angle:.3};
let SOFT=null;
function soft(c,x,y,w,h){
  if(!SOFT)SOFT=sprite(128,128,g=>{const f=g.createRadialGradient(64,64,0,64,64,64);
    f.addColorStop(0,'rgba(12,8,24,.62)');f.addColorStop(.55,'rgba(12,8,24,.38)');f.addColorStop(1,'rgba(12,8,24,0)');g.fillStyle=f;g.fillRect(0,0,128,128);});
  c.drawImage(SOFT,x-w/2,y-h/2,w,h);
}
function shadow(c,x,y,r,len=1){
  c.save();c.translate(x,y);c.rotate(LIGHT.angle);
  const a=c.globalAlpha;
  c.globalAlpha=a*.55;soft(c,r*(.75+(len-1)*1.2),0,r*3.3*len,r*1.5);  // penumbra longa e difusa
  c.globalAlpha=a;    soft(c,r*(.45+(len-1)*1.1),0,r*2.5*len,r*1.05); // corpo da projeção
                      soft(c,r*.1,0,r*1.7,r*.8);                      // contato
  c.globalAlpha=a*.8; soft(c,0,0,r*1.05,r*.52);                       // oclusão rente aos pés
  c.restore();
}
function sprite(w,h,draw){const k=document.createElement('canvas');k.width=w;k.height=h;draw(k.getContext('2d'));return k;}
let seed=7;const rnd=(a=0,b=1)=>a+(seed=(seed*16807)%2147483647)/2147483647*(b-a);
// Anel no plano do chão (elipse 2:1)
function ring(c,x,z,r,color,width=3,dash){
  const s=toScreen(x,z);c.save();c.beginPath();c.ellipse(s.x,s.y,r,r/2,0,0,7);
  if(dash){c.setLineDash(dash);c.lineDashOffset=-G.t*30;}
  if(dash){const a=c.globalAlpha;c.globalAlpha=a*.28;c.lineWidth=width+9;c.strokeStyle=color;c.stroke();c.globalAlpha=a;}
  c.lineWidth=width+4;c.strokeStyle='rgba(10,12,20,.8)';c.stroke();c.lineWidth=width;c.strokeStyle=color;c.stroke();c.restore();
  // anel tracejado = alvo: quatro setas apontando para o centro
  if(dash)for(let i=0;i<4;i++){
    const a=i*Math.PI/2+G.t*.8,p=(d,w)=>[s.x+Math.cos(a)*d-Math.sin(a)*w,s.y+(Math.sin(a)*d+Math.cos(a)*w)/2];
    poly(c,[p(r+2,0),p(r+14,7),p(r+14,-7)],color,2);
  }
}
// Áreas de perigo: fundo fixo, preenchimento de 0% a 100% até o impacto e borda pulsante (acelera no fim)
function teleStyle(c,path,fill,k){
  path(1);c.fillStyle='rgba(190,40,40,.24)';c.fill();
  fill(k);c.fillStyle='rgba(255,92,58,.52)';c.fill();
  const pulse=.5+.5*Math.sin(G.t*(10+k*22));
  path(1);c.lineJoin='round';c.lineWidth=6+pulse*2;c.strokeStyle='rgba(20,8,8,.75)';c.stroke();
  c.lineWidth=2.5+pulse*2;c.strokeStyle=k>.8&&pulse>.5?'#ffe08a':'#ff7a5c';c.stroke();
  path(1.07);c.lineWidth=1.2;c.strokeStyle='rgba(255,150,130,.55)';c.stroke();
}
function teleCircle(c,x,z,r,k){
  k=clamp(k,0,1);const s=toScreen(x,z),path=u=>{c.beginPath();c.ellipse(s.x,s.y,r*u,r*u/2,0,0,7);};
  teleStyle(c,path,path,k);
}
// área do próprio golpe (âmbar, para não confundir com o perigo vermelho dos monstros)
function areaCue(c,x,z,r,k){
  k=clamp(k,0,1);const s=toScreen(x,z),oval=u=>{c.beginPath();c.ellipse(s.x,s.y,r*u,r*u/2,0,0,7);};
  c.save();oval(1);c.fillStyle='rgba(255,190,70,.22)';c.fill();oval(.3+.7*k);c.fillStyle='rgba(255,190,70,.35)';c.fill();
  oval(1);c.lineWidth=6;c.strokeStyle='rgba(30,16,6,.75)';c.stroke();c.lineWidth=2.5;c.strokeStyle='#ffd36a';c.stroke();c.restore();
}
function teleLane(c,x,z,a,len,w,k){
  k=clamp(k,0,1);const ux=Math.cos(a),uz=Math.sin(a);
  const path=u=>{c.beginPath();[[0,w],[len*u,w],[len*u+(u===1?18:0),0],[len*u,-w],[0,-w]].forEach(([d,v],i)=>{const p=toScreen(x+ux*d-uz*v,z+uz*d+ux*v);i?c.lineTo(p.x,p.y):c.moveTo(p.x,p.y);});c.closePath();};
  teleStyle(c,path,u=>path(Math.min(u,.999)),k);
}
// Brilho pré-renderizado (mais barato que shadowBlur) e somado à cena
const GLOWS={};
function glow(c,x,y,r,color,alpha=1){
  const img=GLOWS[color]||(GLOWS[color]=sprite(96,96,g=>{const f=g.createRadialGradient(48,48,0,48,48,48);
    f.addColorStop(0,color+'cc');f.addColorStop(.35,color+'55');f.addColorStop(1,color+'00');g.fillStyle=f;g.fillRect(0,0,96,96);}));
  const a=c.globalAlpha,m=c.globalCompositeOperation;c.globalAlpha=a*alpha;c.globalCompositeOperation='lighter';
  c.drawImage(img,x-r,y-r,r*2,r*2);c.globalAlpha=a;c.globalCompositeOperation=m;
}
// Nome e barra sobre a cabeça
function nameplate(c,x,y,name,color,hp,max,bar){
  c.save();c.font='900 12px Trebuchet MS';c.textAlign='center';c.lineJoin='round';c.lineWidth=3.5;c.strokeStyle='rgba(12,10,18,.9)';
  c.strokeText(name,x,y);c.fillStyle=color;c.fillText(name,x,y);
  c.fillStyle='rgba(12,10,18,.9)';c.fillRect(x-22,y+4,44,6);c.fillStyle=bar;c.fillRect(x-20.5,y+5.5,41*clamp(hp/max,0,1),3);c.restore();
}
// --- Câmera: zoom configurável em torno do centro da tela. Mude CAMERA.zoom aqui ou chame CAMERA.set(1.25) ---
const CAMERA={zoom:1,min:.75,max:1.6,
  // passos em que um chunk de 256px continua com largura inteira em pixels físicos
  snap(z){const u=256*Math.min(2,devicePixelRatio||1);return Math.round(clamp(z,this.min,this.max)*u)/u;},
  set(z){const next=this.snap(z);if(next===this.zoom)return this.zoom;this.zoom=next;Scenery.rechunk();return next;},
  apply(c,z=this.zoom){if(z===1)return;const x=G.w/2,y=G.h/2;c.translate(x,y);c.scale(z,z);c.translate(-x,-y);},
  // retângulo visível, nas coordenadas anteriores ao zoom (para não desenhar o que está fora)
  view(){const x=G.w/2,y=G.h/2,z=this.zoom;return {l:x-x/z,t:y-y/z,r:x+x/z,b:y+y/z};}
};
// cliques e toques no mundo: desfaz o zoom antes de os controles lerem as coordenadas (só no canvas, a HUD não muda)
for(const type of ['pointerdown','pointermove','mousemove'])addEventListener(type,e=>{
  if(CAMERA.zoom===1||!(e.target instanceof HTMLCanvasElement))return;
  const x=G.w/2+(e.clientX-G.w/2)/CAMERA.zoom,y=G.h/2+(e.clientY-G.h/2)/CAMERA.zoom;
  Object.defineProperties(e,{clientX:{get:()=>x},clientY:{get:()=>y}});
},true);
// --- Piso: presets de textura (pintados uma vez no cache, sem custo por frame) ---
const FLOOR_PRESETS={
  simples:{grain:1100,pebbles:0,blades:0,specks:0},
  detalhado:{grain:2400,pebbles:1400,blades:1100,specks:14}
};
const FLOOR='detalhado';
// Piso em chunks: cada pedaço é pintado uma vez e só os visíveis são copiados por frame
function chunked(w,h,size,items){
  const res=Math.min(2,(devicePixelRatio||1)*CAMERA.zoom),list=[],pad=2;
  for(let y=0;y<h;y+=size)for(let x=0;x<w;x+=size){
    const cw=Math.min(size,w-x),ch=Math.min(size,h-y);
    const pw=Math.ceil((cw+pad*2)*res),ph=Math.ceil((ch+pad*2)*res);
    const img=sprite(pw,ph,c=>{c.scale(res,res);c.translate(pad-x,pad-y);
      for(const [x0,y0,x1,y1,draw] of items)if(x1>=x-pad&&x0<=x+cw+pad&&y1>=y-pad&&y0<=y+ch+pad){c.save();draw(c);c.restore();}});
    list.push({img,x:x-pad,y:y-pad,w:pw/res,h:ph/res});
  }
  return list;
}
function stroke(c,color,width,from,...curve){c.strokeStyle=color;c.lineWidth=width;c.lineCap='round';c.beginPath();c.moveTo(...from);c.quadraticCurveTo(...curve);c.stroke();}
const rect=(c,x,y,w,h,fill,line=2)=>poly(c,[[x,y],[x+w,y],[x+w,y+h],[x,y+h]],fill,line);
const pick=list=>list[Math.floor(rnd(0,list.length))%list.length];
const Scenery={props:[],chunks:[],motes:[],lights:[],backdrop:null,shade:null,
  // repinta o chão quando o zoom muda a resolução necessária
  rechunk(){if(!this.floor)return;const line=OUTLINE;OUTLINE='rgba(30,22,40,.42)';this.chunks=chunked(...this.floor);OUTLINE=line;},
  build(){
    CAMERA.zoom=CAMERA.snap(CAMERA.zoom);const look=FLOOR_PRESETS[FLOOR],slabs=[];
    OUTLINE='rgba(30,22,40,.42)';
    const R=G.R;
    // --- props em sprites próprios: entram no Y-sort e ficam translúcidos na frente do herói ---
    const tuft=(c,x,y,s,col)=>{for(let i=-3;i<=3;i++)stroke(c,col,2*s,[x+i*2*s,y],x+i*3*s,y-9*s,x+i*6*s,y-(15-Math.abs(i)*2)*s);};
    const pavilion=sprite(320,230,c=>{
      rect(c,30,188,260,26,'#5d5a66');rect(c,30,188,260,7,'#8a8690',0);
      for(let i=0;i<3;i++)rect(c,124-i*7,196+i*9,72+i*14,9,i%2?'#77737f':'#8a8690',1.5);
      rect(c,52,108,216,80,'#2a1f2c');
      for(const x of [62,104,180,222]){rect(c,x,122,36,62,'#2f6a68');rect(c,x+6,128,24,30,'#cfe3d0',1.5);
        c.strokeStyle='#2f6a68';c.lineWidth=1.5;for(let u=x+12;u<x+30;u+=6){c.beginPath();c.moveTo(u,128);c.lineTo(u,158);c.stroke();}
        c.beginPath();c.moveTo(x+6,143);c.lineTo(x+30,143);c.stroke();}
      for(const x of [50,98,142,170,214,262])rect(c,x,104,8,86,'#8c3b3b',1.5);
      rect(c,42,100,236,11,'#3d7a6c');for(let x=50;x<272;x+=12)blob(c,x,111,3,3,'#d9a74a',1);
      // telhado curvo com beirais erguidos
      c.beginPath();c.moveTo(6,88);c.quadraticCurveTo(50,108,92,103);c.lineTo(228,103);c.quadraticCurveTo(270,108,314,88);
      c.quadraticCurveTo(262,74,234,34);c.lineTo(86,34);c.quadraticCurveTo(58,74,6,88);c.closePath();c.fillStyle='#3b4260';c.fill();c.lineWidth=2;c.strokeStyle=OUTLINE;c.stroke();
      for(let i=0;i<=14;i++){const t=i/14,x0=94+t*132,x1=40+t*240;stroke(c,'#59628a',3.5,[x0,38],(x0+x1)/2,70,x1,97);blob(c,x1,99,3.4,3,'#6d769e',1);}
      rect(c,80,24,160,12,'#2b3048');for(const x of [80,240])poly(c,[[x-9,36],[x-4,12],[x+4,22],[x+9,36]],'#2b3048');
      blob(c,160,24,11,9,'#d9a74a');blob(c,157,21,4,3,'#ffe7a8',0);});
    const pine=sprite(150,190,c=>{
      stroke(c,OUTLINE,15,[78,182],60,130,80,62);stroke(c,'#5b3f3a',12,[78,182],60,130,80,62);stroke(c,'#7d5a4c',3,[74,176],60,130,76,70);
      stroke(c,'#5b3f3a',6,[72,122],48,112,40,104);stroke(c,'#5b3f3a',6,[72,98],96,92,110,84);
      for(const [x,y,rx] of [[40,102,34],[112,82,32],[78,58,42],[84,30,28]]){blob(c,x,y+4,rx,rx*.34,'#1f4740',2.5);blob(c,x-3,y,rx*.82,rx*.27,'#336b52',0);blob(c,x-9,y-3,rx*.45,rx*.14,'#6a9c66',0);}});
    const lantern=sprite(60,100,c=>{
      rect(c,18,84,24,10,'#6c6873');rect(c,25,52,10,32,'#86828e');rect(c,16,42,28,12,'#6c6873');rect(c,19,22,22,20,'#9a96a2');
      rect(c,25,26,10,12,'#ffd982',1);poly(c,[[8,24],[22,12],[38,12],[52,24]],'#55525f');blob(c,30,9,5,5,'#86828e');glow(c,30,32,26,'#ffb347',.9);});
    const post=sprite(60,110,c=>{
      rect(c,26,22,8,82,'#8c3b3b');rect(c,20,100,20,8,'#6c6873');blob(c,30,20,6,6,'#d9a74a');
      poly(c,[[34,30],[54,34],[50,62],[42,56],[34,64]],'#b8453f');stroke(c,'#e8c46a',2,[37,38],43,46,48,44);});
    const bush=sprite(90,60,c=>{blob(c,45,45,30,11,'#27503f',0);for(const [x,y,s] of [[24,50,.9],[64,50,1],[45,53,1.3]]){tuft(c,x,y,s,'#2f6248');tuft(c,x+2,y-2,s*.7,'#6fa25e');}
      for(const [x,y] of [[30,34],[56,30],[66,40]])blob(c,x,y,2.6,2.6,'#e9dcc4',1);});
    // --- chão: itens [x0,y0,x1,y1,desenho] repartidos em chunks ---
    const W=R*2+40,H=R+160,cx=R+20,cy=R/2+40,items=[];
    const d=(r,dy=0)=>[[cx-r,cy+dy],[cx,cy-r/2+dy],[cx+r,cy+dy],[cx,cy+r/2+dy]];
    const at=(x,z)=>[cx+x,cy+z/2],spot=()=>[cx+rnd(-R,R),cy+rnd(-R/2,R/2)];
    const clip=c=>{c.beginPath();d(R-3).forEach((p,i)=>i?c.lineTo(...p):c.moveTo(...p));c.clip();};
    const put=(x,y,rx,ry,draw)=>items.push([x-rx,y-ry,x+rx,y+ry,c=>{clip(c);draw(c);}]);
    const free=(x0,y0,x1,y1,draw)=>items.push([x0,y0,x1,y1,draw]);
    // muro de arrimo nas bordas da frente, mureta baixa nas de trás
    for(const [from,dir] of [[cx-R,1],[cx,-1]])for(let i=0;i<R;i+=30){
      const x=from+i,y=dir>0?cy+i/2:cy+R/2-i/2,x2=x+30,y2=y+dir*15;
      const tones=[0,1,2].map(row=>pick(row?row>1?['#3d3847','#423c4c','#393444']:['#4c4654','#514b59','#484250']:['#5b5460','#615a66','#565060']));
      free(x-3,Math.min(y,y2)-3,x2+3,Math.max(y,y2)+80,c=>{
        for(let row=0;row<3;row++){const t=row*22;poly(c,[[x,y+t],[x2,y2+t],[x2,y2+t+22],[x,y+t+22]],tones[row],1);}
        const f=c.createLinearGradient(0,y,0,y+76);f.addColorStop(0,'rgba(255,230,200,.10)');f.addColorStop(1,'rgba(8,6,20,.55)');poly(c,[[x,y],[x2,y2],[x2,y2+66],[x,y+66]],f,0);
        stroke(c,'#3c6048',6,[x,y+2],x+15,(y+y2)/2+8,x2,y2+2);});
    }
    free(0,0,W,cy+R/2+4,c=>poly(c,d(R),'#59604a',3));
    // terra e grama em losangos de tons próximos
    for(let row=-20;row<=20;row++)for(let col=-10;col<=10;col++){
      const x=cx+col*64+(row&1)*32,y=cy+row*16,n=Math.sin(col*1.1+row*.45)+Math.sin(row*.6-col*.8)+rnd(-.4,.4);
      const fill=n>.8?'#5f594d':n>.2?'#5b5d4b':n<-.8?'#535e49':'#575f4a';
      if(Math.abs(x-cx)/R+Math.abs(y-cy)/(R/2)<1.1)put(x,y,33,17,c=>poly(c,[[x-32.5,y],[x,y-16.5],[x+32.5,y],[x,y+16.5]],fill,0));
    }
    const patch=(x,y,rx,rgb,a)=>put(x,y,rx,rx*.5,c=>{c.translate(x,y);c.scale(1,.5);const f=c.createRadialGradient(0,0,0,0,0,rx);f.addColorStop(0,`rgba(${rgb},${a})`);f.addColorStop(1,`rgba(${rgb},0)`);c.fillStyle=f;c.fillRect(-rx,-rx,rx*2,rx*2);});
    for(let i=0;i<190;i++){const [x,y]=spot();patch(x,y,rnd(26,80),pick(['122,78,66','74,108,70','40,36,54','150,138,100']),.3);}
    // avenida e pátio central de lajes
    const slab=(wx,wz,w,h)=>{const [px,py]=at(wx,wz),fill=pick(['#77737a','#706c74','#7e7a80','#6b6870']),jx=rnd(-2,2),jy=rnd(-1,1),crack=rnd()>.84;
      slabs.push([px,py,w,h]);
      put(px,py,w,h+2,c=>{const q=[[px-w/2+jx,py-h/2],[px+w/2,py-h/2+jy],[px+w/2-jx,py+h/2],[px-w/2,py+h/2-jy]];
        poly(c,q.map(([u,v])=>[u+3,v+4]),'rgba(14,10,24,.28)',0);poly(c,q.map(([u,v])=>[u,v+2]),'#4a4550',0);poly(c,q,fill,0);
        if(crack){c.strokeStyle='rgba(30,24,40,.45)';c.lineWidth=1;c.beginPath();c.moveTo(px-w*.3,py-h*.3);c.lineTo(px-w*.05,py);c.lineTo(px+w*.02,py+h*.1);c.lineTo(px+w*.22,py+h*.35);c.stroke();}c.strokeStyle='rgba(215,208,200,.22)';c.lineWidth=1;c.beginPath();c.moveTo(q[3][0],q[3][1]);c.lineTo(q[0][0],q[0][1]);c.lineTo(q[1][0],q[1][1]);c.stroke();});};
    for(let z=-420;z<=520;z+=34)for(let x=-72;x<=72;x+=36){const off=(Math.round(z/34)&1)*18;if(rnd()>.07)slab(x+off-9,z,34,15);}
    for(let z=-60;z<=140;z+=40)for(let x=-180;x<=180;x+=40)if(Math.abs(x)>80&&Math.abs(x)/190+Math.abs(z-40)/150<1&&rnd()>.1)slab(x,z,38,18);
    // medalhões entalhados (motivo de estrela de oito pontas)
    for(const [z,r] of [[40,74],[-250,46],[330,46]]){const [px,py]=at(0,z);
      put(px,py,r+10,r/2+10,c=>{const oct=(k,col,line)=>poly(c,Array.from({length:8},(_,i)=>{const a=i*.785+.39;return [px+Math.cos(a)*k,py+Math.sin(a)*k/2];}),col,line);
        oct(r+6,'#57535d',2);oct(r,'#827d84',1.5);oct(r*.7,'#6c6871',1.5);
        poly(c,Array.from({length:16},(_,i)=>{const a=i*.3927,k=i%2?r*.24:r*.56;return [px+Math.cos(a)*k,py+Math.sin(a)*k/2];}),'#8d878c',1.5);blob(c,px,py,r*.14,r*.07,'#57535d',1.5);});}
    // mato, flores e cascalho
    for(let i=0;i<300;i++){const [x,y]=spot();if(Math.abs(x-cx)<95)continue;const col=pick(['#3f6346','#557a4c','#72955a']),s=rnd(.5,.85);put(x,y,16,18,c=>tuft(c,x,y,s,col));}
    for(let i=0;i<90;i++){const [x,y]=spot(),col=pick(['#d8d0bc','#c99a9a','#a9b8cc']);put(x,y,4,4,c=>blob(c,x,y,1.8,1.4,col,0));}
    for(let i=0;i<110;i++){const [x,y]=spot(),rx=rnd(1.5,4);put(x,y,6,5,c=>{blob(c,x,y+1,rx,rx*.6,'#3f3a44',0);blob(c,x,y,rx,rx*.55,'#8a858a',0);});}
    for(const [from,dir] of [[cx-R,-1],[cx,1]])for(let i=8;i<R;i+=44){
      const x=from+i,y=dir<0?cy-i/2:cy-R/2+i/2;
      free(x-4,y-36,x+52,y+36,c=>{stroke(c,INK,9,[x,y-13],x+22,y+dir*11-13,x+44,y+dir*22-13);stroke(c,'#7a7580',5,[x,y-13],x+22,y+dir*11-13,x+44,y+dir*22-13);rect(c,x-4,y-18,9,20,'#8a8690',1.5);blob(c,x,y-19,5,3.5,'#a19da8',1.5);});
    }
    // grão fino (um único padrão repetido, alinhado ao mundo) e escurecimento junto à borda
    const grain=sprite(128,128,c=>{for(let i=0;i<look.grain;i++){c.fillStyle=rnd()>.5?`rgba(255,240,215,${rnd(.03,.11)})`:`rgba(10,6,22,${rnd(.05,.18)})`;c.fillRect(Math.floor(rnd(0,127)),Math.floor(rnd(0,127)),rnd()>.8?2:1,1);}});
    free(0,0,W,cy+R/2+4,c=>{clip(c);c.fillStyle=c.createPattern(grain,'repeat');c.fillRect(0,0,W,H);
      c.beginPath();d(R-2).forEach((p,i)=>i?c.lineTo(...p):c.moveTo(...p));c.closePath();c.strokeStyle='rgba(14,10,26,.07)';
      for(const w of [70,46,26,12]){c.lineWidth=w;c.stroke();}
      c.lineWidth=2;c.strokeStyle='rgba(225,215,190,.22)';c.stroke();});
    // micro-detalhe: cascalho fino, fiapos de grama e poros nas lajes (sorteado aqui, igual em todos os chunks)
    const many=(n,make)=>Array.from({length:n},make);
    const pebbles=many(look.pebbles,()=>[...spot(),rnd(.6,1.7)]);
    const blades=many(look.blades,()=>[...spot(),rnd(-2,2),rnd(2.5,6),pick(['#6f8a55','#4a6444','#85996a'])]).filter(([x])=>Math.abs(x-cx)>90);
    const specks=slabs.flatMap(([px,py,w,h])=>many(look.specks,()=>[px+rnd(-w*.44,w*.44),py+rnd(-h*.4,h*.4),rnd()>.5]));
    free(0,0,W,cy+R/2+4,c=>{clip(c);
      for(const [x,y,r] of pebbles){c.fillStyle='rgba(16,10,24,.35)';c.fillRect(x,y+r*.6,r*1.8,r);c.fillStyle='rgba(196,186,170,.4)';c.fillRect(x,y,r*1.5,r*.8);}
      c.lineWidth=1;for(const [x,y,lean,len,color] of blades){c.strokeStyle=color;c.beginPath();c.moveTo(x,y);c.lineTo(x+lean,y-len);c.stroke();}
      for(const [x,y,light] of specks){c.fillStyle=light?'rgba(226,218,208,.28)':'rgba(24,18,32,.3)';c.fillRect(x,y,1.4,1);}});
    // --- posições, sombras e colisão ---
    const pines=[[-420,-60],[-300,-220],[170,-370],[390,-140],[460,60],[-390,150],[290,250],[-180,340],[-190,-380]];
    const bushes=[[-250,60],[130,-200],[380,-30],[-60,-500],[140,350],[-290,230],[40,480],[-160,200],[220,-240]];
    const lanterns=[[-118,-300],[118,-300],[-118,220],[118,220]];
    const posts=[[-200,-60],[200,-30]];
    const rocks=[[-190,-160,1],[240,90,1.2],[-80,260,1]];
    const cast=(x,z,r,len)=>{const [px,py]=at(x,z),m=r*len*2.6;put(px,py,m,m*.6,c=>shadow(c,px,py,r,len));};
    for(const [x,z] of pines)cast(x,z,34,1.35);for(const [x,z] of bushes)cast(x,z,24,1);
    for(const [x,z] of lanterns){const [px,py]=at(x,z);put(px,py,80,44,c=>{c.translate(px,py);c.scale(1,.55);glow(c,0,0,78,'#ffb347',.42);});cast(x,z,13,1.6);}for(const [x,z] of posts)cast(x,z,9,2);
    for(const [x,z,s] of rocks){
      cast(x,z,28*s,1);
      const [px,py]=at(x,z),p=a=>a.map(([u,v])=>[px+u*s,py+v*s]);
      put(px,py,32*s,40*s,c=>{poly(c,p([[-26,2],[-18,-22],[4,-30],[24,-16],[28,4],[4,12]]),'#625c68');
        poly(c,p([[-18,-22],[4,-30],[24,-16],[2,-10]]),'#918a94',1.5);blob(c,px-9*s,py-17*s,11*s,5*s,'#4c6e4a',0);});
      G.solids.push({x,z,r:26*s});
    }
    this.floor=[W,H,256,items];this.chunks=chunked(...this.floor);this.oy=cy;
    const add=(img,x,z,ax,ay,r,sw,light)=>{this.props.push({img,x,z,ax,ay,sw,light,ph:rnd(0,7)});if(r)G.solids.push({x,z,r});};
    add(pavilion,0,-455,160,212,0,0,null);for(const x of [-105,-52,0,52,105])G.solids.push({x,z:-462,r:30});
    for(const [x,z] of pines)add(pine,x,z,75,182,17,.014);
    for(const [x,z] of bushes)add(bush,x,z,45,53,0,.07);
    this.lights=[];
    for(const [x,z] of lanterns)add(lantern,x,z,30,92,12,0,['#ffb347',60,34]);
    for(const [x,z] of posts)add(post,x,z,30,106,9,0);
    this.shade=sprite(256,256,c=>{const f=c.createRadialGradient(128,128,75,128,128,182);f.addColorStop(0,'rgba(20,10,32,0)');f.addColorStop(1,'rgba(20,10,32,.55)');c.fillStyle=f;c.fillRect(0,0,256,256);});
    OUTLINE=INK;this.backdrop=null;
    this.fog=sprite(256,128,c=>{c.scale(1,.5);const f=c.createRadialGradient(128,128,0,128,128,128);f.addColorStop(0,'rgba(150,170,215,.30)');f.addColorStop(1,'rgba(150,170,215,0)');c.fillStyle=f;c.fillRect(0,0,256,256);});
    this.motes=Array.from({length:32},(_,i)=>({x:rnd(0,2000),y:rnd(0,1200),v:rnd(6,18),ph:rnd(0,7),petal:i<20}));
  },
  sky(){
    const b=this.backdrop;if(b&&b.vw===G.w&&b.vh===G.h)return b;
    const s=sprite(Math.max(1,G.w),Math.max(1,G.h),c=>{
      const f=c.createLinearGradient(0,0,0,G.h);f.addColorStop(0,'#4a5578');f.addColorStop(.45,'#343a5c');f.addColorStop(1,'#14132a');c.fillStyle=f;c.fillRect(0,0,G.w,G.h);
      const l=c.createRadialGradient(G.w*.3,G.h*.12,0,G.w*.3,G.h*.12,Math.max(G.w,G.h)*.75);l.addColorStop(0,'rgba(190,180,215,.28)');l.addColorStop(1,'rgba(190,180,215,0)');c.fillStyle=l;c.fillRect(0,0,G.w,G.h);});
    s.vw=G.w;s.vh=G.h;return this.backdrop=s;
  },
  drawGround(c){
    c.drawImage(this.sky(),0,0,G.w,G.h);
    // névoa em duas profundidades e sombra da ilha no abismo
    const W=G.w+640,wrap=v=>((v%W)+W)%W-480;
    for(let i=0;i<7;i++){const far=i%2,x=wrap(i*311-G.cam.x*(far?.12:.3)+G.t*(far?4:7)),y=G.h*(.08+(i*.37%.9))-G.cam.z*(far?.04:.1);
      c.globalAlpha=far?.55:.85;c.drawImage(this.fog,x,y,far?360:520,far?130:200);}
    c.globalAlpha=1;CAMERA.apply(c);const m=toScreen(0,0),view=CAMERA.view();soft(c,m.x+40,m.y+G.R*.34,G.R*2.5,G.R*1.15);
    // encaixa a origem no pixel físico, já considerando tremor e densidade da tela
    const o=toScreen(0,0),t=c.getTransform(),snap=(v,off,s)=>(Math.round(off+v*s)-off)/s,ox=snap(o.x-G.R-20,t.e,t.a),oy=snap(o.y-this.oy,t.f,t.d);
    for(const k of this.chunks){const x=ox+k.x,y=oy+k.y;if(x<view.r+8&&y<view.b+8&&x+k.w>view.l-8&&y+k.h>view.t-8)c.drawImage(k.img,x,y,k.w,k.h);}
    drawDecals(c);
    this.drawHeroShade(c);
    this.drawAmbient(c);
    Shots.drawGround(c);
    this.drawGuide(c);
  },
  // chão vivo: sombras de copa passando, luz da clareira respirando e tremular das lanternas
  drawAmbient(c){
    const t=G.t,view=CAMERA.view();
    for(let i=0;i<3;i++){const s=toScreen(((t*(9+i*3)+i*430)%1300)-650,-260+i*250+Math.sin(t*.13+i)*40);c.globalAlpha=.28;soft(c,s.x,s.y,330-i*40,150-i*18);}
    c.globalAlpha=1;const m=toScreen(Math.sin(t*.11)*60,40);glow(c,m.x,m.y,230,'#ffd9a0',.07+.035*Math.sin(t*.7));
    let i=0;for(const p of this.props){
      if(!p.light)continue;i++;const s=toScreen(p.x,p.z);if(s.x<view.l-90||s.x>view.r+90||s.y<view.t-60||s.y>view.b+60)continue;
      const k=.5+.3*Math.sin(t*7+i*2.1)+.2*Math.sin(t*13+i);
      c.save();c.translate(s.x,s.y);c.scale(1,.5);glow(c,0,0,70+10*k,'#ffb347',.16+.14*k);c.restore();
    }
  },
  // brasas das lanternas e folhas caindo das árvores: calculadas pelo tempo, sem alocar nada
  drawAir(c){
    const t=G.t,view=CAMERA.view();let i=0;
    for(const p of this.props){
      const s=toScreen(p.x,p.z);i++;if(s.x<view.l-80||s.x>view.r+80||s.y<view.t-20||s.y>view.b+220)continue;
      if(p.light){for(let j=0;j<3;j++){const k=(t*.55+j/3+i*.17)%1;c.globalAlpha=(1-k)*.9;c.fillStyle=j%2?'#ffd27a':'#ff8a3a';c.fillRect(s.x+Math.sin(t*2+j*4+i)*9*k,s.y-58-k*46,2.2,2.2);}}
      else if(p.sw===.014){for(let j=0;j<2;j++){const k=(t*.11+j*.5+i*.23)%1,x=s.x+(j?-24:28)+Math.sin(k*9+i)*16+k*22,y=s.y-112+k*118;
        c.globalAlpha=Math.min(1,(1-k)*4)*.85;c.fillStyle=j?'#6a9c66':'#a9b35a';c.beginPath();c.ellipse(x,y,3.6,1.8,k*11+j,0,7);c.fill();}}
    }
    c.globalAlpha=1;
  },
  // escurece o chão sob o herói enquanto ataca ou usa o dash (e sob cada pós-imagem), com entrada e saída suaves
  drawHeroShade(c){
    const busy=hero.atk||hero.crush||hero.crushPose>0||hero.spin>0||hero.dash>0,step=clamp(G.t-(this.shadeT||0),0,.05);this.shadeT=G.t;
    this.shadeK=approach(this.shadeK||0,busy?1:0,step*(busy?14:6));
    for(const g of hero.ghosts){const s=toScreen(g.x,g.z);c.globalAlpha=Math.max(0,1-g.t/.32)*.7;soft(c,s.x,s.y,44,20);}
    if(this.shadeK){const o=toScreen(hero.x,hero.z);c.globalAlpha=this.shadeK;soft(c,o.x,o.y,86,40);soft(c,o.x,o.y,52,25);}
    c.globalAlpha=1;
  },
  // trilha de pontos dourados até o item de missão caído
  drawGuide(c){
    const p=Quest.page;if(!p)return;
    const d=dist(hero,p);
    for(let u=36+(G.t*30)%26;u<d-28;u+=26){const s=toScreen(hero.x+(p.x-hero.x)*u/d,hero.z+(p.z-hero.z)*u/d);blob(c,s.x,s.y,3.2,2,'#ffd766',1.5);}
    const s=toScreen(p.x,p.z);glow(c,s.x,s.y,38,'#ffc83d',.6);ring(c,p.x,p.z,24+Math.sin(G.t*4)*2,'#ffd766',2.5);
  },
  drawProp(c,p,hero){
    const s=toScreen(p.x,p.z),hs=toScreen(hero.x,hero.z),view=CAMERA.view();
    if(s.x<view.l-p.ax-20||s.x>view.r+p.ax+20||s.y<view.t-20||s.y>view.b+p.ay+20)return;
    c.save();c.translate(s.x,s.y);
    // fica translúcido quando esconde o herói
    if(p.z>hero.z&&Math.abs(hs.x-s.x)<p.ax*.7+8&&s.y-hs.y<p.ay)c.globalAlpha=.4;
    if(p.sw)c.transform(1,0,Math.sin(G.t*1.7+p.ph)*p.sw,1,0,0);
    c.drawImage(p.img,-p.ax,-p.ay);
    if(p.light)glow(c,0,-p.light[1],p.light[2],p.light[0],.3+.12*Math.sin(G.t*5+p.ph));
    c.restore();
  },
  // pétalas, vaga-lumes e escurecimento das bordas
  drawMotes(c){
    c.save();CAMERA.apply(c,1/CAMERA.zoom);
    const W=G.w+80,H=G.h+80,wrap=(v,m)=>((v%m)+m)%m;
    for(const m of this.motes){
      const x=wrap(m.x-G.cam.x+G.t*(m.petal?m.v:0)+Math.sin(G.t*.8+m.ph)*18,W)-40,y=wrap(m.y-G.cam.z/2+G.t*m.v*(m.petal?.7:-.4),H)-40;
      if(m.petal){c.fillStyle='rgba(235,188,196,.75)';c.beginPath();c.ellipse(x,y,3.4,1.8,G.t*1.5+m.ph,0,7);c.fill();}
      else glow(c,x,y,6,'#ffd98a',.5+.45*Math.sin(G.t*2+m.ph));
    }
    c.drawImage(this.shade,-8,-8,G.w+16,G.h+16);c.restore();
  }
};
// --- Sprite sheets (pixel art gerada no código ou PNG externo, no mesmo formato) ---
// Folha: colunas = quadros; linhas = animação + direção. meta:
// {fw,fh: tamanho do quadro; ax,ay: ponto dos pés; scale; rows:{anim:linha inicial}; frames:{anim:quantos};
//  dirs:{down,side,up: deslocamento de linha; opcionais downSide,upSide: diagonais olhando para a direita};
//  attackSplit (opcional): quadros de [preparo, corte, recuperação], somando frames.attack; fps (opcional): {idle}; glow (opcional): [linha][coluna] = [x,y] do brilho da arma}
// "side" é desenhado olhando para a direita; para a esquerda o quadro é espelhado.
function drawSheet(c,sheet,anim,dir,frame,x,y,flip,tint){
  const {fw,fh,ax,ay,scale}=sheet,row=sheet.rows[anim]+(sheet.dirs[dir]??sheet.dirs.side),col=frame%sheet.frames[anim];
  const img=tint?tintSheet(sheet,tint):sheet.img,smooth=c.imageSmoothingEnabled;
  c.save();c.imageSmoothingEnabled=false;c.translate(Math.round(x),Math.round(y));if(flip)c.scale(-1,1);
  c.drawImage(img,col*fw,row*fh,fw,fh,-ax*scale,-ay*scale,fw*scale,fh*scale);c.restore();c.imageSmoothingEnabled=smooth;
}
// silhueta de uma cor só (rastro do dash, flash de dano), criada uma vez por folha
function tintSheet(sheet,color){
  const cache=sheet.tints||(sheet.tints={});
  return cache[color]||(cache[color]=sprite(sheet.img.width,sheet.img.height,c=>{c.drawImage(sheet.img,0,0);c.globalCompositeOperation='source-in';c.fillStyle=color;c.fillRect(0,0,sheet.img.width,sheet.img.height);}));
}
// Carrega um PNG com o mesmo layout; se falhar, o jogo segue com a folha atual
function loadSheet(url,meta,onReady){
  const img=new Image();
  img.onload=()=>{
    const cols=Math.max(...Object.values(meta.frames)),rows=Math.max(...Object.values(meta.rows))+Math.max(...Object.values(meta.dirs))+1;
    if(img.width<cols*meta.fw||img.height<rows*meta.fh){console.warn(`Sprite sheet ${url}: esperado pelo menos ${cols*meta.fw}x${rows*meta.fh}px`);return;}
    onReady({...meta,img,tints:null});
  };
  img.onerror=()=>console.warn('Sprite sheet não encontrada: '+url);
  img.src=url;
}
// --- Partículas em pool fixo (nada é alocado por emissão; a mais antiga é reaproveitada) ---
const PARTS=Array.from({length:240},()=>({life:0}));let partAt=0;
function emit(x,z,h,vx,vz,vh,life,color,size,kind,grav=0){
  const p=PARTS[partAt];partAt=(partAt+1)%PARTS.length;
  p.x=x;p.z=z;p.h=h;p.vx=vx;p.vz=vz;p.vh=vh;p.life=p.max=life;p.color=color;p.size=size;p.kind=kind;p.grav=grav;
}
// jorro radial: n partículas com velocidade entre v/2 e v
function spray(x,z,h,n,v,color,size,kind,grav,up=80){
  for(let i=0;i<n;i++){const a=Math.random()*6.283,s=v*(.5+Math.random()*.5);emit(x,z,h,Math.cos(a)*s,Math.sin(a)*s,up*Math.random(),.22+Math.random()*.25,color,size,kind,grav);}
}
function drawParts(c,dt){
  const drag=Math.exp(-3*dt);c.lineCap='round';
  for(const p of PARTS){
    if(p.life<=0||(p.life-=dt)<=0)continue;
    p.x+=p.vx*dt;p.z+=p.vz*dt;p.vx*=drag;p.vz*=drag;p.vh-=p.grav*dt;p.h+=p.vh*dt;
    if(p.h<0){p.h=0;p.vh*=-.4;}
    const s=toScreen(p.x,p.z,p.h),k=p.life/p.max;c.globalAlpha=Math.min(1,k*1.6);
    if(p.kind==='shard'){ // lasca metálica girando
      c.save();c.translate(s.x,s.y);c.rotate(p.life*18);c.fillStyle=p.color;c.fillRect(-p.size,-p.size*.4,p.size*2,p.size*.8);c.restore();
    }else{ // risco na direção do movimento
      const len=p.kind==='wind'?.09:.035,t=toScreen(p.x-p.vx*len,p.z-p.vz*len,p.h-p.vh*len);
      c.strokeStyle=p.color;c.lineWidth=p.size;c.beginPath();c.moveTo(s.x,s.y);c.lineTo(t.x,t.y);c.stroke();
    }
  }
  c.globalAlpha=1;
}
// --- Marcas no chão (fissuras): desenhadas antes das entidades, no máximo 6 ---
const DECALS=[];
function crackFx(x,z,r){
  const lines=Array.from({length:7},(_,i)=>{const a=i*.9+Math.random()*.4;return [0,.35,.68,1].map((u,j)=>{const b=a+(j?(Math.random()-.5)*.5:0);return [Math.cos(b)*r*u,Math.sin(b)*r*u];});});
  if(DECALS.length>=6)DECALS.shift();DECALS.push({x,z,r,lines,born:G.t});
}
function drawDecals(c){
  for(const d of DECALS){
    const age=G.t-d.born,alpha=clamp((3-age)/.9,0,1);if(!alpha)continue;
    c.save();c.globalAlpha=alpha;c.lineCap=c.lineJoin='round';
    const o=toScreen(d.x,d.z);blob(c,o.x,o.y,d.r*.34,d.r*.17,'rgba(20,12,18,.4)',0);
    for(const [w,col] of [[7,'rgba(18,8,14,.85)'],[2.4,age<.8?'#ff9a3c':'rgba(200,180,168,.55)']]){
      c.strokeStyle=col;c.lineWidth=w;c.beginPath();
      for(const l of d.lines)l.forEach(([u,v],i)=>{const s=toScreen(d.x+u,d.z+v);i?c.lineTo(s.x,s.y):c.moveTo(s.x,s.y);});
      c.stroke();
    }
    c.restore();
  }
}
// --- Efeitos de curta duração (limitados) ---
const MAX_FX=80;
function addFx(f){if(G.fx.length>=MAX_FX)G.fx.shift();G.fx.push(f);}
function spinFx(x,z,r){addFx({spin:true,x,z,r,t:0,life:.38});}
function shockFx(x,z,r){addFx({shock:true,x,z,r,t:0,life:.42});}
// giro: três crescentes que se abrem, com contorno escuro (contraste no chão claro) e borda acesa
function drawSpin(c,f,k){
  const grow=.45+.55*(1-(1-Math.min(1,k*1.7))**3),fade=Math.min(1,(1-k)*1.8);
  const arc=(r,h,a0,a1,n=3)=>{for(let i=0;i<=n;i++){const a=lerp(a0,a1,i/n),p=toScreen(f.x+Math.cos(a)*r,f.z+Math.sin(a)*r,h);i?c.lineTo(p.x,p.y):c.moveTo(p.x,p.y);}};
  c.lineCap=c.lineJoin='round';
  for(const [dr,h,col,wd,lag] of [[1,16,'#1f6fd0',36,0],[.8,30,'#55d8ff',24,.9],[.6,44,'#dffbff',11,1.9]]){
    const head=k*9+lag,span=4.6*Math.min(1,k*3),r=f.r*dr*grow;
    for(let seg=0;seg<8;seg++){ // gradiente ao longo do arco: cauda fraca, ponta forte
      const a0=head-span*(1-seg/8),a1=head-span*(1-(seg+1.15)/8),w=wd*(seg+1)/8;
      c.beginPath();arc(r,h,a0,a1);
      for(let i=3;i>=0;i--){const a=lerp(a0,a1,i/3),p=toScreen(f.x+Math.cos(a)*(r-w),f.z+Math.sin(a)*(r-w),h);c.lineTo(p.x,p.y);}
      c.globalAlpha=fade*(seg+1)/8*.85;c.fillStyle=col;c.fill();
    }
    // borda externa: halo escuro, brilho e fio branco
    for(const [width,color] of [[8,'rgba(8,22,60,.55)'],[4.5,'#7fe8ff'],[1.8,'#ffffff']]){
      c.beginPath();arc(r+1,h,head-span*.6,head,10);c.globalAlpha=fade;c.lineWidth=width*(dr*.5+.5);c.strokeStyle=color;c.stroke();
    }
  }
}
// dois anéis de choque defasados, cada um com contorno escuro por baixo
function drawShock(c,f,k){
  const o=toScreen(f.x,f.z);
  for(const [delay,size,w,col] of [[0,1.25,11,'#fff0c8'],[.18,.85,8,'#ff7a30']]){
    const u=clamp((k-delay)/(1-delay),0,1);if(!u)continue;
    const r=f.r*size*(.2+.95*(1-(1-u)**3)),line=w*(1-u)+2;
    c.beginPath();c.ellipse(o.x,o.y,r,r/2,0,0,7);c.globalAlpha=Math.min(1,(1-u)*1.6);
    c.lineWidth=line+4;c.strokeStyle='rgba(30,10,8,.7)';c.stroke();c.lineWidth=line;c.strokeStyle=col;c.stroke();
  }
  if(k<.3){c.globalAlpha=1;c.globalCompositeOperation='lighter';glow(c,o.x,o.y-8,f.r*.95,'#ffc070',1-k/.3);}
}
// linhas de vento que saem do ponto de partida do dash
function gustFx(x,z,a){addFx({gust:true,x,z,a,t:0,life:.3});}
function drawGust(c,f,k){
  const ux=Math.cos(f.a),uz=Math.sin(f.a),head=30+190*(1-(1-k)**2),tail=Math.max(-12,head-120);
  c.lineCap='round';
  for(const [side,h,len] of [[-20,20,.8],[0,34,1],[18,48,.7],[30,8,.55]]){
    const at=d=>toScreen(f.x+ux*d-uz*side,f.z+uz*d+ux*side,h),p=at(tail*len),q=at(head*len);
    for(const [w,col] of [[5.5,'rgba(14,30,70,.45)'],[2.6,'#eafcff']]){c.beginPath();c.moveTo(p.x,p.y);c.lineTo(q.x,q.y);c.globalAlpha=1-k;c.lineWidth=w;c.strokeStyle=col;c.stroke();}
  }
}
// clarão em estrela sobre o alvo atingido
function flashFx(x,z,h,r,color){addFx({flash:true,x,z,h,r,color,t:0,life:.2});}
function drawFlash(c,f,k){
  const p=toScreen(f.x,f.z,f.h),r=f.r*(.55+k*.75);
  c.globalAlpha=1-k;c.beginPath();
  for(let i=0;i<16;i++){const a=i*.3927+.2,d=i%2?r*.28:r*(i%4?.7:1.15),x=p.x+Math.cos(a)*d,y=p.y+Math.sin(a)*d;i?c.lineTo(x,y):c.moveTo(x,y);}
  c.closePath();c.fillStyle=f.color;c.fill();c.lineWidth=2.5;c.strokeStyle='rgba(40,14,10,.8)';c.stroke();
  c.globalCompositeOperation='lighter';glow(c,p.x,p.y,r*1.3,f.color,(1-k)*.8);
}
// ícone de armadura rachada
function brokenShield(c,x,y,alpha){
  c.save();c.globalAlpha=alpha;poly(c,[[x-8,y-8],[x+8,y-8],[x+7,y+2],[x,y+9],[x-7,y+2]],'#e0803c',2);
  c.strokeStyle=INK;c.lineWidth=2;c.beginPath();c.moveTo(x+1,y-8);c.lineTo(x-3,y-1);c.lineTo(x+2,y+1);c.lineTo(x-1,y+8);c.stroke();c.restore();
}
function slashFx(x,z,a,r,full,color,dir=1){addFx({x,z,a,r,full,color,dir,t:0,life:.28});}
// número com física: impulso para cima, arrasto exponencial e fade no fim
function textFx(x,z,txt,color,size=18){addFx({x:x+(Math.random()-.5)*20,z,txt,color,size,vx:(Math.random()-.5)*70,vy:230+Math.random()*50,t:0,life:.9});}
// faíscas/pedras que saltam do chão (impactos)
function burstFx(x,z,r,color){addFx({x,z,r,color,burst:Array.from({length:14},()=>({a:Math.random()*7,d:Math.random(),s:2+Math.random()*4})),t:0,life:.45});}
function drawFx(c,dt){
  let n=0;for(const f of G.fx)if((f.t+=dt)<f.life)G.fx[n++]=f;G.fx.length=n; // compacta sem alocar
  Scenery.drawAir(c);
  drawParts(c,dt);
  Shots.draw(c);Poison.draw(c);
  for(const f of G.fx){
    const k=f.t/f.life;c.save();
    if(f.spin)drawSpin(c,f,k);
    else if(f.shock)drawShock(c,f,k);
    else if(f.gust)drawGust(c,f,k);
    else if(f.flash)drawFlash(c,f,k);
    else if(f.txt){const DRAG=5,u=(1-Math.exp(-DRAG*f.t))/DRAG,s=toScreen(f.x,f.z,80+f.vy*u),pop=1+Math.max(0,1-f.t*9)*.7;
      c.globalAlpha=clamp((1-k)/.4,0,1);c.translate(s.x+f.vx*u,s.y);c.scale(pop,pop);c.font=`900 ${f.size}px Trebuchet MS`;c.textAlign='center';c.lineJoin='round';c.lineWidth=4.5;c.strokeStyle=INK;c.strokeText(f.txt,0,0);c.fillStyle=f.color;c.fillText(f.txt,0,0);}
    else if(f.burst){c.globalAlpha=1-k;
      // onda de choque no chão
      const o=toScreen(f.x,f.z),w=f.r*(.7+k*.45);c.beginPath();c.ellipse(o.x,o.y,w,w/2,0,0,7);c.lineWidth=5*(1-k);c.strokeStyle=f.color;c.stroke();
      for(const p of f.burst){const d=f.r*p.d*(.4+k),s=toScreen(f.x+Math.cos(p.a)*d,f.z+Math.sin(p.a)*d,Math.sin(k*Math.PI)*30*(1-p.d*.5));blob(c,s.x,s.y,p.s,p.s*.8,f.color,1.5);}}
    else{const span=f.full?6.28:2.6,head=1-(1-Math.min(1,k*2.2))**3,tail=k*k*.8;
      // crescente afinado: camada = [largura, cor, opacidade, brilho]
      for(const [wd,col,al,glow,out=0] of [[50,'#0b1330',.6,0,4],[40,f.color,.45,16],[26,f.color,.85,8],[10,'#fff',1,4]]){
        c.beginPath();
        for(let n=0;n<=48;n++){const i=n<=24?n:48-n,u=i/24,ang=f.a+f.dir*span*(lerp(tail,head,u)-.5);
          const rr=n<=24?f.r+4+out:f.r+4+out-wd*Math.sin(Math.PI*Math.pow(u,1.4)*.92),p=toScreen(f.x+Math.cos(ang)*rr,f.z+Math.sin(ang)*rr,32);
          n?c.lineTo(p.x,p.y):c.moveTo(p.x,p.y);}
        c.globalAlpha=al*(1-k*k);c.fillStyle=col;c.shadowColor=f.color;c.shadowBlur=glow;c.fill();
      }}
    c.restore();
  }
}
