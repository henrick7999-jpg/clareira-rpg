// Cenário "exuberante" do modo vivid: relva pintada em camadas, trilhas de terra, água turquesa com barrancos de pedra,
// copas coloridas e, a leste, o bosque rubro. Tudo desenhado por código, nos mesmos chunks em cache do piso.
// VISUAL.scene: 'lush' (este) ou 'warm' (tons quentes anterior). Botão "Cenário" no painel Atributos ou ?scene=
VISUAL.scene=(()=>{try{return new URLSearchParams(location.search).get('scene')||localStorage.getItem('sceneLook')||'lush';}catch(e){return 'lush';}})()==='warm'?'warm':'lush';
const Lush=(()=>{
  const on=()=>VISUAL.mode==='vivid'&&VISUAL.scene==='lush';
  let seed=9127;const rnd=(a=0,b=1)=>a+(seed=(seed*48271)%2147483647)/2147483647*(b-a); // sorteio próprio
  const one=list=>list[Math.floor(rnd(0,list.length))%list.length],TAU=6.2832;
  const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)),step01=(a,b,v)=>{v=clamp((v-a)/(b-a),0,1);return v*v*(3-2*v);};
  const EAST=600; // daqui para leste a paisagem passa para o bosque rubro
  const PAL={
    city:['#2c7350','#3d8d52','#55a556','#7cbc5c'].map(rgb),farm:['#3f7d47','#5f994a','#86b04f','#b4c45e'].map(rgb),red:['#4f3152','#693c62','#82496c','#9c5d78'].map(rgb),
    dirt:['#a98f63','#bda274','#ccb385'].map(rgb),ash:['#75617a','#877187','#988292'].map(rgb),rock:['#3d4454','#565f6e','#727b86','#98a09f'].map(rgb),
    water:['#1b5f7c','#237a8e','#31969c','#56b3ab'].map(rgb),murk:['#3a2c5c','#4d3a70','#664a80','#876290'].map(rgb)};
  // trilhas: [x0,z0,x1,z1,meia largura]
  const TRAILS=[[0,-430,0,560,64],[-720,40,0,40,50],[0,40,720,40,50],[0,560,40,770,34],[-720,40,-1030,70,46],[-1030,70,-1020,-330,40],[-1030,70,-1240,140,34],[-1030,70,-1010,300,30],
    [720,40,1020,-10,48],[1020,-10,1270,100,40],[1020,-10,1070,-240,36],[-210,-170,-20,-110,22],[30,-100,250,-120,22],[40,180,250,262,22]];
  const PLAZA={x:0,z:40,r:205};
  const trail=(x,z)=>{
    let d=Math.hypot(x-PLAZA.x,z-PLAZA.z)-PLAZA.r;
    for(const [a,b,e,f,w] of TRAILS){const ux=e-a,uz=f-b,k=clamp(((x-a)*ux+(z-b)*uz)/(ux*ux+uz*uz),0,1);d=Math.min(d,Math.hypot(x-a-ux*k,z-b-uz*k)-w);}
    return d;
  };
  // ruído de 512 px que se repete, consultado por índice
  const noise=cell=>{const n=512/cell,v=Float32Array.from({length:n*n},()=>rnd()),out=new Float32Array(512*512);
    for(let y=0;y<512;y++)for(let x=0;x<512;x++){const i=Math.floor(x/cell),j=Math.floor(y/cell),a=ease(x/cell-i),b=ease(y/cell-j),p=(i+1)%n,q=(j+1)%n;
      out[y*512+x]=lerp(lerp(v[j*n+i],v[j*n+p],a),lerp(v[q*n+i],v[q*n+p],a),b);}
    return out;};
  let base=null,items=null,sprites=null,own=null,walls=null,looks=null;

  // --- chão pintado ponto a ponto, em meia resolução ---
  function paintBase(W,H,cx,cy){
    const S=2,w=Math.ceil(W/S),h=Math.ceil(H/S),big=noise(64),mid=noise(32),fine=noise(8),R=G.R;
    const at=(n,x,y)=>n[((y&511)<<9)|(x&511)],water=new Float32Array(w*h),path=new Float32Array(w*h),out=[0,0,0];
    const inside=(x,y)=>Math.abs(x*S-cx)+Math.abs(y*S-cy)*2<R;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(inside(x,y)){const i=y*w+x,wx=x*S-cx,wz=(y*S-cy)*2;
      water[i]=MAP.sdf(wx,wz);path[i]=trail(wx,wz)+(at(mid,x,y*2)-.5)*46+(at(fine,x,y*2)-.5)*16;}
    // degraus de cor com transição curta: parece pincelada, não degradê
    const tone=(pal,v,amount)=>{const s=clamp(v,0,.9999)*pal.length,i=Math.floor(s),f=step01(.74,1,s-i),a=pal[i],b=pal[Math.min(pal.length-1,i+1)];
      for(let k=0;k<3;k++)out[k]=out[k]*(1-amount)+(a[k]+(b[k]-a[k])*f)*amount;};
    const shade=(k,to=[18,16,40])=>{for(let j=0;j<3;j++)out[j]=lerp(out[j],to[j],k);};
    return sprite(w,h,c=>{const img=c.createImageData(w,h),px=img.data;
      for(let y=0;y<h;y++)for(let x=0;x<w;x++){
        const i=y*w+x,wx=x*S-cx,n1=at(big,x,y*2),n2=at(mid,x+90,y*2+40),n3=at(fine,x,y*2);let a=255;
        const red=step01(-70,70,wx-EAST+(n1-.5)*220),dry=step01(-60,60,-wx-640+(n1-.5)*240);
        if(!inside(x,y)){
          // barranco da frente do mapa: colunas de pedra que somem na névoa
          const edge=cy+(R-Math.abs(wx))/2,down=y*S-edge;if(Math.abs(wx)>R||y*S<cy||down<0||down>84)continue;
          const col=at(mid,x*2+((down/22|0)*37),(down/22|0)*61),crack=at(fine,x*2,down*.5);
          tone(PAL.rock,.72-down/130+(col-.5)*.5+(crack-.5)*.3,1);shade(red*.35,[86,40,84]);shade(step01(20,84,down)*.55);
          if(down<7+col*9){tone(red>.5?PAL.red:PAL.city,.15+n3*.3,1);} // relva pendendo na borda
          a=255*(1-step01(62,84,down));
        }else if(water[i]<0){
          // parede de pedra na margem do fundo: aparece onde há terra logo acima
          let up=0;while(up<11&&y-up-1>=0&&water[i-(up+1)*w]<0)up++;
          const wall=9+((at(mid,x*3,7)-.5)*5|0);
          if(up<wall&&inside(x,y-up-1)){tone(PAL.rock,.86-up/wall*.62+(at(fine,x*3,y)-.5)*.5,1);if(up<2)shade(-.0);shade(red*.4,[86,40,84]);if(up>=wall-2)shade(.35,[20,60,84]);}
          else{const deep=clamp(-water[i]/95,0,1),v=.86-deep*.8+(n1-.5)*.5+(n2-.5)*.25;
            tone(PAL.water,v,1);if(red)tone(PAL.murk,v,red);
            if(up<wall+5)shade(.22,[10,40,70]);          // sombra do barranco na água
            if(water[i]>-7)shade(.45,[214,240,226]);}     // raso claro na margem da frente
        }else{
          const v=.47+(n1-.5)*1.15+(n2-.5)*.62+(n3-.5)*.22;
          tone(PAL.city,v,1);if(dry)tone(PAL.farm,v,dry);if(red)tone(PAL.red,v,red);
          const p=path[i];
          if(p<0){
            const worn=clamp(.5+(n2-.5)*1.2+(n3-.5)*.5,0,1),edge=step01(-1.5,0,p);
            const keep=[...out];tone(PAL.dirt,worn,1);if(red)tone(PAL.ash,worn,red);
            if(y>2&&path[i-2*w]>0)shade(.3,[60,48,50]);   // a relva é mais alta: sombra na terra
            for(let k=0;k<3;k++)out[k]=lerp(out[k],keep[k],edge);
          }else if(p<5)shade(.2,[20,40,40]);else if(p<11&&!red)shade(.16,[196,214,110]);
          const wd=water[i];if(wd<6)shade(.3,[214,226,150]);else if(wd<15)shade(.15,[16,50,56]);
          // escurece perto da borda de trás
          const rim=R-Math.abs(wx)-Math.abs(y*S-cy)*2;if(y*S<cy&&rim<90)shade((1-rim/90)*.3,[16,46,66]);
        }
        const o=i*4,g=(rnd()-.5)*7;px[o]=out[0]+g;px[o+1]=out[1]+g;px[o+2]=out[2]+g;px[o+3]=a;
      }
      c.putImageData(img,0,0);});
  }

  // --- desenhos: copas, arbustos, casas e a grande árvore (2x, para o zoom) ---
  const hi=(w,h,draw)=>sprite(w*2,h*2,c=>{c.scale(2,2);c.lineCap=c.lineJoin='round';draw(c);});
  const dab=(c,x,y,rx,ry,a,col)=>{c.fillStyle=col;c.beginPath();c.ellipse(x,y,rx,ry,a,0,7);c.fill();};
  // massa de folhas: silhueta escura, volumes médios e folhas soltas mais claras no alto/esquerda
  function foliage(c,x,y,rx,ry,pal,leaf=3.2){
    const n=Math.round(10+rx*.12);
    for(let i=0;i<n;i++){const a=i/n*TAU,k=rnd(.52,.66);dab(c,x+Math.cos(a)*rx*k,y+Math.sin(a)*ry*k,rx*rnd(.34,.44),ry*rnd(.38,.5),0,pal[0]);}
    dab(c,x,y,rx*.8,ry*.8,0,pal[0]);
    for(let i=0;i<n*.9;i++){const a=rnd(0,TAU),k=rnd(.1,.55);dab(c,x-rx*.1+Math.cos(a)*rx*k,y-ry*.14+Math.sin(a)*ry*k,rx*rnd(.2,.3),ry*rnd(.2,.3),0,pal[1]);}
    for(let i=0;i<rx*ry*.16;i++){const a=rnd(0,TAU),k=Math.sqrt(rnd())*.96,u=Math.cos(a)*k,v=Math.sin(a)*k,lit=-u*.42-v*.72+rnd(-.38,.38);
      const s=leaf*rnd(.7,1.25);dab(c,x+u*rx,y+v*ry,s,s*.58,rnd(-.9,.9),pal[lit>.55?4:lit>.22?3:lit>-.12?2:lit>-.5?1:0]);}
  }
  const LEAF={green:['#1f5743','#2f7a4c','#479a53','#6fb95e','#a8d873'],teal:['#1b5160','#2a7479','#3c9690','#62b5a4','#9ad6bd'],lilac:['#4a3a7d','#6a50a3','#8d6bc4','#b18fdd','#dcc1f4'],
    pink:['#813f72','#b0588e','#d67ba6','#f0a5c0','#ffd6dd'],gold:['#6a5a2c','#93803a','#bca548','#dcc968','#f6eba0'],blue:['#27476f','#35679a','#4b8cba','#77b4d4','#b5def0'],
    wine:['#40203f','#692a53','#98376a','#cb5283','#f58ca6'],pale:['#a9789f','#d09cb8','#ecc2d0','#fbe2e2','#ffffff']};
  const bark=(c,dark,mid,lit,lines)=>{for(const [w,pts] of lines)for(const [k,col,dx] of [[1.25,dark,1],[1,mid,0],[.34,lit,-w*.22]]){c.strokeStyle=col;c.lineWidth=w*k;c.beginPath();c.moveTo(pts[0]+dx,pts[1]);c.quadraticCurveTo(pts[2]+dx,pts[3],pts[4]+dx,pts[5]);c.stroke();}};
  const WOOD=['#33243a','#5b4046','#8f6a58'],NIGHT=['#1d1630','#392848','#68486c'];
  function makeSprites(){
    const S={};
    const tree=(pal,shape)=>hi(180,200,c=>{
      bark(c,...WOOD,[[7,[86,184,80,193,68,198]],[7,[94,184,100,193,112,198]],[6,[90,186,91,194,94,199]],[17,[90,190,82,150,92,96]],[8,[88,138,66,120,54,96]],[7,[90,126,112,112,126,92]]]);
      const p=LEAF[pal];
      for(const [x,y,rx,ry] of shape)foliage(c,x,y,rx,ry,p);});
    const round=[[56,88,42,32],[126,86,42,32],[92,58,58,42],[88,98,44,26]],tall=[[66,104,40,26],[116,92,40,28],[90,62,46,38],[86,34,30,24]];
    S.trees={city:[['green',round],['teal',tall],['lilac',round],['green',tall],['pink',round],['blue',tall]].map(a=>tree(...a)),farm:[['green',round],['gold',round],['teal',tall],['gold',tall]].map(a=>tree(...a))};
    // bosque rubro: troncos retorcidos com poucos tufos acesos
    S.trees.red=[0,1].map(k=>hi(180,200,c=>{const f=k?-1:1,X=x=>90+(x-90)*f;
      bark(c,...NIGHT,[[7,[X(86),190,X(66),190,X(52),197]],[7,[X(94),190,X(114),190,X(128),196]],[16,[X(90),190,X(70),150,X(92),110]],[10,[X(92),112,X(112),84,X(94),52]],[7,[X(86),132,X(54),118,X(44),84]],[6,[X(98),92,X(130),90,X(142),60]],[4,[X(45),90,X(30),78,X(32),60]],[4,[X(95),58,X(104),40,X(120),30]]]);
      for(const [x,y,r] of [[44,78,24],[30,58,15],[94,46,30],[142,58,23],[120,30,17],[72,104,15]])foliage(c,X(x),y,r,r*.72,LEAF.wine,2.8);}));
    const bush=pal=>hi(90,60,c=>{foliage(c,30,40,20,15,LEAF[pal],2.6);foliage(c,62,41,21,15,LEAF[pal],2.6);foliage(c,46,32,26,20,LEAF[pal],2.8);});
    S.bushes={city:['teal','green','lilac','pink','blue'].map(bush),farm:['green','gold','teal'].map(bush)};
    S.bushes.red=[0,1,2].map(()=>hi(90,60,c=>{for(let i=0;i<7;i++){const x=16+i*9.5+rnd(-3,3),top=rnd(4,24);bark(c,...NIGHT,[[2.4,[46+(x-46)*.5,55,x,44,x,top+6]]]); // ramos rubros em pé
      for(let y=50;y>top;y-=3.4)for(const s of [-1,1]){const k=(y-top)/46;dab(c,x+(46-x)*.5*k+s*(2.4+k*3),y,3.6,1.7,s*-.7,LEAF.wine[y<top+9?4:s<0?3:2]);}}}));
    // capim alto que balança (não é obstáculo)
    const reed=(a,b,d)=>hi(64,44,c=>{for(let i=0;i<34;i++){const x=32+rnd(-1,1)*rnd(4,24),top=rnd(3,15)+Math.abs(x-32)*.85,lean=(x-32)*.28+rnd(-4,6),k=i/34;c.strokeStyle=k<.35?a:k<.75?b:d;c.lineWidth=rnd(1.3,2.3);c.beginPath();c.moveTo(x,42);c.quadraticCurveTo(x+lean*.3,28,x+lean,top);c.stroke();}
      for(let i=0;i<8;i++){const x=rnd(14,50);dab(c,x,rnd(4,10)+Math.abs(x-32)*.8,1.4,2.8,.2,d);}});
    S.reeds={city:[reed('#2c7350','#55a556','#a9d873')],farm:[reed('#6f7d3a','#b9b04e','#f1e08a'),reed('#3f7d47','#86b04f','#dcd872')],red:[reed('#4f2a52','#9a3f6d','#f08aa0')]};
    S.torch=hi(40,90,c=>{bark(c,...WOOD,[[5,[20,86,18,54,20,24]]]);poly(c,[[13,26],[27,26],[24,14],[16,14]],'#4a4250',1.5);dab(c,20,12,5.5,8,0,'#ff8a3a');dab(c,20,13,3.2,5.5,0,'#ffe9a0');});
    // casas da clareira: paredes caiadas, vigas e telhado de tábuas
    S.houses=[['#3f6f86','#5b93a4'],['#8d4250','#b56060'],['#5a7a4a','#82a05c']].map(([dark,lit],n)=>hi(210,190,c=>{
      const wall=(x,y,w,h)=>{const g=c.createLinearGradient(x,0,x+w,0);g.addColorStop(0,'#f3e6c8');g.addColorStop(1,'#cbb190');c.fillStyle=g;c.fillRect(x,y,w,h);};
      c.fillStyle='#6a6f7c';c.fillRect(34,164,142,14);for(let i=0;i<9;i++)dab(c,42+i*16,171,7.4,5,0,i%2?'#8a919a':'#7a808c');
      wall(38,104,134,62);c.fillStyle='rgba(50,30,50,.28)';c.fillRect(38,104,134,11); // sombra do beiral
      c.strokeStyle='#5b4046';c.lineWidth=5;for(const x of [40,82,128,170]){c.beginPath();c.moveTo(x,104);c.lineTo(x,166);c.stroke();}
      c.lineWidth=3.5;c.beginPath();c.moveTo(42,164);c.lineTo(80,132);c.moveTo(168,164);c.lineTo(130,132);c.stroke();
      c.fillStyle='#3a2838';c.beginPath();c.moveTo(92,166);c.lineTo(92,138);c.quadraticCurveTo(105,122,118,138);c.lineTo(118,166);c.fill();c.fillStyle='#8a5c44';c.fillRect(95,139,20,27);
      c.strokeStyle='#5b3a34';c.lineWidth=1;for(const x of [101,108]){c.beginPath();c.moveTo(x,139);c.lineTo(x,166);c.stroke();}dab(c,111,153,1.6,1.6,0,'#f2cc74');
      for(const x of [52,142]){c.fillStyle='#5b4046';c.fillRect(x-2,118,21,19);c.fillStyle='#ffdf8e';c.fillRect(x,120,17,15);c.fillStyle='#fff3c8';c.fillRect(x,120,8,7);c.strokeStyle='#5b4046';c.lineWidth=1.6;c.beginPath();c.moveTo(x+8.5,120);c.lineTo(x+8.5,135);c.moveTo(x,127.5);c.lineTo(x+17,127.5);c.stroke();}
      // telhado em fileiras de telhas, com a luz do alto/esquerda
      c.save();c.beginPath();c.moveTo(20,112);c.quadraticCurveTo(44,84,56,38);c.lineTo(154,38);c.quadraticCurveTo(166,84,190,112);c.closePath();c.fillStyle=dark;c.fill();c.clip();
      for(let r=0;r<9;r++)for(let i=0;i<17;i++){const y=40+r*9,x=14+i*12+(r&1)*6;c.globalAlpha=clamp(.95-(x-20)/260-r*.03+rnd(-.16,.1),.15,1);dab(c,x,y,6.4,5.6,0,lit);c.globalAlpha=1;c.strokeStyle='rgba(30,20,45,.3)';c.lineWidth=1.2;c.beginPath();c.arc(x,y,6,.3,2.8);c.stroke();}
      c.restore();c.strokeStyle='#4a3442';c.lineWidth=6;c.beginPath();c.moveTo(54,38);c.lineTo(156,38);c.stroke();c.strokeStyle='#9c7864';c.lineWidth=2;c.beginPath();c.moveTo(54,36);c.lineTo(156,36);c.stroke();
      c.fillStyle='#6a6f7c';c.fillRect(132,14,15,30);c.fillStyle='#9aa1a8';c.fillRect(132,14,5,30);c.fillStyle='#4c5160';c.fillRect(129,11,21,6);
      foliage(c,30,166,15,11,LEAF[['pink','teal','gold'][n]],2.2);foliage(c,181,167,13,10,LEAF.green,2.2);
      c.fillStyle='#7a5640';c.fillRect(150,156,16,15);c.strokeStyle='#4a3034';c.lineWidth=1.5;c.strokeRect(150,156,16,15);c.beginPath();c.moveTo(150,156);c.lineTo(166,171);c.stroke();}));
    // Árvore da Vida: ocupa o lugar do templo, com a mesma base
    S.great=hi(460,430,c=>{
      const roots=[[20,[215,404,150,392,88,414]],[20,[245,404,310,392,372,414]],[15,[220,408,180,408,140,424]],[15,[240,408,280,408,322,424]],[11,[226,410,222,418,206,428]],[11,[236,410,244,420,262,428]]];
      bark(c,'#241a38','#473452','#8a6a80',[...roots,[58,[230,404,214,330,232,250]],[30,[222,300,160,270,118,212]],[30,[240,290,304,262,346,206]],[22,[230,262,206,206,182,156]],[22,[236,258,268,206,282,150]]]);
      for(let i=0;i<30;i++){const x=rnd(206,256),y=rnd(262,398);c.strokeStyle=i%3?'rgba(28,18,46,.55)':'rgba(190,150,170,.45)';c.lineWidth=rnd(1,2.2);c.beginPath();c.moveTo(x,y);c.quadraticCurveTo(x+rnd(-5,5),y-14,x+rnd(-4,4),y-rnd(22,40));c.stroke();}
      for(const [x,y] of [[222,350],[240,318],[228,286]]){c.fillStyle='#bff6ff';c.beginPath();c.moveTo(x,y-10);c.lineTo(x+5,y);c.lineTo(x,y+10);c.lineTo(x-5,y);c.fill();glow(c,x,y,24,'#7fe4ff',.9);} // seiva luminosa
      for(const [x,y,rx,ry] of [[96,214,80,50],[364,208,82,52],[150,150,92,62],[312,146,94,62],[230,188,96,50],[230,92,112,72]])foliage(c,x,y,rx,ry,LEAF.pale,5.4);
      for(let i=0;i<46;i++){const x=rnd(28,434),y=226+rnd(-14,20)-Math.abs(x-230)*.02,len=rnd(18,64);if(Math.abs(x-230)<34)continue; // ramos floridos pendendo
        c.strokeStyle='rgba(150,104,140,.5)';c.lineWidth=1;c.beginPath();c.moveTo(x,y);c.lineTo(x,y+len);c.stroke();
        for(let v=0;v<len;v+=3.6)dab(c,x+rnd(-1.8,1.8),y+v,2.7*(1-v/len*.55),2.2,0,LEAF.pale[v<len*.35?2:i%3?3:4]);}});
    return S;
  }

  // --- camadas de detalhe por cima do chão pintado ---
  function build(W,H){
    const R=G.R,cx=R+20,cy=R/2+40,bottom=cy+R/2+4,list=[];
    base=paintBase(W,H,cx,cy);
    const diamond=c=>{c.beginPath();c.moveTo(cx-R,cy);c.lineTo(cx,cy-R/2);c.lineTo(cx+R,cy);c.lineTo(cx,cy+R/2);c.closePath();c.clip();};
    const cells=new Map(),put=(x,y,draw,r=46)=>{for(let u=(x-r)>>8;u<=(x+r)>>8;u++)for(let v=(y-r)>>8;v<=(y+r)>>8;v++){const key=u+','+v;if(!cells.has(key))cells.set(key,[]);cells.get(key).push(draw);}};
    const spot=()=>{for(;;){const x=rnd(-R,R),z=rnd(-R,R);if(Math.abs(x)+Math.abs(z)<R-20)return [x,z,cx+x,cy+z/2];}};
    const realm=x=>x>EAST?'red':x<-640?'farm':'city',dry=(x,z)=>MAP.sdf(x,z)>16;
    list.push([0,0,W,H,c=>{c.imageSmoothingEnabled=true;c.drawImage(base,0,0,base.width*2,base.height*2);}]);
    // calçamento: pedras arredondadas no pátio, no eixo principal e em manchas das trilhas
    const stone=(x,y,rx,ry,red)=>{const col=one(red?['#8d7d92','#7d6e86','#9c8c9c']:['#9fa6a0','#8d9595','#b1b5a8','#868f94']),a=rnd(-.2,.2);
      put(x,y,c=>{dab(c,x+.8,y+2,rx+.8,ry+.8,a,'rgba(58,46,62,.5)');dab(c,x,y,rx,ry,a,col);dab(c,x-rx*.16,y-ry*.28,rx*.66,ry*.5,a,'rgba(255,250,226,.22)');},14);};
    for(let z=-430;z<=560;z+=17)for(let x=-240;x<=240;x+=17){const d=Math.hypot(x,z-40),wx=x+((z/17)&1?8:0)+rnd(-2,2),wz=z+rnd(-2,2);
      const core=d<165||(Math.abs(wx)<34&&rnd()<.72),loose=trail(wx,wz)<-14&&rnd()<.16;if(d<82||!(core||loose))continue;stone(cx+wx,cy+wz/2,rnd(6.4,8.2),rnd(3.3,4.1));}
    for(let i=0;i<46;i++){const [x,z]=spot();if(trail(x,z)>-12||Math.abs(x)<240)continue;
      for(let k=0;k<22;k++){const u=x+rnd(-52,52),v=z+rnd(-44,44);if(trail(u,v)<-6)stone(cx+u,cy+v/2,rnd(4,8),rnd(2.3,4),u>EAST);}}
    // pátio central: círculo de lajes com folhas entalhadas (ponto de retorno)
    const mx=cx,my=cy+20;put(mx,my,c=>{c.translate(mx,my);c.scale(1,.5);
      for(const [r,col] of [[84,'#5f6a74'],[80,'#b7baaa'],[66,'#77828a'],[63,'#a4aba2'],[30,'#77828a'],[27,'#c6c6b2']])dab(c,0,0,r,r,0,col);
      c.strokeStyle='rgba(80,90,100,.7)';c.lineWidth=2;for(let i=0;i<16;i++){const a=i*TAU/16;c.beginPath();c.moveTo(Math.cos(a)*66,Math.sin(a)*66);c.lineTo(Math.cos(a)*80,Math.sin(a)*80);c.stroke();}
      for(let i=0;i<8;i++){c.save();c.rotate(i*TAU/8);c.fillStyle=i%2?'#7f9f86':'#8fb0a8';c.beginPath();c.moveTo(30,0);c.quadraticCurveTo(45,-13,61,0);c.quadraticCurveTo(45,13,30,0);c.fill();c.strokeStyle='rgba(60,80,80,.6)';c.lineWidth=1.4;c.stroke();c.restore();}},96);
    // tufos, flores, folhas e pedrinhas
    const blade={city:['#2c7350','#6db35a','#a5d86f'],farm:['#5b7d3c','#a9b550','#e6da80'],red:['#4a2c50','#a04a72','#e07f98']};
    for(let i=0;i<4200;i++){const [x,z,px,py]=spot(),p=trail(x,z);if(p<4||!dry(x,z))continue;const k=blade[realm(x+rnd(-60,60))],s=rnd(.6,1.15),n=3+(i%3);
      put(px,py,c=>{c.lineCap='round';for(let j=0;j<n;j++){const o=(j-(n-1)/2)*2.6*s;c.strokeStyle=k[j%2?1:i%4?0:2];c.lineWidth=1.5*s;c.beginPath();c.moveTo(px+o,py);c.quadraticCurveTo(px+o*1.2,py-5*s,px+o*1.9,py-(8-Math.abs(o)*.5)*s);c.stroke();}},14);}
    for(let i=0;i<230;i++){const [x,z,px,py]=spot();if(trail(x,z)<8||!dry(x,z))continue;const r=realm(x),col=one(r==='red'?['#ff8fa8','#ffc2b0']:r==='farm'?['#fff0a8','#ffffff','#ffb870']:['#ffffff','#ffd0e4','#cfc0ff','#ffe88a']);
      const dots=Array.from({length:3+(i%5)},()=>[rnd(-15,15),rnd(-8,8),rnd(1.5,2.5)]);
      put(px,py,c=>{for(const [u,v,q] of dots){dab(c,px+u+1,py+v+2,q,q*.6,0,'rgba(20,30,50,.3)');for(let j=0;j<4;j++){const a=j*1.57+u;dab(c,px+u+Math.cos(a)*q*.75,py+v+Math.sin(a)*q*.55,q*.6,q*.5,0,col);}dab(c,px+u,py+v,q*.36,q*.3,0,'#f5b942');}},24);}
    for(let i=0;i<620;i++){const [x,z,px,py]=spot();if(!dry(x,z))continue;const p=trail(x,z);if(p<-24||p>18)continue;const r=rnd(1.3,3.6);put(px,py,c=>{dab(c,px+1,py+1.4,r,r*.6,0,'rgba(50,36,56,.4)');dab(c,px,py,r,r*.62,0,x>EAST?'#9c8a9e':'#a8aca2');dab(c,px-r*.3,py-r*.2,r*.4,r*.24,0,'rgba(255,255,240,.6)');},8);}
    // nenúfares e juncos na água
    for(const [a,b,r] of MAP.lakes)for(let i=0;i<9;i++){const q=rnd(0,TAU),d=r*rnd(.45,.85),x=a+Math.cos(q)*d,z=b+Math.sin(q)*d;if(MAP.sdf(x,z)>-26)continue;const px=cx+x,py=cy+z/2,s=rnd(4,8),red=x>EAST;
      put(px,py,c=>{dab(c,px+1,py+2,s,s*.5,0,'rgba(10,40,60,.4)');c.fillStyle=red?'#8c4a7c':'#4fa867';c.beginPath();c.moveTo(px,py);c.ellipse(px,py,s,s*.5,0,.5,6);c.fill();if(i%3===0)dab(c,px+1,py-2,2.6,2,0,red?'#ffc0c8':'#ffe3ee');},12);}
    // sombras no chão, pedras e raízes dos itens de cena
    const drop=(x,z,w,h,a)=>{const px=cx+x,py=cy+z/2;put(px+w*.2,py,c=>{for(const [k,o] of [[1,.5],[.7,.6]]){c.save();c.translate(px+w*.22*k,py+h*.1);c.scale(1,h/w);const f=c.createRadialGradient(0,0,0,0,0,w*k);f.addColorStop(0,`rgba(18,26,58,${a*o})`);f.addColorStop(.7,`rgba(18,26,58,${a*o*.8})`);f.addColorStop(1,'rgba(18,26,58,0)');c.fillStyle=f;c.fillRect(-w,-w,w*2,w*2);c.restore();}},w*1.6);};
    for(const p of Scenery.props)if(p.key==='pine')drop(p.x,p.z,72,32,.75);else if(p.key==='bush')drop(p.x,p.z,40,17,.7);else if(p.light||p.ax===30)drop(p.x,p.z,18,9,.7);
    for(const h of HOUSES)drop(h[0]+6,h[1]+4,122,46,.75);
    drop(0,-455,210,84,.75);
    for(const s of rocks()){drop(s.x,s.z,s.r*1.5,s.r*.66,.75);const px=cx+s.x,py=cy+s.z/2,k=s.r/26,red=s.x>EAST,top=red?'#a78fa4':'#aab0aa',mid=red?'#7c6580':'#7d8688',low=red?'#4e3c5c':'#525c68';
      put(px,py,c=>{c.translate(px,py);c.scale(k,k);poly(c,[[-29,5],[-24,-16],[-9,-31],[9,-28],[25,-12],[29,6],[8,13],[-14,12]],mid,0);poly(c,[[-24,-16],[-9,-31],[9,-28],[3,-13],[-13,-8]],top,0);poly(c,[[3,-13],[9,-28],[25,-12],[29,6],[8,13]],low,0);
        poly(c,[[-13,-8],[3,-13],[8,13],[-14,12]],mid,0);c.strokeStyle='rgba(255,255,240,.35)';c.lineWidth=1.3;c.beginPath();c.moveTo(-24,-16);c.lineTo(-13,-8);c.lineTo(3,-13);c.lineTo(9,-28);c.stroke();
        dab(c,-11,-27,9,3.4,-.2,red?'#b04c78':'#5da857');dab(c,-13,-28.5,5,1.8,-.2,red?'#e07f98':'#a0d468');},48);}
    // renque de folhagem fechando as bordas de trás
    for(let i=14;i<R;i+=30)for(const s of [-1,1]){const x=cx+s*(R-i),y=cy-i/2,wx=x-cx,k=LEAF[wx>EAST?'wine':wx<-640?one(['green','gold']):one(['green','teal','teal'])],rx=rnd(18,28),ry=rnd(12,18);
      const keep=seed;put(x,y,c=>{const back=seed;seed=keep;foliage(c,x,y-4,rx,ry,k,2.6);seed=back;},44);}
    for(const [key,draws] of cells){const [u,v]=key.split(',').map(Number);
      list.push([u*256,v*256,u*256+256,v*256+256,c=>{c.beginPath();c.rect(u*256-.5,v*256-.5,257,257);c.clip();for(const d of draws){c.save();d(c);c.restore();}}]);}
    // luz do alto/esquerda
    list.push([0,0,W,bottom,c=>{diamond(c);const g=c.createLinearGradient(cx-R*.6,cy-R*.4,cx+R*.6,cy+R*.4);g.addColorStop(0,'rgba(255,246,190,.16)');g.addColorStop(.5,'rgba(255,246,190,.02)');g.addColorStop(1,'rgba(50,20,90,.16)');c.fillStyle=g;c.fillRect(0,0,W,H);}]);
    return list;
  }
  // pedras do cenário original: obstáculos que não pertencem a nenhum item de cena
  const rocks=()=>G.solids.filter(s=>!s.lush&&s.z!==-462&&!Scenery.props.some(p=>p.x===s.x&&p.z===s.z));
  const HOUSES=[[-300,-220],[390,-140],[290,250]]; // no lugar de três árvores da cidade
  const TORCHES=[[690,-50],[690,130],[880,-60],[890,70],[1000,-190],[1130,-190],[1150,90],[1180,-30],[1330,110],[1040,230]];
  // --- troca de aparência dos itens de cena: as posições originais não mudam ---
  function prepare(){
    sprites=makeSprites();looks=new Map();let n=0;
    const realm=p=>p.x>EAST?'red':p.x<-640?'farm':'city',set=(p,img,ax,ay,w,h,more)=>looks.set(p,{img,ax,ay,w,h,...more});
    for(const p of Scenery.props){
      if(p.x===0&&p.z===-455)set(p,sprites.great,230,412,460,430,{sw:.004});
      else if(p.key==='pine'){const h=HOUSES.findIndex(([x,z])=>x===p.x&&z===p.z);
        if(h>=0)set(p,sprites.houses[h],105,172,210,190,{sw:0});
        else{const a=sprites.trees[realm(p)];set(p,a[n++%a.length],90,188,180,200,{sw:.016});}}
      else if(p.key==='bush'){const a=sprites.bushes[realm(p)];set(p,a[n++%a.length],45,53,90,60,{sw:.05});}
    }
    own=TORCHES.map(([x,z],i)=>({img:sprites.torch,x,z,ax:20,ay:86,w:40,h:90,light:['#ff7a3a',74,40],ph:i,sw:0}));
    for(let tries=0;tries<2600&&own.length<150;tries++){const x=rnd(-G.R,G.R),z=rnd(-G.R,G.R);if(Math.abs(x)+Math.abs(z)>G.R-70||MAP.sdf(x,z)<24||trail(x,z)<16||G.solids.some(s=>Math.hypot(s.x-x,s.z-z)<s.r+26))continue;
      const a=sprites.reeds[realm({x})];own.push({img:one(a),x,z,ax:32,ay:41,w:64,h:44,ph:rnd(0,7),reed:true,bend:0});}
    walls=HOUSES.flatMap(([x,z])=>[-46,0,46].map(d=>({x:x+d,z:z-12,r:30,lush:true})));
  }
  const draw=Scenery.drawProp;
  Scenery.drawProp=function(c,p,hero){
    if(!on()||!looks)return draw.call(this,c,p,hero);
    if(p.reed){
      const s=toScreen(p.x,p.z),v=CAMERA.view();if(s.x<v.l-40||s.x>v.r+40||s.y<v.t-5||s.y>v.b+50)return;
      // o capim abre quando alguém passa e volta aos poucos
      const dx=p.x-hero.x,near=Math.hypot(dx,p.z-hero.z)<44&&hero.gait>14;p.bend=lerp(p.bend,near?(dx<0?-.5:.5):0,near?.22:.05);
      c.save();c.translate(s.x,s.y);c.transform(1,0,-(Math.sin(G.t*1.9+p.x*.012+p.ph*.25)*.1+Math.sin(G.t*3.7+p.ph)*.035+p.bend),1-Math.abs(p.bend)*.35,0,0);c.drawImage(p.img,-32,-41,64,44);c.restore();return;
    }
    const look=looks.get(p);if(!look)return draw.call(this,c,p,hero);
    draw.call(this,c,{...p,...look,crisp:false},hero);
  };
  const paintChunks=chunked;
  chunked=(w,h,size,list)=>on()?(items?paintChunks(w,h,size,items):[]):paintChunks(w,h,size,list);
  // --- céu, névoa e luz ---
  let skin=null;
  const wash=(stops,x=128,y=128,r0=0,r1=182)=>sprite(256,256,c=>{const f=c.createRadialGradient(x,y,r0,x,y,r1);stops.forEach(([k,col])=>f.addColorStop(k,col));c.fillStyle=f;c.fillRect(0,0,256,256);});
  const makeSkin=()=>({
    fog:sprite(256,128,c=>{c.scale(1,.5);const f=c.createRadialGradient(128,128,0,128,128,128);f.addColorStop(0,'rgba(206,236,226,.16)');f.addColorStop(1,'rgba(206,236,226,0)');c.fillStyle=f;c.fillRect(0,0,256,256);}),
    sun:sprite(256,256,c=>{const f=c.createRadialGradient(0,0,0,0,0,330);f.addColorStop(0,'rgba(255,244,190,.24)');f.addColorStop(.5,'rgba(255,244,190,.07)');f.addColorStop(1,'rgba(255,244,190,0)');c.fillStyle=f;c.fillRect(0,0,256,256);
      c.globalCompositeOperation='destination-out';c.rotate(.75);for(let i=-3;i<4;i++){c.fillStyle='rgba(0,0,0,.4)';c.fillRect(0,i*56,420,24);}}),
    shade:wash([[0,'rgba(16,24,60,0)'],[1,'rgba(16,24,60,.38)']],128,128,86)});
  const redShade=wash([[0,'rgba(150,40,90,0)'],[.55,'rgba(150,40,90,.13)'],[1,'rgba(70,10,60,.56)']],128,128,50);
  const sky=Scenery.sky;
  Scenery.sky=function(){
    const b=this.backdrop;if(!on())return sky.call(this);
    if(b&&b.lush&&b.vw===G.w&&b.vh===G.h)return b;
    const s=sprite(Math.max(1,G.w),Math.max(1,G.h),c=>{const f=c.createLinearGradient(0,0,0,G.h);f.addColorStop(0,'#6fa6b8');f.addColorStop(.5,'#4a6a94');f.addColorStop(1,'#2a2750');c.fillStyle=f;c.fillRect(0,0,G.w,G.h);});
    s.vw=G.w;s.vh=G.h;s.lush=true;return this.backdrop=s;
  };
  // ar da região: brasas a leste, pólen e borboletas no resto (calculado pelo tempo, sem alocar nada)
  const motes=Scenery.drawMotes;
  Scenery.drawMotes=function(c){
    motes.call(this,c);if(!on())return;
    const t=G.t,red=step01(EAST-260,EAST+120,G.cam.x),W=G.w+120,H=G.h+120,wrap=(v,m)=>((v%m)+m)%m;
    c.save();CAMERA.apply(c,1/CAMERA.zoom);
    if(red){c.globalAlpha=red;c.drawImage(redShade,-8,-8,G.w+16,G.h+16);}
    for(let i=0;i<46;i++){const sx=i*397%2000,sy=i*733%1300,depth=.7+(i%5)*.16;
      if(red>0&&i<34){const x=wrap(sx-G.cam.x*depth+Math.sin(t*.9+i)*22+t*(8+i%7*3),W)-60,y=wrap(sy-G.cam.z*.5*depth-t*(18+i%6*9),H)-60; // brasas subindo
        c.globalAlpha=red*(.45+.45*Math.sin(t*3+i*1.7));if(i%4===0)glow(c,x,y,13,'#ff5a5a',1);c.fillStyle=i%3?'#ff7a70':'#ffc08a';c.fillRect(x-1,y-1.5,i%5?2:3,i%5?3:4);}
      else if(red<1&&i>=34){const x=wrap(sx-G.cam.x*depth+Math.sin(t*.6+i)*40,W)-60,y=wrap(sy-G.cam.z*.5*depth+Math.sin(t*.9+i*2)*24,H)-60,flap=Math.abs(Math.sin(t*9+i*2));
        c.globalAlpha=(1-red)*.9;c.fillStyle=['#fff2b0','#ffd0e8','#c9ecff'][i%3];for(const s of [-1,1]){c.beginPath();c.ellipse(x+s*2.4*flap,y,2.6*flap+.3,3.3,s*.5,0,7);c.fill();}}}
    c.restore();
  };
  // água: brilhos que correm devagar sobre o turquesa
  const water=MAP.draw;
  MAP.draw=function(c){
    water.call(this,c);if(!on())return;
    const t=G.t,v=CAMERA.view();c.save();c.fillStyle='#e9fff6';
    for(const p of this.ripples){const s=toScreen(p.x+Math.sin(t*.35+p.ph)*12,p.z);if(s.x<v.l||s.x>v.r||s.y<v.t||s.y>v.b)continue;const k=Math.sin(t*p.v*1.6+p.ph*3);if(k<.2)continue;
      c.globalAlpha=(k-.2)*.7;c.beginPath();c.ellipse(s.x+8,s.y+5,p.w*.3*k,1.1,0,0,7);c.fill();}
    c.restore();
  };
  function apply(){
    if(!Scenery.floor)return;
    G.solids=G.solids.filter(s=>!s.lush);
    if(own)Scenery.props=Scenery.props.filter(p=>!own.includes(p));
    if(on()){
      if(!items){prepare();items=build(Scenery.floor[0],Scenery.floor[1]);}
      if(!skin)skin=makeSkin();
      Object.assign(Scenery,skin);G.solids.push(...walls);Scenery.props.push(...own);
    }
    Scenery.backdrop=null;Scenery.rechunk();
  }
  const make=Scenery.build;
  Scenery.build=function(){items=looks=own=null;make.call(this);apply();};
  function toggle(){VISUAL.scene=VISUAL.scene==='lush'?'warm':'lush';try{localStorage.setItem('sceneLook',VISUAL.scene);}catch(e){}Warm.apply();apply();}
  return {get on(){return on();},apply,toggle};
})();
