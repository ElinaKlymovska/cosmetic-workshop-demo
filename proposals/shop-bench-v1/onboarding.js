/* Tutorial hand: which single action to point at and when to show it. No captions:
   the hand alone teaches the move (WORKLOG, goal "understood without text", 04.12.2026).
   Pure logic, no drawing, so the Unity port can mirror it 1:1.
   Level 1 (index 0): feed a queue; pouring is automatic (`autoPour`), the jar walks to the vitrine by itself.
   Level 2 (index 1): feed, then pour with the funnel badge.
   Level 3 (index 2): the first chain — return the infusion to the ring for the cream. */
const ShopOnboarding = (() => {
  const Strategy = typeof module !== "undefined" ? require("./strategy.js") : ShopStrategy;
  const LEVELS = { 0: "naive", 1: "naive", 2: "value" };
  // Own actions of a type after which that hand hides until the player is idle.
  const OWN_ACTIONS = Object.freeze({ launch: 3, pour: 1, return: 1, fling: 3, miss: 1, choice: 1 });
  const IDLE = 4;          // seconds of inactivity before the hand comes back

  // {type:"launch"|"return"|"pour", index} or null.
  function hint(session, levelIndex) {
    const mode = LEVELS[levelIndex];
    if (!mode || session.result !== "playing") return null;
    return Strategy.choose(Strategy.observe(session), mode);
  }

  // Slingshots (14.12.2026). Live targets only; queue lookahead is limited to the three visible items.
  // {type:"fling", queue|bench, room, miss?} — pull back and shoot; {type:"pour", bench}; level 3: {type:"choice"}.
  function slingHint(session, levelIndex, coach) {
    if (!LEVELS[levelIndex] || !session.sling || session.result !== "playing") return null;
    const heads = session.queues.flatMap((q, index) => q.length ? [{ index, kind: q[0].kind }] : []);
    const seats = session.bench.flatMap((ball, index) => {
      if (!ball || session.waiting[index] || session.filler.item === ball || session.flying(ball)) return [];
      if (ball.seating && session.time + 1e-9 < ball.seating.time + ball.seating.duration) return [];
      return [{ index, kind: ball.kind }];
    });
    const missing = session.missing;
    const wants = (kind) => session.machines.filter(m => m.accepts(kind));
    const shortfall = (kind) => (missing[kind] || 0) >
      session.bench.filter(b => b?.kind === kind && b !== session.filler.item).length +
      Number(session.filler.item?.kind === kind) + session.belt.filter(b => b.kind === kind).length;
    const chain = seats.map(s => ({ seat: s, machine: wants(s.kind).find(m => shortfall(m.product)) }))
      .find(({machine}) => machine);
    if (levelIndex === 2 && chain && !coach.actions.choice) {
      return { type: "choice", bench: chain.seat.index, room: chain.machine.room, kind: chain.seat.kind };
    }
    const pour = seats.find(s => s !== chain?.seat) || (session.timeLeft < 12 ? chain?.seat : null);
    if (!session.autoPour && pour && coach.visibleFor("pour")) return { type: "pour", bench: pour.index };
    if (!session.autoPour && chain && coach.visibleFor("fling")) {
      return { type: "fling", bench: chain.seat.index, room: chain.machine.room, kind: chain.seat.kind };
    }
    const teachingChain = levelIndex === 2 && !coach.actions.choice;
    const sourceMachine = teachingChain ? session.machines.find(m =>
      session.machines.some(c => shortfall(c.product) && c.wants().includes(m.product))) : null;
    const moves = heads.flatMap(q => wants(q.kind).map(m => {
      const required = shortfall(m.product);
      const feedsRequired = session.machines.some(c => shortfall(c.product) && c.wants().includes(m.product));
      const progress = m.slots.filter(slot => slot.filled || slot.reserved).length;
      const next = session.queues[q.index][1];
      const exposesChain = next && sourceMachine?.accepts(next.kind);
      const score = (required ? 16 : 0) + (feedsRequired ? (teachingChain ? 30 : 13) : 0) +
        progress * 2 + (session.values[m.product] || 0) + (exposesChain ? 9 : 0);
      return { queue: q.index, room: m.room, score };
    }));
    const move = moves.reduce((best, next) => !best || next.score > best.score ? next : best, null);
    const firstJar = levelIndex === 0 && !session.vitrine.length;
    if (move && (firstJar || teachingChain || coach.visibleFor("fling"))) return { type: "fling", queue: move.queue, room: move.room };
    // Nothing at the heads is wanted: a deliberate miss sends the head to the end of its queue.
    const busy = session.flights.length + session.misses.length + session.chutes.length;
    if (!move && !busy && heads.length && coach.visibleFor("miss")) {
      const head = heads.find(q => session.queues[q.index].slice(1, 3).some(b => wants(b.kind).length)) || heads[0];
      const room = ["LR", "UR", "LL", "UL"].find(r => !session.machines.find(m => m.room === r)?.accepts(head.kind));
      return { type: "fling", queue: head.index, room, miss: true };
    }
    return null;
  }

  // Only on the first pass: the level is not completed yet.
  const eligible = (levelIndex, completed) => LEVELS[levelIndex] !== undefined && completed <= levelIndex;

  class Coach {
    constructor() { this.reset(); }
    reset() { this.actions = Object.fromEntries(Object.keys(OWN_ACTIONS).map(type => [type, 0])); this.idle = 0; }
    act(type = "launch") { if (type in this.actions) this.actions[type]++; this.idle = 0; }
    tick(dt) { this.idle += dt; }
    // Shown at once; once the player has done this action enough times it waits for IDLE seconds of silence.
    visibleFor(type = "launch") { return this.actions[type] < OWN_ACTIONS[type] || this.idle >= IDLE; }
    get visible() { return this.visibleFor("launch"); }
  }
  return { hint, slingHint, eligible, Coach, OWN_ACTIONS, IDLE, LEVELS };
})();
if (typeof module !== "undefined") module.exports = ShopOnboarding;
