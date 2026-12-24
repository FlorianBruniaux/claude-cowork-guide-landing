import test from 'node:test'
import assert from 'node:assert/strict'
import { beginRetryWait, retrySeconds } from '../src/scripts/retry-after.mjs'

test('Retry-After accepts seconds or a future HTTP date and falls back safely', () => {
  const now = Date.parse('Thu, 24 Dec 2026 10:00:00 GMT')
  assert.equal(retrySeconds('7', now), 7)
  assert.equal(retrySeconds('Thu, 24 Dec 2026 10:00:11 GMT', now), 11)
  assert.equal(retrySeconds('0', now), 1)
  for (const raw of [null, '', 'not a date', '-20', '1.2', '99999999999', 'Thu, 24 Dec 2026 09:00:00 GMT']) {
    assert.equal(retrySeconds(raw, now), 60)
  }
})

test('429 preserves the button lock until manual retry and cancels stale timers', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const button = { disabled: false, dataset: {} }
  const status = { textContent: '' }
  const response = new Response(null, {status:429, headers:{'Retry-After':'4'}})
  const cancel = beginRetryWait(response, button, status, true)
  assert.equal(button.dataset.retryWait, 'true')
  assert.match(status.textContent, /4 s/)
  t.mock.timers.tick(3999)
  assert.equal(button.disabled, true)
  cancel()
  assert.equal(button.disabled, false)
  beginRetryWait(new Response(null, {status:429}), button, status, false)
  t.mock.timers.tick(59999)
  assert.equal(button.disabled, true)
  assert.match(status.textContent, /60 s/)
  t.mock.timers.tick(1)
  assert.equal(button.disabled, false)
  assert.equal(button.dataset.retryWait, undefined)
  assert.match(status.textContent, /try again now/i)
})
