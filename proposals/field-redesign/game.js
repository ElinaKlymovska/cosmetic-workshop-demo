/* Керування новим полем: жест рогатки, рука-підказка, вікна паузи, рівнів і результату.
   ?open — усі рівні відкриті, прогрес не зберігається; ?demo — те саме з автогрою бота; ?level=N — стартовий рівень. */
(async () => {
  const $ = id => document.getElementById(id);
  const cv = $("cv"), ctx = cv.getContext("2d"), board = $("board"), overlay = $("overlay"), controls = $("controls");
  const params = new URLSearchParams(location.search), demo = params.has("demo"), open = demo || params.has("open");
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const W = FieldScene.W, H = FieldScene.H;
  let game, last = performance.now(), screen = "", aim = null, keyboard = null, focusBeforeDialog = null;
  let nudge = null, epilogue = 0, felt = null;
  let autoplay = demo, tourDone = false, tour = false, coachSession = null, botNext = 0;
  const coach = new FieldBot.Coach(), buttons = new Map();
  try {
    const [levels] = await Promise.all([fetch("levels.json", { cache: "no-store" }).then(r => { if (!r.ok) throw new Error("Could not load levels"); return r.json(); }), FieldScene.load()]);
    let storage; try { storage = window.localStorage; } catch { /* Без сховища гра триває до закриття сторінки. */ }
    game = new ShopCampaign(levels, open ? null : storage, { Session: FieldSession, storageKey: "CosmeticWorkshop.FieldProgress.v1" });
    if (open) { game.completed = levels.length - 1; game.load(Math.max(0, Math.min(levels.length - 1, (+params.get("level") || 1) - 1))); }

    function fit() {
      const s = Math.min(3, Math.max(1, Math.ceil(board.clientWidth * (window.devicePixelRatio || 1) / W * 2) / 2));
      FieldScene.setScale(s); cv.width = W * s; cv.height = H * s;
    }
    fit(); window.addEventListener("resize", fit);

    const select = i => { if (game.load(i)) { screen = ""; reset(); } };
    const start = () => { game.start(); screen = ""; last = performance.now(); };
    const restart = () => { game.restart(); screen = ""; reset(); };
    const reset = () => { aim = null; keyboard = null; last = performance.now(); };
    const pause = () => { aim = null; keyboard = null; game.pause(); screen = ""; };
    const showMap = () => { aim = null; keyboard = null; game.pause(); screen = "map"; };
    const revive = () => {
      const tail = epilogue;
      if (!game.revive()) return;
      // Баночки, що дозаповнились після кінця зміни, не починають заповнюватися знову.
      for (const b of game.session.vitrine) b.shelved -= tail;
      epilogue = 0; screen = ""; last = performance.now();
    };
    const buzz = name => { if (!autoplay) FieldHaptics.buzz(name); };

    function command(source, target) {
      if (game.phase !== "playing") return;
      const s = game.session;
      coach.act(FieldBot.classify(s, source, target));
      if (source.prod) tourDone = true;
      game.command("fling", { source, room: target });
    }

    // Рука змахує від предмета в бік цілі, і ціль світиться; t — секунди від початку жесту.
    const ease = u => u * u * (3 - 2 * u);
    function handAim(s, source, target, t) {
      const a = FieldScene.anchorOf(source), p = FieldScene.pointerFor(s, source, target), u = Math.min(1, t / 1.3), e = ease(u);
      return { source, target, pointer: { x: a.x + (p.x - a.x) * e, y: a.y + (p.y - a.y) * e } };
    }
    function drawHand(p) {
      const k = FieldScene.scale;
      ctx.save(); ctx.setTransform(k, 0, 0, k, 0, 0); ctx.translate(p.x + 4, p.y + 6); ctx.scale(.42, .42); ctx.lineJoin = "round";
      ctx.strokeStyle = "#1B2566"; ctx.lineWidth = 7; ctx.fillStyle = "#fff";
      ctx.beginPath(); ctx.roundRect(-38, 44, 76, 72, 26); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.roundRect(-14, 0, 28, 86, 14); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.roundRect(-33, 48, 66, 64, 22); ctx.fill();
      ctx.restore();
    }
    const TOUR = 2.4;
    // Підказка на цей кадр: приціл руки або null. На рівні з ланцюжком, коли продукт уперше стоїть у золотій рогатці
    // й кімната його бере, час стоїть, а рука по черзі показує обидва шляхи: у кімнату й на вітрину.
    function hint(s, now) {
      tour = false;
      if (autoplay || game.phase !== "playing" || aim || keyboard) return null;
      const tutorial = FieldBot.eligible(game.index, open ? 0 : game.completed);
      const head = s.prod[0], consumer = head && s.machines.find(m => m.accepts(head.kind));
      if (tutorial && !tourDone && consumer && !s.flights.length) {
        tour = true;
        const t = now % (2 * TOUR);
        return t < TOUR ? handAim(s, { prod: true }, { room: consumer.index }, t) : handAim(s, { prod: true }, { shelf: true }, t - TOUR);
      }
      const h = FieldBot.hint(s, tutorial, coach);
      return h ? handAim(s, h.source, h.target, now % 2.1) : null;
    }

    // Кнопки поверх поля для клавіатури й читачів екрана: рогатка, потім ціль.
    const seen = new Set();
    function hit(id, label, r, act, disabled) {
      seen.add(id);
      let b = buttons.get(id);
      if (!b) { b = document.createElement("button"); b.className = "hit"; buttons.set(id, b); controls.append(b); }
      b.hidden = false; b.disabled = !!disabled || game.phase !== "playing";
      b.setAttribute("aria-label", label); b.onclick = act;
      b.style.left = `${r.x / W * 100}%`; b.style.top = `${r.y / H * 100}%`; b.style.width = `${r.w / W * 100}%`; b.style.height = `${r.h / H * 100}%`;
      return b;
    }
    function selectSource(id) {
      const src = FieldScene.sources(game.session).find(x => x.id === id);
      if (!src?.ball || game.phase !== "playing" || !overlay.hidden) return;
      keyboard = { id, source: src.source, ball: src.ball }; aim = null;
    }
    function syncButtons(s) {
      seen.clear();
      for (const src of FieldScene.sources(s)) {
        const name = src.source.prod ? "Product slingshot" : `Slingshot ${src.source.queue + 1}`;
        hit(src.id, src.ball ? `${name}: ${LABEL[src.ball.kind]}` : `${name}: empty`, src.rect, () => selectSource(src.id), !src.ball)
          .setAttribute("aria-pressed", String(keyboard?.id === src.id));
      }
      if (keyboard && s.line(keyboard.source)[0] !== keyboard.ball) keyboard = null;
      if (keyboard) for (const t of FieldScene.targets(s, keyboard.source)) {
        const m = s.machines[t.target.room], id = "target-" + (m ? m.index : t.target.back ? "back" : "shelf");
        const label = m ? `Shoot: ${LABEL[m.product]} room` : t.target.back ? "Send to the back of the line" : "Shoot: showcase";
        const first = !buttons.get(id) || buttons.get(id).hidden;
        const b = hit(id, label, t.rect, () => {
          if (!keyboard) return;
          const { source, id } = keyboard; keyboard = null;
          command(source, t.target); buttons.get(id)?.focus();
        });
        if (first && t === FieldScene.targets(s, keyboard.source)[0]) b.focus();
      }
      for (const [id, b] of buttons) if (!seen.has(id)) b.hidden = true;
    }

    const STAR = '<svg class="star$ON" style="--i:$I" viewBox="-15 -15 30 30"><path d="M0-13L3.8-4.6 13-3.6 6.1 2.6 8 11.6 0 7-8 11.6-6.1 2.6-13-3.6-3.8-4.6Z"/></svg>';
    function showReward(s, stars, items, lost, best, label) {
      const box = $("dialog-reward");
      box.hidden = false; box.setAttribute("aria-label", label); box.classList.toggle("lost", lost);
      box.innerHTML = `<div class="stars">${[0, 1, 2].map(k => STAR.replace("$ON", k < stars ? " on" : "").replace("$I", k)).join("")}</div>` +
        (lost ? "" : `<span class="value">0</span><span class="best">Best ${best}</span>`) +
        `<div class="items">${items.map(([k, n], j) => `<span class="chip${lost ? " lack" : ""}" style="--j:${j}"><img src="${FieldScene.src(k)}" alt="">×${n}</span>`).join("")}</div>`;
      const value = box.querySelector(".value"); if (!value) return;
      if (reducedMotion.matches) { value.textContent = s.value; return; }
      const from = performance.now() + 250 + stars * 300, step = now => {
        if (!value.isConnected) return;
        const u = Math.max(0, Math.min(1, (now - from) / 700)); value.textContent = Math.round(s.value * (1 - (1 - u) ** 3));
        if (u < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    }
    function setAction(id, label, action, hidden = false) { const b = $(id); b.textContent = label; b.onclick = action; b.hidden = hidden; }
    const mapButtons = levels.map((lv, i) => { const b = document.createElement("button"); b.onclick = () => select(i); $("dialog-levels").append(b); return b; });
    function dialog() {
      const s = game.session, i = game.index, state = screen === "map" ? "map" : FieldScene.settling(s, epilogue) ? "playing" : game.phase;
      const key = `${state}-${i}-${s.result}-${s.revivesLeft}`;
      if (overlay.dataset.state === key) return;
      const wasHidden = overlay.hidden;
      overlay.dataset.state = key; overlay.hidden = state === "playing";
      controls.inert = !overlay.hidden; $("map").inert = $("pause").inert = !overlay.hidden;
      if (overlay.hidden) { if (focusBeforeDialog?.isConnected && !focusBeforeDialog.disabled && !focusBeforeDialog.hidden) focusBeforeDialog.focus(); return; }
      if (wasHidden) focusBeforeDialog = document.activeElement;
      $("dialog-levels").hidden = state !== "map"; $("dialog-reward").hidden = true; $("dialog-map").hidden = state === "map";
      $("dialog-kicker").textContent = `LEVEL ${i + 1} / ${levels.length}`;
      if (state === "paused") {
        $("dialog-title").textContent = "Paused";
        setAction("dialog-primary", "Resume", start); setAction("dialog-secondary", "Restart", restart);
      } else if (state === "map") {
        $("dialog-title").textContent = "Levels";
        mapButtons.forEach((b, j) => {
          const locked = j >= game.unlocked, done = j < game.completed && !open;
          b.disabled = locked; b.textContent = `${j + 1}. ${levels[j].title}${done ? " ✓" : ""}`;
          b.setAttribute("aria-label", `Level ${j + 1}: ${levels[j].title}${locked ? ", locked" : done ? ", completed" : ""}`); b.setAttribute("aria-pressed", String(j === i));
        });
        setAction("dialog-primary", "Back", () => { screen = ""; if (game.phase === "paused") start(); }, game.phase === "result");
        setAction("dialog-secondary", "", null, true);
      } else {
        buzz(game.passed ? "win" : "lose");
        const final = i === levels.length - 1, passed = game.passed, stars = s.stars;
        const counts = PRODUCTS.map(k => [k, s.count(k)]).filter(([, n]) => n);
        if (s.lost && s.nearMiss) $("dialog-kicker").textContent = "SO CLOSE!";
        $("dialog-title").textContent = passed ? (final ? "All shifts complete!" : "Shift complete") : "Shift failed";
        showReward(s, stars, passed ? counts : Object.entries(s.missing), !passed, game.best[i],
          passed ? `${stars} of 3 stars. Value ${s.value}, best ${game.best[i]}. Jars: ${counts.map(([k, n]) => `${LABEL[k]} ×${n}`).join(", ")}.`
            : `No stars. Missing: ${Object.entries(s.missing).map(([k, n]) => `${LABEL[k]} ×${n}`).join(", ")}.`);
        if (passed) {
          setAction("dialog-primary", final ? "Levels" : "Next level", final ? showMap : () => { if (game.next()) { reset(); start(); } });
          setAction("dialog-secondary", "Replay", restart);
        } else if (s.canRevive) {
          // Заглушка: продовження безплатне; пізніше тут буде реклама з винагородою.
          setAction("dialog-primary", `+${REVIVE_TIME} s`, revive); setAction("dialog-secondary", "Retry", restart);
        } else { setAction("dialog-primary", "Retry", restart); setAction("dialog-secondary", "", null, true); }
        $("dialog-map").hidden = final && passed;
      }
      [...overlay.querySelectorAll("button")].find(b => !b.hidden && !b.closest("[hidden]"))?.focus();
    }

    function draw(now) {
      const s = game.session, t = now / 1000;
      if (coachSession !== s) { coachSession = s; coach.reset(); tourDone = false; botNext = 0; nudge = null; epilogue = 0; }
      const feel = FieldHaptics.snapshot(s);
      buzz(FieldHaptics.between(felt, feel)); felt = feel;
      // Без картки перед рівнем: рівень стартує одразу, навчання — рукою на полі.
      if (game.phase === "ready" && screen !== "map") game.start();
      if (aim && s.line(aim.source)[0] !== aim.ball) aim = null;
      const ghost = hint(s, t);
      FieldScene.render(ctx, s, t, aim || ghost, { nudge, epilogue });
      if (ghost) drawHand(ghost.pointer);
      syncButtons(s);
      $("pause").disabled = game.phase !== "playing";
      const status = `${game.phase === "paused" ? "Paused" : s.result === "finished" ? (s.lost ? "Shift failed" : "Shift complete") : "Playing"}. Level ${game.index + 1}: ${levels[game.index].title}. Value ${s.value}, ${s.stars} of 3 stars, ${Math.ceil(s.timeLeft)} s left.`;
      if ($("status").textContent !== status) $("status").textContent = status;
      dialog();
    }

    // Автогра: бот приймає одне рішення на 0,8 с ігрового часу тими самими командами, що й гравець.
    function botStep(dt) {
      for (let left = dt; left > 1e-9 && game.phase === "playing"; left -= 0.01) {
        const s = game.session;
        if (s.time + 1e-9 >= botNext) {
          const a = FieldBot.choose(FieldBot.observe(s));
          if (a) { game.command("fling", { source: a.source, room: a.target }); botNext = s.time + 0.8; }
        }
        game.advance(Math.min(0.01, left));
      }
    }

    $("pause").onclick = pause; $("map").onclick = showMap; $("dialog-map").onclick = showMap;
    window.addEventListener("keydown", e => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "Tab" && !overlay.hidden) {
        const focusable = [...overlay.querySelectorAll("button:not([hidden]):not(:disabled)")].filter(b => !b.closest("[hidden]"));
        const first = focusable[0], end = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) { end.focus(); e.preventDefault(); }
        else if (!e.shiftKey && document.activeElement === end) { first.focus(); e.preventDefault(); }
        return;
      }
      if (e.key === "Escape" || e.code === "Space") {
        if (e.code === "Space" && e.target.closest("button")) return;
        e.preventDefault();
        if (keyboard) keyboard = null; else if (screen === "map") { screen = ""; if (game.phase === "paused") start(); } else if (game.phase === "playing") pause(); else if (game.phase === "paused") start();
        return;
      }
      if (e.key.toLowerCase() === "r" && overlay.hidden) { e.preventDefault(); restart(); return; }
      if (e.key >= "1" && e.key <= "5" && overlay.hidden && game.phase === "playing") { selectSource(e.key === "5" ? "prod" : `queue-${+e.key - 1}`); e.preventDefault(); }
    });

    // Жест рогатки: натиснути на предмет, змахнути в бік цілі, відпустити. Повернути палець на місце — скасувати.
    const point = e => { const b = cv.getBoundingClientRect(); return { x: (e.clientX - b.left) * W / b.width, y: (e.clientY - b.top) * H / b.height }; };
    board.addEventListener("pointerdown", e => {
      if (game.phase !== "playing" || !overlay.hidden || aim || e.button !== 0 || !e.isPrimary || autoplay) return;
      const p = point(e);
      for (const src of FieldScene.sources(game.session)) {
        const r = src.rect;
        if (!src.ball || p.x < r.x || p.x > r.x + r.w || p.y < r.y || p.y > r.y + r.h) continue;
        keyboard = null;
        aim = { source: src.source, ball: src.ball, pointer: { ...src.anchor }, offset: { x: p.x - src.anchor.x, y: p.y - src.anchor.y }, pointerId: e.pointerId };
        try { board.setPointerCapture(e.pointerId); } catch { /* Штучний вказівник: звичайні події однаково надходять. */ }
        nudge = null; buzz("touch"); e.preventDefault(); return;
      }
      // Дотик, який нічого не запускає, теж має відповідь; кнопки HUD відповідають своїм вікном.
      if (e.target.closest("button")) return;
      nudge = { at: FieldScene.touchAt(game.session, p), point: p, time: performance.now() / 1000 }; buzz("blocked");
    }, { capture: true });
    board.addEventListener("pointermove", e => {
      if (!aim || e.pointerId !== aim.pointerId) return;
      const p = point(e); aim.pointer = { x: p.x - aim.offset.x, y: p.y - aim.offset.y }; e.preventDefault();
    });
    const release = (e, cancel) => {
      if (!aim || e.pointerId !== aim.pointerId) return;
      const a = aim; aim = null;
      if (cancel || game.phase !== "playing") return;
      const p = point(e), shot = FieldScene.aimAt(game.session, a.source, { x: p.x - a.offset.x, y: p.y - a.offset.y });
      if (shot.target) { buzz("shot"); command(a.source, shot.target.target); }   // палець повернувся на місце — постріл скасовано
    };
    board.addEventListener("pointerup", e => release(e, false));
    board.addEventListener("pointercancel", e => release(e, true));
    board.addEventListener("lostpointercapture", e => release(e, true));
    // Автопауза лише після першого пострілу: до нього годинник не йде.
    const autoPause = () => { if (game.autoPausable && !autoplay) pause(); };
    document.addEventListener("visibilitychange", () => { last = performance.now(); if (document.hidden) autoPause(); });
    window.addEventListener("blur", autoPause);

    function frame(now) {
      const dt = Math.max(0, Math.min(.05, (now - last) / 1000)); last = now;
      if (game.phase === "playing") coach.tick(dt);
      if (!document.hidden) { if (autoplay) botStep(dt); else if (!tour) game.advance(dt); }
      if (game.phase === "result") epilogue += dt;
      draw(now);
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
    // Для перевірок із консолі.
    window.fieldGame = { get game() { return game; }, command };
  } catch (error) { overlay.hidden = true; const el = $("error"); el.hidden = false; el.textContent = error.message; console.error(error); }
})();
