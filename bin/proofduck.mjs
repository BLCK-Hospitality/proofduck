#!/usr/bin/env node
import { parseArgs } from 'node:util';
import { loadConfig } from '../src/config.mjs';
import { SetupError } from '../src/errors.mjs';
import { peek } from '../src/peek.mjs';
import { redactText } from '../src/urls.mjs';

const USAGE = `Usage: proofduck peek <url> [routes...] [--config file] [--json]

  proofduck peek http://localhost:3000 dashboard settings

Exit codes: 0 every page passed, 1 a page failed, 2 refused or not set up.
Sign-in credentials come from PROOFDUCK_EMAIL and PROOFDUCK_PASSWORD.`;

async function main(argv) {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: { config: { type: 'string' }, json: { type: 'boolean' }, help: { type: 'boolean', short: 'h' } },
  });
  const [command, baseUrl, ...routes] = positionals;
  if (values.help) {
    console.log(USAGE);
    return 0;
  }
  if (command !== 'peek' || !baseUrl) {
    throw new SetupError(USAGE);
  }
  const cwd = process.cwd();
  const config = await loadConfig(values.config, cwd);
  const run = await peek({ baseUrl, routes, config, cwd, env: process.env });
  if (values.json) {
    console.log(JSON.stringify(run, null, 2));
  } else {
    for (const result of run.results) {
      console.log(`${result.ok ? '✅' : '❌'} ${result.route}  ${result.ok ? result.status : result.error}`);
    }
    console.log(`\nScreenshots: ${run.runDir}`);
  }
  return run.ok ? 0 : 1;
}

try {
  process.exitCode = await main(process.argv.slice(2));
} catch (error) {
  const message = redactText(error.message);
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify({ ok: false, error: message }, null, 2));
  } else {
    console.error(message);
  }
  process.exitCode = 2;
}
