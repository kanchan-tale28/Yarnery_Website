// Sends the owner an alert from their own Gmail, using an app password.
import { connect } from 'cloudflare:sockets';

const b64 = (s) => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
export async function sendMail({ to, pass, subject, text }, server = { hostname: 'smtp.gmail.com', port: 465, secureTransport: 'on' }) {
  if (!/^[^\s<>@]+@[^\s<>@]+$/.test(to)) throw new Error('GMAIL_ADDRESS is not an email address');
  const { secureTransport, ...address } = server, socket = connect(address, { secureTransport });
  const timer = setTimeout(() => socket.close(), 20000);
  const reader = socket.readable.getReader(), writer = socket.writable.getWriter(), dec = new TextDecoder(), enc = new TextEncoder();
  let buffer = '';
  const expect = async (code) => {
    for (;;) {
      const done = buffer.match(/^(?:\d{3}-.*\r\n)*(\d{3}) .*\r\n/);
      if (done) { buffer = buffer.slice(done[0].length); if (done[1] !== String(code)) throw new Error(`Mail server answered ${done[1]}`); return; }
      const { value, done: ended } = await reader.read(); if (ended) throw new Error('Mail server hung up'); buffer += dec.decode(value, { stream: true });
    }
  };
  const say = async (line, code) => { await writer.write(enc.encode(`${line}\r\n`)); await expect(code); };
  try {
    await expect(220); await say('EHLO yarnery', 250); await say('AUTH LOGIN', 334); await say(b64(to), 334); await say(b64(pass.replace(/\s/g, '')), 235);
    await say(`MAIL FROM:<${to}>`, 250); await say(`RCPT TO:<${to}>`, 250); await say('DATA', 354);
    const words = subject.replace(/[\r\n]+/g, ' ').slice(0, 150).match(/[\s\S]{1,12}/gu).map((w) => `=?UTF-8?B?${b64(w)}?=`).join('\r\n ');
    await say([`From: Yarnery shop <${to}>`, `To: <${to}>`, `Subject: ${words}`, `Date: ${new Date().toUTCString().replace('GMT', '+0000')}`, `Message-ID: <${crypto.randomUUID()}@yarnery>`, 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=utf-8', 'Content-Transfer-Encoding: base64', '', b64(text).replace(/.{76}/g, '$&\r\n'), '.'].join('\r\n'), 250);
    await writer.write(enc.encode('QUIT\r\n'));
  } finally { clearTimeout(timer); await socket.close().catch(() => {}); }
}
