import assert from 'node:assert/strict'
import test from 'node:test'
import { isEmailSyntax } from '../src/scripts/email-validation.mjs'

for (const [email, expected] of [
  ['', false], ['adresse-invalide', false], ['a@b', false], ['a@b.c', false],
  ['bad..dots@duck.com', false], ['.bad@example.com', false], ['bad.@example.com', false],
  ['a@-relay.duck.com', false], ['a@relay..duck.com', false], ['a@relay_.com', false],
  ['Name <reader@example.com>', false], ['reader@example.com\n', false],
  ['a'.repeat(65) + '@example.com', false], ['a@' + 'b'.repeat(64) + '.com', false],
  ['a'.repeat(64) + '@' + ('b'.repeat(62) + '.').repeat(3) + 'com', false],
  ['dd@dd.com', true], ['reader+Notes@EXAMPLE.COM', true], ['a@b.cc', true],
  ['reader@duck.com', true], ['reader@private.icloud.com', true],
  ['reader@xn--bcher-kva.example', true], ['reader@studio.example.test', true],
  ["o'connor@example.com", true], ['tag{one}|two~@example.com', true],
]) {
  test('email syntax: ' + JSON.stringify(email), () => {
    assert.equal(isEmailSyntax(email), expected)
  })
}
