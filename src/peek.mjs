import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import { SetupError } from './errors.mjs';
import { signIn } from './signIn.mjs';
import { isAllowed, redact, redactText, samePath, toRouteUrl } from './urls.mjs';

const NAVIGATION_TIMEOUT_MS = 30_000;
const TEXT_TIMEOUT_MS = 5_000;
const SETTLE_LIMIT_MS = 10_000;

/** Single-page apps often redirect after a 200, so wait until the address stops changing. */
async function settle(page, quietMs) {
  const deadline = Date.now() + SETTLE_LIMIT_MS;
  let last = page.url();
  let since = Date.now();
  while (Date.now() - since < quietMs && Date.now() < deadline) {
    await page.waitForTimeout(100);
    if (page.url() !== last) {
      last = page.url();
      since = Date.now();
    }
  }
}

function judge({ status, finalPath, expectedPath, textFound, text }) {
  if (status >= 400) {
    return `HTTP ${status}`;
  }
  if (!samePath(finalPath, expectedPath)) {
    return `redirected to ${finalPath}`;
  }
  if (text && !textFound) {
    return `text not found: ${text}`;
  }
  return null;
}

async function visit(context, route, { index, runDir, allowedHosts, settleMs }) {
  const page = await context.newPage();
  const consoleErrors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') {
      consoleErrors.push(redactText(message.text()));
    }
  });
  page.on('pageerror', (error) => consoleErrors.push(redactText(error.message)));
  const result = { route: route.url.pathname, ok: false, status: null, finalUrl: null, consoleErrors };
  try {
    const response = await page.goto(route.url.href, { timeout: NAVIGATION_TIMEOUT_MS });
    result.status = response?.status() ?? null;
    let textFound = false;
    if (route.text) {
      textFound = await page
        .getByText(route.text)
        .first()
        .waitFor({ timeout: TEXT_TIMEOUT_MS })
        .then(() => true, () => false);
    }
    await settle(page, settleMs);
    result.finalUrl = redact(page.url());
    if (!isAllowed(page.url(), allowedHosts)) {
      result.error = `left for a host that is not allowed: ${result.finalUrl} (no screenshot taken)`;
      return result;
    }
    const finalPath = new URL(page.url()).pathname;
    const expectedPath = route.expectPath ?? route.url.pathname;
    const error = judge({ status: result.status, finalPath, expectedPath, textFound, text: route.text });
    const name = `${String(index + 1).padStart(2, '0')}-${route.url.pathname.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '') || 'home'}`;
    result.screenshot = path.join(runDir, `${name}.png`);
    await page.screenshot({ path: result.screenshot, fullPage: true, mask: [page.locator('input[type="password"]')] });
    result.pageText = path.join(runDir, `${name}.txt`);
    await writeFile(result.pageText, await page.locator('body').innerText());
    result.ok = !error;
    if (error) {
      result.error = error;
    }
  } catch (error) {
    result.error = redactText(error.message.split('\n')[0]);
  } finally {
    await page.close();
  }
  return result;
}

async function launch() {
  try {
    return await chromium.launch();
  } catch (error) {
    if (/Executable doesn't exist/.test(error.message)) {
      throw new SetupError('No browser yet. Run: npx playwright install chromium');
    }
    throw new SetupError(`Could not start the browser: ${error.message.split('\n')[0]}`);
  }
}

async function assertNoSecret(run, runDir, secret) {
  if (!secret) {
    return;
  }
  const texts = [JSON.stringify(run)];
  for (const file of await readdir(runDir)) {
    if (file.endsWith('.txt')) {
      texts.push(await readFile(path.join(runDir, file), 'utf8'));
    }
  }
  const escaped = JSON.stringify(secret).slice(1, -1);
  if (texts.some((text) => text.includes(secret) || text.includes(escaped))) {
    await rm(runDir, { recursive: true, force: true });
    throw new SetupError('The test password showed up in the page or console. The evidence was deleted.');
  }
}

export async function peek({ baseUrl, routes, config, cwd, env }) {
  const allowedHosts = config.allowedHosts ?? [];
  if (!isAllowed(baseUrl, allowedHosts)) {
    throw new SetupError(
      `Refusing ${redact(baseUrl)}: only localhost and hosts listed in allowedHosts are allowed. Never list production.`,
    );
  }
  const wanted = routes.length ? routes : (config.routes ?? []);
  if (!wanted.length) {
    throw new SetupError('Nothing to look at: pass routes, or list them under "routes" in the config.');
  }
  const targets = wanted.map((entry) => {
    const route = typeof entry === 'string' ? { path: entry } : entry;
    // A route typed on the command line still picks up its expectations from the config.
    const known = (config.routes ?? []).find((item) => item.path && item.path.replace(/^\//, '') === route.path.replace(/^\//, ''));
    return { ...known, ...route, url: toRouteUrl(route.path, baseUrl) };
  });

  const home = path.join(cwd, '.proofduck');
  const runId = new Date().toISOString().replace(/[:.]/g, '-');
  const runDir = path.join(home, 'runs', runId);
  await mkdir(runDir, { recursive: true });
  await writeFile(path.join(home, '.gitignore'), '*\n');

  const browser = await launch();
  const results = [];
  try {
    const context = await browser.newContext({ viewport: config.viewport ?? { width: 1280, height: 800 } });
    if (config.signIn) {
      await signIn(context, { baseUrl, config, allowedHosts, env });
    }
    for (const [index, route] of targets.entries()) {
      results.push(await visit(context, route, { index, runDir, allowedHosts, settleMs: config.settleMs ?? 1000 }));
    }
  } finally {
    await browser.close();
  }

  const run = { ok: results.every((result) => result.ok), baseUrl: redact(baseUrl), runDir, results };
  await assertNoSecret(run, runDir, config.signIn ? env.PROOFDUCK_PASSWORD : null);
  await writeFile(path.join(runDir, 'result.json'), `${JSON.stringify(run, null, 2)}\n`);
  return run;
}
