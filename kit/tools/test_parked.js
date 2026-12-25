'use strict';
// kit/runtime/parked.js: strict mode counts no speed, and a speed older than STALE_MS, as moving.
//   node kit/tools/test_parked.js
const assert = require('assert');
const path = require('path');
const { watch, MAX_KMH, STALE_MS } = require(path.join(__dirname, '..', 'runtime', 'parked.js'));

let cb = null, t = 0;
const ctx = { signals: { watch: (iface, inst, h) => { cb = h.statusCarSpeed2; return Promise.resolve({}); } } };
const strict = watch(ctx, null, { strict: true, now: () => t });
assert.strictEqual(strict.moving(), true, 'strict: no speed yet = moving');
cb({ speedVehicleCentreOfGravity: 0 });
assert.strictEqual(strict.moving(), false, 'parked');
t += STALE_MS + 1;
assert.strictEqual(strict.moving(), true, 'strict: stale reading = moving');
cb({ speedVehicleCentreOfGravity: 0 });
assert.strictEqual(strict.moving(), false, 'fresh again');
// a speed above the cap = moving; with the cap removed (MAX_KMH Infinity) no finite speed exceeds it, so it stays parked
if (Number.isFinite(MAX_KMH)) {
    cb({ speedVehicleCentreOfGravity: Math.round((MAX_KMH + 10) * 64) });
    assert.strictEqual(strict.moving(), true, (MAX_KMH + 10) + ' km/h (above the ' + MAX_KMH + ' km/h cap) = moving');
} else {
    cb({ speedVehicleCentreOfGravity: 1000 * 64 });
    assert.strictEqual(strict.moving(), false, 'no speed cap: even 1000 km/h = parked');
}
const lax = watch(ctx, null, { now: () => t });
assert.strictEqual(lax.moving(), false, 'not strict: no speed = parked');
cb({ speedVehicleCentreOfGravity: 0 }); t += STALE_MS * 3;
assert.strictEqual(lax.moving(), false, 'not strict: quiet after standing = parked');
console.log('parked: OK');
