// Matemática, estado global, colisão e entrada bruta. Mundo = plano do chão (x,z); tela = (x, z/2).
const G={w:0,h:0,t:0,R:620,cam:{x:0,z:0},keys:{},mouse:{x:0,y:0},stick:{x:0,y:0},touch:false,fx:[],solids:[],mobs:[],stop:0,shake:0};
// Física: aceleração/frenagem (px/s²), giro (rad/s), buffer de comando e dash
const PHYS={accel:1000,brake:1100,arrive:420,heading:11,turn:10,aimTurn:16,stride:64,stepAttack:14,stepCrush:20,buffer:.14,dashTime:.16,dashSpeed:1030,dashCd:2.2,crushCd:7,crushWind:.12};
// Impacto: congelamento curto e micro-tremor, ambos com teto (tremor máx. ≈ ±2px)
const hitStop=s=>{G.stop=Math.min(.07,Math.max(G.stop,s));};
const tremor=s=>{G.shake=Math.min(.18,Math.max(G.shake,s));};
// aproxima um ângulo/valor sem passar do limite por frame
const approach=(v,to,max)=>v+clamp(to-v,-max,max);
const turnTo=(a,to,max)=>a+clamp(Math.atan2(Math.sin(to-a),Math.cos(to-a)),-max,max);
// leva a velocidade (e.vx,e.vz) até a desejada com aceleração ou frenagem limitada
function steer(e,wx,wz,accel,brake,dt){
  const dx=wx-e.vx,dz=wz-e.vz,d=Math.hypot(dx,dz);if(!d)return;
  const max=(Math.hypot(wx,wz)>=Math.hypot(e.vx,e.vz)?accel:brake)*dt,k=Math.min(1,max/d);
  e.vx+=dx*k;e.vz+=dz*k;
}
// como steer, mas a direção do movimento gira com velocidade angular limitada (curvas em arco, sem "trilho")
function steerArc(e,wx,wz,dt){
  const v=Math.hypot(e.vx,e.vz),w=Math.hypot(wx,wz);
  if(v>25&&w>25){
    const a=Math.atan2(e.vz,e.vx),to=Math.atan2(wz,wx);
    if(Math.abs(Math.atan2(Math.sin(to-a),Math.cos(to-a)))<2.4){ // meia-volta continua passando pelo zero
      const b=turnTo(a,to,PHYS.heading*dt),s=approach(v,w,(w>v?PHYS.accel:PHYS.brake)*dt);
      e.vx=Math.cos(b)*s;e.vz=Math.sin(b)*s;return;
    }
  }
  steer(e,wx,wz,PHYS.accel,PHYS.brake,dt);
}
// Veneno: duração (s), intervalo entre danos, dano por acúmulo e máximo de acúmulos
const POISON={dur:5,tick:1,dmg:2,max:2};
// Morte do herói (s): duração total até o respawn, parte animada e dissolução no fim
const DEATH={dur:1.9,anim:1.1,fade:.45};
// Etapas da Clareira da Vida: passagem no alto do caminho e tempo (s) de cada metade da transição
const STAGE={fade:.55,gate:{r:38}}; // a posição vem da zona de farm (zones.js)
const INK='#14161f';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), lerp=(a,b,t)=>a+(b-a)*t;
const ease=t=>t*t*(3-2*t), damp=(a,b,k,dt)=>lerp(a,b,1-Math.exp(-k*dt));
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const toScreen=(x,z,h=0)=>({x:x-G.cam.x+G.w/2,y:(z-G.cam.z)/2+G.h/2-h});
const toWorld=(sx,sy)=>({x:sx-G.w/2+G.cam.x,z:(sy-G.h/2)*2+G.cam.z});
// Mantém o corpo dentro do losango e fora dos obstáculos
function collide(e,r){
  for(const s of G.solids){const d=dist(e,s),m=r+s.r;if(d<m&&d>0){e.x=s.x+(e.x-s.x)/d*m;e.z=s.z+(e.z-s.z)/d*m;}}
  MAP.push(e,r);
  const k=(Math.abs(e.x)+Math.abs(e.z))/(G.R-r*1.5);if(k>1){e.x/=k;e.z/=k;}
}
// câmera não passa da borda do mundo; se a tela for maior que o mapa, fica centrada
function clampCam(){
  const z=CAMERA.zoom,lx=Math.max(0,G.R+90-G.w/2/z),lz=Math.max(0,G.R+180-G.h/z);
  G.cam.x=clamp(G.cam.x,-lx,lx);G.cam.z=clamp(G.cam.z,-lz,lz);
}
// Direção manual (teclado + joystick) em coordenadas de tela, com módulo máximo 1
function moveInput(){
  const k=G.keys;
  let x=(k.KeyD?1:0)-(k.KeyA?1:0)+G.stick.x,y=(k.KeyS?1:0)-(k.KeyW?1:0)+G.stick.y;
  const l=Math.hypot(x,y);if(l>1){x/=l;y/=l;}
  return {x,y,active:l>.15};
}
addEventListener('keydown',e=>{G.keys[e.code]=true;});
addEventListener('keyup',e=>{G.keys[e.code]=false;});
addEventListener('blur',()=>{G.keys={};G.stick={x:0,y:0};});
addEventListener('mousemove',e=>{G.mouse.x=e.clientX;G.mouse.y=e.clientY;});
