/* Стратегія за видимим станом нового поля: спільна для перевірки рівнів, автопоказу й руки-підказки.
   Бачить те саме, що гравець: по три предмети в кожній черзі, рогатку продуктів, гнізда кімнат, вітрину. */
const FieldBot = (() => {
  function observe(s) {
    const shelfBound = {};
    for (const f of s.flights) if (f.kind === "shelf") shelfBound[f.ball.kind] = (shelfBound[f.ball.kind] || 0) + 1;
    return {
      time: s.time, timeLeft: s.started ? s.timeLeft : s.shift, values: { ...s.values }, missing: { ...s.missing }, shelfBound,
      queues: s.queues.map(q => q.slice(0, 3).map(b => b.kind)),
      prod: s.prod.map(b => b.kind),
      prodFull: s.prodLoad >= 3,
      flying: s.flights.length,
      returning: s.flights.filter(f => f.kind === "miss" || f.kind === "back").length,
      machines: s.machines.map(m => ({ index: m.index, product: m.product, need: [...m.need], wants: m.wants(),
        slots: m.slots.map(x => ({ kind: x.kind, filled: x.filled || x.reserved })), processing: m.processing, output: !!m.out })),
    };
  }

  const empty = m => m.slots.filter(x => !x.filled).length;
  // Скільки ще бракує до мінімуму з урахуванням того, що вже летить на вітрину, стоїть у рогатці чи готується.
  function shortfall(v, kind) {
    const coming = (v.shelfBound[kind] || 0) + v.prod.filter(k => k === kind).length +
      v.machines.filter(m => m.product === kind && (m.processing || m.output)).length;
    return Math.max(0, (v.missing[kind] || 0) - coming);
  }
  const consumers = (v, kind) => v.machines.filter(c => c.need.includes(kind));
  const chainValue = (v, c, kind) => ((v.values[c.product] || 0) + (shortfall(v, c.product) ? 12 : 0)) / c.need.filter(k => k === kind).length;
  function worth(v, m) {
    let value = (v.values[m.product] || 0) + (shortfall(v, m.product) ? 6 : 0);
    for (const c of consumers(v, m.product)) value = Math.max(value, chainValue(v, c, m.product));
    return value / Math.max(1, empty(m));
  }

  // {source:{queue|prod}, target:{room|shelf}, type:"shot"|"miss"|"shelf"|"chain"} або null (чекати).
  function choose(v, strategy = "value") {
    const head = v.prod[0];
    if (head) {
      const need = (v.missing[head] || 0) - (v.shelfBound[head] || 0) > 0;
      if (strategy !== "shelf" && v.timeLeft >= 8) {
        const c = v.machines.filter(m => m.wants.includes(head)).sort((a, b) => chainValue(v, b, head) - chainValue(v, a, head))[0];
        if (c) {
          // Продукт, якого ще бракує до мінімуму, ставимо на вітрину, якщо його споживач мінімуму вже не потребує.
          const keep = need && !shortfall(v, c.product);
          const better = chainValue(v, c, head) > (v.values[head] || 0) + (need ? 6 : 0);
          if (!keep && better) return { source: { prod: true }, target: { room: c.index }, type: "chain" };
        }
        // Споживач, потрібний для мінімуму, зараз зайнятий: продукт чекає в рогатці, поки є місце.
        const busy = consumers(v, head).some(m => shortfall(v, m.product) && (m.processing || m.output));
        if (!need && busy && !v.prodFull) return rawMove(v, strategy);
      }
      return { source: { prod: true }, target: { shelf: true }, type: "shelf" };
    }
    return rawMove(v, strategy);
  }

  function rawMove(v, strategy) {
    const front = v.queues.map((q, index) => ({ index, kind: q[0] })).filter(x => x.kind);
    if (!front.length) return null;
    const rot = Math.floor(v.time / 6) % 4, order = i => (i - rot + 4) % 4;
    const scored = front.map(x => {
      const ms = v.machines.filter(m => m.wants.includes(x.kind));
      const m = strategy === "naive" ? ms[0] : ms.sort((a, b) => worth(v, b) - worth(v, a))[0];
      return { ...x, m, score: m ? worth(v, m) : -Infinity };
    }).sort((a, b) => b.score - a.score || order(a.index) - order(b.index));
    const top = scored[0];
    if (top.m) return { source: { queue: top.index }, target: { room: top.m.index }, type: "shot" };
    return missMove(v);
  }

  // Глухий кут: жодну голову черги не беруть. Свідомий промах прокручує чергу, у якій далі видно потрібне.
  // Голову, яку скоро візьме зайнята кімната, не чіпаємо; поки щось повертається — чекаємо.
  function missMove(v) {
    if (v.returning) return null;
    const front = v.queues.map((q, index) => ({ index, kind: q[0] })).filter(x => x.kind);
    const wanted = k => v.machines.some(m => m.wants.includes(k));
    if (!front.length || front.some(x => wanted(x.kind))) return null;
    const soon = k => v.machines.some(m => m.need.includes(k) && (m.processing || m.output));
    // Черга з одного предмета після промаху не зміниться: її не прокручуємо.
    const digs = front.filter(x => !soon(x.kind) && v.queues[x.index].length > 1);
    if (!digs.length) return null;
    const dig = digs.find(x => v.queues[x.index].slice(1).some(wanted)) || digs[Math.floor(v.time / 2) % digs.length];
    return { source: { queue: dig.index }, target: { room: v.machines[0].index }, type: "miss" };
  }

  // Гра бота з кроком interval секунд між рішеннями (темп гравця). Повертає завершену сесію.
  function play(session, interval = 1, strategy = "value") {
    let next = 0;
    for (let i = 0; i < 200000 && session.result === "playing"; i++) {
      if (session.time + 1e-9 >= next || !session.started) {
        const a = choose(observe(session), strategy);
        if (a) { session.fling(a.source, a.target); next = session.time + interval; }
        else if (!session.started) break;
      }
      session.tick(0.01);
    }
    return session;
  }

  // Рука-підказка: показує дію одразу, а після кількох власних дій гравця цього типу — лише після IDLE секунд тиші.
  const OWN_ACTIONS = Object.freeze({ shot: 3, shelf: 2, chain: 1, miss: 1 });
  const IDLE = 4;
  class Coach {
    constructor() { this.reset(); }
    reset() { this.actions = Object.fromEntries(Object.keys(OWN_ACTIONS).map(t => [t, 0])); this.idle = 0; }
    act(type) { if (type in this.actions) this.actions[type]++; this.idle = 0; }
    tick(dt) { this.idle += dt; }
    visibleFor(type) { return this.actions[type] < OWN_ACTIONS[type] || this.idle >= IDLE; }
  }
  // Навчання на першому проході рівнів 1–3; далі рука показує лише свідомий промах у глухому куті після IDLE секунд.
  const TUTORIAL_LEVELS = 3;
  const eligible = (index, completed) => index < TUTORIAL_LEVELS && completed <= index;
  function hint(session, tutorial, coach) {
    if (session.result !== "playing") return null;
    const v = observe(session);
    if (!tutorial) return coach.idle >= IDLE && !v.prod.length ? missMove(v) : null;
    const a = choose(v, "value");
    return a && coach.visibleFor(a.type) ? a : null;
  }
  // Яким типом дії є постріл гравця (для лічильників руки).
  function classify(session, source, target) {
    if (target.shelf) return "shelf";
    const b = session.line(source)?.[0], m = session.machines[target.room];
    if (!b || !m?.accepts(b.kind)) return "miss";
    return source.prod ? "chain" : "shot";
  }

  return { observe, choose, missMove, play, hint, classify, eligible, Coach, OWN_ACTIONS, IDLE };
})();
if (typeof module !== "undefined") module.exports = FieldBot;
