/* Малювання нового поля на canvas за зафіксованим макетом (mock.html, 15.12.2026).
   Логічне поле 375×812: вітрина вгорі, кімнати-лотки, унизу п'ять рогаток в один ряд.
   Показує стан FieldSession; анімація нічого не вирішує: готовність і лічильники бере з рушія. */
const FieldScene = (() => {
  const W = 375, H = 812, SWIPE_MIN = 12, COCK_MAX = 24, HAND_SWIPE = 78;
  const T = { bg: "#2A3160", navy: "#1B2566", gold: "#FFC61A", ok: "#34C759", bad: "#FF4D6A", band: "#FF4D6A", wood: "#E8873A",
    c: { Aloe: "#41D15A", Chamomile: "#FFC61A", Lavender: "#A45CFF", Wax: "#FF7FB0", Gel: "#41D15A", Infusion: "#FFC61A", Powder: "#A45CFF", Cream: "#FF7FB0" } };
  const FONT = 'ui-rounded, "SF Pro Rounded", "Nunito", "Arial Rounded MT Bold", system-ui, sans-serif';
  const mix = (hex, to, t) => "#" + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - t) + to * t).toString(16).padStart(2, "0")).join("");
  const light = (c, t) => mix(c, 255, t), dark = (c, t) => mix(c, 0, t);
  const ease = u => u * u * (3 - 2 * u), clamp = (n, a = 0, b = 1) => Math.max(a, Math.min(b, n));

  // 3D-картинки з репозиторію: [шлях, ширина, висота, межі видимих пікселів].
  const R = "../reference-redraw/assets/", B = "../shop-bench-v1/assets/";
  const IMG = {
    Aloe: [R + "aloe.png", 1254, 1254, 89, 144, 1169, 1119], Chamomile: [R + "chamomile.png", 1254, 1254, 150, 219, 1105, 1053],
    Wax: [R + "light-cube.png", 1254, 1254, 245, 242, 1009, 1055], Lavender: ["lavender.png", 112, 112, 1, 1, 111, 111],
    Infusion: [R + "infusion-flask.png", 1254, 1254, 268, 118, 986, 1123], Gel: [R + "gel-glass.png", 1254, 1254, 160, 252, 1094, 1029],
    Powder: [B + "powder-tube.png", 910, 1728, 83, 119, 826, 1641], Cream: [R + "cream-glass.png", 1254, 1254, 167, 199, 1088, 1073],
    "room-Infusion": [B + "heating-room.png", 1254, 1254, 13, 51, 1241, 1205], "room-Gel": [B + "mixer-room.png", 1254, 1254, 15, 49, 1240, 1205],
    "room-Powder": [B + "mill-room.png", 1254, 1254, 15, 47, 1239, 1207], "room-Cream": [B + "emulsifier-room.png", 1254, 1254, 15, 47, 1239, 1207],
    "m-Infusion": [B + "heating-frame.png", 1254, 1254, 183, 8, 1160, 1243], "m-Gel": [B + "mixer-frame.png", 1254, 1254, 149, 43, 1067, 1238],
    "m-Powder": [B + "mill-frame.png", 1254, 1254, 146, 13, 1082, 1249], "m-Cream": [B + "emulsifier-frame.png", 1254, 1254, 194, 13, 1060, 1251],
    bench: [R + "holding-bench.png", 1774, 887, 76, 285, 1700, 675], tray: [R + "ingredient-tray.png", 1254, 1254, 266, 96, 987, 1154],
  };
  const images = {}, sprites = new Map();
  let scale = 2, version = "";
  function load(v = "") {
    version = v;
    return Promise.all(Object.entries(IMG).map(([key, [src]]) => new Promise((ok, fail) => {
      const im = new Image();
      im.onload = () => { images[key] = im; ok(); };
      im.onerror = () => fail(new Error("Could not load " + src));
      im.src = src + version;
    })));
  }
  const src = key => IMG[key][0] + version;
  function setScale(s) { if (s !== scale) { scale = s; sprites.clear(); statics.clear(); } }

  // Видима частина картинки, зменшена один раз до потрібного розміру.
  function sprite(key, bw, bh, stretch) {
    const id = `${key}|${bw}|${bh}|${stretch ? 1 : 0}`;
    let sp = sprites.get(id);
    if (sp) return sp;
    const [, , , x0, y0, x1, y1] = IMG[key], vw = x1 - x0, vh = y1 - y0;
    let kx = bw / vw, ky = bh / vh;
    if (!stretch) kx = ky = Math.min(kx, ky);
    const w = vw * kx, h = vh * ky, cv = document.createElement("canvas");
    cv.width = Math.max(1, Math.ceil(w * scale)); cv.height = Math.max(1, Math.ceil(h * scale));
    const c = cv.getContext("2d");
    c.imageSmoothingQuality = "high";
    c.drawImage(images[key], x0, y0, vw, vh, 0, 0, cv.width, cv.height);
    sp = { cv, w, h };
    sprites.set(id, sp);
    return sp;
  }
  function img(ctx, key, cx, cy, bw, bh, o = {}) {
    const sp = sprite(key, bw, bh, o.stretch);
    ctx.save();
    if (o.opacity != null) ctx.globalAlpha *= o.opacity;
    ctx.translate(cx, cy);
    if (o.rot) ctx.rotate(o.rot);
    if (o.k) ctx.scale(o.k, o.k);
    ctx.drawImage(sp.cv, -sp.w / 2, -sp.h / 2, sp.w, sp.h);
    ctx.restore();
  }
  function item(ctx, kind, cx, cy, r, o = {}) {
    if (!o.empty && !o.flat) {
      ctx.save(); ctx.globalAlpha *= .3; ctx.fillStyle = "#060A2A";
      ctx.beginPath(); ctx.ellipse(cx, cy + r * 1.02, r * .75, r * .16, 0, 0, 7); ctx.fill(); ctx.restore();
    }
    img(ctx, kind, cx, cy, r * 2.1, r * 2.1, { opacity: o.empty ? .38 : o.opacity, rot: o.rot, k: o.k });
  }
  function rr(ctx, x, y, w, h, r, fill, stroke, sw, alpha) {
    ctx.save();
    if (alpha != null) ctx.globalAlpha *= alpha;
    ctx.beginPath(); ctx.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2)));
    if (fill) { ctx.fillStyle = fill; ctx.fill(); }
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = sw; ctx.stroke(); }
    ctx.restore();
  }
  function vgrad(ctx, c, y, h) {
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, light(c, .45)); g.addColorStop(.5, c); g.addColorStop(1, dark(c, .2));
    return g;
  }
  function text(ctx, t, x, y, size, fill) {
    ctx.save(); ctx.font = `800 ${size}px ${FONT}`; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic"; ctx.fillStyle = fill;
    ctx.fillText(t, x, y); ctx.restore();
  }
  function dashRing(ctx, x, y, r, color, lw, alpha, dash = [6, 5]) {
    ctx.save(); ctx.globalAlpha *= alpha; ctx.strokeStyle = color; ctx.lineWidth = lw; ctx.lineCap = "round"; ctx.setLineDash(dash);
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke(); ctx.restore();
  }
  function disc(ctx, x, y, r, color, alpha = 1) {
    ctx.save(); ctx.globalAlpha *= alpha; ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.restore();
  }

  // Розкладка поля для сесії: кімнати, гнізда рецептів, місця вітрини, рогатки.
  const SLING_Y = 612, SK = 1.35, LANES = [45.5, 116.5, 258.5, 329.5], PROD_X = 187.5, GAP = 58, TRAY_Y = SLING_Y + 38;
  const ROOM_RECTS = {
    2: [[10, 148, 355, 200], [10, 350, 355, 200]],
    3: [[10, 148, 172, 200], [193, 148, 172, 200], [10, 350, 355, 200]],
    4: [[10, 148, 172, 200], [193, 148, 172, 200], [10, 350, 172, 200], [193, 350, 172, 200]],
  };
  const layouts = new WeakMap();
  function layout(s) {
    let g = layouts.get(s.level);
    if (g) return g;
    const rects = ROOM_RECTS[s.machines.length];
    const rooms = s.machines.map((m, i) => {
      const [x, y, w, h] = rects[i], wide = w > 200, cx = x + w / 2;
      const n = m.need.length, sz = wide ? 56 : 48, gapx = wide ? 14 : 4, rw = n * (sz + gapx) - gapx + 10, ry = y + h - 12 - sz - 26;
      return { x, y, w, h, wide, cx, product: m.product, centre: { x: cx, y: y + h / 2 - 6 },
        machine: { x: x + (wide ? w * .25 : 50), y: y + 62, w: wide ? 92 : 68, h: wide ? 100 : 92 },
        out: { x: x + (wide ? w * .62 : 120), y: y + 62, r: wide ? 42 : 36, item: wide ? 31 : 26 },
        strip: { x: cx - rw / 2, y: ry, w: rw, h: sz + 8 },
        slots: m.need.map((kind, j) => ({ kind, x: cx - rw / 2 + 5 + sz / 2 + j * (sz + gapx), y: ry + 4 + sz / 2, r: sz / 2 - 1, item: sz * .37 })) };
    });
    const products = s.machines.map(m => m.product);
    const shelf = { x: 10, y: 52, w: 355, h: 88, centre: { x: 187.5, y: 92 },
      slots: Object.fromEntries(products.map((k, i) => [k, { x: 187.5 + (i - (products.length - 1) / 2) * 84, y: 84 }])) };
    g = { rooms, shelf, products };
    layouts.set(s.level, g);
    return g;
  }
  const laneX = source => source.prod ? PROD_X : LANES[source.queue];
  const anchorOf = source => ({ x: laneX(source), y: SLING_Y - 20 * SK });
  // Місце в лотку черги: 0 — у рогатці, 1 і 2 — під нею.
  const queueSpot = (source, i) => i <= 0 ? anchorOf(source) : { x: laneX(source), y: TRAY_Y + 5 + GAP / 2 + (Math.min(i, 2) - 1) * GAP - 2 };

  // Статичний шар: тло, вітрина, лотки кімнат і черг.
  const statics = new Map();
  function tray3(ctx, key, x, y, w, h) {
    const [, , , x0, y0, x1, y1] = IMG[key], vw = x1 - x0, vh = y1 - y0, side = .3 * vw, sw = Math.min(side * h / vh, w * .4);
    const part = (dx, dw, vx, vwid) => ctx.drawImage(images[key], vx, y0, vwid, vh, dx, y, dw + .4, h);
    part(x, sw, x0, side); part(x + sw, w - 2 * sw, x0 + side, vw - 2 * side); part(x + w - sw, sw, x1 - side, side);
  }
  function backdrop(s) {
    const g = layout(s), key = g.rooms.map(r => r.product + r.w).join();
    let cv = statics.get(key);
    if (cv) return cv;
    cv = document.createElement("canvas"); cv.width = W * scale; cv.height = H * scale;
    const ctx = cv.getContext("2d");
    ctx.scale(scale, scale); ctx.imageSmoothingQuality = "high";
    const bg = ctx.createRadialGradient(W / 2, H * .4, 0, W / 2, H * .4, H * .8);
    bg.addColorStop(0, light(T.bg, .2)); bg.addColorStop(1, dark(T.bg, .3));
    ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
    img(ctx, "bench", 187.5, g.shelf.y + 40, 355, 84, { stretch: true });
    for (const r of g.rooms) tray3(ctx, "room-" + r.product, r.x, r.y, r.w, r.h - 12);
    const th = 2 * GAP + 10, tw = 62;
    for (const x of LANES) img(ctx, "tray", x, TRAY_Y + th / 2, tw + 6, th + 6, { stretch: true });
    rr(ctx, PROD_X - tw / 2, TRAY_Y, tw, th, 20, dark(T.gold, .5));
    rr(ctx, PROD_X - tw / 2, TRAY_Y - 3, tw, th, 20, vgrad(ctx, T.gold, TRAY_Y - 3, th), dark(T.gold, .4), 2);
    rr(ctx, PROD_X - tw / 2 + 6, TRAY_Y + 3, tw - 12, th - 12, 15, dark(T.bg, .3));
    statics.set(key, cv);
    return cv;
  }

  const STAR = new Path2D("M0-13L3.8-4.6 13-3.6 6.1 2.6 8 11.6 0 7-8 11.6-6.1 2.6-13-3.6-3.8-4.6Z");
  const HUD = { back: { x: 8, y: 5, w: 44, h: 44 }, pause: { x: 323, y: 5, w: 44, h: 44 } };
  function hud(ctx, s, now) {
    const btn = (cx, d) => {
      disc(ctx, cx, 32, 18, dark(T.gold, .5));
      ctx.save(); ctx.beginPath(); ctx.arc(cx, 27, 18, 0, 7); ctx.fillStyle = vgrad(ctx, T.gold, 9, 36); ctx.fill();
      ctx.strokeStyle = dark(T.gold, .38); ctx.lineWidth = 2; ctx.stroke();
      ctx.globalAlpha = .5; ctx.strokeStyle = "#fff"; ctx.beginPath(); ctx.arc(cx, 27, 14, 0, 7); ctx.stroke();
      ctx.globalAlpha = 1; ctx.strokeStyle = T.navy; ctx.lineWidth = 4.5; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.stroke(new Path2D(d));
      ctx.restore();
    };
    btn(30, "M33 20l-7 7 7 7"); btn(345, "M340 20v14M350 20v14");
    const left = s.started ? s.timeLeft : s.shift, low = s.started && left <= 10 && s.result === "playing";
    rr(ctx, 60, 10, 96, 36, 18, dark(T.bg, .55)); rr(ctx, 60, 13, 96, 33, 18, low ? dark(T.bad, .45) : dark(T.bg, .38));
    disc(ctx, 79, 29, 10, "#fff");
    ctx.save(); ctx.strokeStyle = T.navy; ctx.lineWidth = 2.5; ctx.lineCap = "round"; ctx.stroke(new Path2D("M79 23v6l4 3")); ctx.restore();
    const sec = Math.ceil(left - 1e-9), pulse = low ? 1 + .08 * Math.abs(Math.sin(now * 6)) : 1;
    ctx.save(); ctx.translate(123, 29); ctx.scale(pulse, pulse);
    text(ctx, `${String(Math.floor(sec / 60)).padStart(2, "0")}:${String(sec % 60).padStart(2, "0")}`, 0, 7, 19, "#fff"); ctx.restore();
    const stars = s.stars;
    for (let i = 0; i < 3; i++) {
      const on = i < stars, c = on ? T.gold : dark(T.bg, .3);
      ctx.save(); ctx.translate(196 + i * 38, 28); ctx.scale(1.15, 1.15); ctx.lineJoin = "round";
      ctx.save(); ctx.translate(0, 3); ctx.fillStyle = ctx.strokeStyle = dark(c, .5); ctx.lineWidth = 3; ctx.fill(STAR); ctx.stroke(STAR); ctx.restore();
      ctx.fillStyle = on ? vgrad(ctx, c, -13, 25) : c; ctx.strokeStyle = dark(c, .38); ctx.lineWidth = 2.4; ctx.fill(STAR); ctx.stroke(STAR);
      if (on) { ctx.globalAlpha = .65; ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.ellipse(-3, -4, 3.4, 1.8, -.52, 0, 7); ctx.fill(); }
      ctx.restore();
    }
  }

  // Фасування на вітрині за структурою продукту: настій тече тонким струменем, гель — густим, крем лягає порціями, пудра сиплеться.
  function pack(ctx, kind, at, u, id) {
    const c = T.c[kind], jx = at.x + 9, jy = at.y - 4, jw = 24, jh = 27, vx = at.x - 13, vy = at.y - 16;
    const tilt = ease(clamp(u / .15)) * (1 - ease(clamp((u - .8) / .2))) * .85;
    const fill = clamp((u - .12) / .68), gone = ease(clamp((u - .85) / .15));
    ctx.save(); ctx.globalAlpha *= 1 - gone;
    // баночка з вмістом
    rr(ctx, jx - jw / 2, jy, jw, jh, 7, "#ffffff", null, 0, .28);
    ctx.save(); ctx.beginPath(); ctx.roundRect(jx - jw / 2 + 2, jy + 2, jw - 4, jh - 4, 5); ctx.clip();
    ctx.fillStyle = c;
    if (kind === "Powder") { ctx.beginPath(); ctx.moveTo(jx - jw / 2, jy + jh); ctx.lineTo(jx - jw / 2, jy + jh - fill * jh * .55); ctx.quadraticCurveTo(jx, jy + jh - fill * jh * 1.05, jx + jw / 2, jy + jh - fill * jh * .55); ctx.lineTo(jx + jw / 2, jy + jh); ctx.fill(); }
    else if (kind === "Cream") { ctx.beginPath(); ctx.ellipse(jx, jy + jh, jw * .6, fill * jh * .95, 0, 0, 7); ctx.fill(); }
    else ctx.fillRect(jx - jw / 2, jy + jh - fill * (jh - 5), jw, jh);
    ctx.restore();
    rr(ctx, jx - jw / 2, jy, jw, jh, 7, null, "#fff", 2, .95);
    // потік із посудини
    const sx = vx + 13, sy = vy + 6, ex = jx, ey = jy + 3, flow = u > .12 && u < .8;
    if (flow) {
      const t = u * 9;
      if (kind === "Infusion") { ctx.strokeStyle = c; ctx.lineWidth = 3; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo(ex, sy, ex, ey + jh * .5); ctx.stroke(); }
      else if (kind === "Gel") { ctx.strokeStyle = c; ctx.lineWidth = 6.5; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(sx, sy); ctx.quadraticCurveTo(ex + Math.sin(t) * 1.5, sy, ex, ey + jh * .5); ctx.stroke(); disc(ctx, ex - 1.5, sy + 9 + (t * 5 % 10), 1.3, "#fff", .7); }
      else if (kind === "Cream") for (let i = 0; i < 2; i++) { const p = (u * 3.2 + i * .5) % 1; disc(ctx, sx + (ex - sx) * Math.min(1, p * 2), sy + (ey + jh * .4 - sy) * p * p, 5 - p, c); }
      else for (let i = 0; i < 9; i++) { const p = (u * 4 + i * .37 + (id % 7) * .1) % 1; disc(ctx, ex + Math.sin(i * 2.4 + id) * 5 * p + (sx - ex) * (1 - p) * .6, sy + (ey + jh * .55 - sy) * p, 1.6, i % 3 ? c : light(c, .4)); }
    }
    item(ctx, kind, vx, vy, 17, { rot: tilt, flat: true });
    ctx.restore();
    return gone;
  }

  // clock — час сесії разом із дограванням після кінця зміни (остання баночка має дозаповнитися).
  function shelf(ctx, s, clock) {
    const g = layout(s);
    for (const kind of g.products) {
      const at = g.shelf.slots[kind], done = s.count(kind), min = s.quota[kind] || 0, ok = min && done >= min;
      const last = s.vitrine.filter(b => b.kind === kind).pop(), age = last && last.shelved != null ? clock - last.shelved : 9;
      const packing = age < PACK_VIEW;
      let shown = 1;
      if (packing) shown = pack(ctx, kind, at, age / PACK_VIEW, last.id);
      if (shown > 0) item(ctx, kind, at.x, at.y, 21, done ? { opacity: shown } : { empty: true });
      const label = min ? `${done}/${min}` : `×${done}`, c = ok ? T.ok : T.navy, pop = 1 + .35 * Math.max(0, 1 - age / .3);
      ctx.save(); ctx.translate(at.x, at.y + 42); ctx.scale(pop, pop);
      rr(ctx, -25, -8, 50, 21, 10.5, dark(c, .45)); rr(ctx, -25, -11, 50, 21, 10.5, c, "#fff", 1.5);
      text(ctx, ok ? "✓ " + label : label, 0, 4.5, 13, "#fff");
      ctx.restore();
    }
  }
  const PACK_VIEW = 1;
  // Зміна вже скінчилась, а остання баночка ще заповнюється: вікно результату чекає.
  const settling = (s, epilogue) => s.result === "finished" && s.vitrine.some(b => s.time + epilogue - b.shelved < PACK_VIEW);

  // Відгук на дотик, який нічого не запускає: що саме торкнулись і як воно ворухнеться.
  const NUDGE = .4;
  function touchAt(s, p) {
    const g = layout(s), inside = r => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h;
    for (const src of sources(s)) {
      if (inside(src.rect)) return { source: src.source, spot: 0 };
      if (inside({ x: src.anchor.x - 32, y: TRAY_Y, w: 64, h: 2 * GAP + 14 })) return { source: src.source, spot: p.y < TRAY_Y + GAP + 4 ? 1 : 2 };
    }
    const room = g.rooms.findIndex(inside);
    return room >= 0 ? { room } : inside(g.shelf) ? { shelf: true } : {};
  }
  const swing = u => Math.sin(u * Math.PI * 5) * (1 - u) ** 2;   // коливання, що згасає
  // Ціль «вдихає»: вміст трохи більшає навколо свого центру, рамка спалахує і гасне.
  function breathe(ctx, r, u, draw) {
    const k = 1 + .05 * Math.sin(u * Math.PI) * (1 - u * .5), cx = r.x + r.w / 2, cy = r.y + r.h / 2;
    ctx.save(); ctx.translate(cx, cy); ctx.scale(k, k); ctx.translate(-cx, -cy); draw(); ctx.restore();
    rr(ctx, r.x - 1, r.y - 1, r.w + 2, r.h + 2, 24, null, "#fff", 4, .9 * (1 - u) ** 2);
  }
  function ripple(ctx, p, u) {
    const e = 1 - (1 - u) ** 3;
    ctx.save(); ctx.globalAlpha *= 1 - u; ctx.strokeStyle = "#fff"; ctx.lineWidth = 4 * (1 - u) + 1;
    ctx.beginPath(); ctx.arc(p.x, p.y, 8 + 22 * e, 0, 7); ctx.stroke(); ctx.restore();
  }

  function room(ctx, s, m, r, now, targeted) {
    const c = T.c[m.product];
    const bounce = s.flights.find(f => f.kind === "back" && f.from.room === m.index && s.time - f.time < .3);
    ctx.save();
    if (bounce) ctx.translate(Math.sin((s.time - bounce.time) * 60) * 2.5, 0);
    if (targeted) rr(ctx, r.x - 5, r.y - 5, r.w + 10, r.h - 2, 28, null, "#fff", 5);
    if (bounce) rr(ctx, r.x - 3, r.y - 3, r.w + 6, r.h - 6, 26, null, T.bad, 4, 1 - (s.time - bounce.time) / .3);
    const work = m.processing ? Math.sin(now * 22) : 0;
    img(ctx, "m-" + m.product, r.machine.x, r.machine.y + (m.processing ? Math.abs(work) * -1.5 : 0), r.machine.w, r.machine.h, { rot: work * .035 });
    const o = r.out;
    disc(ctx, o.x, o.y, o.r, "#fff", .3);
    dashRing(ctx, o.x, o.y, o.r, "#fff", 2.5, .9);
    const p = m.out ? 1 : m.progress;
    if (p > 0) {
      ctx.save(); ctx.strokeStyle = T.ok; ctx.lineWidth = 6; ctx.lineCap = "round";
      ctx.beginPath(); ctx.arc(o.x, o.y, o.r, -Math.PI / 2, -Math.PI / 2 + p * 2 * Math.PI); ctx.stroke(); ctx.restore();
    }
    // Готовий продукт, що чекає на місце в рогатці продуктів, підстрибує в колі.
    item(ctx, m.product, o.x, o.y - 1 - (m.out ? Math.abs(Math.sin(now * 5)) * 4 : 0), o.item, {});
    rr(ctx, r.strip.x, r.strip.y, r.strip.w, r.strip.h, r.strip.h / 2, dark(c, .62), null, 0, .55);
    m.slots.forEach((slot, j) => {
      const q = r.slots[j], full = slot.filled, pop = full && slot.arrival ? 1 + .3 * Math.max(0, 1 - (s.time - slot.arrival.time) / .25) : 1;
      disc(ctx, q.x, q.y, q.r, "#fff", full ? .5 : .22);
      if (full) { ctx.save(); ctx.strokeStyle = T.ok; ctx.lineWidth = 3.5; ctx.beginPath(); ctx.arc(q.x, q.y, q.r, 0, 7); ctx.stroke(); ctx.restore(); }
      else dashRing(ctx, q.x, q.y, q.r, "#fff", 2, .8);
      item(ctx, slot.kind, q.x, q.y, q.item * pop, { empty: !full });
    });
    ctx.restore();
  }

  function sling(ctx, x, line, o = {}) {
    const y = SLING_Y, c = o.prod ? T.gold : T.wood;
    line.slice(1, 3).forEach((b, i) => item(ctx, b.kind, x + (o.spot === i + 1 ? o.swing * 7 : 0), queueSpot({ prod: o.prod, queue: 0 }, i + 1).y, 22, { rot: o.spot === i + 1 ? o.swing * .25 : 0 }));
    for (let i = Math.max(1, line.length); i < 3; i++) dashRing(ctx, x, queueSpot({ queue: 0 }, i).y, 20, "#fff", 2, o.prod ? .55 : .3, [5, 4]);
    if (line.length > 3) {
      rr(ctx, x - 17, TRAY_Y + 2 * GAP - 3, 34, 17, 8.5, T.navy, "#fff", 1.5);
      text(ctx, "+" + (line.length - 3), x, TRAY_Y + 2 * GAP + 9.5, 11.5, "#fff");
    }
    const px = 17.5 * SK, top = y - 38 * SK;
    const fork = new Path2D(`M${x} ${y + 26 * SK}V${y + 4 * SK}M${x - px} ${top}Q${x - px} ${y} ${x} ${y + 4 * SK}Q${x + px} ${y} ${x + px} ${top}`);
    ctx.save(); ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.save(); ctx.translate(0, 4); ctx.strokeStyle = dark(c, .5); ctx.lineWidth = 12 * SK; ctx.stroke(fork); ctx.restore();
    ctx.strokeStyle = dark(c, .38); ctx.lineWidth = 12 * SK; ctx.stroke(fork);
    ctx.strokeStyle = c; ctx.lineWidth = 8.5 * SK; ctx.stroke(fork);
    ctx.save(); ctx.translate(-1.6, -1.2); ctx.globalAlpha = .8; ctx.strokeStyle = light(c, .55); ctx.lineWidth = 2.6 * SK; ctx.stroke(fork); ctx.restore();
    const pull = o.pull || { x: 0, y: 0 }, ix = x + pull.x, iy = y - 20 * SK + pull.y;
    const band = new Path2D(`M${x - px} ${top + 4}L${ix} ${iy + 8}L${x + px} ${top + 4}`);
    ctx.strokeStyle = dark(T.band, .45); ctx.lineWidth = 6.5 * SK; ctx.stroke(band);
    ctx.strokeStyle = T.band; ctx.lineWidth = 4 * SK; ctx.stroke(band);
    ctx.restore();
    if (line[0]) item(ctx, line[0].kind, ix, iy, 26);
  }

  // Куди летить і звідки: точки на полі для польоту рушія.
  function flightPath(s, f) {
    const g = layout(s);
    const spot = (d, arriving) => {
      if (d.shelf) return g.shelf.slots[f.ball.kind];
      if (d.room !== undefined) {
        const r = g.rooms[d.room];
        if (f.kind === "emit") return r.out;
        if (f.kind === "shot") return r.slots[s.machines[d.room].slots.indexOf(f.slot)];
        return { x: r.cx, y: r.y + r.h * .5 };
      }
      return arriving ? queueSpot(d, s.line(d).length) : anchorOf(d);
    };
    return { from: spot(f.from, false), to: spot(f.to, true) };
  }
  function flights(ctx, s) {
    for (const f of s.flights) {
      const { from, to } = flightPath(s, f), u = clamp((s.time - f.time) / f.duration), e = f.kind === "back" || f.kind === "emit" ? ease(u) : u;
      const lift = f.kind === "back" ? 30 : f.kind === "emit" ? 20 : 50;
      const x1 = (from.x + to.x) / 2 + (f.kind === "back" ? (from.x > W / 2 ? -70 : 70) : (to.x - from.x) * .15), y1 = Math.min(from.y, to.y) - lift, v = 1 - e;
      const x = v * v * from.x + 2 * v * e * x1 + e * e * to.x, y = v * v * from.y + 2 * v * e * y1 + e * e * to.y;
      const r0 = f.from.room !== undefined ? 22 : 26, r1 = f.kind === "shot" ? 19 : f.kind === "shelf" ? 20 : f.to.room !== undefined ? 22 : 24;
      item(ctx, f.ball.kind, x, y, r0 + (r1 - r0) * e, { rot: f.kind === "back" ? e * 6.3 : 0, flat: true });
    }
  }

  // Легка рогатка: змах у бік цілі (або класичний відтяг униз) вибирає найближчу за напрямком ціль із тих,
  // що візьмуть предмет: промахнутися неможливо. Довжина змаху нічого не вирішує.
  // forced — ціль руки-підказки: поки рука веде, світиться саме вона.
  function aimAt(s, source, pointer, forced) {
    const a = anchorOf(source), dx = pointer.x - a.x, dy = pointer.y - a.y, len = Math.hypot(dx, dy);
    const ready = len >= SWIPE_MIN, options = targets(s, source), angle = Math.atan2(-Math.abs(dy), dy > 0 ? -dx : dx);
    const toward = t => Math.atan2(t.centre.y - a.y, t.centre.x - a.x);
    let best = null;
    if (forced) best = options.find(t => same(t.target, forced)) || null;
    else best = options.reduce((m, t) => !m || Math.abs(toward(t) - angle) < Math.abs(toward(m) - angle) ? t : m, null);
    const target = ready ? best : null;
    // Гумка натягується сама, протилежно до цілі: палець лише показує напрямок.
    const k = target ? Math.min(COCK_MAX, 6 + len * .3) : 5, way = target && !target.target.back ? toward(target) : -Math.PI / 2;
    const pull = { x: -Math.cos(way) * k, y: -Math.sin(way) * k };
    return { ready, pull, target, options, from: { x: a.x + pull.x, y: a.y + pull.y } };
  }
  // Куди рука-підказка змахує для цієї цілі.
  function pointerFor(s, source, target) {
    const a = anchorOf(source), t = targets(s, source).find(x => same(x.target, target));
    if (!t) return a;
    const way = t.target.back ? -Math.PI / 2 : Math.atan2(t.centre.y - a.y, t.centre.x - a.x);
    return { x: a.x + Math.cos(way) * HAND_SWIPE, y: a.y + Math.sin(way) * HAND_SWIPE };
  }
  const same = (a, b) => !!a && !!b && !!a.shelf === !!b.shelf && !!a.back === !!b.back && a.room === b.room;
  // Лише те, що справді візьме предмет; сировина, яка нікому не потрібна, має одну ціль — кінець своєї черги.
  function targets(s, source) {
    const g = layout(s), head = s.line(source)[0];
    if (!head) return [];
    const list = g.rooms.map((r, i) => ({ target: { room: i }, centre: r.centre, rect: { x: r.x, y: r.y, w: r.w, h: r.h - 12 } }))
      .filter(t => s.machines[t.target.room].accepts(head.kind));
    if (source.prod) list.push({ target: { shelf: true }, centre: g.shelf.centre, rect: g.shelf });
    else if (!list.length) { const q = queueSpot(source, 2); list.push({ target: { back: true }, centre: q, rect: { x: q.x - 32, y: TRAY_Y + 5, w: 64, h: 2 * GAP } }); }
    return list;
  }
  function sources(s) {
    return [0, 1, 2, 3].map(queue => ({ queue })).concat([{ prod: true }]).map(source => {
      const a = anchorOf(source);
      return { id: source.prod ? "prod" : "queue-" + source.queue, source, anchor: a, rect: { x: a.x - 32, y: a.y - 34, w: 64, h: 76 }, ball: s.line(source)[0] || null };
    });
  }
  function aimDots(ctx, from, t) {
    if (t.target.back) return backArrow(ctx, t.centre);
    const x0 = from.x, y0 = from.y - 34, x2 = t.centre.x, y2 = t.centre.y + 30, x1 = (x0 + x2) / 2 + (x2 - x0) * .15, y1 = Math.min(y0, y2) - 50, b = t.rect;
    for (let i = 0; i < 14; i++) {
      const u = i / 13, v = 1 - u, x = v * v * x0 + 2 * v * u * x1 + u * u * x2, y = v * v * y0 + 2 * v * u * y1 + u * u * y2, r = 6.5 - i * .22;
      if (x > b.x - 8 && x < b.x + b.w + 8 && y > b.y - 8 && y < b.y + b.h) continue;
      disc(ctx, x, y + 2.5, r + 1.5, T.navy); disc(ctx, x, y, r, "#fff");
    }
  }

  // Відкладання: стрілка вздовж лотка від рогатки в кінець черги.
  function backArrow(ctx, q) {
    const x = q.x + 25, top = SLING_Y - 12, p = new Path2D(`M${x - 6} ${top}Q${x + 14} ${(top + q.y) / 2} ${x - 4} ${q.y}M${x + 8} ${q.y - 9}L${x - 5} ${q.y + 1}L${x - 9} ${q.y - 15}`);
    ctx.save(); ctx.lineCap = "round"; ctx.lineJoin = "round";
    ctx.strokeStyle = T.navy; ctx.lineWidth = 10; ctx.stroke(p); ctx.strokeStyle = "#fff"; ctx.lineWidth = 5; ctx.stroke(p);
    ctx.restore();
  }

  // aim: {source, pointer} під час змаху або null; у руки-підказки є ще target.
  // nudge: {at, point, time} — дотик, що нічого не запустив; epilogue — секунди після кінця зміни.
  function render(ctx, s, now, aim, { nudge = null, epilogue = 0 } = {}) {
    const g = layout(s), nu = nudge ? clamp((now - nudge.time) / NUDGE) : 1, at = nu < 1 ? nudge.at : {};
    ctx.save(); ctx.setTransform(scale, 0, 0, scale, 0, 0); ctx.imageSmoothingQuality = "high";
    ctx.drawImage(backdrop(s), 0, 0, W, H);
    hud(ctx, s, now);
    const shot = aim ? aimAt(s, aim.source, aim.pointer, aim.target) : null, hit = shot?.target || null;
    if (hit?.target.shelf) rr(ctx, g.shelf.x - 3, g.shelf.y - 2, g.shelf.w + 6, g.shelf.h + 4, 22, null, "#fff", 5);
    const drawShelf = () => shelf(ctx, s, s.time + epilogue);
    if (at.shelf) breathe(ctx, g.shelf, nu, drawShelf); else drawShelf();
    s.machines.forEach((m, i) => {
      const r = g.rooms[i], drawRoom = () => room(ctx, s, m, r, now, !!hit && hit.target.room === i);
      if (at.room === i) breathe(ctx, { x: r.x, y: r.y, w: r.w, h: r.h - 12 }, nu, drawRoom); else drawRoom();
    });
    // Гравець торкнувся предмета: кімнати, що його не візьмуть, темнішають, решта має світлу рамку.
    if (shot && !aim.target) g.rooms.forEach((r, i) => {
      if (hit?.target.room === i) return;
      const takes = shot.options.some(t => t.target.room === i);
      rr(ctx, r.x - 1, r.y - 1, r.w + 2, r.h - 10, 24, takes ? null : T.navy, takes ? "#fff" : null, takes ? 3 : 0, takes ? .75 : .55);
    });
    for (const src of sources(s)) {
      // Порожня рогатка бринить гумкою; дотик до лотка гойдає предмет, а той, що в рогатці, підскакує: беруть його.
      const touched = at.source && same2(at.source, src.source), full = !!src.ball, sw = touched ? swing(nu) : 0;
      const shake = !touched ? null : full ? { x: 0, y: -10 * Math.sin(nu * Math.PI) * (1 - nu) } : { x: sw * 9, y: sw * 4 };
      sling(ctx, src.anchor.x, s.line(src.source), { prod: !!src.source.prod, pull: aim && same2(aim.source, src.source) ? shot.pull : shake, spot: touched ? at.spot : 0, swing: sw });
    }
    flights(ctx, s);
    if (hit) aimDots(ctx, shot.from, hit);
    if (nu < 1) ripple(ctx, nudge.point, nu);
    ctx.restore();
    return shot;
  }
  const same2 = (a, b) => a.prod ? !!b.prod : a.queue === b.queue;

  return { W, H, T, get scale() { return scale; }, load, src, setScale, render, layout, sources, targets, touchAt, settling, aimAt, pointerFor, anchorOf, HUD, sameSource: same2, sameTarget: same };
})();
