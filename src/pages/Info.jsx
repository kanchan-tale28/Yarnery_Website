import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { PostStamp } from '../components/Decor.jsx';
import { INSTAGRAM } from '../components/Layout.jsx';
import { Empty, ErrorBox, Field, Review, Sticker } from '../components/ui.jsx';
import { shop, watch } from '../lib/backend/index.js';
import { useShop } from '../lib/store.jsx';
import { formData, useAction, usePage } from '../lib/util.js';

export function About() {
  usePage('About us');
  const { settings } = useShop();
  return <div className="wrap page"><div className="two" style={{ alignItems: 'center' }}><div className="stack lg" style={{ justifyItems: 'start' }}><h1>Little loops, lots of love</h1><p className="lead" style={{ whiteSpace: 'pre-line' }}>{settings.aboutText || 'Yarnery is a small handmade crochet shop. We make keychains, plushies, flowers, hampers and pieces for the home, all with a hook, some yarn and a lot of patience.'}</p><div className="row"><Link className="btn" to="/shop">See the shop</Link><a className="btn pink" href={INSTAGRAM} target="_blank" rel="noreferrer">Follow along</a></div></div><div className="row" style={{ justifyContent: 'center' }} >{settings.photos?.about ? <div className="framed small-frame"><span className="tape" /><div className="photo"><img src={settings.photos.about} alt="Yarnery, making crochet by hand" /></div></div> : <><PostStamp art="flowers" tone="gingham" className="big" /><PostStamp art="yarn" tone="linen" className="big" /><Sticker name="bow" width="96" /></>}</div></div>
    <section className="panel linen"><h2>How a piece is made</h2><ol className="patches"><li className="stack sm"><h3>1. You choose</h3><p>Pick from the shop or send your own idea to the studio.</p></li><li className="stack sm"><h3>2. We hook it</h3><p>Your full payment confirms the order. Then we crochet it by hand.</p></li><li className="stack sm"><h3>3. It travels to you</h3><p>We pack it carefully, post it and send you the tracking number.</p></li></ol></section></div>;
}
export function Reviews() {
  usePage('Reviews and gallery');
  const [reviews, setReviews] = useState(null), [photos, setPhotos] = useState([]);
  useEffect(() => { const a = watch('publicReviews', setReviews), b = watch('gallery', setPhotos); return () => { a(); b(); }; }, []);
  const tiles = [...(reviews ?? []).map((r) => ({ ...r, review: true })), ...photos].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return <div className="wrap page"><div className="row" style={{ gap: 18 }}><h1>Reviews and gallery</h1><Sticker name="cherries" width="66" /></div><p className="lead">Real words from real customers, from orders here and messages they've sent us.</p>{reviews && (tiles.length ? <div className="masonry">{tiles.map((t) => (t.review ? <Review key={t.id} r={t} photo /> : <figure key={t.id}><img src={t.url} alt={t.caption || 'Yarnery crochet'} loading="lazy" />{t.caption && <figcaption>{t.caption}</figcaption>}</figure>))}</div> : <Empty sticker="butterfly" title="The first review could be yours" to="/orders" action="My orders">Once your order is delivered, open it in My orders to leave a review.</Empty>)}</div>;
}
export function Contact() {
  usePage('Contact us');
  const [q] = useSearchParams(), about = q.get('about'), { settings } = useShop(), [sent, setSent] = useState(false), { busy, error, run } = useAction();
  return <div className="wrap page"><div className="row" style={{ gap: 18 }}><h1>Say hello</h1><Sticker name="lily" width="78" /></div><div className="two"><section className="panel pink"><h2>Quickest ways to reach us</h2><p>Order question? Your order number is in My orders.</p><a className="btn" href={INSTAGRAM} target="_blank" rel="noreferrer">Instagram @yarnery_loops</a>{settings.whatsapp && <a className="btn blush" href={`https://wa.me/91${settings.whatsapp}`} target="_blank" rel="noreferrer">WhatsApp us</a>}{settings.facebook && <a className="btn blush" href={settings.facebook} target="_blank" rel="noreferrer">Facebook page</a>}{settings.contactEmail && <a className="btn white" href={`mailto:${settings.contactEmail}`}>{settings.contactEmail}</a>}</section>
    {sent ? <Empty sticker="heart" title="Message received">We'll get back to you soon.</Empty> : <form className="panel" onSubmit={(e) => { const f = formData(e); run(async () => { await shop('submitMessage', f); setSent(true); }); }}><h2>Leave a message</h2><Field label="Your name" name="name" required autoComplete="name" /><Field label="Phone or email" name="contact" required hint="So we can reply." /><Field label="Message" name="message" as="textarea" required maxLength={2000} defaultValue={about ? `Hi! I'd like to know more about ${about}.` : ''} /><ErrorBox>{error}</ErrorBox><button className="btn" disabled={busy}>{busy ? 'Sending' : 'Send message'}</button></form>}</div></div>;
}
