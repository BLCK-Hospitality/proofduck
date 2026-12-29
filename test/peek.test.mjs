import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { startApp, TEST_USER } from './app.mjs';

const CLI = fileURLToPath(new URL('../bin/proofduck.mjs', import.meta.url));
const CREDENTIALS = { PROOFDUCK_EMAIL: TEST_USER.email, PROOFDUCK_PASSWORD: TEST_USER.password };
let app;
let evil;

before(async () => {
  // 127.0.0.2 is loopback but not on the allow list, so it plays "somebody else's server".
  evil = await startApp({ host: '127.0.0.2' });
  app = await startApp({ evil: evil.url });
});
after(() => {
  app.close();
  evil.close();
});

async function run(args, { config, env = {} } = {}) {
  const cwd = await mkdtemp(path.join(tmpdir(), 'proofduck-'));
  if (config) {
    await writeFile(path.join(cwd, 'proofduck.config.json'), JSON.stringify(config));
  }
  const output = await new Promise((resolve) => {
    execFile(process.execPath, [CLI, 'peek', ...args, '--json'], { cwd, env: { ...process.env, ...env } }, (error, stdout) =>
      resolve({ code: error?.code ?? 0, stdout }),
    );
  });
  return { ...output, cwd, json: JSON.parse(output.stdout) };
}

const clean = (cwd) => rm(cwd, { recursive: true, force: true });

test('signs in and screenshots the pages', async () => {
  const { code, json, cwd, stdout } = await run([app.url, 'dashboard'], {
    config: { signIn: {}, routes: [{ path: '/dashboard', text: '3 ducks' }] },
    env: CREDENTIALS,
  });
  assert.equal(code, 0, stdout);
  assert.ok(existsSync(json.results[0].screenshot));
  assert.ok(!stdout.includes(TEST_USER.password));
  await clean(cwd);
});

test('a 500, a 404, both kinds of redirect and missing text all fail', async () => {
  const { code, json, cwd } = await run([app.url, 'broken', 'nope', 'dashboard', 'spa', '/'], {
    config: { routes: [{ path: '/', text: 'no such words' }] },
  });
  assert.equal(code, 1);
  assert.deepEqual(
    json.results.map((result) => result.error),
    ['HTTP 500', 'HTTP 404', 'redirected to /login', 'redirected to /login', 'text not found: no such words'],
  );
  await clean(cwd);
});

test('a redirect to another host fails and leaves no screenshot', async () => {
  const { code, json, cwd } = await run([app.url, 'away']);
  assert.equal(code, 1);
  assert.match(json.results[0].error, /not allowed/);
  assert.equal(json.results[0].screenshot, undefined);
  await clean(cwd);
});

test('a wrong password stops before any page is visited', async () => {
  const { code, json, cwd } = await run([app.url, 'dashboard'], {
    config: { signIn: {} },
    env: { ...CREDENTIALS, PROOFDUCK_PASSWORD: 'not-the-password' },
  });
  assert.equal(code, 2);
  assert.match(json.error, /Sign-in failed/);
  await clean(cwd);
});

for (const [name, loginAction] of [
  ['posts straight to another host', () => `${evil.url}/steal`],
  ['is redirected there with a 307', () => '/login-307'],
  ['is redirected there by two 307s', () => '/login-307-twice'],
]) {
  test(`the password is never sent when the form ${name}`, async () => {
    const trap = await startApp({ loginAction: loginAction(), evil: evil.url });
    evil.received.length = 0;
    const { code, json, cwd } = await run([trap.url, 'dashboard'], { config: { signIn: {} }, env: CREDENTIALS });
    trap.close();
    assert.equal(code, 2);
    assert.match(json.error, /Blocked the password/);
    assert.ok(!evil.received.some((request) => request.body.includes('quack')), JSON.stringify(evil.received));
    await clean(cwd);
  });
}

test('evidence containing the password is deleted', async () => {
  const { code, json, cwd } = await run([app.url, 'leak'], { config: { signIn: {} }, env: CREDENTIALS });
  assert.equal(code, 2);
  assert.match(json.error, /evidence was deleted/);
  assert.deepEqual(await readdir(path.join(cwd, '.proofduck', 'runs')), []);
  await clean(cwd);
});

test('refuses a host that is not allowed, and a config that holds a password', async () => {
  const outside = await run([evil.url, '/']);
  assert.equal(outside.code, 2);
  assert.match(outside.json.error, /Refusing/);
  const secret = await run([app.url, '/'], { config: { signIn: { password: 'x' } } });
  assert.equal(secret.code, 2);
  await clean(outside.cwd);
  await clean(secret.cwd);
});

test('nothing is typed when the sign-in page is on another host', async () => {
  evil.received.length = 0;
  const { code, json, cwd } = await run([app.url, 'dashboard'], { config: { signIn: { path: '/away' } }, env: CREDENTIALS });
  assert.equal(code, 2);
  assert.match(json.error, /Nothing was typed/);
  assert.ok(evil.received.every((request) => request.method === 'GET'));
  await clean(cwd);
});

test('a custom sign-in script works', async () => {
  const cwd = await mkdtemp(path.join(tmpdir(), 'proofduck-script-'));
  const script = path.join(cwd, 'sign-in.mjs');
  await writeFile(
    script,
    `export default async ({ page, baseUrl, email, password }) => {
      await page.goto(new URL('/login', baseUrl).href);
      await page.getByLabel('Email').fill(email);
      await page.getByLabel('Password').fill(password);
      await page.getByRole('button', { name: 'Sign in' }).click();
      await page.waitForURL('**/dashboard');
    };`,
  );
  const result = await run([app.url, 'dashboard'], { config: { signIn: { script } }, env: CREDENTIALS });
  assert.equal(result.code, 0, result.stdout);
  await clean(cwd);
  await clean(result.cwd);
});
