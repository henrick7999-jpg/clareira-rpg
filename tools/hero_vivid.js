// Herói pintado do modo vivo. Uso: node tools/hero_vivid.js m|f combat|calm saida.png saida.json
// Folha de 16 quadros de 128x128 por linha; a corrida tem 32 quadros e ocupa duas linhas por direção.
// Depois de gerar as quatro: node tools/hero_vivid_instalar.js PASTA (copia os PNGs e refaz js/vivid-data.js)
const fs=require('fs'),zlib=require('zlib');
const [who,set,target,metaFile]=process.argv.slice(2),FEM=who==='f',CALM=set==='calm';
const K=2,F=128,W=16*F,H=(CALM?25:30)*F,sheet=Buffer.alloc(W*H*4);
const hex=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)),ramp=(...c)=>c.map(hex);
const mixc=(a,b,k)=>a.map((v,i)=>Math.round(v+(b[i]-v)*k));
// paletas sóbrias: pouca saturação, contraste vindo do volume
const C=Object.assign({
  coat:ramp('#1c2030','#3b455e','#67738f'),pants:ramp('#121116','#201f27','#35343f'),
  leather:ramp('#1c100d','#41281d','#6e4730'),boot:ramp('#110d0e','#271d1b','#44322a'),
  skin:ramp('#85524a','#c48a6c','#ebb995'),hair:ramp('#747c90','#aab0bf','#dcdee4'),
  red:ramp('#6e2c1d','#c2603f','#ee9a72'),metal:ramp('#4a3c2c','#8a7148','#bfa877'),
  plate:ramp('#2e2a30','#5c5862','#a29b9c'),steel:ramp('#66626e','#b9b6bd','#fffaf0'),
  trail:ramp('#b9785a','#efc9a0','#fff6e4')
},FEM?{coat:ramp('#14201c','#2b4a3c','#54795c'),hair:ramp('#32191c','#5e2d26','#96503a'),trail:ramp('#7a5c94','#c3acd8','#f8f0ff')}:{});
const HAIR=FEM?['#241116','#41201f','#63302a','#8b4634','#b86f4c'].map(hex):['#6e615d','#968981','#bcb0a4','#ddd3c4','#f7f0e3'].map(hex);
const SK=['#66414a','#96635e','#b98472','#d2a088','#e6bea4'].map(hex);
const OUT=hex('#0c0b10');
const norm=v=>{const l=Math.hypot(...v)||1;return v.map(x=>x/l);};
const add=(a,b,k=1)=>[a[0]+b[0]*k,a[1]+b[1]*k,a[2]+b[2]*k];
const lerpA=(a,b,k)=>Array.isArray(a)?a.map((v,i)=>lerpA(v,b[i],k)):a+(b-a)*k;

// proporções (unidades do modelo): cabeça menor, pernas mais longas
const B=FEM
 ?{hip:22.5,hipW:2.9,waist:25,chest:33,sh:35,shW:5.2,neck:39,head:42.6,R:4.8,thigh:2.6,calf:1.7,arm:1.45,waistR:3.1,chestR:4.3,L:21,blade:1.05}
 :{hip:22,hipW:3.1,waist:25,chest:33.5,sh:35.5,shW:6.6,neck:39.5,head:43.6,R:5.1,thigh:2.7,calf:1.9,arm:1.8,waistR:4.3,chestR:5.6,L:22,blade:1.45};

function frame(yaw,pose){
  const sin=Math.sin(yaw),cos=Math.cos(yaw);
  const {bob=0,lean=0,feet,hands,sword,trail=0,flow=0,twist=0,hipS=0,tip=0,shift=0,loose=0}=pose;
  const tc=Math.cos(tip),ts=Math.sin(tip),ta=Math.abs(ts);
  // queda: gira o corpo sobre os pés e o desloca para caber no quadro
  const world=([f,s,u])=>tip?[f*tc+u*ts+shift,s+u*ta*.42,Math.max(.6,u*tc-f*ts+ta*3.5)]:[f,s,u];
  const pr=(p,raw)=>{const [f,s,u]=raw?p:world(p),X=f*sin-s*cos,D=f*cos+s*sin;return {x:(32+X)*K,y:(58-u+D*.3)*K,d:D};};
  const parts=[];
  const part=(depth,draw)=>parts.push({depth,draw});
  const shade=(c,nx,ny)=>{const l=-nx*.6-ny*.8;return l>.62?c[2]:l>.28?mixc(c[1],c[2],.45):l<-.4?c[0]:l<-.1?mixc(c[0],c[1],.5):c[1];};
  const capsule=(a,b,ra,rb,col,bias=0,raw)=>{const A=pr(a,raw),Bq=pr(b,raw);part((A.d+Bq.d)/2+bias,put=>{
    const dx=Bq.x-A.x,dy=Bq.y-A.y,len=dx*dx+dy*dy||1,R=Math.max(ra,rb)*K+1;
    for(let y=Math.floor(Math.min(A.y,Bq.y)-R);y<=Math.max(A.y,Bq.y)+R;y++)for(let x=Math.floor(Math.min(A.x,Bq.x)-R);x<=Math.max(A.x,Bq.x)+R;x++){
      const px=x+.5,py=y+.5,t=Math.max(0,Math.min(1,((px-A.x)*dx+(py-A.y)*dy)/len)),r=(ra+(rb-ra)*t)*K,ex=px-A.x-dx*t,ey=py-A.y-dy*t;
      if(ex*ex+ey*ey<=r*r)put(x,y,shade(col,ex/r,ey/r));
    }});};
  const poly=(pts,col,bias=0)=>{const P=pts.map(p=>pr(p));part(P.reduce((s,p)=>s+p.d,0)/P.length+bias,put=>{
    const xs=P.map(p=>p.x),ys=P.map(p=>p.y),x0=Math.min(...xs),x1=Math.max(...xs),mid=(x0+x1)/2,half=(x1-x0)/2||1;
    for(let y=Math.floor(Math.min(...ys));y<=Math.max(...ys);y++)for(let x=Math.floor(x0);x<=x1;x++){
      const px=x+.5,py=y+.5;let inside=false;
      for(let i=0,j=P.length-1;i<P.length;j=i++){const a=P[i],b=P[j];if((a.y>py)!==(b.y>py)&&px<(b.x-a.x)*(py-a.y)/(b.y-a.y)+a.x)inside=!inside;}
      // dobras do tecido
      if(inside){const v=(px-mid)/half;put(x,y,shade(col,v*.75+Math.sin(v*7+y*.05)*.18,0));}
    }});};
  const line=(a,b,col,depth)=>{const A=pr(a),Bq=pr(b);part(depth??(A.d+Bq.d)/2+.2,put=>{
    const n=Math.ceil(Math.max(Math.abs(Bq.x-A.x),Math.abs(Bq.y-A.y)))||1;
    for(let i=0;i<=n;i++)put(Math.floor(A.x+(Bq.x-A.x)*i/n),Math.floor(A.y+(Bq.y-A.y)*i/n),col,true);});};

  const {pel=0,chest=0,spine=0}=pose,span=v=>Math.max(0,Math.min(1,v));
  const turn=u=>u>B.neck+1?chest*.25:pel+(chest-pel)*span((u-B.hip)/(B.sh-B.hip));
  const up=(f,s,u)=>{const a=turn(u),c=Math.cos(a),n=Math.sin(a),F2=f*c+s*n,S2=s*c-f*n;
    return [F2+lean*(u-20)/20+twist*s*.12+spine*Math.sin(Math.PI*span((u-B.hip)/(B.sh-B.hip))),S2+hipS*Math.max(0,1-Math.abs(u-B.hip)/16),u+bob];};
  // pernas: coxa, canela e bota alta
  for(const [i,side] of [[0,1],[1,-1]]){
    const raw0=feet[i],foot=[raw0[0],raw0[1],raw0[2]-(pose.deep||0)*cos*raw0[0]],hip=up(0,side*B.hipW,B.hip),drop=Math.max(0,-bob-2);
    let knee=[(hip[0]+foot[0])/2+1.5+foot[2]*.45+drop*.7,(hip[1]+foot[1])/2+side*.2,(hip[2]+foot[2])/2+.8];
    if(pose.ik){ // coxa e canela de comprimento fixo; o joelho sempre dobra para a frente
      const J=(B.hip-.6)/2+.35,dx=foot[0]-hip[0],dz=foot[2]-hip[2],l=Math.hypot(dx,dz)||1,d=Math.min(l,J*2-.05),h=Math.sqrt(J*J-d*d/4);
      foot[0]=hip[0]+dx/l*d;foot[2]=hip[2]+dz/l*d;knee=[(hip[0]+foot[0])/2-dz/l*h,(hip[1]+foot[1])/2+side*.3,(hip[2]+foot[2])/2+dx/l*h];}
    capsule(hip,knee,B.thigh,B.calf,C.pants,-1);capsule(knee,add(foot,[0,0,2.5]),B.calf,B.calf*.8,C.pants,-1);
    const shin=pose.ik?norm(add(knee,foot,-1)):[0,0,1],cuff=FEM?9:7.5;
    capsule(add(foot,shin,cuff),add(foot,shin,1.5),B.calf*.98,B.calf*.9,C.boot,-.8);
    const roll=(pose.pitch||[0,0])[i];capsule(add(foot,[0,0,1.4]),add(foot,[FEM?2.6:3,0,Math.max(pose.ik?.4-foot[2]:.4,1.2+roll)]),B.calf*.92,B.calf*.7,C.boot,-.8);
    const top=add(foot,shin,cuff);line(add(top,[B.calf*.7,0,0]),add(top,[B.calf*.2,side*B.calf*.8,0]),C.metal[0]);
  }
  // tronco
  capsule(up(0,0,B.waist-1),up(0,0,B.chest),B.waistR,B.chestR,C.coat);
  capsule(up(0,-B.shW+1.6,B.sh-.4),up(0,B.shW-1.6,B.sh-.4),2.9,2.9,C.coat,.1);
  if(FEM){capsule(up(0,-2.2,B.hip+.6),up(0,2.2,B.hip+.6),3.2,3.2,C.pants,-.2);
    // couraça de couro fechada até a gola
    capsule(up(.9,0,B.waist+.5),up(.9,0,B.chest-.5),B.waistR-.2,B.chestR-.7,C.leather,.3);
    for(const s of [-1.7,1.7])line(up(3.6,s*.5,B.waist),up(4.6,s,B.chest),C.metal[0]);
  }else{ // peitoral de couro e correia diagonal
    capsule(up(1.2,0,B.waist+2),up(1.2,0,B.chest-.5),B.waistR-1,B.chestR-1.6,C.leather,.3);
    line(up(4.6,-3.8,B.chest+2),up(4.4,3.2,B.waist+.5),C.metal[0],pr(up(5,0,30)).d+.6);
  }
  capsule(up(0,0,B.sh),up(.4,0,B.neck),FEM?1.5:1.9,FEM?1.4:1.7,C.skin,.15);
  capsule(up(.2,0,B.sh+.6),up(.2,0,B.sh+2.4),FEM?2.1:2.7,FEM?1.8:2.3,C.coat,.25); // gola alta
  // abas longas do casaco, abertas na frente; na queda elas assentam
  const hem=FEM?10:13,sway=-flow*.9-trail*.55;
  const baseSway=sway;
  for(const side of [1,-1]){
    const thigh=pose.ik?feet[side>0?0:1][0]:0,sway=baseSway+Math.max(0,thigh)*.42+Math.min(0,thigh)*.18;
    const w=B.waistR+(FEM?.5:.6);
    poly([up(2,side*.7,B.waist-1),up(.5,side*w,B.waist-1),[up(0,0,hem)[0]+sway-1,side*(w+2.2)+flow*.4,hem+bob],[up(3,0,hem)[0]+sway,side*2.2,hem-1+bob]],C.coat,.3);
    poly([up(-1,side*w,B.waist-1),up(-3.6,side*.3,B.waist-1),[up(-4,0,hem)[0]+sway*1.3,side*.4+flow*.6,hem-1.5+bob],[up(-1,0,hem)[0]+sway-1,side*(w+2),hem+bob]],C.coat,.1);
    line([up(0,0,hem)[0]+sway-1,side*(w+2),hem+bob],[up(3,0,hem)[0]+sway,side*2.4,hem-.8+bob],C.metal[0]);
  }
  // faixa vermelha e fivela
  const belt=[];for(let i=0;i<14;i++){const a=i/14*6.283;belt.push([Math.cos(a)*(B.waistR+.1),Math.sin(a)*(B.waistR+.3)]);}
  for(let i=0;i<14;i++){const [f0,s0]=belt[i],[f1,s1]=belt[(i+1)%14];
    if(pr([f0+f1,s0+s1,0],true).d>-2)capsule(up(f0,s0,B.waist-.6),up(f1,s1,B.waist-.6),1.15,1.15,C.red,1.5);}
  capsule(up(B.waistR+.8,0,B.waist-.4),up(B.waistR+.8,0,B.waist-1),1.1,1.1,C.metal,pr(up(5,0,B.waist)).d>1?1.9:-9);
  for(const [s,len] of []){
    const a=up(-B.waistR,s,B.waist-1),b=[a[0]-1.6-trail*.7,s*1.4+flow*.4,a[2]-len*.6+trail*.4],c=[b[0]-.8-trail*.6,s*1.7+flow,b[2]-len*.45+trail*.3];
    capsule(a,b,1.05,.9,C.red,.2);capsule(b,c,.9,.55,C.red,.2);
  }
  // braços, ombreiras, braçadeiras e mãos
  const handW=hands.map(h=>up(...h));
  for(const [i,side] of [[0,1],[1,-1]]){
    const sh=up(0,side*B.shW,B.sh-.4),hand=handW[i];
    const elbow=[(sh[0]+hand[0])/2-(pose.fold?pose.fold[i]:1.6),(sh[1]+hand[1])/2+side*(pose.elbow||1.5),(sh[2]+hand[2])/2-(pose.fold?pose.fold[i]*.55:.8)],fore=norm(add(elbow,hand,-1));
    capsule(sh,elbow,B.arm*1.2,B.arm,C.coat,.4);capsule(elbow,hand,B.arm,B.arm*.8,C.coat,.5);
    capsule(add(hand,fore,3.6),add(hand,fore,1.2),B.arm*1.08,B.arm*.95,C.leather,.65);
    capsule(hand,hand,B.arm*.85,B.arm*.85,i?C.leather:C.skin,.8);
    if(!FEM||side<0){const r=FEM?2.1:2.8;
      capsule(up(-.3,side*(B.shW-.3),B.sh+.7),up(-.3,side*(B.shW+1.7),B.sh-.6),r,r*.8,C.plate,1);
      line(up(1.6,side*(B.shW-1),B.sh-.2),up(.6,side*(B.shW+2.6),B.sh-1.4),C.metal[1],pr(up(0,side*(B.shW+2),B.sh)).d+1.2);}
  }
  // espada: na mão; ao morrer escorrega e fica deitada no chão
  const stow=pose.stow||0,backAt=up(-6.4,4.4,B.sh+2.2),backDir=norm([-.04-.62*Math.sin(chest),-.62*Math.cos(chest),-.78]);
  const held=stow?lerpA(handW[0],backAt,stow):handW[0],flat=[tip>0?-6:9,9.5,1],hand=loose?lerpA(world(held),flat,loose):held;
  const dir=norm(loose?lerpA(norm(sword),[tip>0?-.5:.6,.8,0],loose):stow?lerpA(norm(sword),backDir,stow):sword),L=B.L,raw=loose>0;
  if(stow>=1){line(up(3.9,4.6,B.sh+.5),up(4.6,-3,B.waist+.5),C.leather[2]);line(up(-4.2,4.6,B.sh+.5),up(-4.6,-3,B.waist+.5),C.leather[2]);}
  const bend=norm([-dir[2],0,dir[0]+.001]),at=k=>{const p=add(add(hand,dir,k),bend,k>3&&!FEM?1.6*((k-3)/(L-3))**2:0);if(raw)p[2]=Math.max(1,p[2]);return p;};
  const sd=pr(at(10),raw).d,hd=pr(hand,raw).d,depth=stow>.6?((sd+hd)/2>1?2.15:-2.6):Math.max(sd,hd)>0?Math.max(sd,hd)+1.4:(sd+hd)/2-.5;
  const fix=(a,b,ra,rb,col,dz=0)=>capsule(a,b,ra,rb,col,depth+dz-(pr(a,raw).d+pr(b,raw).d)/2,raw);
  // rastro do golpe
  if(pose.from){
    const a=pr(add(up(...pose.from.hands[0]),norm(pose.from.sword),L)),b=pr(at(L)),h=pr(hand);
    if(pose.streak){ // estocada: risco reto e fino
      const t=pr(at(-2));
      part(cos<-.3?-99:50,put=>{
        const dx=b.x-t.x,dy=b.y-t.y,n=Math.hypot(dx,dy)||1,nx=-dy/n,ny=dx/n;
        for(const [off,len,c] of [[0,1.45,2],[4,1.05,1],[-4,.9,0]])for(let i=0;i<=60;i++){const k=i/60,q=1.12-len*(1-k),w=k*1.6;
          for(let j=-w;j<=w;j++){const x=Math.floor(t.x+dx*q+nx*(off+j)),y=Math.floor(t.y+dy*q+ny*(off+j));
            if(x>1&&y>1&&x<F-2&&y<F-2&&(k>.3||(x+y)%2))put(x,y,C.trail[c],true,true);}}
      });
    }else{ // corte: crescente da ponta anterior à atual
      const mx=(a.x+b.x)/2,my=(a.y+b.y)/2;let ox=mx-32*K,oy=my-34*K;
      if(Math.hypot(ox,oy)<6){ox=sin||.6;oy=-.4;}const n=Math.hypot(ox,oy);ox/=n;oy/=n;
      const bulge=Math.max(22,Math.hypot(a.x-b.x,a.y-b.y)*.55),fit=v=>Math.max(4,Math.min(F-4,v));
      const outer={x:fit(mx+ox*bulge*1.5),y:fit(my+oy*bulge*1.5)};
      const q=(c,t)=>({x:fit((1-t)*(1-t)*a.x+2*(1-t)*t*c.x+t*t*b.x),y:fit((1-t)*(1-t)*a.y+2*(1-t)*t*c.y+t*t*b.y)});
      part(cos<-.3?-99:50,put=>{
        const steps=16;
        for(let s=Math.round(steps*pose.trailFrom);s<steps;s++){
          const t0=s/steps,t1=(s+1)/steps,band=t=>{const o=q(outer,t),k=pose.trailWidth*(.2+.8*t);return {x:o.x+(h.x-o.x)*k,y:o.y+(h.y-o.y)*k};},quad=[q(outer,t0),q(outer,t1),band(t1),band(t0)],xs=quad.map(p=>p.x),ys=quad.map(p=>p.y);
          for(let y=Math.floor(Math.min(...ys));y<=Math.max(...ys);y++)for(let x=Math.floor(Math.min(...xs));x<=Math.max(...xs);x++){
            const px=x+.5,py=y+.5;let inside=false;
            for(let k=0,m=3;k<4;m=k++){const A=quad[k],Q=quad[m];if((A.y>py)!==(Q.y>py)&&px<(Q.x-A.x)*(py-A.y)/(Q.y-A.y)+A.x)inside=!inside;}
            if(!inside||(t1<.45&&(x+y)%2))continue;
            const near=Math.hypot(px-q(outer,(t0+t1)/2).x,py-q(outer,(t0+t1)/2).y);
            put(x,y,C.trail[near<3.6&&t1>.35?2:t1>.6?1:0],true,true);
          }
        }
      });
    }
  }
  fix(at(-6),at(1.5),.95,.95,C.boot);
  for(const k of [-4.4,-2.2,0])fix(at(k),at(k),.6,.6,C.metal,.05);
  fix(at(-6.4),at(-6.4),1.15,1.15,C.metal,.1);
  const across=norm([dir[2],.55,-dir[0]]),guard=FEM?2.6:3.2;
  fix(add(at(2.4),across,guard),add(at(2.4),across,-guard),.85,.85,C.metal,.2);
  fix(at(2.4),at(2.4),1.4,1.4,C.metal,.25);
  for(let k=3.4;k<L;k+=3)fix(at(k),at(Math.min(L,k+3)),k>L-4?B.blade*.75:B.blade,k+3>=L?.3:B.blade*.96,C.steel);
  for(let k=4;k<L-3;k+=3){const a=pr(at(k),raw),b=pr(at(k+3),raw);part(depth+.3,put=>{
    for(let i=0;i<=8;i++)put(Math.floor(a.x+(b.x-a.x)*i/8),Math.floor(a.y+(b.y-a.y)*i/8),C.steel[2],true);});}

  // cabeça
  const head=up(.8,0,B.head),H0=pr(head),R=B.R*K;
  let roll=0;if(tip){const n=pr(up(.4,0,B.sh));roll=Math.atan2(H0.x-n.x,n.y-H0.y);}
  const rc=Math.cos(roll),rs=Math.sin(roll);
  const tri=v=>Math.abs((v-Math.floor(v))*2-1);
  const strand=(phase,light)=>{const a=Math.sin(phase)+.55*Math.sin(phase*2.3+1.7);let i=light>.45?3:light>0?2:light>-.45?1:0;
    if(a>.95)i++;else if(a<-.75)i--;return HAIR[Math.max(0,Math.min(4,i))];};
  part(H0.d+2,put=>{
    for(let y=Math.floor(H0.y-R-3);y<=H0.y+R+3;y++)for(let x=Math.floor(H0.x-R-3);x<=H0.x+R+3;x++){
      const sx=(x+.5-H0.x)/R,sy=(y+.5-H0.y)/(R*1.1),nx=sx*rc+sy*rs,ny=-sx*rs+sy*rc,q=nx*nx+ny*ny;if(q>1)continue;
      const nz=Math.sqrt(1-q),u=-ny,f=nx*sin+nz*cos,s=-nx*cos+nz*sin,light=-sx*.6-sy*.8;
      const fringe=FEM?.5-.38*Math.max(0,s+.15):.34+.22*tri(s*2.4+.15)-(Math.abs(s)>.6?.25:0);
      const jaw=.84-Math.max(0,-u-.25)*(FEM?.8:.55);
      if(f>.22&&u<fringe&&u>-.98&&Math.abs(s)<jaw){
        let i=light>.55?4:light>.15?3:light>-.3?2:1;
        if(u>fringe-.16)i=Math.max(0,i-2);else if(Math.abs(s)>jaw-.13||u<-.8)i=Math.max(0,i-1);
        put(x,y,SK[i],true);
      }else{
        if(u<-.72&&f>.3)continue; // queixo livre
        const ang=Math.atan2(s,f);
        let c=strand(ang*11+u*3+Math.sin(u*4+ang*2)*1.5,light);
        if(Math.abs(u-.6-.06*Math.sin(ang*7))<.06&&light>-.1)c=HAIR[4];
        put(x,y,c,true);
      }
    }
    // rosto discreto: traços pequenos, sem branco estourado nos olhos
    const at=(f,s,u)=>{const ox=(f*sin-s*cos)*R,oy=-u*R*1.1;return {x:H0.x+ox*rc-oy*rs,y:H0.y+ox*rs+oy*rc,d:f*cos+s*sin};};
    const dot=(x,y,c)=>put(Math.floor(x),Math.floor(y),c,true);
    for(const side of [-1,1]){
      const e=at(.9,side*.4,-.08);if(e.d<.34)continue;
      const w=e.d>.75?3:2,x0=Math.round(e.x-w/2),y=Math.round(e.y);
      for(let k=0;k<w;k++){dot(x0+k,y-2,HAIR[FEM?0:1]);dot(x0+k,y,pose.blink?hex('#3a2630'):hex('#2c1d26'));}
      if(!pose.blink){dot(x0,y+1,hex('#c4b8b4'));dot(x0+1,y+1,hex(FEM?'#3d5a44':'#34496a'));if(w>2)dot(x0+2,y+1,hex('#c4b8b4'));}
      if(FEM)dot(side*-cos>0?x0+w:x0-1,y-1,hex('#2c1d26'));
    }
    const n=at(1,0,-.34);
    if(n.d>-.15){const nx=Math.round(n.x),ny=Math.round(n.y);
      if(Math.abs(sin)>.85){const d=sin>0?1:-1;for(const [dx,dy,i] of [[0,-2,3],[0,-1,3],[1,0,3],[0,0,2],[0,1,1]])dot(nx+dx*d,ny+dy,SK[i]);}
      else{const d=sin<-.2?-1:1;for(let j=-2;j<=0;j++)dot(nx+(d>0?0:-1),ny+j,SK[1]);dot(nx-d,ny,SK[4]);dot(nx,ny+1,SK[0]);dot(nx-d,ny+1,SK[1]);}
    }
    const m=at(.93,0,-.64);
    if(m.d>.3){const mx=Math.round(m.x),my=Math.round(m.y),w=m.d>.75?2:1,lip=hex(FEM?'#8c3f48':'#83504e');
      for(let k=-w;k<w;k++)dot(mx+k,my,lip);if(FEM)for(let k=-1;k<1;k++)dot(mx+k,my+1,hex('#b26a68'));}
  });
  const lockOf=(a,b,c,r,d,tone)=>{let prev=a;
    for(let i=1;i<=6;i++){const t=i/6,p=[0,1,2].map(k=>(1-t)*(1-t)*a[k]+2*(1-t)*t*b[k]+t*t*c[k]);
      capsule(prev,p,r*(1-(i-1)/6*.78),r*(1-i/6*.78),[HAIR[Math.max(0,tone-1)],HAIR[tone],HAIR[Math.min(4,tone+1)]],d-(pr(prev).d+pr(p).d)/2);prev=p;}};
  const hy=B.head,hr=B.R/5;
  for(const side of [1,-1]){ // mechas ao lado do rosto
    const front=pr(up(2,side*4.5,hy-2)).d>0,d=front?H0.d+2.4:H0.d-1,sw=-flow*.3;
    lockOf(up(1.2,side*3.9*hr,hy+2),up(1.6,side*5.4*hr,hy-2),up(.6+sw,side*4.7*hr,hy-(FEM?9:6.5)),1,d,2);
    lockOf(up(-.2,side*4.2*hr,hy+1),up(-1,side*5.6*hr,hy-3),up(-1.8+sw,side*5.2*hr,hy-(FEM?8:5.5)),.85,d-.05,1);
  }
  const bow=(a,b,r,d)=>capsule(a,b,r,r*.7,C.red,d-(pr(a).d+pr(b).d)/2);
  if(FEM){ // trança longa com fita na ponta
    const root=up(-4,0,hy+1),d=pr(root).d>H0.d-1?H0.d+3:undefined;
    let prev=root;
    for(let i=1;i<=9;i++){const k=i/9,p=[root[0]-2.6*Math.sin(k*2.2)-trail*1.5*k*k,flow*2.2*k*k+twist*k*.8,root[2]-k*(21-trail*1.6)];
      const r=1.9-k*.9,z=d===undefined?(pr(p).d+pr(prev).d)/2:d+i*.02;
      capsule(prev,p,r,r*.92,[HAIR[i%2?0:1],HAIR[i%2?2:1],HAIR[i%2?3:2]],z-(pr(prev).d+pr(p).d)/2);prev=p;}
    const top=d===undefined?Math.min(H0.d-1.5,pose.ik?pr(prev).d-.5:99):d+.6;
    bow(prev,add(prev,[-.5,1.8,.8]),1,top);bow(prev,add(prev,[-.5,-1.8,.8]),1,top);
    bow(prev,add(prev,[-1.5-trail*.4,.8+flow,-4]),.8,top);bow(prev,add(prev,[-1-trail*.4,-1+flow,-3]),.7,top);
  }else{ // rabo de cavalo em fios e fita
    const knot=up(-3.6,0,hy+3.6),back=pr(knot).d>H0.d?H0.d+3:undefined;
    for(const [off,len,r,tone,ph] of [[0,1,1.9,3,0],[1.7,.92,1.2,2,.9],[-1.7,.95,1.2,1,1.9],[.8,1.14,.7,3,2.8]]){
      const wave=Math.sin(flow*1.8+ph)*1.4;
      const mid=[knot[0]-(4.4+trail*.8)*len,off*1.4+flow+wave*.5,knot[2]-(2.4-trail*.3)*len];
      const end=[knot[0]-(4.8+trail*1.4)*len,off*1.8+flow*2.2+wave,knot[2]-(15-trail*1.6)*len];
      lockOf(add(knot,[0,off*.4,0]),mid,end,r,back===undefined?(pr(mid).d+pr(end).d)/2:back+off*.02+len*.1,tone);
    }
    const top=pr(knot).d>H0.d-2?H0.d+3.8:H0.d+1;
    bow(add(knot,[0,0,.3]),add(knot,[-.4,2.2,1.3]),.9,top);bow(add(knot,[0,0,.3]),add(knot,[-.4,-2.2,1.3]),.9,top);
    for(const [sd,len,ph] of []){let prev=knot;
      for(let i=1;i<=7;i++){const k=i/7,wave=Math.sin(k*6+ph+flow*2.2)*1.5*k;
        const next=[knot[0]-1.6-k*(2.6+trail*1.1),sd*k*1.5+wave,knot[2]-k*(len-trail)+wave*.5];bow(prev,next,.85-k*.3,top);prev=next;}}
  }

  parts.sort((a,b)=>a.depth-b.depth);
  const px=Array(F*F).fill(null),id=new Int16Array(F*F).fill(-1),thin=new Uint8Array(F*F),fx=new Uint8Array(F*F);let spill=0;
  // corpo caído: recentraliza o quadro só o necessário para nada sair dele
  let ox=0,oy=0;
  if(tip){let x0=F,x1=0,y0=F,y1=0;parts.forEach(p=>p.draw((x,y)=>{x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}));
    ox=x0<2?2-x0:x1>F-3?F-3-x1:0;oy=y0<2?2-y0:y1>F-3?F-3-y1:0;}
  parts.forEach((p,n)=>p.draw((x,y,c,fine,glowing)=>{
    x+=ox;y+=oy;
    if(x<1||y<1||x>F-2||y>F-2){if(!glowing)spill++;return;}
    px[y*F+x]=c;id[y*F+x]=n;thin[y*F+x]=fine?1:0;fx[y*F+x]=glowing?1:0;}));
  for(let y=1;y<F-1;y++)for(let x=1;x<F-1;x++){const i=y*F+x;if(px[i]&&!fx[i]&&[i-1,i+1,i-F,i+F].filter(j=>px[j]).length<2)px[i]=null;}
  const out=px.slice(),alpha=px.map(c=>c?255:0);
  for(let y=1;y<F-1;y++)for(let x=1;x<F-1;x++){const i=y*F+x,near=[i-1,i+1,i-F,i+F];
    if(!px[i]){if(near.some(j=>px[j]&&!fx[j])){out[i]=OUT;alpha[i]=255;}}
    else if(!thin[i]&&near.some(j=>px[j]&&!thin[j]&&id[j]>id[i]&&parts[id[j]].depth-parts[id[i]].depth>1.6))out[i]=px[i].map(v=>Math.round(v*.62));}
  const solid=out.slice();
  for(let y=1;y<F-1;y++)for(let x=1;x<F-1;x++){const i=y*F+x;if(!solid[i]&&[i-1,i+1,i-F,i+F].some(j=>solid[j]===OUT&&!fx[j])){out[i]=OUT;alpha[i]=120;}}
  const anchor=[up(-3.6,0,B.head+3.6),up(-B.waistR,0,B.waist-1)].flatMap(p=>{const q=pr(p);return [Math.round(q.x),Math.round(q.y)];});
  // luz de recorte fria no alto/esquerda da silhueta
  const lit=out.slice();for(let y=2;y<F-2;y++)for(let x=2;x<F-2;x++){const i=y*F+x;if(!px[i]||fx[i])continue;if(out[i-1]===OUT||out[i-F]===OUT)lit[i]=mixc(out[i],[255,230,190],.42);}
  return {out,alpha,spill,anchor,blade:[at(11),at(L),hand].flatMap(p=>{const q=pr(p,raw);return [Math.round(q.x),Math.round(q.y)];})};
}

// ---------------- animações (pés e mãos: [direita, esquerda]) ----------------
const TAU=6.283185;
const idle=i=>{const t=i/16*TAU,br=Math.sin(t);
  return FEM
    // apoio numa perna, quadril solto, ponta da espada baixa
    ?{blink:i===11,bob:br*.4-.2,hipS:1.1+br*.15,flow:.4+Math.sin(t-1.2)*.5,feet:[[1.8,3.4,0],[-.6,-2.6,0]],
      hands:[[3.6,7.6,22.5+br*.5],[.6,-7,22+br*.5]],sword:[.8,.18,-.62+br*.02]}
    :{blink:i===12,bob:br*.45-.2,flow:.5+Math.sin(t-1.2)*.55,feet:[[0,4.4,0],[0,-4.4,0]],
      hands:[[3,9.6+br*.25,22+br*.55],[1,-9.6-br*.25,21.5+br*.55]],sword:[.72,.42,-.56+br*.025]};};
const blend=(a,b,k)=>Object.fromEntries(Object.keys(a).map(n=>[n,lerpA(a[n],b[n]??a[n],k)]));
const key=(lean,bob,trail,flow,hipS,hands,sword,feet)=>({lean,bob,trail,flow,hipS,hands,sword,feet});
let ATK;
if(FEM){ // guarda, recolhe junto ao quadril, estocada longa, corte ascendente fluido
  const G=key(0,0,0,0,1,[[3.6,7.6,23],[.6,-7,23]],[.85,.15,-.35],[[2,3.2,0],[-1,-3,0]]);
  const P=key(-2,-1,0,-1,1.4,[[-4,7,27],[6,-5,31]],[.98,.05,.1],[[-1,3.4,0],[-3,-3.4,0]]);
  const T=key(5,-3,3,2,-.6,[[8.5,3,31],[-6,-8,27]],[1,-.04,.02],[[9,2.6,0],[-7,-3,0]]);
  const R=key(3,-1,3,1.5,-1,[[7,1,37],[-3,-9,29]],[.45,-.4,.8],[[7,2.8,0],[-6,-3,0]]);
  const E=key(1,-.5,1,.6,.6,[[4,6,27],[0,-7.5,23]],[.8,.3,.3],[[3,3,0],[-2,-3,0]]);
  ATK=[G,blend(G,P,.65),P,blend(P,T,.6),T,blend(T,R,.55),R,blend(R,E,.55),E,blend(E,G,.6)];
  ATK[3]={...ATK[3],from:P,streak:true};ATK[4]={...ATK[4],from:P,streak:true};
  ATK[5]={...ATK[5],from:T,trailFrom:0,trailWidth:.3};ATK[6]={...ATK[6],from:T,trailFrom:.15,trailWidth:.26};
}else{ // golpe pesado e amplo: arma erguida e descida com o corpo todo
  const G=key(0,0,0,0,0,[[0,10,28],[5,-8,26]],[-.2,.55,.75],[[-2,5,0],[3,-5,0]]);
  const A=key(-2.2,-1,0,-1,0,[[-3,8,35],[6,-7,29]],[-.6,.4,.55],[[-4,5,0],[4,-5,0]]);
  const Bk=key(-3,-2,0,-1,0,[[-3,8,37],[4,-5,34]],[-.65,.5,.45],[[-5,5.5,0],[5,-5,0]]);
  const S=key(3.2,-2,4,2,0,[[6,5,31],[-5,-9,28]],[.85,.45,.08],[[-6,5,0],[8,-4.5,0]]);
  const I=key(5.4,-4,3,1.5,0,[[9,-1,18],[-6,-9,24]],[.6,-.6,-.48],[[-6,5,0],[8,-4.5,0]]);
  const E=key(1.5,-1,1,.6,0,[[5,8,21],[-1,-9,23]],[.7,.35,-.6],[[-3,4.5,0],[4,-4.5,0]]);
  ATK=[G,blend(G,A,.6),A,Bk,blend(Bk,S,.55),S,I,blend(I,E,.3),blend(I,E,.65),E];
  for(const [i,from,w] of [[4,0,.44],[5,.1,.5],[6,.3,.34]])ATK[i]={...ATK[i],from:Bk,trailFrom:from,trailWidth:w};
}
// morte: recua, perde a postura, a arma escapa, o corpo cai e assenta. dir -1 = de costas, +1 = de bruços
const death=(i,dir)=>{
  const tip=[0,0,.06,.24,.56,.98,1.4,1.5708,1.47,1.5708][i]*dir;
  const bob=[-.5,-2.2,-4.6,-5.6,-4.6,-2.6,-1,0,0,0][i],loose=[0,0,.12,.38,.66,.9,1,1,1,1][i];
  const k=Math.min(1,i/8),a=Math.abs(Math.sin(tip));
  const feet=[[dir>0?-2:2,3.6,0],[dir>0?1:-1,-3.6,0]];
  return {tip,shift:-dir*19*a,bob:bob*(1-a*.7),lean:dir*[-2.5,-1,.5,2,2,1,0,0,0,0][i],loose,blink:i>0,flow:dir*-1.5*(1-k),trail:[0,0,0,1,2,2.5,1.5,.5,0,0][i],hipS:[0,.6,1,1,.6,0,0,0,0,0][i],
    feet,hands:[lerpA([3,10,26],[dir>0?9:-2,11,dir>0?35:29],k),lerpA([1,-10,26],[dir>0?8:-3,-11,dir>0?32:27],k)],sword:[.6,.4,-.7]};};
const grip=p=>{const d=norm(p.sword),h=p.hands[0];return {...p,hands:[h,[h[0]-d[0]*4.6,h[1]-d[1]*4.6,h[2]-d[2]*4.6]],elbow:2.7};};
// combate: duas mãos. Ele segura à frente (guarda média); ela junto ao ombro (guarda alta)
const guard=i=>{const p=idle(i),br=Math.sin(i/16*TAU);
  return grip(FEM?{...p,feet:[[2.6,3,0],[-2.6,-3,0]],hands:[[3.6,4.2,29.5+br*.4],null],sword:[-.12,.34,.93+br*.01],bob:p.bob-.6}
    :{...p,feet:[[3.4,4.6,0],[-3.4,-4.6,0]],hands:[[8,2.4,24.5+br*.45],null],sword:[.66,.16,.73+br*.015],bob:p.bob-1,lean:1.2});};
const deep=.17;
const smooth=k=>k*k*(3-2*k);
// Corrida solta: um ciclo cobre 121,6 px do mundo (PHYS.stride 64 x 1,9). APOIO é a parte do ciclo com o pé no chão e
// ABRE a abertura que faz o pé apoiado recuar exatamente na velocidade do chão (2 px por unidade x escala 1,125 do jogo)
const RUN=32,APOIO=.36,ABRE=64*1.9*APOIO/(2*2*1.125);
const wrap=p=>((p%1)+1)%1;
const TRILHA=[[0,.84,0,1.7],[.16,-.05,0,0],[.28,-.72,.9,-.6],[.36,-1.16,3,-2.2],[.48,-1.22,7.4,-2.6],[.60,-.62,9.2,-1.8],[.72,.18,7.6,-.4],[.84,.86,4.4,1],[.93,1.02,1.7,1.9]];
const foot=p=>{p=wrap(p);const n=TRILHA.length,g=k=>{const q=TRILHA[((k%n)+n)%n];return [q[0]+Math.floor(k/n),...q.slice(1)];};
  let k=0;while(k<n-1&&p>=TRILHA[k+1][0])k++;const a=g(k-1),b=g(k),c=g(k+1),d=g(k+2),h=c[0]-b[0],x=(p-b[0])/h;
  const v=[1,2,3].map(m=>{const t0=(c[m]-a[m])/(c[0]-a[0])*h,t1=(d[m]-b[m])/(d[0]-b[0])*h;
    return (2*x**3-3*x*x+1)*b[m]+(x**3-2*x*x+x)*t0+(3*x*x-2*x**3)*c[m]+(x**3-x*x)*t1;});
  const f=p<APOIO?.84-2*p/APOIO:v[0]; // apoiado: recuo linear, sem patinar
  return {f:f*ABRE,u:Math.max(0,v[1]),pitch:v[2]};};
const stride=(i,armed)=>{const ph=i/RUN,w=ph*TAU,a=FEM?.85:1,right=foot(ph),left=foot(ph+.5),swing=Math.cos(w-.25),late=Math.cos(w-.75);
  const rise=-Math.cos(w*2-APOIO*TAU),hair=Math.sin(w*2-1.9); // mais baixo no meio do apoio, mais alto no voo
  return {ik:true,deep,bob:rise*(FEM?1.1:1.35)-1.5,lean:(armed?4.6:4)*a+Math.sin(w*2-.6)*.5,spine:-.8*a-Math.sin(w*2)*.3,
    pel:swing*.2*a,chest:-late*.34*a,hipS:Math.sin(w-.3)*(FEM?1.3:.5),twist:-late*.5,
    trail:(FEM?3.4:3.9)+hair*.9,flow:Math.sin(w-1.3)*1.3,
    pitch:[right.pitch,left.pitch],feet:[[right.f,FEM?1.7:2.6,right.u],[left.f,FEM?-1.7:-2.6,left.u]]};};
// combate: espada nas duas mãos, balançando com o passo e atrasada em relação aos ombros
const charge=i=>{const w=i/RUN*TAU,sw=Math.cos(w-1),b=Math.sin(w*2-1.1);
  return grip({...stride(i,true),hands:[FEM?[3.4,5.2-sw*.7,27+b*.9]:[4.4,5-sw*.9,23.6+b*1],null],sword:FEM?[-.55,.42-sw*.06,.72+b*.04]:[-.72,.5-sw*.08,-.3+b*.07]});};
// golpe: [quadro, pose]; a cintura vai na frente, os ombros depois, a espada por último
const KF=(t,pel,chest,spine,lean,bob,hand,sword,feet,pitch=[0,0])=>({t,pel,chest,spine,lean,bob,hand,sword,feet,pitch,flow:-chest,trail:Math.abs(chest)*2.4,hipS:0});
const SEQ=FEM?[
  KF(0,0,0,0,.2,0,[3.6,4.2,29.5],[-.12,.34,.93],[[2.6,3,0],[-2.6,-3,0]]),
  KF(2.5,-.2,-.4,.5,-1,-.8,[0,6,29],[.5,.2,.55],[[1,3.4,0],[-3,-3.4,0]]),
  KF(5.5,-.34,-.62,1,-2.4,-1.4,[-3.5,6.2,28],[.98,.05,.12],[[-1,3.4,0],[-4,-3.4,0]]),
  KF(7.5,.34,.5,-1.4,5.4,-3.2,[9,2.2,31],[1,-.04,.02],[[10,2.6,0],[-7,-3,0]],[1.4,-.8]),
  KF(9.5,.2,.62,-.8,3.2,-1.2,[7,1,37],[.45,-.4,.8],[[8,2.8,0],[-6,-3,0]]),
  KF(12.5,.06,.18,-.2,1.1,-.6,[4.4,4,29],[.55,.3,.6],[[4,3,0],[-3,-3,0]]),
  KF(15,0,0,0,.2,0,[3.6,4.2,29.5],[-.12,.34,.93],[[2.6,3,0],[-2.6,-3,0]])
]:[
  KF(0,0,0,0,1.2,-1,[8,2.4,24.5],[.66,.16,.73],[[3.4,4.6,0],[-3.4,-4.6,0]]),
  KF(3,-.22,-.45,.6,-1.6,-.6,[0,6,34],[-.35,.45,.82],[[0,5,0],[2,-5,0]]),
  KF(5.5,-.38,-.7,1.1,-3.2,-1.4,[-3.4,7,38],[-.72,.48,.42],[[-5,5.4,0],[4,-5,0]]),
  KF(7.5,.32,.12,-.8,3,-2.2,[6.4,4,33],[.8,.45,.34],[[-6,5,0],[8,-4.5,0]],[-.8,1.5]),
  KF(9,.4,.66,-1.6,6,-4.4,[9.4,-1,18.5],[.6,-.6,-.48],[[-6.4,5,0],[9.4,-4.5,0]],[-.9,0]),
  KF(10.5,.36,.7,-1.4,5.6,-3.8,[7,-4,17],[.2,-.75,-.6],[[-6.4,5,0],[9.4,-4.5,0]]),
  KF(12.8,.1,.22,-.4,2.4,-1.8,[7.4,3,21],[.7,.1,-.1],[[-3,4.6,0],[5,-4.6,0]]),
  KF(15,0,0,0,1.2,-1,[8,2.4,24.5],[.66,.16,.73],[[3.4,4.6,0],[-3.4,-4.6,0]])
];
const at=t=>{t=Math.max(0,Math.min(15,t));let j=0;while(j<SEQ.length-2&&t>SEQ[j+1].t)j++;const x=SEQ[j],y=SEQ[j+1];
  let k=Math.max(0,Math.min(1,(t-x.t)/(y.t-x.t)));k=y.t>5.5&&y.t<=7.5?k*k:smooth(k);return blend(x,y,k);};
const posed=i=>{const lead=at(i+.45),mid=at(i),late=at(i-.3);
  return grip({pel:lead.pel,lean:mid.lean,feet:lead.feet,pitch:lead.pitch,bob:lead.bob,chest:mid.chest,spine:mid.spine,flow:mid.flow,trail:mid.trail,hipS:0,hands:[late.hand,null],sword:late.sword});};
const strike=i=>{const p=posed(i);
  if(i>=6&&i<=10){const from=posed(FEM&&i<=8?5:Math.max(5,i-2));p.from=from;
    if(FEM&&i<=8)p.streak=true;else{p.trailFrom=[0,0,0,0,0,0,0,.02,.06,.2,.42][i];p.trailWidth=[0,0,0,0,0,0,.4,.5,.52,.44,.3][i];}
    if(p.trailFrom===undefined)p.trailFrom=0;}
  return p;};
// guarda: a cintura respira e os ombros acompanham
// fora de combate: braços soltos, espada nas costas
const rest=i=>{const p=idle(i),br=Math.sin(i/16*TAU);
  return {...p,stow:1,hands:FEM?[[.8,6.8,22+br*.3],[.6,-6.6,22+br*.3]]:[[1,9.4,21.6+br*.4],[1,-9.4,21.6+br*.4]]};};
// fora de combate: braços dobrados em oposição às pernas; a mão sobe ao ir para a frente e cruza de leve o corpo
const stroll=i=>{const w=i/RUN*TAU,reach=FEM?5.2:6.2,arm=(side,k)=>{const f=Math.max(0,k),t=Math.max(0,-k);
    return [1.6+k*reach,side*((FEM?6.8:8.9)-f*2.4+t*.3),25+f*4.2-t*.6];},k=Math.cos(w-.45);
  return {...stride(i,false),stow:1,hands:[arm(1,-k),arm(-1,k)],fold:[3-k*.7,3+k*.7],sword:[-.9,.22,-.28]};};
// guardar: a mão leva a espada por cima do ombro e o braço desce (quadros ao contrário = sacar)
const sheathe=i=>{const k=i/7,e=k*k*(3-2*k),g=guard(0),r=rest(0),up=[-2.5,6,38];
  const main=k<.55?lerpA(g.hands[0],up,k/.55):lerpA(up,r.hands[0],(k-.55)/.45);
  return {...lerpA2(g,r,e),hands:[main,lerpA(g.hands[1],r.hands[1],Math.min(1,k*1.8))],sword:g.sword,stow:Math.min(1,k/.6),blink:false};};
const lerpA2=(x,y,k)=>({bob:x.bob+(y.bob-x.bob)*k,lean:(x.lean||0)*(1-k),flow:x.flow+(y.flow-x.flow)*k,hipS:(x.hipS||0)+((y.hipS||0)-(x.hipS||0))*k,feet:lerpA(x.feet,y.feet,k)});
// gesto: ele leva o punho ao peito e inclina a cabeça; ela acena
const emote=i=>{const p=rest(i),k=Math.min(1,i/4,(15-i)/4),e=k*k*(3-2*k);
  if(FEM)return {...p,hands:[lerpA(p.hands[0],[2.4,9.5+Math.sin(i*1.7)*2.4,44],e),p.hands[1]],hipS:(p.hipS||0)+e*.6,blink:i===7};
  return {...p,hands:[lerpA(p.hands[0],[6.2,1.2,32],e),p.hands[1]],lean:e*3.2,bob:p.bob-e*1.2,blink:i>=5&&i<=10};};
const ANIMS=CALM?[['parado',16,rest],['andando',RUN,stroll],['guardando',8,sheathe],['gesto',16,emote]]
  :[['parado',16,guard],['correndo',RUN,charge],['atacando',16,strike],['caindo de costas',10,i=>death(i,-1)],['caindo de bruços',10,i=>death(i,1)]];
const DIRS=[0,45,90,135,180];
let row=0;const report=[],glow=[],anchors=[];
let base=0;
for(const [name,n,pose] of ANIMS){base=row;for(const deg of DIRS){
  const lit=!CALM&&!name.startsWith('caindo'),id=base+DIRS.indexOf(deg);anchors[id]=[];if(lit)glow[id]=[];
  for(let col=0;col<n;col++){
    const {out,alpha,spill,blade,anchor}=frame(deg*Math.PI/180,pose(col));
    if(lit)glow[id][col]=blade;
    anchors[id][col]=anchor;
    if(spill)report.push(name+'/'+deg+'/'+col+': '+spill+'px fora');
    out.forEach((c,i)=>{if(!c)return;const x=col%16*F+i%F,y=(row+(col>>4))*F+(i/F|0),o=(y*W+x)*4;sheet[o]=c[0];sheet[o+1]=c[1];sheet[o+2]=c[2];sheet[o+3]=alpha[i];});
  }
  row+=Math.ceil(n/16);
}}
const table=Array.from({length:256},(_,n)=>{for(let k=0;k<8;k++)n=n&1?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
const crc=b=>{let c=0xffffffff;for(const v of b)c=table[(c^v)&255]^(c>>>8);return (c^0xffffffff)>>>0;};
const chunk=(type,data)=>{const body=Buffer.concat([Buffer.from(type),data]),o=Buffer.alloc(body.length+8);o.writeUInt32BE(data.length,0);body.copy(o,4);o.writeUInt32BE(crc(body),o.length-4);return o;};
const head=Buffer.alloc(13);head.writeUInt32BE(W,0);head.writeUInt32BE(H,4);head[8]=8;head[9]=6;
const raw=Buffer.alloc((W*4+1)*H);for(let y=0;y<H;y++)sheet.copy(raw,y*(W*4+1)+1,y*W*4,(y+1)*W*4);
fs.writeFileSync(target,Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',head),chunk('IDAT',zlib.deflateSync(raw,{level:9})),chunk('IEND',Buffer.alloc(0))]));
fs.writeFileSync(metaFile,JSON.stringify({glow,anchors}));
console.log(report.length?report.length+' quadros com corte:\n'+report.slice(0,30).join('\n'):'nenhum quadro cortado');
