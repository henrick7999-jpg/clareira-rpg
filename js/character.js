// Vigia (espadachim): movimento, combate, atributos e desenho por sprite sheet
// Sequência de golpes: [preparo, corte, recuperação] em segundos e multiplicador de dano
const COMBO=[{t:[.11,.09,.16],mul:1},
  {t:[.10,.09,.16],mul:1.15},
  {t:[.17,.10,.24],mul:1.7}];
const SPAWN={x:0,z:40};
const SPIN=.32; // duração visual do giro (o dano sai no primeiro frame)
function savedGender(){try{return localStorage.getItem('heroGender')==='f'?'f':'m';}catch(e){return 'm';}}
class Hero{
  constructor(){Object.assign(this,{...SPAWN,r:16,face:Math.PI/2,walk:0,phase:0,atk:null,queued:false,combo:0,comboT:0,cd:0,spin:0,hurt:0,
    target:null,engage:false,dest:null,stuck:0,dash:0,dashCd:0,dashDir:null,ghosts:[],ghostT:0,boost:0,vx:0,vz:0,aimA:Math.PI/2,buf:{dash:0,skill:0,attack:0,crush:0},
    crush:null,crushCd:0,crushPose:0,sq:0,lean:0,moving:false,shown:null,prev:null,blend:0,running:false,spark:0,gait:0,lunge:null,pvx:0,
    body:{torso:0,tv:0,drag:0,dv:0,step:.7,dir:1,on:1,v:0,face:Math.PI/2},still:0,wish:false,combatT:0,sheatheT:0,drawT:0,emoteT:0,
    dust:[],dying:null,gender:savedGender(),level:1,xp:0,points:0,stamina:100,attr:{STR:5,DEX:5,CON:5,INT:5,WIT:5}});this.hp=this.maxHp;}
  get maxHp(){return 50+this.attr.CON*10;}
  get damage(){return (6+this.attr.STR*2)*(this.boost>0?1.35:1);}
  get speed(){return (1+(this.attr.DEX-5)*.04)*(this.boost>0?1.15:1);} // ritmo de ataque
  get moveSpeed(){return 170*(this.boost>0?1.25:1);}
  get cooldown(){return 6*Math.max(.4,1-(this.attr.WIT-5)*.05);}
  get nextXp(){return this.level*100;}
  reach(m){return 58+m.r;}
  spend(k){if(this.points>0){this.points--;this.attr[k]++;if(k==='CON')this.hp+=10;}}
  gainXp(n){this.xp+=n;while(this.xp>=this.nextXp){this.xp-=this.nextXp;this.level++;this.points+=3;this.hp=this.maxHp;textFx(this.x,this.z,'Nível '+this.level,'#e8c46a',24);}}
  strike(m,base,push){const crit=Math.random()<.1+(this.attr.DEX-5)*.01;m.damage(Math.round(base*(crit?1.75:1)),this,crit,push);}
  // estado de combate (só visual): atacar, apanhar ou usar habilidade renova os 5 s
  enterCombat(hit){
    const armed=this.combatT>0;this.combatT=COMBAT.hold;this.emoteT=this.sheatheT=0;
    if(!armed){this.prev=this.shown=null;if(hit)this.drawT=COMBAT.draw;} // saque animado só quando não é ataque
  }
  updateStance(dt){
    this.drawT=Math.max(0,this.drawT-dt);this.sheatheT=Math.max(0,this.sheatheT-dt);this.emoteT=Math.max(0,this.emoteT-dt);
    if(this.walking||this.dash>0)this.emoteT=this.sheatheT=0;
    if(this.atk||this.crush||this.crushPose>0||this.spin>0)this.combatT=COMBAT.hold;
    else if(this.combatT>0&&!(this.engage&&this.target)&&(this.combatT-=dt)<=0){this.combatT=0;this.sheatheT=this.walking?0:COMBAT.sheathe;this.prev=this.shown=null;}
  }
  // só define a direção desejada; o corpo gira até ela com velocidade angular limitada
  aim(){
    const t=this.target;
    if(t&&t.alive&&dist(this,t)<220)this.aimA=Math.atan2(t.z-this.z,t.x-this.x);
    else if(!G.touch){const m=toWorld(G.mouse.x,G.mouse.y+35);this.aimA=Math.atan2(m.z-this.z,m.x-this.x);}
    else this.aimA=this.face;
  }
  attack(){
    if(this.dying)return;
    this.enterCombat();
    // apertado cedo demais (dash ou início do giro): guarda e solta assim que puder
    if(this.dash>0||this.crush||this.spin>SPIN-.14){this.buf.attack=PHYS.buffer;return;}
    this.spin=0;
    if(this.atk){this.queued=true;return;}
    this.aim();const i=this.comboT>0?this.combo:0;this.atk={i,t:0,hit:false};this.combo=(i+1)%3;
    const [w,s]=COMBO[i].t.map(v=>v/this.speed);this.stepIn(this.hitCandidate()||this.target,PHYS.stepAttack,w+s*.4);
  }
  // micro-avanço na direção do golpe; nunca atravessa o alvo e não vale para alvo longe ou às costas
  stepIn(m,len,time){
    this.lunge=null;
    if(!m||!m.alive)return;
    const d=dist(this,m),a=Math.atan2(m.z-this.z,m.x-this.x);
    if(d>this.reach(m)+40||Math.cos(a-this.aimA)<.3)return;
    const go=Math.min(len,d-(this.r+m.r+10));
    if(go>0)this.lunge={x:Math.cos(a),z:Math.sin(a),left:go,v:go/time};
  }
  // Skill e Dash entram num buffer: se ainda não puder sair, sai assim que liberar (até 140ms)
  skill(){if(this.dying)return;this.buf.skill=PHYS.buffer;this.flushBuffer();}
  dashStart(){if(this.dying)return;this.buf.dash=PHYS.buffer;this.flushBuffer();}
  crushStart(){if(this.dying)return;this.buf.crush=PHYS.buffer;this.flushBuffer();}
  flushBuffer(){
    if(this.buf.crush>0&&this.crushCd<=0&&!this.crush&&this.dash<=0&&this.spin<=0){this.buf.crush=0;this.doCrush();}
    if(this.buf.dash>0&&this.dashCd<=0&&this.dash<=0){this.buf.dash=0;this.doDash();}
    if(this.buf.skill>0&&this.cd<=0&&!this.crush&&this.spin<=0&&this.dash<=0){this.buf.skill=0;this.doSkill();}
    if(this.buf.attack>0&&this.dash<=0&&this.spin<=SPIN-.14){this.buf.attack=0;this.attack();}
  }
  // corta a caminhada por clique (inclusive o arrasto com o botão preso)
  cancelWalk(){this.dest=null;this.stuck=0;this.vx*=.35;this.vz*=.35;Controls.drag=null;Controls.marker=null;}
  doSkill(){
    this.enterCombat();
    if(this.engage&&this.target&&dist(this,this.target)>this.reach(this.target))this.engage=false;
    this.cancelWalk();
    this.cd=this.cooldown;this.spin=SPIN;this.crushPose=0;this.lunge=null;this.atk=null;this.queued=false;this.comboT=.8; // a sequência continua depois do giro
    spinFx(this.x,this.z,118);spray(this.x,this.z,24,26,330,'#bff4ff',2.5,'spark',0,40);
    let hits=0;
    for(const m of G.mobs)if(m.alive&&dist(this,m)<92+m.r){this.strike(m,this.damage*1.5+this.attr.INT*3,330);hits++;}
    if(hits>=2){hitStop(.06);tremor(.12);}
  }
  // Armor Crush: antecipação curta, golpe descendente, onda de choque e armadura marcada como rachada (só visual)
  doCrush(){
    this.enterCombat();
    let t=this.target;
    if(!t||!t.alive||dist(this,t)>190)t=G.mobs.filter(m=>m.alive&&dist(this,m)<150).sort((a,b)=>dist(this,a)-dist(this,b))[0];
    if(t)this.aimA=Math.atan2(t.z-this.z,t.x-this.x);else this.aim();
    this.cancelWalk();this.engage=false;this.atk=null;this.queued=false;this.comboT=.8;
    this.crush={t:0,target:t};this.crushCd=PHYS.crushCd;this.sq=.08;this.stepIn(t,PHYS.stepCrush,PHYS.crushWind);
  }
  crushImpact(){
    const {x,z}=this.crushPoint();
    this.crush=null;this.crushPose=.2;this.sq=-.08;
    shockFx(x,z,92);crackFx(x,z,88);tremor(.16);hitStop(.05);
    spray(x,z,10,22,260,'#dfe8f5',3.5,'shard',520,230);spray(x,z,6,12,220,'#ffb060',2,'spark',300,160);
    let shown=false; // um aviso só, mesmo atingindo vários
    for(const m of G.mobs)if(m.alive&&Math.hypot(m.x-x,m.z-z)<60+m.r){m.broken=4;this.strike(m,this.damage*2.2+this.attr.STR*2,330);m.hurt=.22;flashFx(m.x,m.z,m.height*.5,34,'#fff3d0');if(!shown){shown=true;textFx(x,z+40,'ARMADURA ↓','#ff9a4a',15);}}
  }
  doDash(){
    const i=moveInput();let x=i.x,z=i.y*1.4;
    if(!i.active){
      if(this.dest){x=this.dest.x-this.x;z=this.dest.z-this.z;}
      else{x=Math.cos(this.face);z=Math.sin(this.face);}
    }
    const l=Math.hypot(x,z)||1;this.dashDir={x:x/l,z:z/l};this.aimA=Math.atan2(z,x);
    this.cancelWalk();this.engage=false;
    this.dash=PHYS.dashTime;this.dashCd=PHYS.dashCd;this.comboT=.8;this.crush=null;this.crushPose=0;this.lunge=null;this.sq=.08;this.atk=null;this.queued=false;this.spin=0;this.ghostT=0;gustFx(this.x,this.z,Math.atan2(z,x));
  }
  // src: de onde veio o golpe (define para que lado o corpo cai)
  takeHit(n,src){
    if(this.dying)return;
    if(this.dash>0){textFx(this.x,this.z,'Esquiva','#9fe4ff');return;}
    this.enterCombat(true);
    this.hp-=n;this.hurt=.2;this.sq=-.07;textFx(this.x,this.z,'-'+n,'#ff7468',22);tremor(.12);
    if(this.hp<=0)this.die(src);
  }
  // começa a queda: comandos travados e monstros acalmados; o respawn acontece em finishDeath
  die(src){
    if(this.dying)return;
    let anim='death'; // de costas, virado para quem bateu; golpe pelas costas derruba de bruços
    if(src){const a=Math.atan2(src.z-this.z,src.x-this.x);
      if(Math.cos(a-this.face)>=-.2)this.face=a;else{anim='deathF';this.face=a+Math.PI;}}
    Object.assign(this,{hp:0,dying:{t:0,anim},target:null,engage:false,dest:null,atk:null,queued:false,dash:0,spin:0,crush:null,crushPose:0,lunge:null,vx:0,vz:0,gait:0,walk:0,walking:false,sq:0,lean:0,ghosts:[],prev:null,blend:0,hurt:.2,combatT:0,sheatheT:0,drawT:0,emoteT:0,buf:{dash:0,skill:0,attack:0,crush:0}});
    Controls.drag=null;Controls.marker=null;tremor(.14);
    for(const m of G.mobs)m.calm();
  }
  updateDying(dt){
    const d=this.dying,hit=DEATH.anim*.65,before=d.t;d.t+=dt;this.hurt-=dt;
    if(before<hit&&d.t>=hit){this.puff(16,75);tremor(.08);} // corpo bate no chão
    if(dt&&d.t>DEATH.dur-DEATH.fade)emit(this.x+(Math.random()-.5)*60,this.z+(Math.random()-.5)*20,4+Math.random()*10,0,0,45+Math.random()*40,.5,'#c9c2b6',2.4,'spark');
    this.updateDust(dt);
    if(d.t>=DEATH.dur)this.finishDeath();
  }
  drawDeath(c,o){
    const d=this.dying,sh=this.sheet,k=Math.min(1,d.t/DEATH.anim),p=facing(this.face,null,sh.dirs),fall=sh.frames[d.anim]?d.anim:'death',n=sh.frames[fall];
    const a=clamp((DEATH.dur-d.t)/DEATH.fade,0,1);
    for(const q of this.dust){const s=toScreen(q.x,q.z,q.t*14),m=q.t/.5;c.globalAlpha=.5*(1-m);blob(c,s.x,s.y,q.r*(1+m*1.6),q.r*(.8+m),'#c9b8a0',0);}
    c.save();c.globalAlpha=a;shadow(c,o.x,o.y,21+k*14);
    const draw=tint=>{
      if(n)drawSheet(c,sh,fall,p.dir,Math.min(n-1,Math.floor(k*n)),o.x,o.y,p.flip,tint);
      else{c.save();c.translate(o.x,o.y);c.rotate((p.flip?1:-1)*(d.anim==='death'?1:-1)*k*k*1.45);drawSheet(c,sh,'idle',p.dir,0,0,0,p.flip,tint);c.restore();} // folha sem quadros de queda
    };
    draw();if(this.hurt>0){c.globalAlpha=a*clamp(this.hurt*4,0,.85);draw('#ffffff');}
    c.restore();
  }
  finishDeath(){
    this.dying=null;
    Object.assign(this,{...SPAWN,hp:this.maxHp,target:null,engage:false,dest:null,atk:null,queued:false,dash:0,boost:0,cape:null,vx:0,vz:0,ghosts:[],buf:{dash:0,skill:0,attack:0,crush:0},crush:null,crushPose:0,shown:null,prev:null,blend:0,running:false,lean:0,sq:0,gait:0,lunge:null,pvx:0,combatT:0,sheatheT:0,drawT:0,emoteT:0});
    for(const m of G.mobs)m.calm();
    textFx(this.x,this.z,'Você renasceu','#fff',22);
  }
  // troca só a aparência e a biomecânica; HP, posição, atributos e missão ficam como estão
  setGender(g){this.gender=g;this.prev=null;this.shown=null;try{localStorage.setItem('heroGender',g);}catch(e){}}
  // velocidade em "espaço de movimento" (z/1.4), igual em qualquer direção
  move(dt){
    const i=moveInput(),max=this.moveSpeed*(this.crush?.3:this.atk&&!this.atk.hit?.55:1),bx=this.x,bz=this.z;let wx=0,wz=0,face=null;
    if(i.active){this.dest=null;this.engage=false;}
    if(this.dash>0){
      // dash com saída forte e desaceleração; subpassos para não atravessar obstáculos
      const v=PHYS.dashSpeed*(1-.6*(1-this.dash/PHYS.dashTime)),n=3;
      this.ghostT-=dt;if(dt&&this.ghostT<=0){this.ghostT+=PHYS.dashTime/5;if(this.ghosts.length>=6)this.ghosts.shift();this.ghosts.push({x:this.x,z:this.z,face:this.face,t:0});}
      // vento: riscos ficando para trás
      if(dt)for(let s=0;s<2;s++){const side=(Math.random()-.5)*26,d=this.dashDir;emit(this.x-d.z*side,this.z+d.x*side,8+Math.random()*44,-d.x*260,-d.z*260,0,.2,'#dff6ff',1.6,'wind');}
      for(let s=0;s<n;s++){this.x+=this.dashDir.x*v*dt/n;this.z+=this.dashDir.z*v*dt/n;collide(this,this.r);}
      this.dash-=dt;this.face=turnTo(this.face,this.aimA,30*dt);
      this.gait=v;
      if(this.dash<=0){this.vx=this.dashDir.x*this.moveSpeed*.6;this.vz=this.dashDir.z*this.moveSpeed*.6/1.4;this.sq=-.08;spray(this.x,this.z,2,8,120,'#d8ccb4',2,'spark',0,20);}
      return;
    }
    if(i.active){wx=i.x*max;wz=i.y*max;}
    else if(this.engage&&this.target){
      const t=this.target,dx=t.x-this.x,dz=(t.z-this.z)/1.4,l=Math.hypot(dx,dz)||1;
      if(dist(this,t)>this.reach(t)){wx=dx/l*max;wz=dz/l*max;}
      else{face=Math.atan2(t.z-this.z,t.x-this.x);if(!this.atk&&this.spin<=0&&!this.crush)this.attack();}
    }else if(this.dest){
      const dx=this.dest.x-this.x,dz=(this.dest.z-this.z)/1.4,d=Math.hypot(dx,dz);
      if(d<1.5)this.dest=null;
      else{const v=Math.min(max,Math.sqrt(2*PHYS.arrive*d),d*6+14);wx=dx/d*v;wz=dz/d*v;} // freia ao chegar
    }
    if(this.dest&&Math.hypot(this.dest.x-this.x,(this.dest.z-this.z)/1.4)<50)steer(this,wx,wz,PHYS.accel,PHYS.brake,dt);
    else steerArc(this,wx,wz,dt);
    this.x+=this.vx*dt;this.z+=this.vz*dt*1.4;collide(this,this.r);
    const speed=Math.hypot(this.vx,this.vz);this.wish=Math.hypot(wx,wz)>20;
    if(dt)this.gait=Math.hypot(this.x-bx,(this.z-bz)/1.4)/dt; // o que o corpo andou de fato
    const l=this.lunge;
    if(l&&dt){const k=Math.min(l.left,l.v*dt);this.x+=l.x*k;this.z+=l.z*k;collide(this,this.r);if((l.left-=k)<=.01)this.lunge=null;}
    // desiste se um obstáculo travar o caminho
    if(this.dest&&dt){this.stuck=speed>30&&Math.hypot(this.x-bx,(this.z-bz)/1.4)<speed*dt*.25?this.stuck+dt:0;if(this.stuck>.4){this.dest=null;this.stuck=0;}}
    if(this.atk||this.crush||this.crushPose>0)this.face=turnTo(this.face,this.aimA,PHYS.aimTurn*dt);
    else if(speed>20)this.turnSoft(Math.atan2(this.vz*1.4,this.vx),dt);
    else if(face!==null)this.turnSoft(face,dt);
  }
  // giro curto: arranca rápido (até 18 rad/s) e assenta sem tranco
  turnSoft(to,dt){
    const d=Math.atan2(Math.sin(to-this.face),Math.cos(to-this.face));
    this.face+=clamp(d*(1-Math.exp(-28*dt)),-18*dt,18*dt);
  }
  // inércia secundária: duas molas pouco amortecidas (ombros; arma, faixa e cabelo, mais lentas). Só desenho
  updateBody(dt,speed){
    if(!dt)return;
    const b=this.body,s=this.sheet.sway||{torso:1,drag:1,roll:.8,stiff:1},dir=this.shown?.dir;
    const busy=this.atk||this.crush||this.crushPose>0||this.spin>0||this.dash>0;
    const push=clamp((this.vx-this.pvx)/dt/PHYS.accel,-1,1),gain=clamp((speed-b.v)/dt/PHYS.accel,-1,1);
    const spin=Math.min(1,Math.abs(Math.atan2(Math.sin(this.face-b.face),Math.cos(this.face-b.face)))/dt/12);
    b.v=speed;b.face=this.face;
    const roll=this.walking&&dir!=='side'?Math.sin(this.phase)*s.roll*this.walk:0;
    const beat=this.walking?Math.sin(this.phase*2)*15*this.walk:0; // a mola lenta reduz isto a ~1px, atrasado em relação ao passo
    const toT=-push*3*s.torso+roll,toD=(-gain*3.4-spin*1.6+beat)*s.drag;
    b.tv+=((toT-b.torso)*190*s.stiff-b.tv*19)*dt;b.torso=clamp(b.torso+b.tv*dt,-4,4);
    b.dv+=((toD-b.drag)*95*s.stiff-b.dv*11)*dt;b.drag=clamp(b.drag+b.dv*dt,-5,5);
    b.on=damp(b.on,busy?0:1,busy?40:12,dt); // golpes e dash usam a folha pura
  }
  // flexão na orientação da folha; a abertura das pernas só existe onde a passada aparece de lado
  flex(p){
    const b=this.body,k=b.on/this.sheet.scale,open=this.sheet.strideX?.[p.dir];
    return {torso:b.torso*k*(p.flip?-1:1),drag:b.drag*k,legs:p.anim==='run'&&open?b.step*open:1};
  }
  update(dt){
    this.cd=Math.max(0,this.cd-dt);this.dashCd=Math.max(0,this.dashCd-dt);this.boost=Math.max(0,this.boost-dt);
    if(this.dying){this.crushCd=Math.max(0,this.crushCd-dt);this.updateDying(dt);return;}
    this.hurt-=dt;this.comboT-=dt;this.spin=Math.max(0,this.spin-dt);
    this.crushCd=Math.max(0,this.crushCd-dt);this.crushPose-=dt;
    this.flushBuffer();
    this.buf.dash-=dt;if(this.dash<=0){this.buf.skill-=dt;this.buf.attack-=dt;this.buf.crush-=dt;} // pedidos durante o dash esperam ele acabar
    if(this.target&&!this.target.alive){this.target=null;this.engage=false;}
    this.move(dt);
    const speed=this.dash>0?0:Math.hypot(this.vx,this.vz);
    this.walk=damp(this.walk,this.atk?0:Math.min(1,speed/this.moveSpeed),14,dt);
    // um ciclo de 4 quadros a cada PHYS.stride px andados: os pés não patinam
    // tolerância curta: inverter a direção passa pela velocidade zero sem piscar para a pose parada
    this.still=this.gait>14?0:this.still+dt;
    const walking=this.dash<=0&&!this.atk&&(this.gait>14||(this.walking&&this.wish&&this.still<.08)),b=this.body;
    // passo curto ao arrancar e frear, inteiro em velocidade: as pernas desenhadas abrem na mesma medida (ver flex)
    b.step=walking&&!this.walking?.7:damp(b.step,lerp(.7,1,clamp(this.gait/this.moveSpeed,0,1)),16,dt);
    const reach=this.sheet.strideDir?.[this.shown?.dir]??1;b.dir=walking&&!this.walking?reach:damp(b.dir,reach,16,dt);
    if(walking){if(!this.walking)this.phase=Math.PI/2; // sai já em passada
      this.phase+=this.gait*dt*6.283/(PHYS.stride*b.step*b.dir*(this.sheet.stride||1));}
    this.walking=walking;
    this.updateStance(dt);
    if(this.crush&&(this.crush.t+=dt)>=PHYS.crushWind)this.crushImpact();
    // squash & stretch volta a 1 sozinho; inclinação segue a velocidade
    if(!this.moving&&speed>60){this.moving=true;this.sq=.06;}else if(speed<20)this.moving=false;
    this.sq=damp(this.sq,0,11,dt);
    let tilt=clamp(this.vx/this.moveSpeed,-1,1)*.07;
    if(this.dash>0)tilt=this.dashDir.x*.14;
    else if(this.crush)tilt=-Math.cos(this.aimA)*.1;
    else if(this.crushPose>0)tilt=Math.cos(this.aimA)*.14;
    else if(this.spin>0)tilt=Math.sin((1-this.spin/SPIN)*6.283)*.09;
    else if(this.atk)tilt=Math.cos(this.aimA)*(this.atk.hit?.09:-.05);
    else if(dt)tilt+=clamp((this.vx-this.pvx)/dt/PHYS.accel,-1,1)*.05;
    this.updateBody(dt,speed);
    this.pvx=this.vx;
    this.lean=damp(this.lean,tilt,14,dt);
    if(this.running&&this.dash<=0&&speed<this.moveSpeed*.55){this.running=false;this.puff(7,95);} // freada
    else if(speed>this.moveSpeed*.85)this.running=true;
    if(this.spin>0&&(this.spark-=dt)<=0&&dt){ // faíscas tangenciais
      this.spark=.02;const k=1-this.spin/SPIN;
      for(const o of [0,3.14]){const a=k*9+o,r=50+66*Math.min(1,k*1.7);emit(this.x+Math.cos(a)*r,this.z+Math.sin(a)*r,22,-Math.sin(a)*330,Math.cos(a)*330,40,.2,o?'#ffffff':'#8fe8ff',2.6,'spark',160);}
    }
    this.blend=Math.max(0,this.blend-dt);
    const next=this.pose(),last=this.shown;
    if(last&&(last.anim!==next.anim||last.dir!==next.dir||last.flip!==next.flip)){this.prev=last;this.blendT=this.blend=last.anim==='run'&&next.anim==='idle'?.14:.08;} // parar funde um pouco mais devagar
    this.shown=next;
    for(let i=this.ghosts.length-1;i>=0;i--)if((this.ghosts[i].t+=dt)>=.32)this.ghosts.splice(i,1);
    if(dt){this.updateCape(dt);this.updateDust(dt);}
    if(this.atk){
      const a=this.atk,c=COMBO[a.i],[w,s,r]=c.t.map(v=>v/this.speed);a.t+=dt;
      if(!a.hit&&a.t>=w+s*.4){a.hit=true;
        const fx=this.sheet?.slash||{size:1,color:'#9fd8ff'};
        slashFx(this.x,this.z,this.aimA,(a.i===2?84:68)*fx.size,false,a.i===2?'#f2c35a':fx.color,a.i===1?-1:1);
        const m=this.hitCandidate();if(m){this.strike(m,this.damage*c.mul,a.i===2?330:220);this.sq=-.05;}
      }
      // recuperação cancelável: depois do corte, mover-se já solta o boneco
      const leave=a.hit&&a.t>=w+s&&!this.queued&&(moveInput().active||this.dest||(this.engage&&this.target&&dist(this,this.target)>this.reach(this.target)));
      if(leave){this.atk=null;this.comboT=.6;}
      else if(a.t>=w+s+r||(this.queued&&a.t>=w+s+r*.35)){this.atk=null;this.comboT=.45;if(this.queued){this.queued=false;this.attack();}}
    }
  }
  // o golpe acerta o alvo selecionado; sem ele, o monstro mais próximo à frente
  hitCandidate(){
    const ok=m=>m.alive&&dist(this,m)<this.reach(m)+18&&Math.cos(Math.atan2(m.z-this.z,m.x-this.x)-this.aimA)>.3;
    if(this.target&&ok(this.target))return this.target;
    return G.mobs.filter(ok).sort((a,b)=>dist(this,a)-dist(this,b))[0];
  }
  // capa: corrente de pontos presa às costas, com arrasto e vento
  updateCape(dt){
    const fx=Math.cos(this.face),fz=Math.sin(this.face),a={x:this.x-fx*7,z:this.z-fz*7,h:32};
    if(!this.cape||dist(this.cape[0],a)>60)this.cape=[0,1,2,3,4].map(i=>({x:a.x-fx*i*5,z:a.z-fz*i*5,h:32-i*5}));
    this.cape[0]=a;
    for(let i=1;i<5;i++){
      const p=this.cape[i],q=this.cape[i-1],wind=Math.sin(G.t*4-i*.9)*(4+this.walk*11);
      p.h=Math.max(6,p.h-58*dt+this.walk*Math.sin(G.t*11-i)*14*dt);
      p.x+=(wind*.5-fx*14)*dt;p.z+=(wind-fz*14)*dt;
      const dx=p.x-q.x,dz=p.z-q.z,dh=p.h-q.h,l=Math.hypot(dx,dz,dh)||1,k=7/l;
      p.x=q.x+dx*k;p.z=q.z+dz*k;p.h=q.h+dh*k;
    }
  }
  puff(n,v){
    for(let i=0;i<n;i++){const a=Math.random()*6.283;if(this.dust.length>=36)this.dust.shift();
      this.dust.push({x:this.x+Math.cos(a)*9,z:this.z+Math.sin(a)*7,vx:Math.cos(a)*v,vz:Math.sin(a)*v*.7,t:0,r:2.5+Math.random()*2.5});}
  }
  updateDust(dt){
    const n=Math.floor(this.phase/Math.PI);
    if(n!==this.footfall){this.footfall=n;if(this.walking&&this.gait>this.moveSpeed*.85)this.puff(4,34);}
    for(let i=this.dust.length-1;i>=0;i--){const p=this.dust[i];p.x+=p.vx*dt;p.z+=p.vz*dt;if((p.t+=dt)>=.5)this.dust.splice(i,1);}
  }
  // rastro do dash: o próprio sprite em silhueta
  drawGhost(c,g){
    const k=1-g.t/.32,p=facing(g.face,null,this.sheet.dirs);
    c.save();const s=toScreen(g.x,g.z);
    // contorno escuro deslocado e miolo claro: a pós-imagem se lê em qualquer piso
    c.globalAlpha=.5*k;drawSheet(c,this.sheet,'run',p.dir,1,s.x+2,s.y+1,p.flip,'#123a7a');
    c.globalAlpha=.85*k;drawSheet(c,this.sheet,'run',p.dir,1,s.x,s.y,p.flip,'#a8ecff');c.restore();
  }
  // qual quadro mostrar agora
  pose(){
    const sh=this.sheet||PIX_META,n=sh.frames,split=sh.attackSplit||this.split(n.attack);
    // quadro de um trecho do ataque (0 preparo, 1 corte, 2 recuperação), k de 0 a 1 dentro dele
    const part=(i,k)=>split.slice(0,i).reduce((s,v)=>s+v,0)+Math.min(split[i]-1,Math.max(0,Math.floor(k*split[i])));
    let face=this.face,anim='idle',frame=Math.floor(G.t*(sh.fps?.idle||2))%n.idle;
    // folhas com um desenho por golpe: o Armor Crush usa o mais pesado (de cima para baixo)
    const swing=i=>n['attack'+i]?'attack'+i:'attack';
    if(this.crush){anim=swing(3);frame=part(0,this.crush.t/PHYS.crushWind);}
    else if(this.crushPose>0){anim=swing(3);frame=part(2,1-this.crushPose/.2);}
    else if(this.spin>0){face+=(1-this.spin/SPIN)*6.283;anim='attack';frame=part(1,0);}
    else if(this.atk){const [w,s,r]=COMBO[this.atk.i].t.map(v=>v/this.speed),t=this.atk.t;anim=swing(this.atk.i+1);frame=t<w?part(0,t/w):t<w+s?part(1,(t-w)/s):part(2,(t-w-s)/r);}
    else if(this.walking){anim='run';frame=Math.floor(this.phase/6.283*n.run)%n.run;}
    return Vivid.pose(this,{anim,frame,...facing(face,this.spin>0?null:this.shown,sh.dirs)});
  }
  // divide os quadros de ataque em três trechos; a sobra vai para o corte e depois para a recuperação
  split(total){const base=Math.floor(total/3),rest=total%3;return [base,base+(rest>0?1:0),base+(rest>1?1:0)];}
  // Camadas: chão (poeira, rastro, área, sombra) -> faixa -> sprite -> brilho da lâmina -> nome
  draw(c){
    const q0=toScreen(this.x,this.z),p=this.pose(),sh=this.sheet,t=c.getTransform();
    // encaixa no pixel físico (o mesmo critério do chão): sem tremer 1px em relação ao mapa com zoom
    const snap=(v,off,s)=>(Math.round(off+v*s)-off)/s,o=sh.ribbons?{x:snap(q0.x,t.e,t.a),y:snap(q0.y,t.f,t.d)}:{x:Math.round(q0.x),y:Math.round(q0.y)};
    if(this.dying){this.drawDeath(c,o);return;}
    this.drawUnder(c,o);
    const behind=p.dir!=='up',life=sh.bakedBob||this.walking||this.crush||this.spin>0?0:Math.sin(G.t*2.6)*.014;
    const sq=clamp(this.sq,-.08,.08)+life;
    // deforma em torno dos pés: o ponto de apoio não sai do lugar
    c.save();c.translate(o.x,o.y);c.rotate(this.lean);c.scale(1-sq*.8,1+sq);c.translate(-o.x,-o.y);
    if(behind)this.drawSash(c);
    this.drawBladeFx(c,o,p);
    const mix=this.prev?this.blend/(this.blendT||.08):0; // pose anterior some por baixo da nova
    if(mix>0){const q=this.prev.anim==='run'&&p.anim==='run'?{...this.prev,frame:p.frame}:this.prev;c.save();c.globalAlpha=mix;drawSheetFlex(c,sh,q.anim,q.dir,q.frame,o.x,o.y,q.flip,null,this.flex(q));c.restore();}
    if(sh.ribbons){Vivid.sim(this,p,o);Vivid.ribbons(c,this,p,o,false);}
    c.save();c.globalAlpha*=1-mix*.5;this.drawBody(c,o,p);c.restore();
    if(sh.ribbons)Vivid.ribbons(c,this,p,o,true);
    if(this.hurt>0){c.save();c.globalAlpha=clamp(this.hurt*4,0,.85);this.drawBody(c,o,p,'#ffffff');c.restore();}
    if(!behind)this.drawSash(c);
    c.restore();
    nameplate(c,o.x,o.y-(sh.nameY||78),'Vigia','#ffe08a',this.hp,this.maxHp,'#6fe08a');
    Vivid.combatMark(c,this,o.x,o.y-(sh.nameY||78)+12);
  }
  // correndo: tronco e cabeça sobem e descem 2px sobre as pernas (vale para qualquer folha, inclusive PNG)
  drawBody(c,o,p,tint){
    const sh=this.sheet,fx=this.flex(p),draw=()=>drawSheetFlex(c,sh,p.anim,p.dir,p.frame,o.x,o.y,p.flip,tint,fx),dip=this.bob;
    if(!dip){draw();return;}
    const waist=o.y-Math.round(sh.ay*sh.scale*.36);
    c.save();c.beginPath();c.rect(o.x-200,waist,400,200);c.clip();draw();c.restore();
    c.save();c.translate(0,dip);c.beginPath();c.rect(o.x-200,waist-300,400,300);c.clip();draw();c.restore();
  }
  get bob(){return this.walking&&!this.sheet?.bakedBob?Math.round((1-Math.abs(Math.sin(this.phase)))*2):0;}
  // ponto onde o Armor Crush vai cair
  crushPoint(){
    const t=this.crush.target,d=t&&t.alive?Math.min(70,dist(this,t)):55;
    return {x:this.x+Math.cos(this.aimA)*d,z:this.z+Math.sin(this.aimA)*d};
  }
  // fica atrás do corpo: ilumina a arma sem sujar a silhueta
  drawBladeFx(c,o,p){
    const sh=this.sheet,row=sh.glow&&sh.glow[sh.rows[p.anim]+sh.dirs[p.dir]];if(!row)return; // PNG externo sem coordenadas
    const f=p.frame%sh.frames[p.anim],g=row[f],hot=this.boost>0,col=hot?'#ffc04a':'#8fe8ff';
    const fx=this.flex(p),at=(x,y)=>[o.x+(x+flexRow(sh,fx,y)-sh.ax)*sh.scale*(p.flip?-1:1),o.y+(y+flexCol(sh,fx,x)-sh.ay)*sh.scale]; // o brilho acompanha a lâmina
    // rastro: leque entre a ponta do quadro anterior e a atual
    const cut=(sh.attackSplit||this.split(sh.frames.attack))[0];
    if(p.anim==='attack'&&f>=cut&&this.spin<=0){
      const a=at(row[f-1][2],row[f-1][3]),b=at(g[2],g[3]),m=at(g[4],g[5]),cx=(a[0]+b[0])/2,cy=(a[1]+b[1])/2;
      c.save();c.globalAlpha=f===cut?.55:.25;c.fillStyle=col;c.beginPath();c.moveTo(...a);c.quadraticCurveTo(cx+(cx-m[0])*.9,cy+(cy-m[1])*.9,...b);c.quadraticCurveTo(cx+(cx-m[0])*.3,cy+(cy-m[1])*.3,...a);c.fill();c.restore();
    }
    const [x,y]=at(g[0],g[1]);glow(c,x,y,hot||this.atk?30:20,col,hot||this.atk?.75:.3+.12*Math.sin(G.t*3));
  }
  drawUnder(c,o){
    for(const p of this.dust){const s=toScreen(p.x,p.z,p.t*14),k=p.t/.5;c.globalAlpha=.5*(1-k);blob(c,s.x,s.y,p.r*(1+k*1.6),p.r*(.8+k),'#c9b8a0',0);}
    c.globalAlpha=1;
    // área do giro: mostra até onde o golpe alcançou
    if(this.spin>0){const k=this.spin/SPIN;c.globalAlpha=k;blob(c,o.x,o.y,112,56,'rgba(143,235,255,.20)',0);ring(c,this.x,this.z,112,'#b8f2ff',2.5);c.globalAlpha=1;}
    if(this.crush){const q=this.crushPoint();areaCue(c,q.x,q.z,60,this.crush.t/PHYS.crushWind);}
    for(const g of this.ghosts)this.drawGhost(c,g);
    glow(c,o.x,o.y-28,54,this.boost>0?'#ffc04a':Vivid.on?'#b9dcff':'#ffe2b8',this.boost>0?.55:Vivid.on?.34:.28);
    shadow(c,o.x,o.y,21);soft(c,o.x+1,o.y,36,16);
    if(Vivid.on)Vivid.contact(c,this,o);
  }
  // pontas da faixa vermelha: seguem a simulação (depois do respawn esperam o próximo update)
  drawSash(c){
    if(!this.cape||this.sheet.noSash)return;
    const cp=this.cape.map(p=>toScreen(p.x,p.z,p.h));
    const pts=cp.map((p,i)=>({x:p.x,y:p.y+Math.sin(G.t*6+i)*i*.5}));
    limb(c,pts,4,'#c8343f');limb(c,pts.slice(1,4),1.2,'#f06a5c');
  }
}
// direção da folha a partir do ângulo no chão
// "was" é a direção já mostrada: só troca quando o novo eixo domina com folga
function facing(a,was,dirs){
  const x=Math.cos(a),z=Math.sin(a);
  if(dirs&&(dirs.downSide!==undefined||dirs.upSide!==undefined)){ // folha com diagonais: setores de 45 graus
    const deg=Math.atan2(z,Math.abs(x))*57.3,flip=x<0;
    const mid={side:0,downSide:45,down:90,upSide:-45,up:-90};
    let dir=Math.abs(deg)<22.5?'side':Math.abs(deg)>67.5?(z>0?'down':'up'):z>0?'downSide':'upSide';
    if(was&&was.flip===flip&&Math.abs(deg-mid[was.dir])<30)dir=was.dir; // folga para não piscar
    if(dirs[dir]===undefined)dir='side';
    return {dir,flip:dir!=='down'&&dir!=='up'&&flip};
  }
  const k=!was?1.1:was.dir==='side'?.8:1.4;
  return Math.abs(x)>Math.abs(z)*k?{dir:'side',flip:was&&was.dir==='side'&&Math.abs(x)<.2?was.flip:x<0}:{dir:z>0?'down':'up',flip:false};
}
