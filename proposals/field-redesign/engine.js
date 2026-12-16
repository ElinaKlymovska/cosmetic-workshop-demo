/* Правила нового поля (напрям від 14.12.2026, ігрова версія від 15.12.2026).
   Без кільця, лавки й каретки. Чотири черги сировини — чотири рогатки; п'ята, золота, — черга готових продуктів.
   Сировина летить у вибрану кімнату: кімната, що її бере, закриває гніздо рецепта; інша — промах,
   предмет відскакує в кінець своєї черги. Готовий продукт сам перелітає в рогатку продуктів; нею стріляють
   у вітрину (баночка на вітрині, рахується одразу) або в кімнату, якій продукт потрібен як складник.
   Зміна йде за таймером від першого пострілу; перша зірка — мінімум, далі — цінність вітрини. */
const STEP = 0.01, WORK = 3, FLIGHT = 0.45, BACK = 0.7, EMIT = 0.55, PROD_CAP = 3;
// Чесна поразка: одне продовження на спробу додає час, поле зберігається.
const REVIVE_TIME = 20, REVIVES = 1;
const RAW = Object.freeze({ A: "Aloe", C: "Chamomile", L: "Lavender", W: "Wax" });
const PRODUCTS = Object.freeze(["Infusion", "Gel", "Powder", "Cream"]);
const VALUES = Object.freeze({ Infusion: 1, Gel: 1, Powder: 1, Cream: 3 });
const LABEL = Object.freeze({ Aloe: "aloe", Chamomile: "chamomile", Lavender: "lavender", Wax: "wax", Infusion: "infusion", Gel: "gel", Powder: "powder", Cream: "cream" });

class FieldRoom {
  constructor(index, product, need) {
    Object.assign(this, { index, product, need: [...need] });
    this.slots = need.map(kind => ({ kind, filled: false, reserved: false }));
    this.remaining = 0;
    this.started = 0;
    this.out = null;
  }
  get processing() { return this.remaining > 0; }
  get progress() { return this.processing ? 1 - this.remaining / WORK : 0; }
  get full() { return this.slots.every(s => s.filled); }
  // Кімната приймає, поки не працює й не тримає готовий продукт.
  get open() { return !this.processing && !this.out && !this.full; }
  wants() {
    if (!this.open) return [];
    const kinds = [];
    for (const s of this.slots) if (!s.filled && !s.reserved && !kinds.includes(s.kind)) kinds.push(s.kind);
    return kinds;
  }
  accepts(kind) { return this.wants().includes(kind); }
  // Місце резервується в момент пострілу: влучний постріл не може «запізнитися».
  reserve(kind) {
    const slot = this.open ? this.slots.find(s => !s.filled && !s.reserved && s.kind === kind) : null;
    if (slot) slot.reserved = true;
    return slot || null;
  }
  fill(slot, arrival) {
    slot.reserved = false; slot.filled = true; slot.arrival = arrival;
    if (this.full) { this.remaining = WORK; this.started++; }
  }
  complete(dt) {
    if (!this.processing) return null;
    this.remaining = Math.max(0, this.remaining - dt);
    if (this.remaining > 1e-9) return null;
    this.remaining = 0;
    for (const s of this.slots) { s.filled = false; s.reserved = false; delete s.arrival; }
    return this.product;
  }
}

class FieldSession {
  constructor(level) {
    this.level = level;
    this.quota = { ...(level.quota || {}) };
    this.values = { ...VALUES, ...(level.values || {}) };
    this.reset();
  }

  reset() {
    this.acc = 0;
    this.bonusTime = 0;
    this.revivesLeft = REVIVES;
    this.id = 0;
    this.time = 0;
    this.started = false;
    this.result = "playing";
    this.vitrine = [];
    this.flights = [];
    this.commands = [];
    this.queues = this.level.queues.map(row => [...(row || "")].map(c => this.ball(RAW[c])));
    this.prod = [];
    this.machines = this.level.rooms.map(([product, need], i) => new FieldRoom(i, product, need));
  }

  ball(kind) { return { id: ++this.id, kind }; }
  get shift() { return (this.level.shift || 0) + this.bonusTime; }
  get timeLeft() { return Math.max(0, this.shift - this.time); }
  get value() { return this.vitrine.reduce((sum, b) => sum + (this.values[b.kind] || 0), 0); }
  count(kind) { return this.vitrine.filter(b => b.kind === kind).length; }
  get missing() {
    return Object.fromEntries(Object.entries(this.quota).map(([k, n]) => [k, Math.max(0, n - this.count(k))]).filter(([, n]) => n > 0));
  }
  get quotaMet() { return Object.keys(this.missing).length === 0; }
  get stars() { return this.quotaMet ? 1 + (this.level.bonus || []).filter(t => this.value >= t).length : 0; }
  get lost() { return this.result === "finished" && !this.quotaMet; }
  get missingCount() { return Object.values(this.missing).reduce((a, n) => a + n, 0); }
  get nearMiss() { return this.lost && this.missingCount <= 1; }
  get canRevive() { return this.lost && this.revivesLeft > 0 && this.time >= this.shift - 1e-9; }
  revive() {
    if (!this.canRevive) return false;
    this.bonusTime += REVIVE_TIME;
    this.revivesLeft--;
    this.result = "playing";
    return true;
  }
  // Місця в рогатці продуктів, уже зайняті або зарезервовані тим, що летить до неї.
  get prodLoad() {
    return this.prod.length + this.flights.filter(f => (f.kind === "emit") || ((f.kind === "miss" || f.kind === "back") && f.home.prod)).length;
  }
  // Більше нічого не зміниться: ніщо не летить і не готується, рогатка продуктів порожня,
  // і в чергах немає сировини, яку взяла б хоч одна кімната. Зміна завершується, не чекаючи таймера.
  get exhausted() {
    if (this.prod.length || this.flights.length || this.machines.some(m => m.processing || m.out)) return false;
    return !this.queues.some(q => q.some(b => this.machines.some(m => m.accepts(b.kind))));
  }
  line(source) { return source.prod ? this.prod : this.queues[source.queue]; }
  canShoot(source) { return this.result === "playing" && !!this.line(source)?.length; }

  // source: {queue:i} або {prod:true}; target: {room:j} або {shelf:true} (вітрина бере лише продукти).
  fling(source, target) { if (this.result === "playing" && source && target) this.commands.push({ source, target }); }

  advance(sec) {
    this.acc += sec;
    while (this.acc + 1e-10 >= STEP) { this.acc -= STEP; this.tick(STEP); }
  }

  tick(dt) {
    if (this.result !== "playing") { this.commands.length = 0; return; }
    if (this.started) {
      this.time += dt;
      for (const m of this.machines) {
        const product = m.complete(dt);
        if (product) m.out = this.ball(product);
      }
      this.landFlights();
    }
    this.applyCommands();
    for (const m of this.machines) this.emit(m);
    if (this.started && ((this.shift && this.time >= this.shift - 1e-9) || this.exhausted)) this.result = "finished";
  }

  applyCommands() {
    while (this.commands.length) {
      const { source, target } = this.commands.shift();
      const line = this.line(source), b = line && line[0];
      if (!b) continue;
      const home = source.prod ? { prod: true } : { queue: source.queue };
      if (target.shelf) {
        if (!source.prod) continue;
        line.shift();
        this.flights.push({ ball: b, kind: "shelf", from: home, to: { shelf: true }, home, time: this.time, duration: FLIGHT });
      } else {
        const m = this.machines[target.room];
        if (!m) continue;
        line.shift();
        const slot = m.reserve(b.kind);
        this.flights.push({ ball: b, kind: slot ? "shot" : "miss", from: home, to: { room: m.index }, slot, home, time: this.time, duration: FLIGHT });
      }
      this.started = true;
    }
  }

  landFlights() {
    for (const f of this.flights.slice()) {
      if (this.time + 1e-9 < f.time + f.duration) continue;
      this.flights.splice(this.flights.indexOf(f), 1);
      const b = f.ball;
      if (f.kind === "shot") this.machines[f.to.room].fill(f.slot, { id: b.id, time: this.time });
      else if (f.kind === "miss") {
        // Промах: відскок від кімнати назад, у кінець своєї черги.
        b.missed = (b.missed || 0) + 1;
        this.flights.push({ ball: b, kind: "back", from: f.to, to: f.home, home: f.home, time: this.time, duration: BACK });
      } else if (f.kind === "shelf") { b.shelved = this.time; this.vitrine.push(b); }
      else this.line(f.home).push(b);   // back або emit
    }
  }

  // Готовий продукт сам перелітає в рогатку продуктів; якщо в ній немає місця, чекає в кімнаті.
  emit(m) {
    if (!m.out || this.prodLoad >= PROD_CAP) return;
    const b = m.out;
    m.out = null;
    this.flights.push({ ball: b, kind: "emit", from: { room: m.index }, to: { prod: true }, home: { prod: true }, time: this.time, duration: EMIT });
  }
}

if (typeof module !== "undefined") {
  module.exports = { FieldSession, FieldRoom, STEP, WORK, FLIGHT, BACK, EMIT, PROD_CAP, REVIVE_TIME, REVIVES, RAW, PRODUCTS, VALUES, LABEL };
} else {
  // Спільна кампанія (shop-bench-v1/campaign.js) у браузері шукає клас сесії під цим іменем.
  var Session = FieldSession;
}
