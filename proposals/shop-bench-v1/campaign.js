/* Browser campaign around the Session: a level counts as passed with its first star. */
const ShopSessionType = typeof module !== "undefined" ? require("./engine.js").Session : Session;
class ShopCampaign {
  static key = "CosmeticWorkshop.WebShopProgress.v1";

  constructor(levels, storage, options = {}) {
    this.levels = levels;
    this.options = options;
    // The slingshot proposal keeps its own progress so the approved campaign is untouched.
    // Slingshots (14.12.2026) pass their own Session subclass and keep their own progress too.
    this.key = options.storageKey || (options.sling ? ShopCampaign.key + ".sling" : ShopCampaign.key);
    this.storage = storage;
    this.completed = 0;
    this.best = levels.map(() => 0);
    this.storageAvailable = !!storage;
    try {
      const saved = JSON.parse(storage?.getItem(this.key) || "null");
      if (saved?.version === 1 && Number.isInteger(saved.completed) && saved.completed >= 0 && saved.completed <= levels.length)
        this.completed = saved.completed;
      if (saved?.version === 1 && Array.isArray(saved.best))
        saved.best.slice(0, levels.length).forEach((v, i) => { if (Number.isFinite(v) && v >= 0) this.best[i] = v; });
    } catch { this.storageAvailable = false; }
    this.load(this.unlocked - 1);
  }

  get unlocked() { return Math.min(this.levels.length, this.completed + 1); }
  get finished() { return this.completed === this.levels.length; }
  get passed() { return this.session.result === "finished" && this.session.stars > 0; }
  get lost() { return this.phase === "result" && this.session.lost; }
  get canRevive() { return this.phase === "result" && this.session.canRevive; }
  get canNext() { return this.passed && this.index + 1 < this.unlocked; }

  load(index) {
    if (!Number.isInteger(index) || index < 0 || index >= this.unlocked) return false;
    this.index = index;
    this.session = new (this.options.Session || ShopSessionType)(this.levels[index], this.options);
    this.phase = "ready";
    return true;
  }

  start() { if (this.phase === "ready" || this.phase === "paused") this.phase = "playing"; }
  pause() { if (this.phase === "playing") this.phase = "paused"; }
  // Втрата фокусу чи прихована вкладка (14.12.2026): до першого ходу годинник стоїть, тож вікно паузи не потрібне —
  // гравець повертається до поля з рукою, а не до «Paused».
  get autoPausable() { return this.phase === "playing" && !!this.session.started; }
  revive() {
    if (!this.canRevive) return false;
    if (!this.session.revive()) return false;
    this.phase = "playing";
    return true;
  }
  restart() { this.load(this.index); }
  next() { return this.canNext && this.load(this.index + 1); }

  command(action, index) {
    if (this.phase !== "playing") return;
    if (action === "launch") this.session.request(index);
    else if (action === "return") this.session.returnToBelt(index);
    else if (action === "pour") this.session.pour(index);
    else if (action === "fling") this.session.fling(index.source, index.room, index.path);
    else if (action === "tap") this.session.tap(index);
  }

  advance(seconds) {
    if (this.phase !== "playing") return;
    this.session.advance(seconds);
    if (this.session.result === "playing") return;
    this.phase = "result";
    this.best[this.index] = Math.max(this.best[this.index], this.session.value);
    if (this.passed && this.completed === this.index) this.completed++;
    try {
      if (this.storage) {
        this.storage.setItem(this.key, JSON.stringify({ version: 1, completed: this.completed, best: this.best }));
        this.storageAvailable = true;
      }
    } catch { this.storageAvailable = false; }
  }
}
if (typeof module !== "undefined") module.exports = { ShopCampaign };
