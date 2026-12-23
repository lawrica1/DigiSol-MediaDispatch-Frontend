import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { normalise, TEXT } = createRequire(import.meta.url)('../src/setup.js');

test('accepts https addresses and keeps only the origin', () => {
  assert.deepEqual(normalise(' https://app.example.com/en/login?x=1 '), {
    ok: true,
    url: 'https://app.example.com',
  });
  assert.deepEqual(normalise('app.example.com'), { ok: true, url: 'https://app.example.com' });
  assert.deepEqual(normalise('https://app.example.com:8443'), {
    ok: true,
    url: 'https://app.example.com:8443',
  });
});

test('allows plain http only for this computer', () => {
  assert.deepEqual(normalise('http://localhost:3000'), { ok: true, url: 'http://localhost:3000' });
  assert.deepEqual(normalise('http://127.0.0.1:3000/x'), { ok: true, url: 'http://127.0.0.1:3000' });
  assert.equal(normalise('http://app.example.com').reason, 'https');
  assert.equal(normalise('ftp://app.example.com').reason, 'https');
});

test('refuses empty, malformed and credential-bearing addresses', () => {
  assert.equal(normalise('').reason, 'empty');
  assert.equal(normalise('https://').reason, 'invalid');
  assert.equal(normalise('https://user:pw@app.example.com').reason, 'invalid');
});

test('every message exists in English and French', () => {
  assert.deepEqual(Object.keys(TEXT.en).sort(), Object.keys(TEXT.fr).sort());
});
