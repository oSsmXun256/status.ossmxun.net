import test from 'node:test';
import assert from 'node:assert/strict';
import { groupHistory, meanUptime } from '../../src/lib/metrics.mjs';
import { dateLabel } from '../../src/lib/status.mjs';

test('group history joins by date, not array position, and preserves real zero uptime', () => {
  const a = { uptimeHistory: [{ date: '2030-01-01', uptime: 0 }, { date: '2030-01-02', uptime: 80 }] };
  const b = { uptimeHistory: [{ date: '2030-01-03', uptime: 99 }, { date: '2030-01-01', uptime: 60 }] };
  assert.deepEqual(groupHistory([a, b]), [
    { date: '2030-01-01', uptime: 30 },
    { date: '2030-01-02', uptime: null },
  ]);
  for (const invalid of [-1, 101, '100', Infinity, NaN]) {
    assert.equal(meanUptime([0, invalid]), null);
  }
});

test('public date labels cross the calendar boundary in JST, not the machine timezone', () => {
  assert.equal(dateLabel('2030-12-31T15:05:00Z'), '2031/01/01 00:05');
  assert.equal(dateLabel(null), '—');
  assert.equal(dateLabel('not a timestamp'), '—');
});
