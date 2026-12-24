import { initializeApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import { getAuth, GoogleAuthProvider, onIdTokenChanged, signInWithPopup, signOut } from 'firebase/auth';
import { collection, doc, getFirestore, onSnapshot, query, where } from 'firebase/firestore';
import { getFunctions, httpsCallable } from 'firebase/functions';

const REGION = 'asia-south1'; // Mumbai. Keep the same as REGION in functions/index.js.
const env = import.meta.env;

export async function create() {
  const app = initializeApp({
    apiKey: env.VITE_FIREBASE_API_KEY, authDomain: env.VITE_FIREBASE_AUTH_DOMAIN, projectId: env.VITE_FIREBASE_PROJECT_ID,
    storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET, messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID, appId: env.VITE_FIREBASE_APP_ID,
  });
  if (env.VITE_RECAPTCHA_ENTERPRISE_KEY) initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(env.VITE_RECAPTCHA_ENTERPRISE_KEY), isTokenAutoRefreshEnabled: true });
  const db = getFirestore(app), auth = getAuth(app), fns = getFunctions(app, REGION);
  const callers = { shop: httpsCallable(fns, 'shop'), admin: httpsCallable(fns, 'admin') };
  const call = (name) => async (action, input = {}) => {
    try { return (await callers[name]({ action, input })).data; } catch (e) {
      const hidden = ['functions/internal', 'functions/unavailable', 'functions/deadline-exceeded', 'functions/unknown'].includes(e.code);
      const err = new Error(hidden ? 'Something went wrong on our side. Please check your internet and try again.' : e.message);
      err.code = String(e.code ?? '').replace('functions/', ''); throw err;
    }
  };
  const col = (n) => collection(db, n);
  const sources = {
    publicProducts: () => query(col('products'), where('published', '==', true)),
    publicReviews: () => query(col('reviews'), where('approved', '==', true)),
  };
  return {
    shop: call('shop'), admin: call('admin'),
    watch(name, cb, onError = console.error) {
      if (name === 'settings') return onSnapshot(doc(db, 'settings/public'), (s) => cb(s.data() ?? {}), onError);
      if (name === 'settings_private') return onSnapshot(doc(db, 'settings/private'), (s) => cb(s.exists() ? [{ id: 'private', ...s.data() }] : []), onError);
      return onSnapshot(sources[name]?.() ?? col(name), (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data() }))), onError);
    },
    watchOwner: (cb) => onIdTokenChanged(auth, async (user) => {
      if (!user) return cb({ signedIn: false, isAdmin: false, email: '' });
      cb({ signedIn: true, isAdmin: (await user.getIdTokenResult()).claims.admin === true, email: user.email });
    }),
    async signIn() {
      const { user } = await signInWithPopup(auth, new GoogleAuthProvider());
      if ((await user.getIdTokenResult()).claims.admin !== true) {
        await call('admin')('becomeAdmin'); // the server allows this only for the emails in functions/.env
        await user.getIdToken(true);
      }
    },
    signOut: () => signOut(auth),
  };
}
