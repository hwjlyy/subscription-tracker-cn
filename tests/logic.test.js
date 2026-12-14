'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../logic.js');

const NOW = new Date(2026, 11, 14); // 2026-12-14 local

test('parseDate accepts valid and rejects invalid dates', () => {
  assert.equal(L.formatDate(L.parseDate('2026-02-28')), '2026-02-28');
  assert.equal(L.parseDate('2026-02-30'), null);
  assert.equal(L.parseDate('14/12/2026'), null);
  assert.equal(L.parseDate(''), null);
});

test('daysLeft counts whole days from today', () => {
  assert.equal(L.daysLeft('2026-12-14', NOW), 0);
  assert.equal(L.daysLeft('2026-12-21', NOW), 7);
  assert.equal(L.daysLeft('2026-12-10', NOW), -4);
});

test('monthly/yearly cost normalisation', () => {
  assert.ok(Math.abs(L.monthlyCost({ price: 30, cycle: 'monthly' }) - 30) < 1e-9);
  assert.ok(Math.abs(L.monthlyCost({ price: 120, cycle: 'yearly' }) - 10) < 1e-9);
  assert.ok(Math.abs(L.yearlyCost({ price: 120, cycle: 'yearly' }) - 120) < 1e-9);
  // 90 yuan every 90 days ≈ 30.44/month
  const c = L.monthlyCost({ price: 90, cycle: 'custom', customDays: 90 });
  assert.ok(c > 30 && c < 31);
  assert.equal(L.monthlyCost({ price: -5, cycle: 'monthly' }), 0);
  assert.equal(L.monthlyCost({ price: 10, cycle: 'custom', customDays: 0 }), 0);
});

test('advanceRenewal moves one cycle into the future', () => {
  assert.equal(
    L.advanceRenewal({ cycle: 'monthly', nextRenewal: '2026-12-20' }, NOW),
    '2027-01-20'
  );
  // Overdue monthly: keeps advancing until future
  assert.equal(
    L.advanceRenewal({ cycle: 'monthly', nextRenewal: '2026-10-01' }, NOW),
    '2027-01-01'
  );
  assert.equal(
    L.advanceRenewal({ cycle: 'yearly', nextRenewal: '2026-12-01' }, NOW),
    '2027-12-01'
  );
  assert.equal(
    L.advanceRenewal({ cycle: 'custom', customDays: 30, nextRenewal: '2026-12-01' }, NOW),
    '2026-12-31'
  );
  // Month-end clamping: Jan 31 + 1 month -> Feb 28 (2027 not leap)
  assert.equal(
    L.advanceRenewal({ cycle: 'monthly', nextRenewal: '2027-01-31' }, new Date(2027, 0, 15)),
    '2027-02-28'
  );
});

test('urgency bands', () => {
  assert.equal(L.urgency(-1), 'overdue');
  assert.equal(L.urgency(0), 'urgent');
  assert.equal(L.urgency(3), 'urgent');
  assert.equal(L.urgency(7), 'soon');
  assert.equal(L.urgency(30), 'near');
  assert.equal(L.urgency(31), 'ok');
  assert.equal(L.urgency(null), 'unknown');
});

test('summarize totals, due-in-7 and categories', () => {
  const subs = [
    { name: 'A', price: 30, cycle: 'monthly', nextRenewal: '2026-12-18', category: '视频' },
    { name: 'B', price: 120, cycle: 'yearly', nextRenewal: '2027-06-01', category: '音乐' },
    { name: 'C', price: 20, cycle: 'monthly', nextRenewal: '2026-12-14', category: '视频' },
  ];
  const s = L.summarize(subs, NOW);
  assert.equal(s.count, 3);
  assert.ok(Math.abs(s.monthlyTotal - 60) < 1e-9);
  assert.ok(Math.abs(s.yearlyTotal - 720) < 1e-9);
  assert.equal(s.dueIn7, 2);
  assert.ok(Math.abs(s.byCategory['视频'] - 50) < 1e-9);
  assert.ok(Math.abs(s.byCategory['音乐'] - 10) < 1e-9);
});

test('sortByDaysLeft puts soonest first, invalid last', () => {
  const subs = [
    { name: 'late', nextRenewal: '2027-03-01' },
    { name: 'bad', nextRenewal: 'nope' },
    { name: 'soon', nextRenewal: '2026-12-15' },
  ];
  assert.deepEqual(L.sortByDaysLeft(subs, NOW).map((s) => s.name), ['soon', 'late', 'bad']);
});

test('validate catches bad input', () => {
  assert.deepEqual(
    L.validate({ name: 'x', price: 10, cycle: 'monthly', nextRenewal: '2027-01-01' }),
    []
  );
  assert.ok(L.validate({ name: '', price: -1, cycle: 'weekly', nextRenewal: 'x' }).length >= 4);
  assert.ok(L.validate({ name: 'x', price: 10, cycle: 'custom', customDays: 0, nextRenewal: '2027-01-01' }).length === 1);
});
