<p align="center">
  <img src="art/banner.png" alt="A pixel art duck holding a magnifying glass, next to the word PROOFDUCK" width="720">
</p>

<p align="center"><b>"It works on my machine."</b><br>Cool. Can the duck see it?</p>

> 🐣 **Still hatching.** This page describes what proofduck is going to be. It isn't ready to install yet.

## What is this?

You label a pull request. proofduck starts a throwaway copy of your app, gives it some pretend data, has a look around in a real browser, and reports back **on the PR** with screenshots.

No more approving a change because the diff "looks right".

## How it works

1. 🏷️ **Label** your PR.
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
| 🥚 **Peek** | A preview URL and a test account | Screenshots of the pages you list. No AI, little setup. |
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

- GitHub Actions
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
3. Do you use GitHub Actions?
4. Does it already start with Docker Compose?
5. Which outside services can't it run without?

And tell us when it's annoying. Polite ducks ship bugs.

## License

[MIT](LICENSE). Take it, change it, teach it new tricks.
