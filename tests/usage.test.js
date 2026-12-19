import test from 'node:test';
import assert from 'node:assert/strict';
import { createNote, MAX_TEXT_LENGTH } from '../docs/js/notes.js';
import { parseRoute } from '../docs/js/route.js';
import { describeUsage, formatCount, groupDays, toDay } from '../docs/js/statistics.js';

test('counts in correct Romanian', () => {
  const count = (number) => formatCount(number, 'haină', 'haine');
  assert.deepEqual([0, 1, 2, 19, 20, 100, 101].map(count), [
    '0 haine', '1 haină', '2 haine', '19 haine', '20 de haine', '100 de haine', '101 haine',
  ]);
});

test('uses the day on the phone, not the day in London', () => {
  assert.equal(toDay(new Date(2026, 0, 5, 0, 30)), '2026-01-05');
  assert.equal(toDay(new Date(2026, 11, 31, 23, 59)), '2026-12-31');
});

test('groups days by month, newest month first', () => {
  assert.deepEqual(groupDays(['2027-01-02', '2026-12-20', '2026-12-03']), [
    { month: 'ianuarie 2027', days: [2] },
    { month: 'decembrie 2026', days: [3, 20] },
  ]);
});

test('keeps a trimmed note and rejects an empty or unknown one', () => {
  assert.equal(createNote({ kind: 'idee', text: '  mai mare ', screen: 'Setări' }).text, 'mai mare');
  assert.equal(createNote({ kind: 'idee', text: 'x'.repeat(5000), screen: '' }).text.length, MAX_TEXT_LENGTH);
  assert.throws(() => createNote({ kind: 'idee', text: '  ', screen: '' }));
  assert.throws(() => createNote({ kind: 'toString', text: 'a', screen: '' }));
});

test('describes the usage as text ready to send', () => {
  const note = { ...createNote({ kind: 'problema', text: 'Nu se salvează', screen: 'Haină nouă' }), createdAt: '2026-12-20T12:00:00Z' };
  const text = describeUsage({ items: 1, outfits: 3, days: ['2026-12-20'], notes: [note] }, new Date(2026, 11, 20));
  assert.match(text, /20 decembrie 2026\n1 haină, 3 ținute, 1 zi\ndecembrie 2026: 20/);
  assert.match(text, /Ceva nu merge · 20 decembrie 2026, \d\d:\d\d · Haină nouă\nNu se salvează$/);
});

test('opens the statistics from settings', () => {
  assert.deepEqual(parseRoute('#/setari/statistici'), { view: 'statistici', param: null });
});
