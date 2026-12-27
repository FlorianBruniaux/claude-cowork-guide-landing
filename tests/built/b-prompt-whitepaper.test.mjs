import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

for (const [lang, prefix, access] of [['en', '/', 'PDF by email'], ['fr', '/fr/', 'PDF par e-mail']]) {
  test(`home ${lang} links from the prompt example to the matching whitepaper in static HTML`, () => {
    const read = page => readFileSync(new URL(`../../dist${prefix}${page}index.html`, import.meta.url), 'utf8')
    const section = read('').match(/<section\b[^>]*id="prompts"[^>]*>([\s\S]*?)<\/section>/)?.[1]
    assert.ok(section)
    const links = [...section.matchAll(/<a\b[^>]*href="([^"]*)"[^>]*>([^<]*PDF[^<]*)<\/a>/g)]
    assert.equal(links.length, 1)
    assert.equal(links[0][1], prefix + 'whitepapers/#wp-01')
    assert.ok(links[0][2].includes(access))
    assert.match(read('whitepapers/'), /id="wp-01"[^>]*>(?:(?!id="wp-02")[\s\S])*?<h3[^>]*>[^<]*Prompts/)
  })
}
