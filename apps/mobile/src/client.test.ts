import assert from 'node:assert/strict'
import { test } from 'node:test'
import { isInsecureRemote, normalizeUrl } from './client.ts'

test('normalizeUrl: adds a scheme and keeps only the origin', () => {
  assert.equal(normalizeUrl('192.168.0.10:5173'), 'http://192.168.0.10:5173')
  assert.equal(normalizeUrl('localhost:5173/'), 'http://localhost:5173')
  assert.equal(normalizeUrl('devhub.example.com/settings'), 'https://devhub.example.com')
  assert.equal(normalizeUrl('HTTP://10.0.0.2:5173/x'), 'http://10.0.0.2:5173')
  assert.equal(normalizeUrl('  '), null)
  assert.equal(normalizeUrl('http://'), null)
})

test('isInsecureRemote: http is fine only on the local network', () => {
  assert.equal(isInsecureRemote('http://192.168.0.10:5173'), false)
  assert.equal(isInsecureRemote('http://meu-pc.local:5173'), false)
  assert.equal(isInsecureRemote('http://devhub.example.com'), true)
  assert.equal(isInsecureRemote('https://devhub.example.com'), false)
})
