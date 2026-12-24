// "npm run free": builds the shop and puts it online on Cloudflare's free plan.
// Safe to run again whenever you change something. Orders and products are kept.
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';

const WRANGLER = process.env.YARNERY_WRANGLER ?? 'node_modules/wrangler/bin/wrangler.js', NOTES = 'node_modules/.yarnery-deploy.log', SAVED = '.env.free.local';
const say = (s) => console.log(`\n${s}`);
const stop = (s) => { say(s); process.exit(1); };
const node = (args, opts = {}) => spawnSync(process.execPath, args, { stdio: 'inherit', ...opts });
const quiet = (args, input) => { const r = node([WRANGLER, ...args], { stdio: 'pipe', encoding: 'utf8', input }); return { ok: r.status === 0, out: `${r.stdout ?? ''}${r.stderr ?? ''}`, json: r.stdout ?? '' }; };
const ask = async (q) => { const rl = createInterface({ input: process.stdin, output: process.stdout }); try { return (await rl.question(q)).trim(); } finally { rl.close(); } };
const secret = (name, value) => { const r = quiet(['secret', 'put', name], value); if (!r.ok) stop(`That could not be saved. Cloudflare said:\n${r.out}`); };

const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 19)) stop(`Your Node.js is version ${process.versions.node}. Please install version 24 from https://nodejs.org, then try again.`);
if (!existsSync(WRANGLER)) stop('Please run "npm install" first.');

const who = quiet(['whoami']);
if (!who.ok || /not authenticated/i.test(who.out)) {
  say('Your browser will open. Sign in to Cloudflare and choose Allow.');
  if (node([WRANGLER, 'login']).status !== 0) stop('Sign-in did not finish. Please run "npm run free" again.');
}

const site = () => (existsSync(SAVED) ? readFileSync(SAVED, 'utf8').match(/^VITE_SITE_URL=(\S+)/m)?.[1] : '') ?? '';
function putOnline() {
  say('Building the website...');
  if (node(['node_modules/vite/bin/vite.js', 'build', '--mode', 'free', '--logLevel', 'warn']).status !== 0) stop('The website could not be built. Send the message above to Claude.');
  rmSync(NOTES, { force: true });
  say('Putting it online. The first time, Cloudflare may ask you to choose a name for your address. Say yes, then type something short, like yarnery.');
  if (node([WRANGLER, 'deploy'], { env: { ...process.env, WRANGLER_OUTPUT_FILE_PATH: NOTES } }).status !== 0) stop('It could not go online. If you just made your account, confirm your email with Cloudflare first, then run "npm run free" again.');
  const lines = existsSync(NOTES) ? readFileSync(NOTES, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
  const found = lines.flatMap((l) => (l.type === 'deploy' ? l.targets ?? [] : [])).find((t) => /\.workers\.dev/.test(t));
  return found ? `https://${found.replace(/^https?:\/\//, '').replace(/\/.*$/, '')}` : '';
}
const before = site(), url = putOnline();
if (url && url !== before) { writeFileSync(SAVED, `VITE_SITE_URL=${url}\n`); say('Adding your address to the picture people see when you share the link.'); putOnline(); }

const list = quiet(['secret', 'list']); if (!list.ok) stop(`Your secrets could not be checked. Cloudflare said:\n${list.out}`);
const has = (name) => list.out.includes(`"${name}"`), change = process.argv.includes('--password');
if (!has('OWNER_PASSWORD') || change) {
  let pw = '';
  say('Choose your owner password. You will use it to open the dashboard.');
  while (pw.length < 12) pw = await ask('At least 12 characters (you will see it as you type): ');
  secret('OWNER_PASSWORD', pw);
}
if (!has('GMAIL_APP_PASSWORD') && !change) {
  say('Optional: get an email for every new order. It needs a Gmail app password from https://myaccount.google.com/apppasswords');
  const mail = await ask('Your Gmail address (or just press Enter to skip): ');
  if (mail) { secret('GMAIL_ADDRESS', mail); secret('GMAIL_APP_PASSWORD', await ask('The 16-letter app password: ')); }
}
const home = url || before;
say(home ? `Your shop is online:\n  Shop:       ${home}\n  Dashboard:  ${home}/admin\n\nA brand new address can take a few minutes to start working.` : 'Your shop is online. Its address is in the lines above.');
