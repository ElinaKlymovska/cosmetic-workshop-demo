/* Вібрація нового поля: легка на дотик, сильніша на подію. Слухає стан FieldSession і нічого не вирішує.
   Safari на iPhone не має navigator.vibrate — там гра просто мовчить. */
const FieldHaptics = (() => {
  // Мілісекунди: вібрація, пауза, вібрація…
  const PATTERN = { touch: 10, blocked: [10, 50, 10], shot: 12, hit: 18, room: 30, jar: 40, win: [40, 60, 40, 60, 120], lose: [80, 60, 80] };
  const snapshot = s => ({
    session: s, jars: s.vitrine.length, rooms: s.machines.reduce((n, m) => n + m.started, 0),
    hit: Math.max(-1, ...s.machines.flatMap(m => m.slots.map(x => x.arrival ? x.arrival.time : -1))),
  });
  // Найважливіша подія між двома кадрами або null; новий рівень — не подія.
  function between(a, b) {
    if (!a || a.session !== b.session) return null;
    return b.jars > a.jars ? "jar" : b.rooms > a.rooms ? "room" : b.hit > a.hit ? "hit" : null;
  }
  function buzz(name) {
    if (name && typeof navigator !== "undefined" && navigator.vibrate) navigator.vibrate(PATTERN[name]);
  }
  return { PATTERN, snapshot, between, buzz };
})();
if (typeof module !== "undefined") module.exports = { FieldHaptics };
