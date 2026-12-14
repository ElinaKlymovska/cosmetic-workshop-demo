/* Рогатки (рішення 14.12.2026) для мальованої лавки: кожна черга — черга до рогатки.
   Гравець стріляє ресурсом із голови черги в будь-яку з чотирьох кімнат. Кімната, що бере ресурс, отримує його;
   інша — промах: ресурс відскакує на кільце біля кімнати, їде до перемикача (колишній люк) і жолобом
   стає в кінець своєї черги. Кільце більше не возить сировину й повернуті посудини, лише готові продукти до лавки.
   Посудину з лавки можна вистрілити лише в кімнату, якій вона потрібна. engine.js (правила кільця, перенесені в Unity)
   не змінюється: тут підклас Session. */
const SlingBase = typeof module !== "undefined" ? require("./engine.js") : null;
const SlingEngine = SlingBase || { Session, HATCH, SHOP, LOOP, FLIGHT };
// Промах повертається в чергу за ≤3 с (рішення 14.12.2026): відскок, ковзання кільцем найкоротшим боком до перемикача
// за сталий час RIDE, потім жолоб. Найдовший шлях: BOUNCE + RIDE + CHUTE + 3 × CHUTE_LANE = 2,75 с.
const BOUNCE = 0.35, RIDE = 0.8, CHUTE = 1.2, CHUTE_LANE = 0.1;
const RETURN_MAX = BOUNCE + RIDE + CHUTE + 3 * CHUTE_LANE;
const SWITCH = SlingEngine.HATCH;
const SLING_ROOMS = ["UL", "UR", "LL", "LR"];
// Вхід кімнати на кільці, куди падає промах (ті самі точки, що й у engine.js).
const slingPort = (room) => {
  const len = 2 * 608 + 2 * 816 + 4 * (Math.PI * 120 / 2), arc = Math.PI * 120 / 2;
  const rp = y => (608 + arc + y - 324) / len, lp = y => (2 * 608 + 3 * arc + 816 + 1140 - y) / len;
  return { UL: lp(608), UR: rp(386), LL: lp(1072), LR: rp(850) }[room];
};
const slingWrap = p => p - Math.floor(p);
const slingFwd = (a, b) => slingWrap(b - a);

class SlingSession extends SlingEngine.Session {
  constructor(level, options = {}) { super(level, { ...options, sling: true }); }

  reset() {
    super.reset();
    this.misses = [];
    this.chutes = [];
    // Кільце везе лише готові продукти до лавки: машини з нього нічого не беруть.
    this.ports = [{ kind: "shop", pos: SlingEngine.SHOP }];
  }

  get exhausted() { return super.exhausted && this.misses.length === 0 && this.chutes.length === 0; }
  canTap() { return false; }
  // Відкладання сировини на лавку належало рогатці від 04.12.2026; тепер черга прокручується промахом.
  tap() {}
  canShoot(q) { return this.result === "playing" && !!this.queues[q]?.length; }
  machineIn(room) { return this.machines.find(x => x.room === room) || null; }

  applyFlings() {
    while (this.flings.length) {
      const c = this.flings.shift();
      if (!SLING_ROOMS.includes(c.room)) continue;
      const m = this.machineIn(c.room);
      if (c.queue !== undefined) {
        const q = this.queues[c.queue], b = q && q[0];
        if (!b) continue;
        q.shift();
        b.from = c.queue;
        // Кімната, що бере ресурс, резервує місце в момент пострілу; будь-яка інша — промах.
        const slot = m && m.accepts(b.kind) ? m.slots.find(s => !s.filled && !s.reserved && s.kind === b.kind) : null;
        if (slot) slot.reserved = true;
        this.flights.push({ ball: b, queue: c.queue, room: c.room, slot, miss: !slot, time: this.time, duration: SlingEngine.FLIGHT, path: c.path });
        this.started = true;
        continue;
      }
      const b = this.bench[c.bench];
      const landed = b && (!b.seating || this.time + 1e-9 >= b.seating.time + b.seating.duration);
      // Посудина з лавки йде лише туди, де її візьмуть; інакше лишається на місці.
      if (!landed || this.waiting[c.bench] || this.filler.item === b || this.flying(b) || !m || !m.accepts(b.kind)) continue;
      const slot = m.slots.find(s => !s.filled && !s.reserved && s.kind === b.kind);
      slot.reserved = true;
      this.flights.push({ ball: b, seat: c.bench, room: c.room, slot, time: this.time, duration: SlingEngine.FLIGHT, path: c.path });
      this.started = true;
    }
  }

  tickFlights() {
    for (const f of this.flights.slice()) {
      if (this.time + 1e-9 < f.time + f.duration) continue;
      this.flights.splice(this.flights.indexOf(f), 1);
      const b = f.ball, m = this.machineIn(f.room);
      if (f.slot) f.slot.reserved = false;
      if (m && !f.miss && this.intake(m, b, f.path?.to || null)) {
        if (f.seat !== undefined && this.bench[f.seat] === b) this.bench[f.seat] = null;
        delete b.seating;
        continue;
      }
      if (f.queue !== undefined) {
        // Промах: відскок на кільце біля кімнати.
        this.misses.push({ ball: b, pos: m ? m.input : slingPort(f.room), from: f.queue, room: f.room, time: this.time, at: f.path?.to || null });
        b.missed = (b.missed || 0) + 1;
      }
    }
  }

  move(dist) {
    super.move(dist);
    this.moveMisses();
  }

  // Промах після відскоку ковзає кільцем найкоротшим боком до перемикача (сталий час RIDE), потім жолобом у кінець своєї черги.
  moveMisses() {
    for (const r of this.misses.slice()) {
      const start = r.time + BOUNCE;
      if (this.time + 1e-9 < start) continue;
      if (!r.ride) {
        const ahead = slingFwd(r.pos, SWITCH);
        r.ride = { from: r.pos, delta: ahead <= 0.5 ? ahead : ahead - 1 };
      }
      const u = Math.min(1, (this.time - start) / RIDE), e = u * u * (3 - 2 * u);
      r.pos = slingWrap(r.ride.from + r.ride.delta * e);
      if (u < 1 - 1e-9) continue;
      this.misses.splice(this.misses.indexOf(r), 1);
      this.chutes.push({ ball: r.ball, lane: r.from, time: this.time, duration: CHUTE + CHUTE_LANE * r.from });
    }
    for (const c of this.chutes.slice()) {
      if (this.time + 1e-9 < c.time + c.duration) continue;
      this.chutes.splice(this.chutes.indexOf(c), 1);
      this.queues[c.lane].push(c.ball);
      c.ball.recycled = (c.ball.recycled || 0) + 1;
    }
  }

  // Готовий продукт виходить із машини на кільце біля її виходу; за повного кільця чекає в машині.
  emit(m) {
    if (!m.out || !this.canInsert(m.output)) return;
    const b = m.out;
    m.out = null;
    b.pos = m.output;
    b.departure = { room: m.room, time: this.time, pos: m.output };
    this.belt.push(b);
  }

  seat(b) {
    super.seat(b);
    if (this.bench.includes(b)) delete b.departure;
  }
}

if (typeof module !== "undefined") module.exports = { SlingSession, BOUNCE, RIDE, CHUTE, CHUTE_LANE, RETURN_MAX, SWITCH, slingPort };
