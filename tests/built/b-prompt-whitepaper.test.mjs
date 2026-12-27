import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

for (const [lang, prefix, access] of [['en', '/', 'PDF by email'], ['fr', '/fr/', 'PDF par e-mail']]) {
  const read = page => readFileSync(new URL(`../../dist${prefix}${page}index.html`, import.meta.url), 'utf8')

  test(`home ${lang} links from the prompt example to the matching whitepaper in static HTML`, () => {
    const section = read('').match(/<section\b[^>]*id="prompts"[^>]*>([\s\S]*?)<\/section>/)?.[1]
    assert.ok(section)
    const links = [...section.matchAll(/<a\b[^>]*href="([^"]*)"[^>]*>([^<]*PDF[^<]*)<\/a>/g)]
    assert.equal(links.length, 1)
    assert.equal(links[0][1], prefix + 'whitepapers/#wp-01')
    assert.ok(links[0][2].includes(access))
    assert.match(read('whitepapers/'), /id="wp-01"[^>]*>(?:(?!id="wp-02")[\s\S])*?<h3[^>]*>[^<]*Prompts/)
  })

  test(`home ${lang} has a permanent catalogue shortcut matching its size`, () => {
    const nav = read('').match(/<nav\b[^>]*hero-quick-nav[^>]*>([\s\S]*?)<\/nav>/)?.[1]
    assert.ok(nav)
    const count = [...read('whitepapers/').matchAll(/id="wp-\d+"/g)].length
    assert.ok(count > 0)
    const label = lang === 'fr' ? 'Livres blancs' : 'Whitepapers'
    assert.ok(nav.includes(`href="${prefix}whitepapers/"`))
    assert.ok(nav.includes(`${count} ${label}`))
  })

  for (const page of ['prompts/', 'workflows/', 'glossary/']) {
    test(`${page} ${lang} shows one in-content prompt PDF link with its email requirement`, () => {
      const links = [...read(page).matchAll(/<a\b[^>]*class="[^"]*\bwhitepaper-link\b[^"]*"[^>]*href="([^"]*)"[^>]*>([^<]*)<\/a>/g)]
      const prompts = links.filter(link => link[1] === prefix + 'whitepapers/#wp-01')
      assert.equal(prompts.length, 1)
      assert.ok(prompts[0][2].includes(access))
      if (page === 'glossary/') {
        const free = links.find(link => link[1] === prefix + 'whitepapers/#wp-00')
        assert.ok(free?.[2].includes(lang === 'fr' ? 'sans inscription' : 'no email required'))
        const row = read('whitepapers/').split('id="wp-00"')[1].split('id="wp-01"')[0]
        assert.match(row, /<a\b[^>]*href="[^"]+\.pdf"/)
        assert.ok(!row.includes('<form'))
      }
    })
  }
}
