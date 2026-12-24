import { useState } from 'react';
import { CATEGORIES } from '@core/constants.js';
import { Empty, ErrorBox, Field, Sticker } from '../components/ui.jsx';
import { shop } from '../lib/backend/index.js';
import { useShop } from '../lib/store.jsx';
import { formData, readImage, useAction, usePage } from '../lib/util.js';

const YARN = [['Cream', '#FFF1E6'], ['Blush pink', '#F7B8C8'], ['Rose', '#E4738F'], ['Red', '#C8323F'], ['Butter blush', '#F6D66B'], ['Orange', '#EE9250'], ['Sage linen', '#B9DCC4'], ['Green', '#5E9B70'], ['Periwinkle', '#B9C9F5'], ['Blue', '#4E73D8'], ['Lilac', '#C9AEE6'], ['Brown', '#8A5E48'], ['Grey', '#B5B0AD'], ['Black', '#2E2A28'], ['White', '#FFFFFF']];
export default function Studio() {
  usePage('Custom crochet studio');
  const { settings } = useShop();
  const [colours, setColours] = useState([]), [files, setFiles] = useState([]), [done, setDone] = useState(''), { busy, error, run } = useAction();
  const toggle = (c) => setColours((l) => (l.includes(c) ? l.filter((x) => x !== c) : l.length < 8 ? [...l, c] : l));
  const pick = async (e) => { const list = [...e.target.files]; e.target.value = ''; await run(async () => { const read = []; for (const f of list) read.push(await readImage(f, 1400)); setFiles((old) => [...old, ...read].slice(0, 3)); }); };
  const send = (e) => { const f = formData(e); run(async () => { const r = await shop('submitCustomRequest', { ...f, colours, images: files }); setDone(r.requestId); window.scrollTo(0, 0); }); };
  if (done) return <div className="wrap page"><Empty sticker="heart" title="Your idea is on our table" to="/shop" action="Keep browsing"><p>Your request number is <b className="strong">{done}</b>. We'll message you with questions and a price. Nothing is made or charged until you say yes.</p></Empty></div>;
  return (
    <div className="wrap page"><div className="row between"><div className="stack"><h1>Custom crochet studio</h1><p className="lead">Tell us what you're dreaming of. We'll reply with a price and a date before we start.</p></div>{settings.photos?.studio ? <div className="framed studio-frame"><span className="tape" /><div className="photo"><img src={settings.photos.studio} alt="Custom crochet by Yarnery" /></div></div> : <Sticker name="yarn" width="92" />}</div>
      <form className="two" onSubmit={send}>
        <section className="panel"><h2>Your idea</h2><Field label="What kind of piece?" name="category" as="select" defaultValue="Something else">{CATEGORIES.map((c) => <option key={c.id}>{c.name}</option>)}<option>Something else</option></Field><Field label="Describe it" name="idea" as="textarea" required maxLength={2000} placeholder="A small bee with a pink bow, about the size of my palm" />
          <div className="field"><span>Yarn colours</span><small>{colours.length ? colours.join(', ') : 'Tap up to 8 colours.'}</small><div className="swatches">{YARN.map(([n, hex]) => <button key={n} type="button" className="swatch" style={{ background: hex }} title={n} aria-label={n} aria-pressed={colours.includes(n)} onClick={() => toggle(n)} />)}</div></div>
          <Field label="Reference pictures (optional)" hint="Up to 3. A photo, a drawing or a screenshot." type="file" accept="image/*" multiple disabled={files.length >= 3} onChange={pick} />
          {files.length > 0 && <div className="tiles">{files.map((f, i) => <div key={i}><img src={f.data} alt={`Reference ${i + 1}`} /><button type="button" className="link small" onClick={() => setFiles(files.filter((_, j) => j !== i))}>Remove</button></div>)}</div>}</section>
        <section className="panel petal"><h2>The details</h2><div className="pair"><Field label="Size (optional)" name="size" placeholder="About 12 cm tall" maxLength={80} /><Field label="Needed by (optional)" name="neededBy" type="date" min={new Date().toISOString().slice(0, 10)} /></div><Field label="Budget (optional)" name="budget" maxLength={60} placeholder="A range is fine" /><Field label="Your name" name="name" required autoComplete="name" /><Field label="Mobile number" name="phone" type="tel" inputMode="numeric" required autoComplete="tel" hint="We'll message you here." /><Field label="Email (optional)" name="email" type="email" autoComplete="email" /><ErrorBox>{error}</ErrorBox><button className="btn" disabled={busy}>{busy ? 'One moment' : 'Send my idea'}</button></section>
      </form></div>
  );
}
