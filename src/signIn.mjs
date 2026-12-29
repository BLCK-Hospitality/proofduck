import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { SetupError } from './errors.mjs';
import { isAllowed, redact, samePath, toRouteUrl } from './urls.mjs';

const TIMEOUT_MS = 10_000;

function carries(request, password) {
  const haystack = `${request.url()}\n${request.postData() ?? ''}`;
  const forms = [password, encodeURIComponent(password), JSON.stringify(password).slice(1, -1)];
  forms.push(new URLSearchParams({ p: password }).toString().slice(2));
  return forms.some((form) => haystack.includes(form));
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
    const response = await route.fetch({ maxRedirects: 0 }).catch(() => null);
    if (!response) {
      return route.abort();
    }
    const location = response.headers().location;
    if ([307, 308].includes(response.status()) && location) {
      const next = new URL(location, request.url());
      if (!isAllowed(next.href, allowedHosts)) {
        blocked.push(next.hostname);
        return route.abort();
      }
    }
    return route.fulfill({ response });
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
