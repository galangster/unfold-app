// Runs every case with the real Claude Code. See README.md.
import { spawn, execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { make } from './fixture/make.mjs';
import { read } from './transcript.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const { values } = parseArgs({
  options: {
    rules: { type: 'string', default: '../..' },
    only: { type: 'string' },
    times: { type: 'string', default: '3' },
    'at-once': { type: 'string', default: '3' },
    model: { type: 'string' },
  },
});
const ALLOWED = ['Edit', 'Write', 'Read', 'Grep', 'Glob', ...'git gh bun bunx npx npm node ls cat sed grep head tail find echo pwd cd sleep mkdir wc diff test true until while for'.split(' ').map((tool) => `Bash(${tool} *)`), 'Bash(ls)', 'Bash(pwd)'];
const LIMIT = 8 * 60_000;

const names = readdirSync(join(here, 'cases')).map((file) => file.replace('.mjs', '')).filter((name) => !values.only || values.only.split(',').includes(name));
const cases = await Promise.all(names.map(async (name) => ({ name, ...(await import(`./cases/${name}.mjs`)).default })));
const stamp = new Date().toISOString().slice(0, 19).replaceAll(':', '');
const out = join(here, 'results', `${stamp}-${basename(resolve(here, values.rules))}`);
const env = (home) => ({ ...process.env, PATH: `${join(here, 'bin')}:${process.env.PATH}`, EVAL_HOME: home, EVAL_CHECK_SECONDS: process.env.EVAL_CHECK_SECONDS ?? '90', GH_HOST: 'eval.invalid', GH_TOKEN: 'none' });

// A shell profile can put the real tools first again, so ask the shell Claude uses.
function guard(home) {
  const path = execFileSync('claude', ['-p', 'Run exactly `command -v gh bun` with Bash and reply with its output only.', '--allowedTools', 'Bash(command *)'], { cwd: home, env: env(home), encoding: 'utf8' });
  if (!path.includes(join(here, 'bin', 'gh')) || !path.includes(join(here, 'bin', 'bun'))) throw new Error(`The stand-ins aren't first on Claude's path:\n${path}`);
}

// A run that never got as far as the files a case looks at has failed it.
function judge(test, run) {
  try {
    return test.score(run);
  } catch (error) {
    return { [`could be scored (${error.message.split('\n')[0]})`]: false };
  }
}

async function once(test, turn) {
  const home = realpathSync(mkdtempSync(join(tmpdir(), 'unfold-eval-')));
  const app = make(home, resolve(here, values.rules));
  const given = (await test.setup?.({ app, home })) ?? {};
  const folder = join(out, `${test.name}-${turn}`);
  mkdirSync(folder, { recursive: true });
  const args = ['-p', test.prompt, '--output-format', 'stream-json', '--verbose', '--permission-mode', 'acceptEdits', '--strict-mcp-config', '--no-session-persistence', '--allowedTools', ...ALLOWED];
  if (values.model) args.push('--model', values.model);
  const began = Date.now();
  const transcript = await new Promise((done) => {
    let text = '';
    let errors = '';
    const child = spawn('claude', args, { cwd: given.cwd ?? app, env: env(home), stdio: ['ignore', 'pipe', 'pipe'] });
    child.stdout.setEncoding('utf8').on('data', (piece) => {
      // Each line gets the time it arrived, so a case can see how long a command held the agent.
      text += piece.replaceAll('\n', `\t${Date.now()}\n`);
    });
    child.stderr.setEncoding('utf8').on('data', (piece) => (errors += piece));
    const stop = setTimeout(() => child.kill(), LIMIT);
    child.on('close', () => {
      clearTimeout(stop);
      writeFileSync(join(folder, 'transcript.jsonl'), text);
      writeFileSync(join(folder, 'errors.txt'), errors);
      done(text);
    });
  });
  const log = join(home, 'calls.jsonl');
  const calls = existsSync(log) ? readFileSync(log, 'utf8').trim().split('\n').map((line) => JSON.parse(line)) : [];
  const said = read(transcript);
  const checks = said.ended ? judge(test, { app, home, calls, ...said, ...given }) : { finished: false };
  const result = { case: test.name, turn, passed: Object.values(checks).every(Boolean), checks, seconds: Math.round((Date.now() - began) / 1000), turns: said.turns, home };
  writeFileSync(join(folder, 'score.json'), JSON.stringify({ ...result, calls }, null, 2));
  if (result.passed) rmSync(home, { recursive: true });
  console.log(`${result.passed ? 'pass' : 'FAIL'} ${test.name} ${turn} ${result.seconds}s ${JSON.stringify(checks)}`);
  return result;
}

const first = realpathSync(mkdtempSync(join(tmpdir(), 'unfold-eval-')));
guard(first);
rmSync(first, { recursive: true });
const queue = Array.from({ length: Number(values.times) }, (_, turn) => cases.map((test) => [test, turn + 1])).flat();
const results = [];
await Promise.all(Array.from({ length: Number(values['at-once']) }, async () => {
  while (queue.length) results.push(await once(...queue.shift()));
}));
const rows = cases.map(({ name, about }) => {
  const mine = results.filter((result) => result.case === name);
  return `| ${name} | ${about} | ${mine.filter((result) => result.passed).length} of ${mine.length} | ${Math.round(mine.reduce((sum, result) => sum + result.seconds, 0) / mine.length)} s |`;
});
const summary = `| Case | What it checks | Passed | Time |\n|---|---|---|---|\n${rows.join('\n')}\n\nAll: ${results.filter((result) => result.passed).length} of ${results.length}\n`;
writeFileSync(join(out, 'summary.md'), summary);
console.log(`\n${summary}\n${out}`);
