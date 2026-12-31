import { blockPendingMeasurements } from '../src/scripts/audience-withdrawal.mjs'
import assert from 'node:assert/strict'
import test from 'node:test'
import { lifetime, validChoice, placementFor, initAudienceMeasurement, trackAcceptedWhitepaper } from '../src/scripts/audience-measurement.mjs'

const host = 'https://cowork.bruniaux.com'
const link = (href, place, attr) => ({
  href, hasAttribute: name => name === attr,
  matches: name => name === '.whitepaper-link',
  closest: name => name === place,
})

test('only explicit, current choices on Cowork count', () => {
  const now = 2 * lifetime
  for (const choice of ['accepted', 'declined']) {
    assert.equal(validChoice(JSON.stringify({ choice, at: now - 1 }), now).choice, choice)
    for (const at of [now - lifetime, now + 1, '1', null, 0.1])
      assert.equal(validChoice(JSON.stringify({ choice, at }), now), undefined)
  }
  for (const value of ['invalid', null, '{}', '{"choice":true,"at":1}', '{"token":"utm:google","at":1}'])
    assert.equal(validChoice(value, 2), undefined)
})

for (const prefix of ['/', '/fr/']) {
  test('only the six existing catalogue placements, ' + prefix, () => {
    const catalogue = host + prefix + 'whitepapers/'
    assert.equal(placementFor(prefix, link(catalogue, '.hero-quick-nav')), 'cw_home_catalogue')
    assert.equal(placementFor(prefix, link(catalogue, 'footer')), undefined)
    for (const [page, expected] of [['', 'cw_home_prompts'], ['prompts/', 'cw_prompts'],
      ['workflows/', 'cw_workflows'], ['glossary/', 'cw_glossary_prompts']]) {
      assert.equal(placementFor(prefix + page, link(catalogue + '#wp-01', '#prompts')), expected)
    }
    assert.equal(placementFor(prefix + 'glossary/', link(catalogue + '#wp-00')), 'cw_glossary_setup')
    for (const extra of ['#wp-00', '#wp-02', '?x=private#wp-01', '#wp-01-extra'])
      assert.equal(placementFor(prefix + 'prompts/', link(catalogue + extra)), undefined)
  })
}

test('count only HTML bridges, never credentials, attachments, pings or arbitrary destinations', () => {
  const dest = 'https://www.florian.bruniaux.com/'
  assert.equal(placementFor('/', link(dest + 'fr/offres/formation/?utm_source=cowork-guide#cohort')), 'cw_to_portfolio')
  assert.equal(placementFor('/', link('https://cc.bruniaux.com/?secret=foo')), 'cw_to_cc')
  for (const bad of [dest + 'foo/', dest + 'guides/foo.pdf', dest + 'api/subscribe/', 'https://cc.bruniaux.com.example/',
    'https://private@cc.bruniaux.com/', 'mailto:foo', 'http://cc.bruniaux.com/', 'https://cc.bruniaux.com:8443/'])
    assert.equal(placementFor('/', link(bad)), undefined)
  for (const attr of ['download', 'ping']) assert.equal(placementFor('/', link(dest, '', attr)), undefined)
})

test('no tracking before opt-in or after revocation, exactly one event per eligible click', t => {
  const documentEvents = {}
  const windowEvents = {}
  let saved
  const path = '/whitepapers/'
  const tags = []
  const guide = 'cw-01-effective-prompts-for-non-devs.en'
  const root = {
    dataset: { guides: guide }, querySelectorAll: () => [],
    querySelector: () => ({ setAttribute() {}, addEventListener() {}, querySelectorAll: () => [] }),
  }
  const mocks = {
    location: { origin: host, pathname: path, search: '?email=private', hash: '#secret' },
    document: {
      referrer: 'https://www.bing.com/search?q=private#secret',
      querySelector: selector => selector === '[data-cowork-audience]' ? root : { href: host + path },
      addEventListener: (name, handler) => { documentEvents[name] = handler },
      createElement: () => ({}), head: { append: el => tags.push(el) },
    },
    window: { addEventListener: (name, handler) => { windowEvents[name] = handler } },
    localStorage: { getItem: () => saved },
  }
  for (const [key, obj] of Object.entries(mocks)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable: true, value: obj })
    t.after(() => original ? Object.defineProperty(globalThis, key, original) : Reflect.deleteProperty(globalThis, key))
  }
  const click = { isTrusted: true, button: 0, target: { closest: () => link('https://cc.bruniaux.com/?x=private') } }
  initAudienceMeasurement()
  documentEvents.click(click)
  trackAcceptedWhitepaper(guide)
  assert.equal(tags.length, 0)
  assert.equal(window.dataLayer, undefined)
  const set = choice => {
    saved = JSON.stringify({ choice, at: Date.now() })
    windowEvents.storage({ key: null })
  }
  set('declined')
  assert.equal(tags.length, 0)
  document.prerendering = true
  set('accepted')
  assert.equal(tags.length, 0)
  document.prerendering = false
  documentEvents.prerenderingchange()
  initAudienceMeasurement()
  assert.equal(tags.length, 1)
  for (const ignored of [{ defaultPrevented: true }, { isTrusted: false }, { altKey: true }, { button: 2 }])
    documentEvents.click({ ...click, ...ignored })
  documentEvents.click(click)
  trackAcceptedWhitepaper(guide)
  trackAcceptedWhitepaper('private')
  set('declined')
  documentEvents.click(click)
  trackAcceptedWhitepaper(guide)
  saved = null
  windowEvents.storage({ key: null })
  assert.equal(window['ga-disable-G-WH1C8CM79E'], true)
  assert.equal(window.dataLayer.find(args => args[0] === 'config')[2].page_referrer, 'https://www.bing.com/')
  const events = window.dataLayer.map(args => [...args]).filter(args => args[0] === 'event')
  assert.deepEqual(events, [
    ['event', 'page_view', { page_location: host + path, page_referrer: 'https://www.bing.com/' }],
    ['event', 'resource_link_click', { placement: 'cw_to_cc' }],
    ['event', 'ebook_subscribe', { guide, format: 'pdf' }],
  ])
  assert.doesNotMatch(JSON.stringify(window.dataLayer), /private|secret/)
  try {
    set('accepted')
    set('accepted')
    assert.equal(tags.length, 1)
    assert.equal(window.dataLayer.filter(args => args[1] === 'page_view').length, 2)
    assert.equal(window['ga-disable-G-WH1C8CM79E'], false)
  } finally {
    saved = null
    windowEvents.storage({ key: null })
  }
})

test('withdrawal drops queued hits for this stream only and restores the original transport', async () => {
  const calls = []
  const fetch = async input => { calls.push(input); return new Response(null, { status: 204 }) }
  const sendBeacon = url => { calls.push(url); return true }
  const view = { location: new URL('https://example.test/'), fetch, navigator: { sendBeacon } }
  const endpoint = 'https://region1.google-analytics.com/g/collect?tid=G-SITE'
  const restore = blockPendingMeasurements(view, 'G-SITE')
  assert.equal((await view.fetch(new Request(endpoint))).type, 'error')
  assert.equal(view.navigator.sendBeacon(new URL(endpoint)), false)
  assert.deepEqual(calls, [])
  const other = [endpoint + '2', '/api/subscribe', 'https://notgoogle-analytics.com/g/collect?tid=G-SITE']
  for (const url of other) await view.fetch(url)
  assert.deepEqual(calls, other)
  restore()
  assert.equal(view.fetch, fetch)
  assert.equal(view.navigator.sendBeacon, sendBeacon)
  assert.equal((await view.fetch(endpoint)).status, 204)
})
