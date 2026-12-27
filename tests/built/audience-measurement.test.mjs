import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

for (const prefix of ['/', '/fr/']) {
  test('no eager Google tag, preconnect, or duplicate consent UI on ' + prefix, () => {
    for (const page of ['', 'guide/', 'workflows/', 'prompts/', 'glossary/', 'whitepapers/']) {
      const html = readFileSync(new URL(`../../dist${prefix}${page}index.html`, import.meta.url), 'utf8')
      assert.doesNotMatch(html, /googletagmanager\.com|google-analytics\.com|\bgtag\s*\(/)
      assert.equal((html.match(/data-cowork-audience\b/g) || []).length, 1)
      assert.equal((html.match(/data-audience-choice="declined"/g) || []).length, 1)
      assert.equal((html.match(/data-audience-choice="accepted"/g) || []).length, 1)
      if (page === 'whitepapers/') {
        const ids = html.match(/data-guides="([^"]+)"/)[1].split(' ')
        assert.deepEqual(ids, [...html.matchAll(/<form\b[^>]*data-slug="([^"]+)"/g)].map(m => m[1]))
        assert.equal(ids.length, 16)
      }
    }
  })
}
