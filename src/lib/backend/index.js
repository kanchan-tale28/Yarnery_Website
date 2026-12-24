// The rest of the site talks to this file only. It picks the real Firebase backend,
// the free Cloudflare one (npm run free), or the practice one in your browser (npm run practice).
export const PRACTICE = import.meta.env.MODE === 'practice' || import.meta.env.MODE === 'preview';
/** The free version signs the owner in with a password instead of a Google account. */
export const FREE = import.meta.env.MODE === 'free';
export const CONFIGURED = PRACTICE || FREE || !!import.meta.env.VITE_FIREBASE_PROJECT_ID;

let impl = null;
export async function start() {
  if (import.meta.env.MODE === 'practice' || import.meta.env.MODE === 'preview') impl = await (await import('./practice.js')).create();
  else if (import.meta.env.MODE === 'free') impl = await (await import('./free.js')).create();
  else if (CONFIGURED) impl = await (await import('./firebase.js')).create();
}
export const shop = (action, input) => impl.shop(action, input);
export const admin = (action, input) => impl.admin(action, input);
/** Live data. cb gets fresh rows whenever something changes. Returns a function that stops it. */
export const watch = (name, cb, onError) => impl.watch(name, cb, onError);
export const watchOwner = (cb) => impl.watchOwner(cb);
export const signIn = (password) => impl.signIn(password);
export const signOut = () => impl.signOut();
export const resetPractice = () => impl.reset?.();
