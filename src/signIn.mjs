import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { SetupError } from './errors.mjs';
import { isAllowed, redact, samePath, toRouteUrl } from './urls.mjs';

const TIMEOUT_MS = 10_000;
const MAX_HOPS = 5;

function carries(request, password) {
  const haystack = `${request.url()}\n${request.postData() ?? ''}`;
  const forms = [password, encodeURIComponent(password), JSON.stringify(password).slice(1, -1)];
  forms.push(new URLSearchParams({ p: password }).toString().slice(2));
  return forms.some((form) => haystack.includes(form));
}

/**
 * The browser re-sends the body on a 307 or 308 without asking us again, so walk the whole chain
 * first and hand the browser the response only if every hop stays on an allowed host.
 */
async function checkRedirects(route, allowedHosts, blocked) {
  const request = route.request();
  let url = request.url();
  let first = null;
  for (let hop = 0; hop < MAX_HOPS; hop += 1) {
    const response = await route.fetch({ url, maxRedirects: 0 }).catch(() => null);
    if (!response) {
      return null;
    }
    first ??= response;
    const location = response.headers().location;
    if (![307, 308].includes(response.status()) || !location) {
      return first;
    }
    const next = new URL(location, url);
    if (!isAllowed(next.href, allowedHosts)) {
      blocked.push(next.hostname);
      return null;
    }
    url = next.href;
  }
  return null;
}

/** Stops any request carrying the password from reaching a host that is not allowed, redirects included. */
async function guardPassword(context, password, allowedHosts, blocked) {
  await context.route('**/*', async (route) => {
    const request = route.request();
    if (!carries(request, password)) {
      return route.fallback();
    }
    if (!isAllowed(request.url(), allowedHosts)) {
      blocked.push(new URL(request.url()).hostname);
      return route.abort();
    }
    const response = await checkRedirects(route, allowedHosts, blocked);
    return response ? route.fulfill({ response }) : route.abort();
  });
}

async function fillForm(page, { baseUrl, signIn, email, password, allowedHosts }) {
  const loginPath = signIn.path ?? '/login';
  await page.goto(toRouteUrl(loginPath, baseUrl).href);
  const assertAllowedPage = () => {
    if (!isAllowed(page.url(), allowedHosts)) {
      throw new SetupError(`Sign-in page is on a host that is not allowed: ${redact(page.url())}. Nothing was typed.`);
    }
  };
  assertAllowedPage();
  await page.fill(signIn.emailSelector ?? 'input[type="email"]', email, { timeout: TIMEOUT_MS });
  assertAllowedPage();
  await page.fill(signIn.passwordSelector ?? 'input[type="password"]', password, { timeout: TIMEOUT_MS });
  await page.click(signIn.submitSelector ?? 'button[type="submit"]', { timeout: TIMEOUT_MS });
  await page.waitForURL((url) => !samePath(url.pathname, new URL(loginPath, baseUrl).pathname), {
    timeout: TIMEOUT_MS,
  });
}

export async function signIn(context, { baseUrl, config, allowedHosts, env }) {
  const email = env.PROOFDUCK_EMAIL;
  const password = env.PROOFDUCK_PASSWORD;
  if (!email || !password) {
    throw new SetupError('Sign-in is configured: set PROOFDUCK_EMAIL and PROOFDUCK_PASSWORD (use a test account).');
  }
  const blocked = [];
  await guardPassword(context, password, allowedHosts, blocked);
  const page = await context.newPage();
  try {
    if (config.signIn.script) {
      const file = path.resolve(config.dir, config.signIn.script);
      const script = await import(pathToFileURL(file).href);
      await script.default({ page, baseUrl, email, password });
    } else {
      await fillForm(page, { baseUrl, signIn: config.signIn, email, password, allowedHosts });
    }
    // A blocked submit still changes the address (to the browser's error page), so check both.
    if (blocked.length || !isAllowed(page.url(), allowedHosts)) {
      throw new Error('sign-in did not end on the app');
    }
  } catch (error) {
    if (blocked.length) {
      throw new SetupError(
        `Blocked the password from going to ${blocked[0]}. If that is your auth server, add it to allowedHosts.`,
      );
    }
    if (error instanceof SetupError) {
      throw error;
    }
    throw new SetupError('Sign-in failed. Check the test account, the sign-in path and the selectors.');
  } finally {
    await page.close();
  }
}
