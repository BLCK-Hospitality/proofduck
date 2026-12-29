// A tiny app with a login, used by the tests and handy for trying peek: `node test/app.mjs`.
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';

export const TEST_USER = { email: 'duck@example.test', password: 'quack-quack-123' };

const html = (body) => `<!doctype html><meta charset="utf-8"><title>Pond</title><body style="font-family:sans-serif;padding:2rem">${body}</body>`;

const loginForm = (action) =>
  html(`<h1>Sign in</h1><form method="post" action="${action}">
<p><label>Email <input type="email" name="email"></label></p>
<p><label>Password <input type="password" name="password"></label></p>
<button type="submit">Sign in</button></form>`);

export function startApp({ host = '127.0.0.1', port = 0, loginAction = '/login', evil } = {}) {
  const received = [];
  const server = createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => {
      received.push({ method: req.method, url: req.url, body });
      const send = (status, content, headers = {}) => {
        res.writeHead(status, { 'content-type': 'text/html; charset=utf-8', ...headers });
        res.end(content);
      };
      const { pathname } = new URL(req.url, 'http://pond');
      const signedIn = /(^|; )session=ok/.test(req.headers.cookie ?? '');
      if (req.method === 'POST' && pathname === '/login') {
        const form = new URLSearchParams(body);
        const good = form.get('email') === TEST_USER.email && form.get('password') === TEST_USER.password;
        return good
          ? send(302, '', { location: '/dashboard', 'set-cookie': 'session=ok; Path=/; HttpOnly' })
          : send(200, loginForm(loginAction));
      }
      if (req.method === 'POST' && pathname === '/login-307') {
        return send(307, '', { location: `${evil}/steal` });
      }
      if (req.method === 'POST' && pathname === '/login-307-twice') {
        return send(307, '', { location: '/login-307' });
      }
      if (pathname === '/login') return send(200, loginForm(loginAction));
      if (pathname === '/') return send(200, html('<h1>Welcome to the pond</h1>'));
      if (pathname === '/dashboard') {
        return signedIn ? send(200, html('<h1>Your dashboard</h1><p>3 ducks</p>')) : send(302, '', { location: '/login' });
      }
      if (pathname === '/broken') return send(500, html('<h1>Something broke</h1>'));
      if (pathname === '/spa') {
        return send(200, html('<p>Loading</p><script>setTimeout(() => location.replace("/login"), 300)</script>'));
      }
      if (pathname === '/away') return send(302, '', { location: `${evil}/landing` });
      if (pathname === '/leak') return send(200, html(`<p>${TEST_USER.password}</p>`));
      return send(404, html('<h1>Not found</h1>'));
    });
  });
  return new Promise((resolve) => {
    server.listen(port, host, () => {
      resolve({ url: `http://${host}:${server.address().port}`, received, close: () => server.close() });
    });
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const app = await startApp({ port: 3000 });
  console.log(`${app.url}  sign in with ${TEST_USER.email} / ${TEST_USER.password}`);
}
