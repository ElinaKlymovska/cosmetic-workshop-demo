/* Мальована лавка з рогатками (14.12.2026): мінімалістичні машини, кільце лише для готових продуктів,
   промах повертається кільцем і жолобом у кінець своєї черги.
   Правила, рецепти й рівні — engine.js, slingshot.js і levels.json із shop-bench-v1; тут лише відображення.
   Спрайти сировини, продуктів, лійки, баночки, каретки й HUD згенеровані OpenAI Images API (generate-assets.py);
   кімнати, машини, кільце, жолоб, лавку й рогатки малює код. */
const ShopScene = (() => {
  // Версія сторінки (?v=… з адреси цього скрипта, див. stamp-version.cjs) — і для спрайтів, щоб після оновлення не брати старі з кешу.
  const VERSION = (document.currentScript && new URL(document.currentScript.src, location.href).search) || "";
  const asset = name => `assets/${name}.png${VERSION}`;
  const width = 900, height = 1680;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const sprites = {}, rooms = ["UL", "UR", "LL", "LR"];
  const materials = { Chamomile:"chamomile", Water:"water", Oil:"oil", Wax:"wax", Lavender:"lavender", Aloe:"aloe", Honey:"honey", Salt:"salt", Infusion:"infusion", Cream:"cream", Powder:"powder", Gel:"gel", Lotion:"lotion", Scrub:"scrub" };
  const NAVY="#1d2838", RED="#e9603f", CREAM="#fff7e0";
  const EMPTY_SLOT="saturate(.8) brightness(.45)", MISS_FLASH=.6;
  // Кімната — плоска картка кольору машини; deep — постамент і плашка значка.
  const MACHINE = {
    Cooling:{color:"#7cc7ef",deep:"#3e8fc0"}, Heating:{color:"#f7b04a",deep:"#d9781c"},
    Mill:{color:"#b48ae0",deep:"#7d4fb8"}, Mixer:{color:"#9bd66a",deep:"#5a9a2e"}, Emulsifier:{color:"#f490c8",deep:"#c4508f"}
  };
  const colors = { Infusion:"#f2c318", Cream:"#f4e6c6", Powder:"#a25bd8", Gel:"#7fd957", Lotion:"#f6d6e2", Scrub:"#c9a06f" };
  const box = (x,y,w,h) => ({x,y,w,h});
  const project = (x,y) => ({x,y,scale:1});
  const RW=330, RH=330;
  const room = id => { const i=rooms.indexOf(id); return box(110+i%2*350,260+Math.floor(i/2)*350,RW,RH); };
  const roomCentre = id => { const r=room(id); return {x:r.x+r.w/2,y:r.y+r.h/2}; };
  // Кільце: прямокутник із заокругленими кутами, рух за годинниковою стрілкою.
  const RING = {l:64,t:214,r:836,b:974,rad:64};
  // Жолоб повернення: від перемикача вниз уздовж лівого краю, потім під чергами праворуч до хвоста черги.
  const RET_Y = 1645, LANE_TOP = 1300, LANE_BOTTOM = 1612;
  const laneX = i => 204+i*164;
  const CRADLE = 1250, FORK_TOP = 1188, FORK_BASE = 1300;
  const queue = (i,d) => d===0 ? box(laneX(i)-40,CRADLE-58,80,84) : box(laneX(i)-42,1410+(d-1)*110-88,84,88);
  // Лавка: полиця з чотирма місцями; лійка й баночка праворуч; рейка каретки над нею.
  const SEATS=[166,310,454,598], FLOOR=1150, SEAT_W=88;
  const foot = i => ({x:SEATS[i],y:FLOOR});
  const FUNNEL=box(704,1040,104,100), JAR=box(722,1136,66,62), RAIL_Y=1028;
  const fit = (b,img,stand=false) => {
    const k=Math.min(b.w/img.width,b.h/img.height), w=img.width*k,h=img.height*k;
    return box(b.x+(b.w-w)/2,stand?b.y+b.h-h:b.y+(b.h-h)/2,w,h);
  };
  const uprightBox = (b,img) => fit(b,img,true);
  function ring(pos) {
    let d=wrap(pos)*LEN;
    const parts=[HOR,ARC,VER,ARC,HOR,ARC,VER,ARC];
    let seg=0;
    while(seg<7 && d>parts[seg]) d-=parts[seg++];
    const f=d/parts[seg], {l,t,r,b,rad}=RING;
    const arc=(x,y,a)=>({x:x+rad*Math.cos(a),y:y+rad*Math.sin(a)});
    switch(seg){
      case 0:return {x:l+rad+f*(r-l-2*rad),y:t};
      case 1:return arc(r-rad,t+rad,-Math.PI/2+f*Math.PI/2);
      case 2:return {x:r,y:t+rad+f*(b-t-2*rad)};
      case 3:return arc(r-rad,b-rad,f*Math.PI/2);
      case 4:return {x:r-rad-f*(r-l-2*rad),y:b};
      case 5:return arc(l+rad,b-rad,Math.PI/2+f*Math.PI/2);
      case 6:return {x:l,y:b-rad-f*(b-t-2*rad)};
      default:return arc(l+rad,t+rad,Math.PI+f*Math.PI/2);
    }
  }
  // Ламана жолоба до хвоста черги lane і точка на ній за часткою шляху u.
  function chutePath(lane){
    const s=ring(SWITCH),x=laneX(lane);
    return [s,{x:40,y:s.y+50},{x:40,y:RET_Y-30},{x:70,y:RET_Y},{x,y:RET_Y},{x,y:LANE_BOTTOM-6}];
  }
  function along(points,u){
    const lens=points.slice(1).map((p,i)=>Math.hypot(p.x-points[i].x,p.y-points[i].y)),total=lens.reduce((a,b)=>a+b,0);
    let d=Math.max(0,Math.min(1,u))*total;
    for(let i=0;i<lens.length;i++){if(d<=lens[i]||i===lens.length-1){const f=lens[i]?Math.min(1,d/lens[i]):1;return {x:points[i].x+(points[i+1].x-points[i].x)*f,y:points[i].y+(points[i+1].y-points[i].y)*f};}d-=lens[i];}
    return points.at(-1);
  }
  const rr=(ctx,b,r)=>{ctx.beginPath();ctx.roundRect(b.x,b.y,b.w,b.h,r);};
  function image(ctx,name,b,alpha=1){ctx.save();ctx.globalAlpha=alpha;ctx.drawImage(sprites[name],b.x,b.y,b.w,b.h);ctx.restore();return b;}
  function stand(ctx,name,b,alpha=1,angle=0,filter){
    const r=uprightBox(b,sprites[name]);ctx.save();ctx.translate(r.x+r.w/2,r.y+r.h);
    ctx.rotate(angle*Math.PI/180);ctx.globalAlpha=alpha;if(filter)ctx.filter=filter;ctx.drawImage(sprites[name],-r.w/2,-r.h,r.w,r.h);ctx.restore();return r;
  }
  function chevron(ctx,x,y,a,c="#f3e3bd",s=1){
    ctx.save();ctx.translate(x,y);ctx.rotate(a);ctx.scale(s,s);ctx.beginPath();ctx.moveTo(-7,-9);ctx.lineTo(4,0);ctx.lineTo(-7,9);
    ctx.strokeStyle=c;ctx.lineWidth=4;ctx.lineCap="round";ctx.lineJoin="round";ctx.stroke();ctx.restore();
  }
  function ringPath(ctx){const {l,t,r,b,rad}=RING;ctx.beginPath();ctx.roundRect(l,t,r-l,b-t,rad);}
  function belt(ctx,path,w){ctx.save();ctx.lineCap="round";ctx.lineJoin="round";for(const [k,c] of [[w+8,NAVY],[w,"#4a5a78"]]){ctx.strokeStyle=c;ctx.lineWidth=k;path();ctx.stroke();}ctx.restore();}
  // Значок машини — кругла плашка в куті кімнати.
  function machineIcon(ctx,id,x,y){
    ctx.save();ctx.fillStyle=NAVY;ctx.beginPath();ctx.arc(x,y,24,0,Math.PI*2);ctx.fill();
    ctx.translate(x,y);ctx.strokeStyle=CREAM;ctx.fillStyle=CREAM;ctx.lineWidth=4;ctx.lineCap="round";ctx.lineJoin="round";
    if(id==="Heating"){ctx.beginPath();ctx.moveTo(0,-14);ctx.bezierCurveTo(12,-2,12,8,0,14);ctx.bezierCurveTo(-12,8,-12,-2,-3,-6);ctx.bezierCurveTo(-2,0,2,2,0,-14);ctx.fill();}
    else if(id==="Cooling"){for(let k=0;k<3;k++){ctx.save();ctx.rotate(k*Math.PI/3);ctx.beginPath();ctx.moveTo(0,-14);ctx.lineTo(0,14);ctx.moveTo(-5,-10);ctx.lineTo(0,-6);ctx.lineTo(5,-10);ctx.moveTo(-5,10);ctx.lineTo(0,6);ctx.lineTo(5,10);ctx.stroke();ctx.restore();}}
    else if(id==="Mill"){for(let k=0;k<8;k++){ctx.save();ctx.rotate(k*Math.PI/4);ctx.fillRect(-3,-15,6,7);ctx.restore();}ctx.beginPath();ctx.arc(0,0,9,0,Math.PI*2);ctx.stroke();}
    else if(id==="Mixer"){ctx.beginPath();ctx.moveTo(0,14);ctx.lineTo(0,2);ctx.stroke();for(const w of [5,10]){ctx.beginPath();ctx.ellipse(0,-5,w,9,0,0,Math.PI*2);ctx.stroke();}}
    else{for(const [dx,dy,r] of [[-6,3,7],[7,-4,6]]){ctx.beginPath();ctx.moveTo(dx,dy-r*1.8);ctx.quadraticCurveTo(dx+r,dy,dx,dy+r);ctx.quadraticCurveTo(dx-r,dy,dx,dy-r*1.8);ctx.fill();}}
    ctx.restore();
  }
  function drawBackground(ctx,background){
    const canvas=ctx.canvas,density=Math.min(window.devicePixelRatio||1,3);
    const pixels=Math.max(width,Math.ceil((canvas.clientWidth||width)*density));
    if(canvas.width!==pixels||canvas.height!==Math.round(pixels*height/width)){canvas.width=pixels;canvas.height=Math.round(pixels*height/width);}
    const scale=canvas.width/width;
    ctx.setTransform(scale,0,0,scale,0,0);
    ctx.imageSmoothingQuality="high";ctx.drawImage(background,0,0);
  }
  // Олія й вода — однакові краплі; олія отримує три бульбашки з темним контуром, щоб відрізнятися формою й у сірому.
  // Запікаємо в спрайт, тож бульбашки видно всюди: у черзі, рецепті, на кільці й у польоті.
  function oilBubbles(img){
    const c=document.createElement("canvas");c.width=img.width;c.height=img.height;const g=c.getContext("2d"),w=img.width,h=img.height;
    g.drawImage(img,0,0);g.lineWidth=w*.035;g.strokeStyle="#04101f";g.fillStyle="#fff6d8";
    for(const [x,y,r] of [[.6,.66,.12],[.36,.78,.075],[.66,.42,.065]]){g.beginPath();g.arc(x*w,y*h,r*w,0,Math.PI*2);g.fill();g.stroke();}
    return c;
  }
  async function load(){
    const names=[...new Set([...Object.values(materials),"carriage","funnel","jar","clock","star"])];
    await Promise.all(names.map(name=>new Promise((resolve,reject)=>{
      const img=new Image();img.onload=()=>{sprites[name]=name==="oil"?oilBubbles(img):img;resolve();};img.onerror=()=>reject(new Error(`Не вдалося завантажити ${name}`));
      img.src=asset(name);
    })));
  }
  // Нерухома сцена: тло, кільце, жолоб, кімнати з постаментами, лотки черг, рогатки, полиця й рейка.
  function scenery(machines){
    const canvas=document.createElement("canvas");canvas.width=width;canvas.height=height;const ctx=canvas.getContext("2d");
    ctx.fillStyle="#90a67f";ctx.fillRect(0,0,width,height);
    ctx.fillStyle="#2a3548";rr(ctx,box(28,178,844,832),92);ctx.fill();
    belt(ctx,()=>ringPath(ctx),34);
    ctx.save();ctx.setLineDash([2,26]);ctx.lineCap="round";ctx.strokeStyle="#6d7e9e";ctx.lineWidth=4;ringPath(ctx);ctx.stroke();ctx.restore();
    for(const t of [.06,.17,.32,.42,.56,.62,.83,.93]){const p=ring(t),q=ring(t+.002);chevron(ctx,p.x,p.y,Math.atan2(q.y-p.y,q.x-p.x));}
    // Виїзд до лавки під кільцем.
    const shop=ring(SHOP);
    ctx.fillStyle="#f2c318";ctx.strokeStyle=NAVY;ctx.lineWidth=4;rr(ctx,box(shop.x-20,shop.y-16,40,32),8);ctx.fill();ctx.stroke();chevron(ctx,shop.x,shop.y,Math.PI/2,NAVY,.9);
    // Жолоб повернення.
    const path=chutePath(3),stroke=()=>{ctx.beginPath();path.slice(0,5).forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));};
    belt(ctx,stroke,28);
    ctx.save();ctx.setLineDash([2,24]);ctx.lineCap="round";ctx.strokeStyle="#e98a6b";ctx.lineWidth=4;stroke();ctx.stroke();ctx.restore();
    for(const y of [1100,1280,1460])chevron(ctx,40,y,Math.PI/2,"#ffb59a");
    for(const x of [122,286,450,614])chevron(ctx,x,RET_Y,0,"#ffb59a");
    // Перемикач: продукти їдуть далі, сировина з промаху — у жолоб.
    const sw=ring(SWITCH);
    ctx.fillStyle=RED;ctx.strokeStyle=NAVY;ctx.lineWidth=4;ctx.beginPath();ctx.arc(sw.x,sw.y,17,0,Math.PI*2);ctx.fill();ctx.stroke();
    ctx.strokeStyle=CREAM;ctx.beginPath();ctx.arc(sw.x,sw.y,8,Math.PI*.2,Math.PI*1.6);ctx.stroke();
    for(const id of rooms){
      const m=machines?.find(x=>x.room===id),look=MACHINE[m?.id]||MACHINE.Mixer,r=room(id),cx=r.x+r.w/2;
      ctx.fillStyle=look.color;rr(ctx,r,34);ctx.fill();ctx.lineWidth=5;ctx.strokeStyle=NAVY;ctx.stroke();
      machineIcon(ctx,m?.id,r.x+40,r.y+40);
      ctx.fillStyle=look.deep;ctx.beginPath();ctx.ellipse(cx,r.y+188,78,18,0,0,Math.PI*2);ctx.fill();
      ctx.fillStyle="rgba(255,255,255,.35)";ctx.beginPath();ctx.ellipse(cx,r.y+184,70,12,0,0,Math.PI*2);ctx.fill();
      ctx.lineWidth=9;ctx.strokeStyle="rgba(29,40,56,.18)";ctx.beginPath();ctx.arc(cx,r.y+122,86,0,Math.PI*2);ctx.stroke();
      const n=m?.need.length||4,step=Math.min(62,(RW-44)/n);
      ctx.fillStyle="rgba(29,40,56,.14)";rr(ctx,box(cx-step*n/2-6,r.y+226,step*n+12,82),24);ctx.fill();
    }
    for(let i=0;i<4;i++){
      const cx=laneX(i);
      ctx.fillStyle="#2a3548";rr(ctx,box(cx-58,LANE_TOP,116,LANE_BOTTOM-LANE_TOP+8),26);ctx.fill();
      ctx.fillStyle="#3d4c68";rr(ctx,box(cx-48,LANE_TOP+10,96,LANE_BOTTOM-LANE_TOP-12),20);ctx.fill();
      ctx.fillStyle=RED;ctx.strokeStyle=NAVY;ctx.lineWidth=3;rr(ctx,box(cx-18,LANE_BOTTOM-6,36,22),6);ctx.fill();ctx.stroke();chevron(ctx,cx,LANE_BOTTOM+5,-Math.PI/2,CREAM,.7);
      // Стійки рогатки.
      ctx.lineCap="round";ctx.lineJoin="round";ctx.beginPath();ctx.moveTo(cx,FORK_BASE);ctx.lineTo(cx,1262);ctx.lineTo(cx-38,FORK_TOP);ctx.moveTo(cx,1262);ctx.lineTo(cx+38,FORK_TOP);
      ctx.strokeStyle=NAVY;ctx.lineWidth=14;ctx.stroke();ctx.strokeStyle="#c98a4a";ctx.lineWidth=8;ctx.stroke();
    }
    // Рейка каретки й полиця.
    ctx.lineCap="round";
    for(const [w,c] of [[16,NAVY],[10,"#aeb9c4"],[4,"#e9eff3"]]){ctx.strokeStyle=c;ctx.lineWidth=w;ctx.beginPath();ctx.moveTo(130,RAIL_Y);ctx.lineTo(790,RAIL_Y);ctx.stroke();}
    for(const x of [130,790]){ctx.fillStyle=NAVY;rr(ctx,box(x-18,RAIL_Y-22,36,44),8);ctx.fill();ctx.fillStyle="#f2c318";rr(ctx,box(x-13,RAIL_Y-17,26,34),6);ctx.fill();}
    ctx.fillStyle="#b9824a";ctx.strokeStyle=NAVY;ctx.lineWidth=5;rr(ctx,box(96,FLOOR,572,28),12);ctx.fill();ctx.stroke();
    ctx.fillStyle="#8a5a2e";rr(ctx,box(120,FLOOR+28,22,22),6);ctx.fill();rr(ctx,box(622,FLOOR+28,22,22),6);ctx.fill();
    for(const x of SEATS){ctx.fillStyle="rgba(29,40,56,.18)";ctx.beginPath();ctx.ellipse(x,FLOOR,46,9,0,0,Math.PI*2);ctx.fill();}
    return canvas;
  }
  // Рецепт — рядок силуетів унизу картки кімнати.
  function recipeSlots(m){
    const r=room(m.room),cx=r.x+r.w/2,n=m.slots.length,step=Math.min(62,(RW-44)/n),size=Math.min(56,step-6);
    return m.slots.map((_,i)=>box(cx-step*(n-1)/2+i*step-size/2,r.y+296-size,size,size));
  }
  // Продукт іншої машини в рецепті: значок машини-джерела в куті силуету. Повертає {room,kind,box,arrow}
  // (arrow — значок джерела), щоб навчання ланцюжка могло підсвітити обидва.
  function recipeHints(s){
    const out=[];
    for(const m of s.machines){
      const boxes=recipeSlots(m);
      m.slots.forEach((slot,i)=>{
        const src=s.machines.find(o=>o!==m&&o.product===slot.kind);if(!src)return;
        const b=boxes[i];out.push({room:m.room,kind:slot.kind,box:b,arrow:box(b.x+b.w-14,b.y-12,28,28),source:src});
      });
    }
    return out;
  }
  function vesselBox(m){const r=room(m.room);return uprightBox(box(r.x+r.w/2-70,r.y+46,140,140),sprites[materials[m.product]]);}
  function drawMachine(ctx,m,s){
    const r=room(m.room),cx=r.x+r.w/2,look=MACHINE[m.id]||MACHINE.Mixer;
    const f=m.out?1:m.processing?m.progress:0;
    if(f>0){ctx.save();ctx.lineWidth=9;ctx.lineCap="round";ctx.strokeStyle=m.out?CREAM:NAVY;ctx.beginPath();ctx.arc(cx,r.y+122,86,-Math.PI/2,-Math.PI/2+f*Math.PI*2);ctx.stroke();ctx.restore();}
    const vessel=vesselBox(m);
    // Виріб — головне на картці: напівпрозорий, поки машина чекає; густішає під час варіння; повний — коли готовий.
    image(ctx,materials[m.product],vessel,m.out?1:.5+.5*f);
    if(m.out){
      const c={x:cx+72,y:r.y+60};
      ctx.save();ctx.fillStyle="#7fd957";ctx.strokeStyle=NAVY;ctx.lineWidth=4;ctx.beginPath();ctx.arc(c.x,c.y,20,0,Math.PI*2);ctx.fill();ctx.stroke();
      ctx.lineWidth=5;ctx.lineCap="round";ctx.lineJoin="round";ctx.beginPath();ctx.moveTo(c.x-10,c.y);ctx.lineTo(c.x-2,c.y+8);ctx.lineTo(c.x+11,c.y-8);ctx.stroke();ctx.restore();
    }
    void look;void s;
    return vessel;
  }
  // Наповнення баночки: вміст росте знизу, зверху — горбик для густих та сипких продуктів.
  function jarContent(ctx,kind,jar,fill){
    if(fill<=0)return;
    const inner=box(jar.x+jar.w*.16,jar.y+jar.h*.2,jar.w*.68,jar.h*.56),h=inner.h*Math.min(1,fill),color=colors[kind];
    ctx.save();rr(ctx,inner,8);ctx.clip();
    ctx.fillStyle=color;
    const y=inner.y+inner.h-h;
    if(kind==="Infusion"||kind==="Lotion"){ctx.fillRect(inner.x,y,inner.w,h);ctx.fillStyle="rgba(255,255,255,.35)";ctx.fillRect(inner.x,y,inner.w,3);}
    else{
      ctx.fillRect(inner.x,y+6,inner.w,h);ctx.beginPath();ctx.ellipse(inner.x+inner.w/2,y+6,inner.w*.5,Math.min(12,h*.5+4),0,0,Math.PI*2);ctx.fill();
      ctx.fillStyle="rgba(255,255,255,.28)";ctx.beginPath();ctx.ellipse(inner.x+inner.w*.4,y+3,inner.w*.2,3,0,0,Math.PI*2);ctx.fill();
    }
    ctx.restore();
  }
  function stream(ctx,kind,from,to,time){
    const reduced=reducedMotion.matches,color=colors[kind];
    ctx.save();ctx.fillStyle=color;ctx.strokeStyle=color;ctx.lineCap="round";
    const len=to.y-from.y;
    if(kind==="Infusion"||kind==="Lotion"){
      ctx.lineWidth=6;ctx.beginPath();ctx.moveTo(from.x,from.y);ctx.lineTo(from.x+(reduced?0:Math.sin(time*18)*1.2),to.y);ctx.stroke();
      ctx.strokeStyle="rgba(255,255,255,.5)";ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(from.x-1.5,from.y);ctx.lineTo(from.x-1.5,to.y);ctx.stroke();
    }else if(kind==="Cream"||kind==="Gel"){
      const wob=reduced?0:Math.sin(time*5)*3;
      ctx.lineWidth=15+wob;ctx.beginPath();ctx.moveTo(from.x,from.y);ctx.lineTo(from.x,to.y-6);ctx.stroke();
      ctx.beginPath();ctx.arc(from.x,to.y-6,10+wob/2,0,Math.PI*2);ctx.fill();
    }else{
      const n=kind==="Powder"?16:6;
      for(let i=0;i<n;i++){
        const u=reduced?i/n:((time*(kind==="Powder"?1.6:1.1)+i/n)%1),x=from.x+Math.sin(i*7.1)*(kind==="Powder"?5:7),y=from.y+u*len;
        ctx.beginPath();ctx.arc(x,y,kind==="Powder"?2.6:4.5+(i%3),0,Math.PI*2);ctx.fill();
      }
    }
    ctx.restore();
  }
  // Предмет на кільці чи жолобі — у кружечку: світлому для продукту, червоному для повернення.
  function token(ctx,kind,p,ret,r=24){
    ctx.save();ctx.fillStyle=ret?RED:CREAM;ctx.strokeStyle=NAVY;ctx.lineWidth=4;ctx.beginPath();ctx.arc(p.x,p.y,r,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.restore();
    const name=materials[kind];image(ctx,name,fit(box(p.x-r*.8,p.y-r*.8,r*1.6,r*1.6),sprites[name]));
  }
  const ease=t=>t*t*(3-2*t);
  const lerp=(a,b,t)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
  // Політ із рогатки: дуга вгору, що опускається в ціль.
  function arcPoint(from,to,t){const p=lerp(from,to,ease(t)),lift=Math.min(220,Math.hypot(to.x-from.x,to.y-from.y)*.25);return {x:p.x,y:p.y-lift*4*t*(1-t)};}
  const sourcePoint=(s,f)=>f.queue!==undefined?{x:laneX(f.queue),y:CRADLE-16}:{x:foot(f.seat).x,y:FLOOR-46};
  function render(ctx,s,hit,command,aim){
    const motion=typeof ShopMachineMotion!=="undefined"&&!reducedMotion.matches;
    const chambers=new Map(),arrivals=[];
    const heldKind=!s.filler.item&&s.lastFilled&&s.time-s.lastFilled.time<1.2?s.lastFilled.kind:null;
    for(const m of s.machines)chambers.set(m.room,drawMachine(ctx,m,s));
    for(const m of s.machines){
      const boxes=recipeSlots(m);
      m.slots.forEach((slot,i)=>{
        const target=boxes[i];
        const progress=motion?ShopMachineMotion.arrivalProgress(slot,s.time):1;
        const flying=progress<1,landed=slot.filled&&!flying;
        if(flying){
          const v=slot.arrival.at||roomCentre(m.room),sprite=sprites[materials[slot.kind]];
          const from=fit(box(v.x-30,v.y-30,60,60),sprite);
          arrivals.push({name:materials[slot.kind],at:ShopMachineMotion.transferBox(from,uprightBox(target,sprite),progress,1)});
        }
        // Порожній силует приглушений, але зберігає відтінок сировини: олія (бурштинова) і вода (блакитна) мають однакову форму краплі.
        stand(ctx,materials[slot.kind],target,landed?1:.85,0,landed?null:EMPTY_SLOT);
      });
    }
    for(const h of recipeHints(s)){
      ctx.save();ctx.fillStyle=NAVY;ctx.beginPath();ctx.arc(h.arrow.x+14,h.arrow.y+14,16,0,Math.PI*2);ctx.fill();ctx.restore();
      ctx.save();ctx.translate(h.arrow.x+14,h.arrow.y+14);ctx.scale(.6,.6);machineIcon(ctx,h.source.id,0,0);ctx.restore();
    }
    // Станція фасування.
    const f=s.filler,jarBox=uprightBox(JAR,sprites.jar);
    const pouring=f.item&&f.transferRemaining<=0,fill=pouring?Math.max(0,Math.min(1,1-f.remaining/PACK)):1;
    image(ctx,"jar",jarBox);
    const funnel=uprightBox(FUNNEL,sprites.funnel);
    if(pouring||heldKind)jarContent(ctx,pouring?f.item.kind:heldKind,jarBox,fill);
    // Кільце: готові продукти; виїзд із машини — коротка анімація від виробу до стрічки.
    for(const ball of s.belt){
      const p=ring(ball.pos),dep=ball.departure,from=dep&&chambers.get(dep.room);
      if(from&&motion&&s.time-dep.time<.45){
        const t=ease((s.time-dep.time)/.45),c={x:from.x+from.w/2,y:from.y+from.h/2};
        token(ctx,ball.kind,lerp(c,p,t),false,24+(1-t)*20);
      }else token(ctx,ball.kind,p,false);
    }
    // Промахи: хрестик на кімнаті (0,6 с), відскок від кімнати на кільце, далі кільцем до перемикача.
    for(const r of s.misses||[]){const age=s.time-r.time;if(age<MISS_FLASH)missMark(ctx,r.room,1-Math.max(0,age-.25)/(MISS_FLASH-.25));}
    for(const r of s.misses||[]){
      const p=ring(r.pos),u=(s.time-r.time)/BOUNCE;
      if(u<1&&motion){
        const c=r.at||roomCentre(r.room),q=arcPoint(c,p,u);
        token(ctx,r.ball.kind,q,true);
      }else token(ctx,r.ball.kind,p,true);
    }
    for(const c of s.chutes||[])token(ctx,c.ball.kind,along(chutePath(c.lane),(s.time-c.time)/c.duration),true,22);
    // Польоти з рогатки й лавки.
    for(const fl of s.flights){
      const t=Math.max(0,Math.min(1,(s.time-fl.time)/fl.duration));
      const from=fl.path?.from||sourcePoint(s,fl),to=fl.path?.to||roomCentre(fl.room),p=arcPoint(from,to,t);
      const name=materials[fl.ball.kind];image(ctx,name,fit(box(p.x-36,p.y-36,72,72),sprites[name]));
    }
    for(const a of arrivals)image(ctx,a.name,a.at);
    // Черги: передній ресурс у гумці рогатки, далі два видимі в лотку.
    s.queues.forEach((q,i)=>{
      const cx=laneX(i),aimed=aim?.queue===i,band=aimed?aim.band:{x:cx,y:CRADLE};
      ctx.save();ctx.strokeStyle=RED;ctx.lineWidth=6;ctx.lineCap="round";ctx.lineJoin="round";
      ctx.beginPath();ctx.moveTo(cx-38,FORK_TOP);ctx.lineTo(band.x,band.y);ctx.lineTo(cx+38,FORK_TOP);ctx.stroke();ctx.restore();
      q.slice(1,3).forEach((ball,d)=>stand(ctx,materials[ball.kind],queue(i,d+1)));
      const ball=q[0];if(!ball)return;
      const r=stand(ctx,materials[ball.kind],queue(i,0),aimed?0:1);
      if(aimed)stand(ctx,materials[ball.kind],box(band.x-42,band.y-70,84,88));
      hit(`queue-${i}`,`Рогатка ${i+1}: ${LABEL[ball.kind]}`,box(cx-50,FORK_TOP,100,FORK_BASE-FORK_TOP),()=>command("launch",i),!s.canShoot(i),{queue:i,kind:ball.kind});
      void r;
    });
    s.bench.forEach((ball,i)=>{
      if(!ball||s.filler.item===ball)return;
      const p=foot(i),name=materials[ball.kind],sprite=sprites[name];
      const r=uprightBox(box(p.x-SEAT_W/2,p.y-92,SEAT_W,92),sprite);
      const progress=motion?ShopMachineMotion.benchProgress(ball,s.time):1;
      let at=r;
      if(progress<1){const src=ring(ball.seating.pos??SHOP);at=ShopMachineMotion.transferBox(fit(box(src.x-24,src.y-24,48,48),sprite),r,progress,1);}
      const away=s.flying?.(ball)||aim?.bench===i;
      image(ctx,name,at,away?.25:s.waiting[i]?.72:1);
      if(progress<1||s.autoPour||away)return;
      hit(`return-${i}`,`Посудина на лавці: ${LABEL[ball.kind]}, місце ${i+1}`,r,()=>{},s.waiting[i]||s.result!=="playing",{bench:i,kind:ball.kind});
      const c={x:p.x+44,y:p.y-74},size=48,off=s.waiting[i]||s.result!=="playing";
      ctx.save();ctx.globalAlpha=off?.5:1;
      ctx.fillStyle=NAVY;ctx.beginPath();ctx.arc(c.x,c.y,size/2+3,0,Math.PI*2);ctx.fill();
      ctx.fillStyle="#f2c318";ctx.beginPath();ctx.arc(c.x,c.y,size/2-1,0,Math.PI*2);ctx.fill();
      image(ctx,"funnel",fit(box(c.x-15,c.y-15,30,30),sprites.funnel));ctx.restore();
      hit(`pour-${i}`,`Розлити: ${LABEL[ball.kind]}, місце ${i+1}`,box(c.x-size/2,c.y-size/2,size,size),()=>command("pour",i),off);
    });
    const cm=f.item&&f.transferRemaining>0?carriageMotion(f):null;
    const cartPosition=reducedMotion.matches?(cm?(cm.picked?CART_FILL:f.from):CART_HOME):(s.carriage?.position??CART_HOME);
    const x0=foot(0).x,x3=foot(3).x;
    const cartX=cartPosition<=3?x0+(x3-x0)*cartPosition/3:x3+(754-x3)*(cartPosition-3)/(CART_FILL-3);
    const deck={x:cartX,y:RAIL_Y+30};
    let gripPoint={x:deck.x,y:deck.y+6},opening=1,payload=null,payloadName=null;
    if(cm){
      const name=materials[f.item.kind],sprite=sprites[name],p=foot(f.from);
      const from=uprightBox(box(p.x-SEAT_W/2,p.y-92,SEAT_W,92),sprite);
      const held=box(deck.x-from.w*.5,deck.y+30,from.w,from.h);
      const mouth=fit(box(funnel.x+funnel.w*.18,funnel.y-70,funnel.w*.64,70),sprite);
      mouth.y=funnel.y+funnel.h*.12-mouth.h;
      payload=reducedMotion.matches?(cm.picked?mouth:from):ShopMachineMotion.carriageProductBox(from,held,mouth,cm);
      payloadName=name;
      const retracted=deck.y+6,sourceGrip=from.y+from.h*.22;
      if(!cm.picked){gripPoint={x:deck.x,y:retracted+(sourceGrip-retracted)*cm.grip};opening=1-cm.grip;}
      else if(cm.release>0){gripPoint={x:held.x+held.w/2,y:held.y+held.h*.2};opening=cm.release;}
      else{gripPoint={x:payload.x+payload.w/2,y:payload.y+payload.h*.2};opening=0;}
    }
    ctx.save();ctx.lineCap="round";
    ctx.beginPath();ctx.moveTo(deck.x,deck.y);ctx.lineTo(gripPoint.x,gripPoint.y);
    ctx.strokeStyle=NAVY;ctx.lineWidth=9;ctx.stroke();ctx.strokeStyle="#aeb9c4";ctx.lineWidth=4.5;ctx.stroke();ctx.restore();
    if(payload&&payload.w>0&&payload.h>0)image(ctx,payloadName,payload);
    image(ctx,"carriage",fit(box(cartX-30,RAIL_Y-28,60,74),sprites.carriage));
    ctx.save();ctx.lineWidth=4;ctx.strokeStyle="#f2c318";ctx.lineCap="round";
    const jaw=(payload?Math.min(payload.w*.3,16):8)+opening*6;
    for(const side of [-1,1]){ctx.beginPath();ctx.moveTo(gripPoint.x+side*jaw,gripPoint.y-8);ctx.lineTo(gripPoint.x+side*jaw,gripPoint.y+6);ctx.lineTo(gripPoint.x+side*(jaw-5),gripPoint.y+9);ctx.stroke();}
    ctx.restore();
    image(ctx,"funnel",funnel);
    if(pouring)stream(ctx,f.item.kind,{x:funnel.x+funnel.w*.5,y:funnel.y+funnel.h*.94},{x:jarBox.x+jarBox.w/2,y:jarBox.y+jarBox.h*(.76-.56*Math.min(1,fill))},s.time);
    hud(ctx,s);
  }
  // Промах: кімната темніє, товста червона рамка й великий хрестик із темним контуром — читається на будь-якій
  // кімнаті й у сірому. Показуємо під час прицілювання в чужу кімнату й коротко після самого промаху.
  function missMark(ctx,id,alpha){
    const b=room(id),c=roomCentre(id),k=70;
    ctx.save();ctx.globalAlpha=alpha;
    ctx.fillStyle="rgba(16,22,34,.55)";rr(ctx,b,34);ctx.fill();
    ctx.lineWidth=14;ctx.strokeStyle=NAVY;rr(ctx,box(b.x-3,b.y-3,b.w+6,b.h+6),37);ctx.stroke();
    ctx.lineWidth=8;ctx.strokeStyle=RED;rr(ctx,box(b.x-3,b.y-3,b.w+6,b.h+6),37);ctx.stroke();
    ctx.lineCap="round";
    for(const [w,col] of [[34,NAVY],[22,RED]]){ctx.lineWidth=w;ctx.strokeStyle=col;ctx.beginPath();
      ctx.moveTo(c.x-k,c.y-k);ctx.lineTo(c.x+k,c.y+k);ctx.moveTo(c.x+k,c.y-k);ctx.lineTo(c.x-k,c.y+k);ctx.stroke();}
    ctx.restore();
  }
  // Прицілювання: гравець тягне ресурс назад (униз) від рогатки; точка влучання — anchor + відтяг × GAIN,
  // кімната — та, у яку потрапляє ця точка (або найближча). З черги можна вистрілити в будь-яку кімнату,
  // з лавки — лише в ту, що візьме продукт.
  const GAIN=4.2,MIN_PULL=22,MAX_PULL=170;
  function slingAim(s,aim){
    // Ціль рахується з повного відтягу; гумка на екрані тягнеться не далі MAX_PULL.
    const dx=aim.anchor.x-aim.pointer.x,dy=aim.anchor.y-aim.pointer.y,len=Math.hypot(dx,dy),k=len>MAX_PULL?MAX_PULL/len:1;
    const band={x:aim.anchor.x-dx*k,y:aim.anchor.y-dy*k};
    const rs=rooms.map(room),gx0=Math.min(...rs.map(b=>b.x)),gy0=Math.min(...rs.map(b=>b.y)),gx1=Math.max(...rs.map(b=>b.x+b.w)),gy1=Math.max(...rs.map(b=>b.y+b.h));
    const point={x:Math.max(gx0,Math.min(gx1,aim.anchor.x+dx*GAIN)),y:Math.max(gy0,Math.min(gy1,aim.anchor.y+dy*GAIN))};
    const options=aim.queue!==undefined?rooms:s.machines.filter(m=>m.accepts(aim.kind)).map(m=>m.room);
    let pick=null;
    if(len>=MIN_PULL&&dy<0&&options.length){
      pick=options.find(id=>{const b=room(id);return point.x>=b.x&&point.x<=b.x+b.w&&point.y>=b.y&&point.y<=b.y+b.h;})||
        options.slice().sort((a,b)=>{const ca=roomCentre(a),cb=roomCentre(b);return Math.hypot(point.x-ca.x,point.y-ca.y)-Math.hypot(point.x-cb.x,point.y-cb.y);})[0];
    }
    const valid=pick&&!!s.machines.find(m=>m.room===pick)?.accepts(aim.kind);
    return {band,room:pick,to:pick?roomCentre(pick):point,ready:!!pick,valid,from:{x:aim.anchor.x,y:aim.anchor.y-20}};
  }
  // Підсвітка вибраної кімнати й пунктир траєкторії. Кімнату, яка ресурс не візьме, обведено червоним — це промах.
  function drawSling(ctx,s,aim){
    const a=slingAim(s,aim);
    if(a.room){
      const b=room(a.room);
      if(a.valid){ctx.save();ctx.shadowColor="#fff3a0";ctx.shadowBlur=30;ctx.lineWidth=9;ctx.strokeStyle="#fff3a0";
        rr(ctx,box(b.x-2,b.y-2,b.w+4,b.h+4),36);ctx.stroke();ctx.restore();}
      else missMark(ctx,a.room,1);
      ctx.save();ctx.setLineDash([4,18]);ctx.strokeStyle=CREAM;ctx.lineWidth=8;ctx.lineCap="round";ctx.beginPath();
      for(let k=0;k<=24;k++){const p=arcPoint(a.from,a.to,k/24);k?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y);}
      ctx.stroke();ctx.restore();
    }
    if(aim.bench!==undefined){const name=materials[aim.kind];stand(ctx,name,box(a.band.x-44,a.band.y-60,88,92));}
    return a;
  }
  const levelProducts = s => PRODUCTS.filter(k=>s.machines.some(m=>m.product===k));
  const mmss = t => { const n=Math.max(0,Math.ceil(t)); return `${String(Math.floor(n/60)).padStart(2,"0")}:${String(n%60).padStart(2,"0")}`; };
  // HUD за концептом: таймер, смуга зірок, вітрина з мінімумами.
  function hud(ctx,s){
    ctx.save();ctx.textBaseline="middle";
    ctx.fillStyle=NAVY;rr(ctx,box(86,88,196,56),20);ctx.fill();
    ctx.fillStyle=CREAM;ctx.font="800 38px system-ui,sans-serif";ctx.textAlign="left";ctx.fillText(mmss(s.started?s.timeLeft:s.shift),132,117);
    image(ctx,"clock",fit(box(44,78,78,78),sprites.clock));
    const bonus=s.level.bonus||[],quotaValue=Object.entries(s.quota).reduce((n,[k,v])=>n+v*(s.values[k]||0),0);
    const stops=[quotaValue,bonus[0],bonus[1]].filter(t=>t!==undefined),bar=box(329,112,264,26);
    let stage=0;for(let k=0;k<stops.length;k++){
      const lo=k?stops[k-1]:0,span=Math.max(1,stops[k]-lo);
      stage+=Math.max(0,Math.min(1,(s.value-lo)/span));
    }
    const progress=Math.min(1,stage/Math.max(1,stops.length));
    ctx.fillStyle=NAVY;rr(ctx,box(bar.x-4,bar.y-4,bar.w+8,bar.h+8),16);ctx.fill();
    ctx.fillStyle="#3d4c68";rr(ctx,bar,12);ctx.fill();
    ctx.fillStyle="#7fd957";rr(ctx,box(bar.x,bar.y,Math.max(10,bar.w*progress),bar.h),12);ctx.fill();
    stops.forEach((t,k)=>{
      const x=bar.x+bar.w*(k+.5)/stops.length,on=k<s.stars;
      if(k<stops.length-1){ctx.fillStyle=NAVY;ctx.fillRect(bar.x+bar.w*(k+1)/stops.length-2,bar.y-2,4,bar.h+4);}
      image(ctx,"star",fit(box(x-18,bar.y-40,36,36),sprites.star),on?1:.35);
    });
    const kinds=levelProducts(s),counts=Object.fromEntries(kinds.map(k=>[k,0]));
    for(const b of s.vitrine)counts[b.kind]=(counts[b.kind]||0)+1;
    ctx.fillStyle="#8a5a2e";rr(ctx,box(640,84,218,72),14);ctx.fill();ctx.fillStyle="#b9824a";rr(ctx,box(644,88,210,64),11);ctx.fill();
    const slot=Math.min(70,200/kinds.length);
    kinds.forEach((kind,k)=>{
      const x=649+k*slot+(200-slot*kinds.length)/2,n=counts[kind],need=s.quota[kind]||0,done=need&&n>=need,name=materials[kind];
      image(ctx,name,fit(box(x+slot/2-19,90,38,40),sprites[name],true),n||need?1:.4);
      ctx.fillStyle=done?"#d9f0c4":"#fff4dc";ctx.strokeStyle=NAVY;ctx.lineWidth=2.5;rr(ctx,box(x+2,130,slot-4,20),8);ctx.fill();ctx.stroke();
      ctx.fillStyle=done?"#2f7a2a":"#3a2a1c";ctx.font="800 14px system-ui,sans-serif";ctx.textAlign="center";
      ctx.fillText(need?`${n}/${need}`:`×${n}`,x+slot/2,141);
    });
    ctx.restore();
  }
  return {width,height,load,asset,scenery,drawBackground,render,levelProducts,project,ring,recipeHints,slingAim,drawSling,room,roomCentre,queue,laneX,CRADLE};
})();
