(async()=>{
  if(document.getElementById("board")?.dataset.mode==="recipes")return;
  const $=id=>document.getElementById(id);
  const cv=$("cv"),ctx=cv.getContext("2d"),controls=$("controls");
  const buttons=new Map(),overlay=$("overlay"),levelButtons=[];
  const demoMode=new URLSearchParams(location.search).get("demo")==="all";
  let autoplay=demoMode;
  let game,last=performance.now(),active=new Set(),screen="",focusBeforeDialog=null;
  try {
    const [levels]=await Promise.all([fetch("../shop-bench-v1/levels.json",{cache:"no-store"}).then(r=>{if(!r.ok)throw new Error("Не вдалося завантажити рівні");return r.json();}),ShopScene.load()]);
    let storage;try{storage=window.localStorage;}catch{/* In-memory progress remains playable. */}
    // Рогатки (14.12.2026): ресурс із черги летить у вибрану кімнату; прогрес окремий від кампанії з кільцем.
    game=new ShopCampaign(levels,demoMode?null:storage,{sling:true,Session:SlingSession,storageKey:ShopCampaign.key+".slingshots"});
    cv.style.touchAction="none";$("board").style.touchAction="none";
    if(demoMode){
      game.completed=levels.length-1;game.load(levels.length-1);
      $("demo-tools").hidden=false;
      $("demo-control").onclick=()=>{autoplay=!autoplay;overlay.dataset.state="";draw();};
    }
    // Rooms follow the level's machines, so the cached scenery is rebuilt when they change.
    let background=null,sceneryKey="";
    function sceneryFor(s){
      const key=s.machines.map(m=>m.id+m.room).join();
      if(key!==sceneryKey){sceneryKey=key;background=ShopScene.scenery(s.machines);}
      return background;
    }
    function select(i){if(game.load(i)){screen="";last=performance.now();draw();}}
    function start(){game.start();screen="";last=performance.now();draw();}
    function restart(){game.restart();screen="";last=performance.now();draw();}
    const slingTargets=new Map();let aim=null,keyboardSource=null;
    function pause(){aim=null;keyboardSource=null;game.pause();screen="";draw();}
    function showMap(){aim=null;keyboardSource=null;game.pause();screen="map";draw();}
    // Tutorial hand: first pass of levels 1–3 only.
    const coach=new ShopOnboarding.Coach(),rects=new Map();let coachSession=null;
    // Навчання процесу — на першому рівні, де рецепт однієї машини містить продукт іншої (рівень 3: настій у крем).
    const CHAIN_LEVEL=levels.findIndex(lv=>lv.machines.some(([,,need])=>need.some(k=>lv.machines.some(o=>o[3]===k))));
    const CORNER={UL:"лівий верхній",UR:"правий верхній",LL:"лівий нижній",LR:"правий нижній"};
    // Ланцюжок у сесії: машина-споживач, машина-виробник і продукт між ними.
    function chainOf(s){
      for(const c of s.machines)for(const k of c.need){const p=s.machines.find(o=>o!==c&&o.product===k);if(p)return {consumer:c,producer:p,kind:k};}
      return null;
    }
    let tourDone=false;
    function command(action,index){
      if(game.phase!=="playing")return;
      if(!demoMode){
        const s=game.session,h=ShopOnboarding.slingHint(s,game.index,coach);
        const seat=action==="pour"?index:action==="fling"?index.source.bench:undefined;
        if(h?.type==="choice"&&seat===h.bench)coach.act("choice");
        const miss=action==="fling"&&index.source.queue!==undefined&&!s.machines.find(m=>m.room===index.room)?.accepts(s.queues[index.source.queue][0]?.kind);
        coach.act(miss?"miss":action);
        const ball=seat===undefined?null:s.bench[seat],chain=chainOf(s);
        if(chain&&ball?.kind===chain.kind)tourDone=true;
      }
      game.command(action,index);
    }
    function revive(){if(game.revive()){screen="";last=performance.now();draw();}}
    // Caption on a rounded plate, wrapped to the plate width; placed above or below the target.
    function drawCaption(text,r,fixedY){
      ctx.save();ctx.font="700 34px system-ui,sans-serif";ctx.textBaseline="middle";
      const maxW=640,words=text.split(" "),lines=[];let line="";
      for(const w of words){const t=line?line+" "+w:w;if(ctx.measureText(t).width>maxW&&line){lines.push(line);line=w;}else line=t;}
      lines.push(line);
      const w=Math.min(maxW,Math.max(...lines.map(l=>ctx.measureText(l).width)))+56,h=lines.length*44+32;
      const x=Math.max(20,Math.min(ShopScene.width-w-20,r?r.x+r.w/2-w/2:(ShopScene.width-w)/2));
      // Queue and note captions sit on the rail above the bench; bench targets get theirs just above them.
      const y=fixedY??(!r||r.y>1300?905:r.y-h-70);
      ctx.fillStyle="#fff6e4f2";ctx.strokeStyle="#593821";ctx.lineWidth=4;
      ctx.beginPath();ctx.roundRect(x,Math.max(20,Math.min(ShopScene.height-h-20,y)),w,h,26);ctx.fill();ctx.stroke();
      ctx.fillStyle="#593821";ctx.textAlign="center";
      const top=Math.max(20,Math.min(ShopScene.height-h-20,y));
      lines.forEach((l,j)=>ctx.fillText(l,x+w/2,top+16+22+j*44));
      ctx.restore();
    }
    // Пульсуюча рамка навколо цілі навчання з підписом-ярличком.
    function mark(r,label,pad=10,below=true){
      const t=performance.now()/1000,pulse=.5+.5*Math.sin(t*4);
      ctx.save();ctx.strokeStyle="#f2c318";ctx.lineWidth=6;ctx.globalAlpha=.65+.35*pulse;
      ctx.beginPath();ctx.roundRect(r.x-pad-pulse*4,r.y-pad-pulse*4,r.w+2*(pad+pulse*4),r.h+2*(pad+pulse*4),18);ctx.stroke();
      ctx.globalAlpha=1;
      if(label){
        ctx.font="800 24px system-ui,sans-serif";ctx.textAlign="center";ctx.textBaseline="middle";
        const w=ctx.measureText(label).width+28,cx=Math.max(20+w/2,Math.min(ShopScene.width-20-w/2,r.x+r.w/2));
        const y=below?r.y+r.h+pad+14:r.y-pad-14-38;
        ctx.fillStyle="#1d2838";ctx.beginPath();ctx.roundRect(cx-w/2,y,w,38,14);ctx.fill();
        ctx.fillStyle="#fff7e0";ctx.fillText(label,cx,y+20);
      }
      ctx.restore();
    }
    // Рівень з ланцюжком: коли проміжний продукт уперше стоїть на лавці, показуємо обидва шляхи,
    // його силует у рецепті споживача й стрілку до кута виробника. Зникає після першого рішення гравця.
    function drawChainTour(){
      if(tourDone||game.index!==CHAIN_LEVEL)return false;
      const s=game.session,chain=chainOf(s);if(!chain)return false;
      const seat=s.bench.findIndex((b,i)=>b&&b.kind===chain.kind&&!s.waiting[i]&&s.filler.item!==b&&rects.has("pour-"+i)&&active.has("pour-"+i));
      if(seat<0)return false;
      const hint=ShopScene.recipeHints(s).find(h=>h.room===chain.consumer.room&&h.kind===chain.kind);
      if(hint){mark(hint.box,null,8);mark(hint.arrow,`звідси: ${LABEL[chain.producer.id]}`,4,false);}
      mark(rects.get("return-"+seat),`у кімнату: ${LABEL[chain.consumer.id]}`,8,false);
      mark(rects.get("pour-"+seat),"на вітрину",6,true);
      // Плашка лягає на хвости черг: там нічого не натискається, а машини й лавка лишаються видимими.
      drawCaption(`${LABEL[chain.kind][0].toUpperCase()+LABEL[chain.kind].slice(1)} іде в рецепт «${LABEL[chain.consumer.product]}». Лійка — розлити на вітрину. Колбу можна відтягнути й вистрілити в кімнату «${LABEL[chain.consumer.id]}».`,{x:0,y:0,w:ShopScene.width,h:0},1410);
      return true;
    }
    // Рука: тягне ресурс від рогатки назад, поки не засвітиться потрібна кімната; на лійку — торкання.
    function handAt(x,y,press){
      ctx.save();ctx.translate(x,y+press*14);ctx.lineJoin="round";
      ctx.strokeStyle="#593821";ctx.lineWidth=5;ctx.fillStyle="#fff6e4";
      ctx.beginPath();ctx.roundRect(-38,44,76,72,26);ctx.fill();ctx.stroke();
      ctx.beginPath();ctx.roundRect(-14,0,28,86,14);ctx.fill();ctx.stroke();
      ctx.beginPath();ctx.roundRect(-33,48,66,64,22);ctx.fill();
      ctx.restore();
    }
    function drawHand(){
      if(demoMode||game.phase!=="playing"||aim||keyboardSource||!ShopOnboarding.eligible(game.index,game.completed))return;
      if(drawChainTour())return;
      const s=game.session,h=ShopOnboarding.slingHint(s,game.index,coach);if(!h)return;
      const t=performance.now()/1000;
      if(h.type==="pour"){const r=rects.get("pour-"+h.bench);if(r)handAt(r.x+r.w/2,r.y+r.h*.55,Math.abs(Math.sin(t*3.2)));return;}
      const id=h.queue===undefined?"return-"+h.bench:"queue-"+h.queue,target=slingTargets.get(id);
      if(!target||!active.has(id))return;
      // Положення пальця, за якого рогатка вибирає потрібну кімнату (обернене до slingAim).
      const anchor=target.anchor,goal=ShopScene.roomCentre(h.room),k=4.2;
      const dx=(goal.x-anchor.x)/k,dy=(goal.y-anchor.y)/k;
      const u=Math.min(1,(t%2)/1.3),e=u*u*(3-2*u),pointer={x:anchor.x-dx*e,y:anchor.y-dy*e};
      const kind=(h.queue===undefined?s.bench[h.bench]:s.queues[h.queue][0])?.kind;
      if(u>.6)ShopScene.drawSling(ctx,s,{...target.source,kind,anchor,pointer});
      handAt(pointer.x,pointer.y-10,0);
    }
    // Джерело пострілу (рогатка черги або посудина на лавці): палець тягне його назад; клавіатура — вибір кімнати кнопками.
    function hit(id,label,r,act,disabled,source,keyboardOnly=false){
      active.add(id);rects.set(id,r);
      if(source){
        const anchor=source.queue!==undefined?{x:ShopScene.laneX(source.queue),y:ShopScene.CRADLE}:{x:r.x+r.w/2,y:r.y+r.h/2};
        slingTargets.set(id,{r,source,anchor,disabled:!!disabled||game.phase!=="playing"});
        act=()=>selectKeyboardSource(id);
      }
      let b=buttons.get(id);
      if(!b){b=document.createElement("button");b.className="hit";buttons.set(id,b);controls.append(b);}
      b.classList.toggle("keyboard-hit",!!source||keyboardOnly);
      b.hidden=false;b.disabled=!!disabled||game.phase!=="playing";
      b.setAttribute("aria-label",label);b.onclick=act;
      if(source)b.setAttribute("aria-pressed",String(keyboardSource?.id===id));
      b.style.left=`${r.x/9}%`;b.style.top=`${r.y/ShopScene.height*100}%`;b.style.width=`${r.w/9}%`;b.style.height=`${r.h/ShopScene.height*100}%`;
    }
    const sourceBall=(s,source)=>source.queue===undefined?s.bench[source.bench]:s.queues[source.queue][0];
    function selectKeyboardSource(id){
      const t=slingTargets.get(id);
      if(!t||t.disabled||!overlay.hidden)return;
      keyboardSource={id,ball:sourceBall(game.session,t.source)};aim=null;draw();
      buttons.get([...active].find(key=>key.startsWith("keyboard-")))?.focus();
    }
    function drawKeyboardTargets(s){
      const t=slingTargets.get(keyboardSource?.id);
      if(!t||t.disabled||sourceBall(s,t.source)!==keyboardSource.ball){keyboardSource=null;return;}
      const fromQueue=t.source.queue!==undefined,ball=keyboardSource.ball;
      for(const id of ["UL","UR","LL","LR"]){
        const m=s.machines.find(x=>x.room===id),takes=!!m?.accepts(ball.kind);
        if(!fromQueue&&!takes)continue;
        const r=ShopScene.room(id);
        ctx.save();ctx.lineWidth=7;ctx.strokeStyle=takes?"#fff3a0":"#e9603f";ctx.setLineDash([14,10]);ctx.beginPath();ctx.roundRect(r.x,r.y,r.w,r.h,34);ctx.stroke();ctx.restore();
        hit(`keyboard-${id}`,`${takes?"Вистрілити":"Промах"}: ${LABEL[m?.id]||id}`,r,()=>{
          const source=t.source,id0=keyboardSource.id;keyboardSource=null;buttons.get(id0)?.focus();
          command("fling",{source,room:id,path:{from:t.anchor,to:ShopScene.roomCentre(id)}});
        },false,null,true);
      }
    }
    for(const parent of [$("levels"),$("dialog-levels")])levels.forEach((lv,i)=>{
      const b=document.createElement("button");b.onclick=()=>select(i);parent.append(b);levelButtons.push({b,i,lv});
    });
    function setAction(id,text,action,hidden=false){
      const b=$(id);b.textContent=text;b.onclick=action;b.hidden=hidden;
    }
    // Картка цілей: що зробити (продукти й кількість), за що зірки, а на рівні з першим ланцюжком — навчання процесу.
    // Рівень 1 — лише картинки й числа: час, продукти мінімуму, пороги зірок, цінність продуктів.
    const pictorialGoals=i=>i===0;
    const clockText=t=>`${String(Math.floor(t/60)).padStart(2,"0")}:${String(Math.round(t%60)).padStart(2,"0")}`;
    function renderGoals(s,lv,i){
      const box=$("dialog-goals"),bonus=lv.bonus||[];box.textContent="";
      const add=(tag,cls,text,parent=box)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(text!==undefined)el.textContent=text;parent.append(el);return el;};
      const icon=(name,alt,parent)=>{const img=document.createElement("img");img.src=ShopScene.asset(name);img.alt=alt;parent.append(img);return img;};
      const FILE={Infusion:"infusion",Cream:"cream",Powder:"powder",Gel:"gel",Lotion:"lotion",Scrub:"scrub"};
      const pictorial=pictorialGoals(i);
      if(pictorial){
        const time=add("p","goals-title goal-time");time.setAttribute("aria-label",`Час зміни ${s.shift} с`);
        icon("clock","",time);add("b","",clockText(s.shift),time);
      }else add("p","goals-title",`Ціль зміни: за ${s.shift} с зробіть`);
      const row=add("div","goal-row");
      for(const [kind,n] of Object.entries(s.quota)){
        const item=add("div","goal-item",undefined,row);
        icon(FILE[kind],LABEL[kind],item);
        add("b","",`×${n}`,item);if(!pictorial)add("span","",LABEL[kind],item);
      }
      if(pictorial){
        const stars=add("div","goal-row goal-star-row");stars.setAttribute("aria-label","Зірки за цінність вітрини");
        add("span","goal-star","★",stars);
        bonus.slice(0,2).forEach((v,j)=>{const t=add("span","goal-star",undefined,stars);add("span","",j?"★★★":"★★",t);add("b","",String(v),t);});
        const values=add("div","goal-row goal-value-row");values.setAttribute("aria-label","Цінність продуктів");
        for(const k of ShopScene.levelProducts(s)){const v=add("span","goal-value",undefined,values);icon(FILE[k],LABEL[k],v);add("b","",String(s.values[k]),v);}
        return;
      }
      const stars=add("ul","goal-stars");
      add("li","",`★ виконати мінімум — рівень пройдено`,stars);
      if(bonus[0]!==undefined)add("li","",`★★ цінність вітрини ${bonus[0]}`,stars);
      if(bonus[1]!==undefined)add("li","",`★★★ цінність вітрини ${bonus[1]}`,stars);
      add("p","goal-values","Цінність: "+ShopScene.levelProducts(s).map(k=>`${LABEL[k]} ${s.values[k]}`).join(" · "));
      const chain=i===CHAIN_LEVEL&&chainOf(s);
      if(chain){
        const k=LABEL[chain.kind],c=LABEL[chain.consumer.product];
        add("p","goals-title",`Новий крок: ${k} у рецепті`);
        const how=add("ul","goal-how goal-steps");
        const step=(icon,text)=>{const li=add("li","",undefined,how);if(icon){const img=document.createElement("img");img.src=ShopScene.asset(icon);img.alt="";li.append(img);}else add("span","goal-icon","↺",li);add("span","",text,li);};
        const file={Infusion:"infusion",Cream:"cream",Powder:"powder",Gel:"gel",Lotion:"lotion",Scrub:"scrub"};
        step(file[chain.kind],`${k[0].toUpperCase()+k.slice(1)} тепер у рецепті «${c}»: його силует стоїть у машині «${LABEL[chain.consumer.id]}». Значок біля силуету показує, звідки він береться, — ${CORNER[chain.producer.room]} кут, машина «${LABEL[chain.producer.id]}».`);
        step("funnel",`Готовий ${k} стає на лавку. Перший шлях — значок лійки: розлити в баночку на вітрину.`);
        step(null,`Другий шлях — відтягнути саму колбу, як ресурс у рогатці, і вистрілити в кімнату «${LABEL[chain.consumer.id]}» на ${c}.`);
      }
    }
    function dialog(){
      const state=screen==="map"?"map":game.phase,s=game.session,i=game.index;
      const key=`${state}-${i}-${s.result}-${s.revivesLeft}`;
      if(overlay.dataset.state===key)return;
      const wasHidden=overlay.hidden;
      overlay.dataset.state=key;overlay.hidden=state==="playing";
      controls.inert=!overlay.hidden;document.querySelector(".header").inert=!overlay.hidden;
      document.querySelector(".help").inert=!overlay.hidden;
      if(overlay.hidden){if(focusBeforeDialog?.isConnected&&!focusBeforeDialog.disabled&&!focusBeforeDialog.hidden)focusBeforeDialog.focus();return;}
      if(wasHidden)focusBeforeDialog=document.activeElement;
      $("dialog-levels").hidden=state!=="map";
      $("dialog-goal").hidden=true;$("dialog-goals").hidden=state!=="ready";
      const pictorial=state==="ready"&&pictorialGoals(i);
      $("dialog-copy").hidden=pictorial;$("save-note").hidden=pictorial;
      $("dialog-guide").hidden=state!=="paused";
      $("dialog-map").hidden=state==="map"||demoMode;
      $("dialog-kicker").textContent=`COSMETIC WORKSHOP · ${i+1} / ${levels.length}`;
      const bonus=levels[i].bonus||[];
      const quota=Object.entries(s.quota).map(([k,n])=>`${LABEL[k]} ${n}`).join(", ");
      $("dialog-goal").textContent=`Мінімум за ${s.shift} с: ${quota} — це перша зірка. Можна більше: за цінність ${bonus.join(" і ")} — друга й третя. ${ShopScene.levelProducts(s).map((k,j)=>{const t=`${LABEL[k]} ${s.values[k]}`;return j?t:t[0].toUpperCase()+t.slice(1);}).join(" · ")}.`;
      renderGoals(s,levels[i],i);
      $("dialog-guide").textContent="Відтягніть ресурс у рогатці вниз і відпустіть — він полетить у підсвічену кімнату. Не та кімната — промах: ресурс повернеться кільцем і жолобом у кінець своєї черги. Готові продукти кільце везе на лавку."+(s.autoPour?" Тут баночки стають на вітрину самі.":" Значок лійки — на вітрину; посудину теж можна вистрілити в кімнату, якій вона потрібна.");
      if(state==="ready"){
        $("dialog-title").textContent=levels[i].title;
        $("dialog-copy").textContent=levels[i].slingshotHint||levels[i].hint;   // рогатки: окремий текст без кільця
        setAction("dialog-primary",demoMode&&autoplay?"Дивитися роботу":"Грати",start);
        setAction("dialog-secondary","",null,true);
      }else if(state==="paused"){
        $("dialog-title").textContent="Перепочинок";
        $("dialog-copy").textContent="Лавка на паузі. Час зміни не спливає.";
        setAction("dialog-primary","Продовжити",start);
        setAction("dialog-secondary","Почати заново",restart);
      }else if(state==="map"){
        $("dialog-title").textContent="Рівні лавки";
        $("dialog-copy").textContent=game.finished?"Усі рівні пройдено. Можна зіграти будь-який ще раз.":"Пройдіть рівень, щоб відкрити наступний. До відкритих можна повернутися.";
        setAction("dialog-primary","Повернутися",()=>{screen="";draw();});
        setAction("dialog-secondary","",null,true);
      }else{
        const final=i===levels.length-1,passed=game.passed,stars=s.stars;
        const counts=PRODUCTS.map(k=>[k,s.vitrine.filter(b=>b.kind===k).length]).filter(([,n])=>n);
        const lacking=Object.entries(s.missing).map(([k,n])=>`${LABEL[k]} ×${n}`).join(", ");
        const lost=s.lost;
        $("dialog-kicker").textContent=lost&&s.nearMiss?"МАЙЖЕ ВИЙШЛО!":$("dialog-kicker").textContent;
        $("dialog-title").textContent=passed?`Зміну закрито · ${"★".repeat(stars)}${"☆".repeat(3-stars)}`:"Зміна не вдалася";
        $("dialog-copy").textContent=passed?(final?"Усі зміни пройдено. Готові баночки чекають на клієнтів.":`Рівень «${levels[i].title}» пройдено. Наступний уже відкритий.`):`Не вистачило: ${lacking}.${s.nearMiss?" Зовсім трохи!":""} Раніше стріляйте в потрібні цехи; настій можна вистрілити з лавки в кімнату крему.`;
        $("dialog-goal").hidden=false;
        $("dialog-goal").textContent=`Цінність ${s.value} · баночок ${s.vitrine.length}${counts.length?": "+counts.map(([k,n])=>`${LABEL[k]} ×${n}`).join(", "):""} · найкраще ${game.best[i]}`;
        const toClients=()=>{$("dialog-copy").textContent="Розподіл баночок по клієнтах — наступний етап гри, він ще в розробці.";};
        if(demoMode){
          setAction("dialog-primary","Повторити показ",()=>{autoplay=true;restart();});
          setAction("dialog-secondary","Зіграти самостійно",()=>{autoplay=false;restart();});
        }else if(passed){
          setAction("dialog-primary",final?"Вибрати рівень":"Наступний рівень",final?showMap:()=>{if(game.next()){screen="";draw();}});
          setAction("dialog-secondary","До клієнтів",toClients);
        }else{
          // V1 placeholder: revive is free; a rewarded ad / IAP would be offered here later.
          if(s.canRevive){
            setAction("dialog-primary",`+${REVIVE_TIME} с`,revive);
            setAction("dialog-secondary","Ще раз",restart);
          }else{
            setAction("dialog-primary","Ще раз",restart);
            setAction("dialog-secondary","",null,true);
          }
        }
        $("dialog-map").hidden=final&&passed;
      }
      $("save-note").textContent=demoMode?"Пробний запуск · прогрес кампанії не змінюється":game.storageAvailable?`Прогрес збережено · відкрито ${game.unlocked} із ${levels.length}`:"Збереження недоступне. Прогрес тримається до закриття сторінки.";
      $("dialog-primary").focus();
    }
    function draw(){
      const s=game.session,i=game.index;
      if(demoMode){
        $("demo-status").textContent=autoplay?"Автопоказ · чотири цехи працюють разом":"Ви керуєте · чотири цехи";
        $("demo-control").textContent=autoplay?"Грати самостійно":"Увімкнути автопоказ";
      }
      if(coachSession!==s){coachSession=s;coach.reset();tourDone=false;}
      // Guide: level 1 starts straight into action, no intro screen.
      if(aim&&sourceBall(s,aim)!==aim.ball)aim=null;
      const shot=aim&&ShopScene.slingAim(s,aim);
      ShopScene.drawBackground(ctx,sceneryFor(s));active=new Set();slingTargets.clear();
      ShopScene.render(ctx,s,hit,command,aim&&{...aim,band:shot.band});
      if(aim)ShopScene.drawSling(ctx,s,aim);
      if(keyboardSource)drawKeyboardTargets(s);
      drawHand();
      for(const [id,b]of buttons)if(!active.has(id))b.hidden=true;
      $("title").textContent=`${i+1}. ${levels[i].title}`;
      $("previous").disabled=i===0;$("next").disabled=i+1>=game.unlocked;
      $("pause").disabled=game.phase!=="playing";
      for(const {b,i:j,lv}of levelButtons){
        const locked=j>=game.unlocked,done=j<game.completed;
        b.disabled=locked;b.textContent=b.parentElement.id==="levels"?`${j+1}${done?" ✓":locked?" ·":""}`:`${j+1}. ${lv.title} ${done?"✓":locked?"· закрито":""}`;
        b.setAttribute("aria-label",`Рівень ${j+1}: ${lv.title}${locked?", закрито":done?", пройдено":""}`);
        b.setAttribute("aria-pressed",String(j===i));
      }
      const progress=`Рівень ${i+1} із ${levels.length} · вітрина ${s.vitrine.length} · цінність ${s.value} · на кільці ${s.belt.length}/${CAP} · повертаються ${s.misses.length+s.chutes.length}`;
      if($("progress").textContent!==progress)$("progress").textContent=progress;
      const status=`${game.phase==="paused"?"Пауза":s.result==="finished"?(s.lost?"Зміна не вдалася":"Зміну закрито"):game.phase==="ready"?"Готові до старту":"Граємо"}. Цінність ${s.value}, залишок ${Math.ceil(s.timeLeft)} с.`;
      if($("status").textContent!==status)$("status").textContent=status;
      dialog();
    }
    $("restart").onclick=restart;$("pause").onclick=pause;$("dialog-map").onclick=showMap;
    $("previous").onclick=()=>select(game.index-1);$("next").onclick=()=>select(game.index+1);
    window.addEventListener("keydown",e=>{
      if(e.repeat||e.ctrlKey||e.metaKey||e.altKey)return;
      if(e.key==="Tab"&&!overlay.hidden){
        const focusable=[...overlay.querySelectorAll("button:not([hidden]):not(:disabled)")].filter(b=>!b.closest("[hidden]"));
        const first=focusable[0],last=focusable[focusable.length-1];
        if(e.shiftKey&&document.activeElement===first){last.focus();e.preventDefault();}
        else if(!e.shiftKey&&document.activeElement===last){first.focus();e.preventDefault();}return;
      }
      if(e.key==="Escape"||e.code==="Space"){
        if(e.code==="Space"&&e.target.closest("button,summary"))return;
        e.preventDefault();if(screen==="map"){screen="";draw();}else if(game.phase==="playing")pause();else if(game.phase==="paused")start();return;
      }
      if(e.key.toLowerCase()==="r"&&overlay.hidden){e.preventDefault();restart();return;}
      if(e.key>="1"&&e.key<="4"&&overlay.hidden&&game.phase==="playing"){selectKeyboardSource(`queue-${+e.key-1}`);e.preventDefault();}
    });
    // Жест рогатки: натиснути на ресурс у рогатці (чи посудину на лавці), відтягнути вниз, відпустити.
    const board=$("board");
    const boardPoint=e=>{const b=cv.getBoundingClientRect();return {x:(e.clientX-b.left)*ShopScene.width/b.width,y:(e.clientY-b.top)*ShopScene.height/b.height};};
    board.addEventListener("pointerdown",e=>{
      if(game.phase!=="playing"||!overlay.hidden||aim||e.button!==0||!e.isPrimary||demoMode&&autoplay)return;
      const p=boardPoint(e);
      for(const t of slingTargets.values()){
        const r=t.r,pad=18;
        if(t.disabled||p.x<r.x-pad||p.x>r.x+r.w+pad||p.y<r.y-pad||p.y>r.y+r.h+pad)continue;
        keyboardSource=null;
        aim={...t.source,ball:sourceBall(game.session,t.source),anchor:t.anchor,pointer:t.anchor,start:p,pointerId:e.pointerId};
        aim.offset={x:p.x-t.anchor.x,y:p.y-t.anchor.y};
        try{board.setPointerCapture(e.pointerId);}catch{/* Synthetic or finished pointer: plain events still arrive. */}
        e.preventDefault();draw();return;
      }
    },{capture:true});
    board.addEventListener("pointermove",e=>{
      if(!aim||e.pointerId!==aim.pointerId)return;
      const p=boardPoint(e);aim.pointer={x:p.x-aim.offset.x,y:p.y-aim.offset.y};e.preventDefault();
    });
    const release=(e,cancel)=>{
      if(!aim||e.pointerId!==aim.pointerId)return;
      const a=aim;aim=null;
      if(cancel||game.phase!=="playing")return;
      const p=boardPoint(e);a.pointer={x:p.x-a.offset.x,y:p.y-a.offset.y};
      const shot=ShopScene.slingAim(game.session,a);
      if(!shot.ready)return;   // короткий відтяг або вгору — постріл скасовано
      const source=a.queue!==undefined?{queue:a.queue}:{bench:a.bench};
      command("fling",{source,room:shot.room,path:{from:shot.from,to:shot.to}});
    };
    board.addEventListener("pointerup",e=>release(e,false));
    board.addEventListener("pointercancel",e=>release(e,true));
    board.addEventListener("lostpointercapture",e=>release(e,true));
    document.addEventListener("visibilitychange",()=>{last=performance.now();if(document.hidden&&game.phase==="playing")pause();});
    window.addEventListener("blur",()=>{if(game.phase==="playing")pause();});
    draw();
    function frame(now){const dt=Math.max(0,Math.min(.05,(now-last)/1000));last=now;if(game.phase==="playing")coach.tick(dt);if(!document.hidden){if(demoMode&&autoplay)ShopDemo.advance(game,dt);else game.advance(dt);}draw();requestAnimationFrame(frame);}
    requestAnimationFrame(frame);
  }catch(error){$("title").textContent="Не вдалося відкрити лавку";overlay.hidden=true;const el=$("error");el.hidden=false;el.textContent=error.message;console.error(error);}
})();
