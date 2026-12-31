// Controles híbridos: mouse/teclado no PC, joystick e botões no toque
const Controls={
  hero:null,marker:null,drag:null,
  setTouch(on){G.touch=on;document.body.classList.toggle('touch',on);},
  select(m){this.hero.target=m;this.hero.engage=false;},
  nextTarget(){
    if(this.hero.dying)return;
    const h=this.hero,list=G.mobs.filter(m=>m.alive&&dist(h,m)<460).sort((a,b)=>dist(h,a)-dist(h,b));
    if(list.length)this.select(list[(list.indexOf(h.target)+1)%list.length]);
  },
  attack(){
    const h=this.hero;if(h.dying)return;
    if(!h.target){const m=G.mobs.filter(m=>m.alive&&dist(h,m)<240).sort((a,b)=>dist(h,a)-dist(h,b))[0];if(m)h.target=m;}
    if(h.target){h.engage=true;h.dest=null;if(dist(h,h.target)<=h.reach(h.target))h.attack();}
    else h.attack();
  },
  walkTo(sx,sy){
    if(this.hero.dying)return;
    const p=toWorld(sx,sy);collide(p,this.hero.r);
    this.hero.dest=p;this.hero.engage=false;this.hero.stuck=0;this.marker={...p,t:this.drag!==null&&this.marker?this.marker.t:0,out:0}; // arrastando, o pulso não reinicia
  },
  init(canvas,hero){
    this.hero=hero;this.setTouch(matchMedia('(pointer: coarse)').matches);
    addEventListener('pointerdown',e=>{if(e.pointerType==='touch'&&!G.touch)this.setTouch(true);},true);
    // chão e monstros: só o canvas escuta, então a HUD nunca vaza clique para o mundo
    canvas.addEventListener('pointerdown',e=>{
      if(e.button!==0)return;e.preventDefault();G.mouse.x=e.clientX;G.mouse.y=e.clientY;
      const m=G.mobs.filter(m=>m.hitTest(e.clientX,e.clientY)).sort((a,b)=>b.z-a.z)[0];
      if(hero.dying)return;
      if(m){if(hero.target===m)this.attack();else this.select(m);return;}
      this.drag=e.pointerId;canvas.setPointerCapture(e.pointerId);this.walkTo(e.clientX,e.clientY);
    });
    canvas.addEventListener('pointermove',e=>{if(e.pointerId===this.drag){G.mouse.x=e.clientX;G.mouse.y=e.clientY;}});
    for(const ev of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(ev,e=>{if(e.pointerId===this.drag)this.drag=null;});
    addEventListener('contextmenu',e=>e.preventDefault());
    addEventListener('keydown',e=>{
      if(e.ctrlKey||e.metaKey||e.altKey)return;
      if(e.code==='Tab'||e.code==='Space')e.preventDefault();
      if(e.repeat)return;
      const act={Tab:()=>this.nextTarget(),Space:()=>hero.dashStart(),KeyE:()=>hero.dashStart(),KeyQ:()=>hero.skill(),KeyR:()=>hero.crushStart(),KeyF:()=>this.attack(),KeyG:()=>toggleGender(),
        Escape:()=>{hero.target=null;hero.engage=false;},Digit1:()=>Items.use(0,hero),Digit2:()=>Items.use(1,hero),Digit3:()=>Items.use(2,hero)}[e.code];
      if(act)act();
    });
    this.joystick(document.getElementById('joy'));
  },
  joystick(el){
    const knob=el.firstElementChild;let id=null;
    const set=(x,y)=>{G.stick={x,y};knob.style.transform=`translate(${x*38}px,${y*38}px)`;};
    const move=e=>{
      const r=el.getBoundingClientRect();let x=(e.clientX-r.left-r.width/2)/44,y=(e.clientY-r.top-r.height/2)/44;
      const l=Math.hypot(x,y);if(l>1){x/=l;y/=l;}set(x,y);
    };
    el.addEventListener('pointerdown',e=>{e.preventDefault();id=e.pointerId;el.setPointerCapture(id);this.drag=null;move(e);});
    el.addEventListener('pointermove',e=>{if(e.pointerId===id)move(e);});
    for(const ev of ['pointerup','pointercancel','lostpointercapture'])el.addEventListener(ev,e=>{if(e.pointerId===id){id=null;set(0,0);}});
  },
  update(dt){
    if(this.drag!==null)this.walkTo(G.mouse.x,G.mouse.y);
    const m=this.marker;
    if(m){m.t+=dt;m.out=!this.hero.dest&&this.drag===null?m.out+dt:0;if(m.out>.22&&m.t>.35)this.marker=null;} // some em fade, não de repente
  },
  drawMarkers(c){
    const m=this.marker,h=this.hero,t=h.target;
    if(m){ // tamanho fixo na tela: discreto de perto e legível de longe
      const k=1/CAMERA.zoom,pulse=Math.max(0,1-m.t*4),r=(10+pulse*7)*k;
      c.save();c.globalAlpha=.9*Math.max(0,1-m.out/.22);
      ring(c,m.x,m.z,r,'rgba(24,12,6,.6)',4*k);ring(c,m.x,m.z,r,'#ffe9c4',1.8*k);ring(c,m.x,m.z,2.6*k,'#fff7e8',2*k);c.restore();
    }
    if(t&&t.alive){ring(c,t.x,t.z,t.r+14,h.engage?'#ff6a55':'#f2c35a',3,[16,8]);ring(c,t.x,t.z,t.r+6,'rgba(255,255,255,.5)',1.5);}
  }
};
