import test from 'node:test';
import assert from 'node:assert/strict';
import { bearing, distance } from './geodesy.js';
import { demoTrack, markLabel, markStep, trackStats } from './route.js';
import { NM, formatDuration, formatEta, formatEtaShort, formatStopTime, fromInputValue, toInputValue, travelHours, zoneLabel } from './units.js';
import { coordsName, timeStops } from './timeStops.js';
import { VESSELS, demoSpeedStats } from '../data/vessels.js';
import { getTimeZone } from './timezone.js';

const close = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} expected ${b} ± ${tol}, got ${a}`);

test('travelHours: 100 NM ב-10 קשר = 10 שעות; מהירות 0 = אינסוף', () => {
  close(travelHours(100 * NM, 10), 10, 1e-9);
  close(travelHours(50 * NM, 8), 6.25, 1e-9);
  assert.equal(travelHours(NM, 0), Infinity);
});

test('formatDuration', () => {
  assert.equal(formatDuration(0.5), '30 דקות');
  assert.equal(formatDuration(5.2), '5 שעות, 12 דקות');
  assert.equal(formatDuration(5), '5 שעות');
  assert.equal(formatDuration(1), '1 שעה');
  assert.equal(formatDuration(38), '1 יום, 14 שעות');
  assert.equal(formatDuration(48), '2 ימים');
  assert.equal(formatDuration(52.25), '2 ימים, 4 שעות');
  assert.equal(formatDuration(Infinity), '—');
});

test('formatEta: פורמט dd.mm.yyyy HH:mm', () => {
  assert.match(formatEta(new Date(2026, 10, 8, 9, 5).getTime()), /^08\.11\.2026 09:05$/);
});

test('formatEta/formatEtaShort: אזור UTC ומקומי, ותווית האזור', () => {
  const ms = Date.UTC(2026, 10, 8, 9, 5);
  assert.equal(formatEta(ms, 'utc'), '08.11.2026 09:05');
  assert.equal(formatEtaShort(ms, 'utc'), '08.11 09:05');
  assert.equal(formatEta(ms, 'local'), formatEta(ms));
  assert.equal(zoneLabel('utc'), 'UTC');
  assert.equal(zoneLabel('local'), 'מקומי');
});

test('formatStopTime: בלי שנה, ועם שנה רק כשהיא שונה משנת היציאה', () => {
  const d = Date.UTC(2026, 11, 30, 22, 0);
  assert.equal(formatStopTime(Date.UTC(2026, 11, 31, 3, 30), d, 'utc'), '31.12 03:30');
  assert.equal(formatStopTime(Date.UTC(2027, 0, 1, 3, 30), d, 'utc'), '01.01.2027 03:30');
});

test('timeStops: שעה מצטברת מהיציאה והמהירות, ומרחק כל קטע', () => {
  const pts = [[0, 0], [0, 1], [0, 2]];
  const st = timeStops(pts, 10, 0);
  assert.equal(st[0].at, 0);
  assert.ok(Math.abs(st[1].seg - st[2].seg) < 1);
  assert.ok(Math.abs(st[2].at - 2 * st[1].at) < 1e3);
  assert.equal(coordsName([34.5678, 32.1234]), '32.123°N 34.568°E');
});

test('speedStats (דמה): קבועים לפי מזהה, 6..16 קשר ו-min < avg < max, לכל כלי', () => {
  for (const v of VESSELS) {
    const t = v.speedStats;
    assert.ok(t.min >= 6 && t.max <= 16 && t.min < t.avg && t.avg < t.max, v.id);
    assert.deepEqual(t, demoSpeedStats(v.id));
  }
  assert.ok(new Set(VESSELS.map((v) => v.speedStats.avg)).size > 3);
});

test('getTimeZone: מקור יחיד לאזור הזמן, ברירת מחדל מקומי', () => {
  assert.equal(getTimeZone(), 'local');
});

test('toInputValue/fromInputValue: הלוך-חזור בשני האזורים, ו-NaN לקלט לא תקין', () => {
  const ms = Date.UTC(2026, 10, 8, 9, 5);
  assert.equal(toInputValue(ms, 'utc'), '2026-11-08T09:05');
  assert.equal(fromInputValue('2026-11-08T09:05', 'utc'), ms);
  const loc = new Date(2026, 10, 8, 9, 5).getTime();
  assert.equal(fromInputValue(toInputValue(loc, 'local'), 'local'), loc);
  assert.ok(Number.isNaN(fromInputValue('', 'utc')));
});

test('markStep: עד 7 סימונים בכל טווח; שעות עד 24 ש׳, ימים מעל', () => {
  for (const h of [6, 12, 24, 48, 168, 336, 720]) assert.ok(h / markStep(h).step <= 7, String(h));
  assert.equal(markStep(24).unit, 'h');
  assert.equal(markStep(25).unit, 'd');
  assert.equal(markLabel(4, 'h'), '−4 ש׳');
  assert.equal(markLabel(48, 'd'), '−2 י׳');
});

test('demoTrack: אורך המסלול = מהירות x זמן, נגמר בנקודת הכלי, והכיוון הכללי הפוך לכיוון התנועה', () => {
  const v = { id: 'vx', lon: 34, lat: 32, speed: 12, course: 90 };
  const t = demoTrack(v, 24);
  assert.deepEqual(t[0].ll, [34, 32]);
  assert.equal(t.length, 24 / 0.25 + 1);
  const { distance: d, avgKnots } = trackStats(t, 24);
  close(avgKnots, 12, 0.05);
  close(d / NM, 12 * 24, 1);
  // הכלי נע מזרחה, ולכן העבר נמצא מערבית לו
  close(Math.abs(((bearing(t[0].ll, t[t.length - 1].ll) - 270 + 540) % 360) - 180), 0, 15);
  assert.ok(distance(t[0].ll, t[t.length - 1].ll) < d + 1);
});
