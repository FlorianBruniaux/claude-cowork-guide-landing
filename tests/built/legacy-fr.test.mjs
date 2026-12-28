import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import test from 'node:test'

const dist = new URL('../../dist/', import.meta.url)
const read = name => readFileSync(new URL(name, dist), 'utf8')

test('the legacy French homepage ships as an instant redirect with a usable fallback', () => {
  const html = read('index.fr.html')
  assert.match(html, /<meta http-equiv="refresh" content="0;url=\/fr\/">/i)
  assert.match(html, /<link rel="canonical" href="https:\/\/cowork\.bruniaux\.com\/fr\/">/)
  assert.match(html, /<a href="\/fr\/">[^<]+<\/a>/)
  assert.doesNotMatch(html, /noindex|gtag|googletagmanager|<script[^>]+src=/i)
  assert.match(read('fr/index.html'), /<html[^>]+lang="fr"/)
  const maps = readdirSync(dist).filter(name => /^sitemap.*\.xml$/.test(name)).map(read).join('')
  assert.ok(maps.includes('<loc>https://cowork.bruniaux.com/fr/</loc>'))
  assert.ok(!maps.includes('index.fr.html'))
})

test('old bookmarks keep their query and fragment without changing the destination', () => {
  const script = read('index.fr.html').match(/<script>([\s\S]*?)<\/script>/)[1]
  for (const [search, hash] of [['', ''], ['?utm_source=guide&v=a%2Bb', ''], ['', '#guide'], ['?v=1&v=2', '#guide']]) {
    const calls = []
    runInNewContext(script, { location: { search, hash, replace: path => calls.push(path) } })
    assert.deepEqual(calls, search || hash ? [`/fr/${search}${hash}`] : [])
  }
})
