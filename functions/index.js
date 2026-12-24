// The backend. Two doors only: "shop" for customers and "admin" for the owner.
import { createHmac, randomUUID } from 'node:crypto';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { setGlobalOptions } from 'firebase-functions';
import { defineSecret, defineString } from 'firebase-functions/params';
import { onDocumentCreated } from 'firebase-functions/firestore';
import { HttpsError, onCall } from 'firebase-functions/https';
import * as logger from 'firebase-functions/logger';
import nodemailer from 'nodemailer';
import { runAdmin, runShop } from './core/index.js';
import { AppError } from './core/util.js';
import { firestoreStore, storageFiles } from './adapters.js';

const REGION = 'asia-south1'; // Mumbai. Keep the same as REGION in src/lib/backend/firebase.js.
setGlobalOptions({ region: REGION, maxInstances: 5, memory: '512MiB', timeoutSeconds: 60 });
initializeApp();
const db = getFirestore();
db.settings({ ignoreUndefinedProperties: true });

const OWNER_EMAILS = defineString('OWNER_EMAILS');            // functions/.env
const SITE_URL = defineString('SITE_URL', { default: '' });   // functions/.env
const REQUIRE_APP_CHECK = defineString('REQUIRE_APP_CHECK', { default: 'false' });
const GMAIL_APP_PASSWORD = defineSecret('GMAIL_APP_PASSWORD'); // Google Secret Manager
const owners = () => OWNER_EMAILS.value().toLowerCase().split(',').map((s) => s.trim()).filter(Boolean);

// Only a scrambled form of the visitor's address is stored, and only for rate limits.
const ipKey = (req) => createHmac('sha256', process.env.GCLOUD_PROJECT ?? 'yarnery').update(req.rawRequest.ip ?? 'unknown').digest('hex').slice(0, 24);
const context = (req, isAdmin) => ({ store: firestoreStore(db), files: storageFiles(getStorage().bucket()), now: () => new Date().toISOString(), ipKey: ipKey(req), isAdmin });

async function answer(req, work) {
  if (REQUIRE_APP_CHECK.value() === 'true' && !req.app) throw new HttpsError('failed-precondition', 'Please refresh the page and try again.');
  try { return await work(); } catch (e) {
    if (e instanceof AppError) throw new HttpsError(e.code, e.message);
    if (e instanceof HttpsError) throw e;
    const ref = randomUUID().slice(0, 8); logger.error(`Request failed ${ref}`, e);
    throw new HttpsError('internal', `Something went wrong (${ref}).`); // details stay in the server log
  }
}

export const shop = onCall({ cors: true }, (req) => answer(req, () => runShop(context(req, false), req.data?.action, req.data?.input ?? {})));

export const admin = onCall({ cors: true }, (req) => answer(req, async () => {
  const token = req.auth?.token;
  const isOwner = !!token && token.email_verified === true && owners().includes(String(token.email).toLowerCase());
  if (!isOwner) throw new HttpsError('permission-denied', 'This Google account is not a Yarnery owner account.');
  if (req.data?.action === 'becomeAdmin') { await getAuth().setCustomUserClaims(req.auth.uid, { admin: true }); return { ok: true }; }
  return runAdmin(context(req, token.admin === true), req.data?.action, req.data?.input ?? {});
}));

/** Emails you about every new order, payment proof, request, message and review. */
export const emailOwner = onDocumentCreated({ document: 'notifications/{id}', secrets: [GMAIL_APP_PASSWORD] }, async (event) => {
  const n = event.data?.data(), to = owners(), pass = GMAIL_APP_PASSWORD.value().replace(/\s/g, '');
  if (!n || !to.length || pass.length < 16) return;
  const link = SITE_URL.value() ? `\n\nOpen it: ${SITE_URL.value().replace(/\/$/, '')}/admin/${n.link}` : '';
  await nodemailer.createTransport({ service: 'gmail', auth: { user: to[0], pass } })
    .sendMail({ from: { name: 'Yarnery shop', address: to[0] }, to, subject: n.title.replace(/[\r\n]+/g, ' '), text: `${n.title}.${link}` });
});
