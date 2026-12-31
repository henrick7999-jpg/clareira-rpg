// Terreno: tamanho do mapa, lagos, faixas de areia e água animada. Coordenadas do mundo (x,z).
const MAP={
  R:1000,                 // meio-diagonal do losango
  wet:24,sand:52,         // distância da margem (px) até o fim da areia molhada e da seca
  // cada lago é a união de círculos [x, z, raio]; na tela viram elipses 2:1
  lakes:[[-600,60,150],[-560,180,100],[620,-80,150],[560,-200,90],[250,560,130],[-300,520,110]],
  foam:[],ripples:[],
  // distância até a água: negativa dentro dela. A ondulação deixa a margem irregular
  sdf(x,z){
    let d=1e9;for(const [a,b,r] of this.lakes)d=Math.min(d,Math.hypot(x-a,z-b)-r);
    return d+13*Math.sin(x*.031+z*.017)+8*Math.sin(z*.047-x*.023);
  },
  // direção que se afasta da água
  normal(x,z){
    const dx=this.sdf(x+3,z)-this.sdf(x-3,z),dz=this.sdf(x,z+3)-this.sdf(x,z-3),l=Math.hypot(dx,dz)||1;
    return [dx/l,dz/l];
  },
  // água não se atravessa: quem encosta escorrega pela margem
  push(e,r){
    for(let k=0;k<4;k++){const d=this.sdf(e.x,e.z),m=r*.7;if(d>=m)return;const [nx,nz]=this.normal(e.x,e.z);e.x+=nx*(m-d+.5);e.z+=nz*(m-d+.5);}
  },
  // pontos de espuma (na margem) e de ondulação (dentro d'água), sorteados uma vez
  prepare(){
    this.foam=[];this.ripples=[];
    for(const [a,b,r] of this.lakes)for(let z=b-r-30;z<=b+r+30;z+=17)for(let x=a-r-30;x<=a+r+30;x+=17){
      const d=this.sdf(x,z);
      if(Math.abs(d)<8.5){const [nx,nz]=this.normal(x,z),p={x:x-nx*d,z:z-nz*d,nx,nz,ph:rnd(0,7)};
        if(!this.foam.some(q=>Math.hypot(q.x-p.x,q.z-p.z)<13))this.foam.push(p);}
      else if(d<-22&&rnd()<.14&&!this.ripples.some(q=>Math.hypot(q.x-x,q.z-z)<30))this.ripples.push({x,z,ph:rnd(0,7),w:rnd(7,17),v:rnd(.5,1.2)});
    }
  },
  // leito, raso e areia pintados uma vez, em 1/4 da resolução (a ampliação suaviza as bordas)
  paint(W,H,cx,cy){
    const S=4,mix=(a,b,k)=>a.map((v,i)=>v+(b[i]-v)*clamp(k,0,1));
    return sprite(Math.ceil(W/S),Math.ceil(H/S),c=>{const img=c.createImageData(c.canvas.width,c.canvas.height),px=img.data;
      for(let y=0;y<img.height;y++)for(let x=0;x<img.width;x++){
        const d=this.sdf(x*S-cx,(y*S-cy)*2);if(d>this.sand+16)continue;
        const i=(y*img.width+x)*4,speck=((x*73+y*151)%11-5)*1.6;let col,a=255;
        if(d<0){col=mix([30,76,96],[9,24,42],-d/70);if(d>-9)col=mix([96,128,134],col,-d/9);}
        else if(d<this.wet)col=mix([48,58,70],[72,82,92],d/this.wet).map(v=>v+speck*.6);
        else{col=mix([72,82,92],[118,124,126],(d-this.wet)/12).map(v=>v+speck);a=255*clamp((this.sand+12-d)/18,0,1);}
        px[i]=col[0];px[i+1]=col[1];px[i+2]=col[2];px[i+3]=a;
      }
      c.putImageData(img,0,0);});
  },
  // ondulação, reflexos e espuma: só o que está na tela
  draw(c){
    const t=G.t,view=CAMERA.view(),seen=p=>{const s=toScreen(p.x,p.z);return s.x>view.l-60&&s.x<view.r+60&&s.y>view.t-40&&s.y<view.b+40?s:null;};
    c.save();c.lineCap='round';
    for(const [a,b,r] of this.lakes){ // reflexo do luar, lento
      const s=toScreen(a+Math.sin(t*.21+a)*r*.18,b-r*.2);c.save();c.translate(s.x,s.y);c.scale(1,.32);glow(c,0,0,r*.55,'#9cc8ff',.16+.05*Math.sin(t*.9+a));c.restore();
    }
    for(const [alpha,half] of [[.34,0],[.18,1]]){
      c.strokeStyle=`rgba(170,215,240,${alpha})`;c.lineWidth=half?1:1.6;c.beginPath();
      this.ripples.forEach((p,i)=>{if(i%2!==half)return;const s=seen(p);if(!s)return;
        const k=Math.sin(t*p.v+p.ph),x=s.x+Math.sin(t*.6+p.ph)*5,y=s.y+k*1.6,w=p.w*(.55+.45*Math.abs(k));
        c.moveTo(x-w,y);c.quadraticCurveTo(x,y-2.6*k,x+w,y);});
      c.stroke();
    }
    for(const [width,alpha,off,speed] of [[2.6,.6,3,1.7],[1.4,.3,11,1.1]]){ // duas linhas de espuma que vão e voltam
      c.strokeStyle=`rgba(225,240,248,${alpha})`;c.lineWidth=width;c.beginPath();
      for(const p of this.foam){const s=seen(p);if(!s)continue;const k=Math.sin(t*speed+p.ph+p.x*.02);if(k<-.35)continue;
        const d=off+k*3,x=s.x-p.nx*d,y=s.y-p.nz*d/2,len=6+k*3,tx=-p.nz,tz=p.nx/2;
        c.moveTo(x-tx*len,y-tz*len);c.lineTo(x+tx*len,y+tz*len);}
      c.stroke();
    }
    c.restore();
  }
};
G.R=MAP.R;
