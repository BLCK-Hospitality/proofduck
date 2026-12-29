import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isAllowed, redact, toRouteUrl } from '../src/urls.mjs';

test('localhost is allowed, lookalikes and other hosts are not', () => {
  for (const url of ['http://localhost:3000', 'http://127.0.0.1', 'http://[::1]:80', 'http://app.localhost']) {
    assert.equal(isAllowed(url), true, url);
  }
  for (const url of ['http://localhost.evil.test', 'http://127.0.0.1.evil.test', 'http://localhost@evil.test', 'http://evillocalhost', 'file:///etc/passwd']) {
    assert.equal(isAllowed(url), false, url);
  }
  assert.equal(isAllowed('https://preview.example.test', ['preview.example.test']), true);
  assert.equal(isAllowed('https://a.preview.example.test', ['preview.example.test']), false);
});

test('routes stay on the app and tolerate a missing slash', () => {
  assert.equal(toRouteUrl('dashboard', 'http://localhost:3000').href, 'http://localhost:3000/dashboard');
  assert.equal(toRouteUrl('.', 'http://localhost:3000').href, 'http://localhost:3000/');
  for (const route of ['https://evil.test/', '//evil.test/', 'javascript:alert(1)']) {
    assert.throws(() => toRouteUrl(route, 'http://localhost:3000'), /paths on your app/);
  }
  assert.throws(() => toRouteUrl('C:/Program Files/Git/dashboard', 'http://localhost:3000'), /shell rewrote/);
});

test('reported URLs lose their query and fragment', () => {
  assert.equal(redact('http://localhost/a?token=1#x'), 'http://localhost/a');
});
