import { SetupError } from './errors.mjs';

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/** Exact hostname match only: localhost and *.localhost always, anything else must be listed. */
export function isAllowed(url, allowedHosts = []) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return false;
  }
  const host = parsed.hostname;
  return LOCAL_HOSTS.has(host) || host.endsWith('.localhost') || allowedHosts.includes(host);
}

/** Drop query and fragment (they often carry tokens) from anything we report. */
export function redact(url) {
  try {
    const parsed = new URL(url);
    return `${parsed.origin}${parsed.pathname}`;
  } catch {
    return 'unknown';
  }
}

export function redactText(text) {
  return String(text).replace(/(https?:\/\/[^\s?#'"]+)[?#][^\s'"]*/g, '$1');
}

/** `dashboard` and `/dashboard` are the same route; a route may never leave the base origin. */
export function toRouteUrl(route, base) {
  if (/^[A-Za-z]:[\\/]/.test(route)) {
    throw new SetupError(
      `"${route}" looks like a route your shell rewrote into a file path (Git Bash does this). ` +
        'Drop the leading slash: use "dashboard" instead of "/dashboard", and "." for the home page.',
    );
  }
  const absolute = /^[a-z][a-z0-9+.-]*:/i.test(route) || route.startsWith('//');
  const url = absolute ? null : new URL(route.startsWith('/') ? route : `/${route}`, base);
  if (!url || url.origin !== new URL(base).origin) {
    throw new SetupError(`Routes are paths on your app, not full URLs: "${route}"`);
  }
  return url;
}

export function samePath(a, b) {
  const trim = (path) => path.replace(/\/+$/, '') || '/';
  return trim(a) === trim(b);
}
