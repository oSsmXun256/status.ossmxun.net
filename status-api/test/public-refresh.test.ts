import test from 'node:test';
import assert from 'node:assert/strict';
import { latestRefresh } from '../../src/scripts/latest-refresh.ts';

for (const outcome of ['success', 'failure']) {
  test(`late ${outcome} does not replace a newer status`, async () => {
    const first = Promise.withResolvers<string>();
    const second = Promise.withResolvers<string>();
    const requests = [first, second];
    const applied: (string | null)[] = [];
    const refresh = latestRefresh(() => requests.shift()!.promise, data => applied.push(data));
    const prior = refresh();
    const current = refresh();
    second.resolve('down');
    await current;
    if (outcome === 'success') first.resolve('operational');
    else first.reject(new Error('timeout'));
    await prior;
    assert.deepEqual(applied, ['down']);
  });
}

test('failure from the newest request still marks status unavailable', async () => {
  const applied: (string | null)[] = [];
  const refresh = latestRefresh(async () => { throw new Error('timeout'); }, data => applied.push(data));
  await refresh();
  assert.deepEqual(applied, [null]);
});
