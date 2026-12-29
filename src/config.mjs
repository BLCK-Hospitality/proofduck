import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { SetupError } from './errors.mjs';

const DEFAULT_FILE = 'proofduck.config.json';
const KEYS = new Set(['allowedHosts', 'routes', 'signIn', 'viewport', 'settleMs']);

export async function loadConfig(file, cwd) {
  const target = path.resolve(cwd, file ?? DEFAULT_FILE);
  let raw;
  try {
    raw = await readFile(target, 'utf8');
  } catch (error) {
    if (!file && error.code === 'ENOENT') {
      return { dir: cwd };
    }
    throw new SetupError(`Cannot read config ${target}: ${error.code ?? error.message}`);
  }
  let config;
  try {
    config = JSON.parse(raw);
  } catch {
    throw new SetupError(`Config is not valid JSON: ${target}`);
  }
  const unknown = Object.keys(config).filter((key) => !KEYS.has(key));
  if (unknown.length) {
    throw new SetupError(`Unknown config keys: ${unknown.join(', ')}`);
  }
  if (config.signIn?.password || config.signIn?.email) {
    throw new SetupError('Do not put credentials in the config. Use PROOFDUCK_EMAIL and PROOFDUCK_PASSWORD.');
  }
  return { ...config, dir: path.dirname(target) };
}
