'use strict';
/**
 * weak.js - RideTube on a slow connection (bad Wi-Fi, a hotspot at the edge of its range).
 *
 *   Link    how well the connection does, from what the app sees: how long a video takes to start, how often the
 *           service has to try again, how long a page takes. level 0 fine, 1 slow, 2 very slow. Auto quality follows it.
 *   Pages   Home, Subscriptions and Watch later as last loaded, in the app's own folder: shown at once at the next
 *           start while the new ones load. Deleted on sign-out.
 *
 * Node 8. Needs nothing from the service, so it works with every version of it.
 */
const fs = require('fs');

const SLOW_START = 20000, VERY_SLOW_START = 40000;       // a video start (the usual one takes 5 to 10 s, the lookup included)
const GOOD_START = 10000, GOOD_STARTS = 2;               // this many quick starts in a row: one level better
const SLOW_PAGE = 8000;                                  // a page's answer (a few hundred kB at most)
const HEIGHTS = ['auto', '480', '360'];                  // auto: the service's own pick, 720 on Wi-Fi and 480 on phone data

class Link {
    constructor() { this.level = 0; this.good = 0; }
    _worse(to) { this.good = 0; this.level = Math.min(2, Math.max(this.level, to)); }
    /** a video played ms after it was asked for */
    started(ms) {
        if (ms >= SLOW_START) this._worse(ms >= VERY_SLOW_START ? 2 : this.level + 1);
        else if (ms > GOOD_START) this.good = 0;
        else if (this.level > 0 && ++this.good >= GOOD_STARTS) { this.level--; this.good = 0; }
    }
    /** a playing video stopped to buffer, not after a seek or right at its start */
    stalled() { this._worse(this.level + 1); }
    /** the service could not fetch the video and tries again */
    retried() { this._worse(this.level + 1); }
    /** a page answered after ms (or gave up) */
    page(ms) { if (ms >= SLOW_PAGE) this._worse(1); }
    /** the quality to ask for, given the Video quality setting: one picked by hand always counts */
    quality(setting) { return !setting || setting === 'auto' ? HEIGHTS[this.level] : setting; }
}

const KEPT = ['home', 'subs', 'wl'], MAX_ITEMS = 40, MAX_SHELVES = 8, MAX_AGE = 7 * 86400000, MAX_BYTES = 1 << 20;

class Pages {
    constructor(file, log) { this.file = file; this.log = log; this.held = null; this.timer = null; }
    _read() {
        if (this.held) return this.held;
        this.held = {};
        try {
            if (fs.statSync(this.file).size <= MAX_BYTES) {
                const o = JSON.parse(fs.readFileSync(this.file, 'utf8'));
                if (o && typeof o === 'object' && !Array.isArray(o)) this.held = o;
            }
        } catch (e) { /* none yet, or cut short */ }
        return this.held;
    }
    /** page which as last loaded ({items, shelves}), or null. A clock set back does not make it too old */
    get(which) {
        const p = KEPT.indexOf(which) >= 0 ? this._read()[which] : null;
        return p && Array.isArray(p.items) && p.items.length && !(Date.now() - p.t > MAX_AGE) ? p : null;
    }
    keep(which, f) {
        if (KEPT.indexOf(which) < 0 || !f.items.length) return;
        this._read()[which] = { t: Date.now(), items: f.items.slice(0, MAX_ITEMS),
            shelves: (f.shelves || []).slice(0, MAX_SHELVES).map((s) => ({ title: s.title, items: s.items.slice(0, MAX_ITEMS) })) };
        if (!this.timer) this.timer = setTimeout(() => { this.timer = null; this._write(); }, 2000);   // (one write for the pages of a start)
    }
    _write() {
        const part = this.file + '.part';
        try { fs.writeFileSync(part, JSON.stringify(this.held), { mode: 0o600 }); fs.renameSync(part, this.file); } catch (e) { this.log.warn('pages: ' + e.message); }
    }
    clear() {
        clearTimeout(this.timer); this.timer = null; this.held = {};
        try { fs.unlinkSync(this.file); } catch (e) { /* none */ }
    }
}

module.exports = { Link, Pages, KEPT };
