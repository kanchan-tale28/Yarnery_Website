// Checks the database and file locks. Needs Java and the Firebase emulators: see SETUP.md.
import test, { after, before } from 'node:test';
import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, doc, getDoc, getDocs, query, setDoc, where } from 'firebase/firestore';
import { getBytes, ref, uploadString } from 'firebase/storage';

const file = (n) => readFileSync(new URL(`../../${n}`, import.meta.url), 'utf8');
let env;
before(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-yarnery', firestore: { rules: file('firestore.rules') }, storage: { rules: file('storage.rules') } });
  await env.withSecurityRulesDisabled(async (c) => {
    const d = c.firestore();
    await setDoc(doc(d, 'products/a'), { published: true }); await setDoc(doc(d, 'products/b'), { published: false });
    for (const p of ['orders/x', 'payments/x', 'customers/x', 'expenses/x', 'messages/x', 'settings/private', 'settings/public']) await setDoc(doc(d, p), { a: 1 });
    await uploadString(ref(c.storage(), 'private/payment-proofs/x/y.png'), 'x'); await uploadString(ref(c.storage(), 'public/products/y.png'), 'x');
  });
});
after(() => env.cleanup());
const roles = () => ({ visitor: env.unauthenticatedContext(), stranger: env.authenticatedContext('s', { email: 's@x.co' }), owner: env.authenticatedContext('o', { admin: true }) });

test('visitors see published products and nothing private', async () => {
  for (const who of ['visitor', 'stranger']) {
    const d = roles()[who].firestore();
    await assertSucceeds(getDocs(query(collection(d, 'products'), where('published', '==', true)))); await assertSucceeds(getDoc(doc(d, 'settings/public')));
    await assertFails(getDocs(collection(d, 'products'))); await assertFails(getDoc(doc(d, 'products/b')));
    for (const p of ['orders/x', 'payments/x', 'customers/x', 'expenses/x', 'messages/x', 'settings/private']) await assertFails(getDoc(doc(d, p)));
  }
});
test('the owner can read; nobody can write directly', async () => {
  await assertSucceeds(getDoc(doc(roles().owner.firestore(), 'orders/x')));
  for (const c of Object.values(roles())) for (const p of ['orders/x', 'products/a', 'payments/new']) await assertFails(setDoc(doc(c.firestore(), p), { price: 1 }));
});
test('payment screenshots are locked; product photos are open', async () => {
  for (const c of Object.values(roles())) {
    await assertFails(getBytes(ref(c.storage(), 'private/payment-proofs/x/y.png'))); await assertFails(uploadString(ref(c.storage(), 'public/products/z.png'), 'x'));
    await assertSucceeds(getBytes(ref(c.storage(), 'public/products/y.png')));
  }
});
