<p align="center">
  <img src="art/banner.png" alt="A pixel art duck holding a magnifying glass, next to the word PROOFDUCK" width="720">
</p>

<p align="center"><b>"It works on my machine."</b><br>Cool. Can the duck see it?</p>

> 🐣 **Still hatching.** `peek` works from a clone. Everything else on this page is the plan.

## What is this?

Your coding agent says it's done. proofduck opens your app in a real browser, takes screenshots and reports what loaded and what didn't, so the agent can look before you have to.

No more approving a change because the diff "looks right".

## Try Peek

You need Node 20 or newer. proofduck isn't on npm yet, so run it from a clone:

```bash
git clone https://github.com/BLCK-Hospitality/proofduck
cd proofduck
npm install
npx playwright install chromium
```

Start your app, then run this from your app's folder:

```bash
node path/to/proofduck/bin/proofduck.mjs peek http://localhost:3000 dashboard settings
```

```text
✅ /dashboard  200
❌ /settings  HTTP 500
```

A page fails on an error status, a redirect somewhere else or missing text. Screenshots, page text and `result.json` land in `.proofduck/runs/`, which git ignores. Add `--json` for agents. Exit codes: `0` all passed, `1` a page failed, `2` refused or not set up.

Write routes without the leading slash, and use `.` for the home page, because Git Bash on Windows rewrites `/dashboard` into a file path.

### Signing in and expectations

Put `proofduck.config.json` in your app's folder:

```json
{
  "signIn": { "path": "/login" },
  "routes": [{ "path": "/dashboard", "text": "Welcome" }],
  "allowedHosts": []
}
```

Set `PROOFDUCK_EMAIL` and `PROOFDUCK_PASSWORD` to a **test account**. The default is a plain email and password form; override `emailSelector`, `passwordSelector` or `submitSelector` under `signIn`. For anything else, point `signIn.script` at your own module: `export default async ({ page, baseUrl, email, password }) => {}`.

### What keeps it safe, and what doesn't

- It only starts on localhost or a host you list in `allowedHosts`. If a page redirects elsewhere, it fails and no screenshot or page text is saved. Never list production.
- A request carrying the password to any other host is blocked. If your auth server lives elsewhere, list it.
- Evidence is deleted if the password shows up in page text or console output. Screenshots aren't scanned.
- It is not a sandbox. A sign-in script is your own code, WebSockets aren't checked, and whoever can edit the config or the screenshots can change the result. A local run is feedback for your agent, not proof for a reviewer.

## How the full thing will work

1. 🦆 **Ask.** You or your agent run one command. Running it in CI comes after.
2. 📦 **Boot** a disposable copy of your app, with no internet.
3. 🌱 **Seed** the data the change needs, such as a user, an order or a booking.
4. 👀 **Look** at the pages. If something needs clicking, an agent does the clicking.
5. 💬 **Comment** on the PR with what it saw.

## The duck's verdicts

| | Verdict | Meaning |
|:-:|---|---|
| <img src="art/matches.png" alt="Green check" width="40"> | **Matches** | The evidence backs up the change. |
| <img src="art/differs.png" alt="Red cross" width="40"> | **Differs** | Something didn't do what the PR says. |
| <img src="art/look.png" alt="Yellow exclamation mark" width="40"> | **Needs a look** | The duck isn't sure. Your turn. |

A failed check stays failed. The AI can make a verdict stricter, never kinder.

## Three ways to use it

| Start here | What you give it | What you get |
|---|---|---|
| 🥚 **Peek** | A local or allowed URL, and a test account if you need sign-in | Screenshots of the pages you list. No AI, little setup. |
| 🐥 **Proof** | A Docker Compose file and a sign-in command | A verdict on your PR, from a disposable copy. |
| 🦆 **Proof that clicks** | The same | The agent fills in forms and walks through flows. |

## Do I need your stack?

That's the plan: no. If Docker Compose can boot your app offline and a command can sign a test user in, the duck can visit. Rails, Django, Next, Go: that is the idea, though no stack besides ours has been tried yet.

## Seeds, or how the duck gets something to look at

An empty app proves nothing. A **seed** is a small, named recipe for test data.

- Your coding agent drafts your seed catalog with a skill.
- proofduck runs each new or changed seed and posts a screenshot and the changed rows. **You check them.**
- A seed added in the same PR can't earn a green verdict until it's merged. Nobody grades their own homework.

## Screenshots on the PR

The plan is to post them with the [GitHub CLI](https://cli.github.com), version 2.99 or newer:

```bash
gh pr comment <number> --body "What the duck saw" --attach screenshot.png
```

| Where it runs | Screenshots show up as |
|---|---|
| Your machine or your agent's, after `gh auth login` | Inline images (per GitHub's docs, not tested by us yet) |
| GitHub Actions with a classic personal access token | Inline images (per GitHub's docs, not tested by us yet) |
| GitHub Actions with the default `GITHUB_TOKEN` | A download link. We tested it: attaching is refused. |

A classic token can reach every repo you can, so think before you store one.

## What you'll need

- Node 20 or newer
- GitHub Actions, for the CI run
- Docker Compose (for Proof and Proof that clicks)
- Your own Anthropic API key, for the verdict and the clicking
- Fakes for outside services such as payments and email

## Before you turn it on

- **What the AI receives:** your PR’s text and code changes, screenshots, page text and database changes. Use only pretend data.
- **Who can see the evidence:** on a public repo, anyone can see the screenshots and comments. Give Peek a test account on an environment with no real data.

## Not yet

- Pull requests from forks. Only branches in your own repo.
- The clicking agent on preview URLs.
- Pointing any of this at production. The duck stays out.

## Want to be an early duckling? 🐤

Tell us about your app:

1. What language and framework?
2. Which database?
3. Which coding agent do you use, and do you use GitHub Actions?
4. Does it already start with Docker Compose?
5. Which outside services can't it run without?

And tell us when it's annoying. Polite ducks ship bugs.

## License

[MIT](LICENSE). Take it, change it, teach it new tricks.
