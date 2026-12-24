import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CATEGORIES } from '@core/constants.js';
import { EmptyShelf, ProductCard, Review, Sticker } from '../components/ui.jsx';
import { Blossoms, DollStage, YarnRoll } from '../components/Motion.jsx';
import { Lace, PostStamp, Sprig, Title, Torn } from '../components/Decor.jsx';
import { INSTAGRAM } from '../components/Layout.jsx';
import { watch } from '../lib/backend/index.js';
import { useShop } from '../lib/store.jsx';
import { usePage } from '../lib/util.js';

const TONES = ['dots', 'linen', 'gingham', 'pink', 'petal', 'dots'];
const Shelf = ({ title, sticker, to, products }) => <div className="paper-sheet stack lg"><div className="row between"><Title sticker={sticker}>{title}</Title><Link className="strong" to={to}>See all</Link></div><div className="grid">{products.map((p) => <ProductCard key={p.id} product={p} />)}</div></div>;

export default function Home() {
  usePage('');
  const { products, settings } = useShop(), [reviews, setReviews] = useState([]), all = products ?? [];
  useEffect(() => watch('publicReviews', setReviews), []);
  const featured = all.filter((p) => p.featured), fresh = (featured.length ? featured : all).slice(0, 4), best = all.filter((p) => p.bestseller).slice(0, 4), star = [...featured, ...all].find((p) => p.images?.length);
  return (
    <>
      <section className="hero-band dots"><Blossoms /><div className="wrap hero">
        <div className="hero-note"><div className="hero-copy"><h1>Little loops <span className="script">of love</span></h1><p className="lead">Keychains, plushies and flowers that never wilt, crocheted by hand one loop at a time.</p>
          <div className="row"><Link className="btn" to="/shop">Shop all</Link><Link className="btn pink" to="/studio">Design your own</Link></div></div><Sticker name="vine" className="note-vine" /></div>
        <DollStage />
      </div></section>
      <Torn tone="t-ivory" />
      <section className="band"><div className="wrap stack lg"><Title sticker="butterfly">Shop by category</Title><div className="sheet">{CATEGORIES.map((c, i) => <Link key={c.id} className="stamp-box" to={`/shop/${c.id}`}><span className="perf"><span className={`stamp-face ${TONES[i]}`}>{settings.photos?.[c.id] ? <img className="own" src={settings.photos[c.id]} alt="" loading="lazy" /> : <Sticker name={c.id} />}</span><span className="stamp-name">{c.name}</span></span></Link>)}</div></div><YarnRoll /></section>
      <Lace />
      <section className="band gingham"><div className="wrap">{fresh.length > 0 ? <Shelf title="Fresh off the hook" sticker="yarn" to="/shop" products={fresh} /> : products && <div className="paper-sheet stack lg"><Title sticker="yarn">Fresh off the hook</Title><EmptyShelf /></div>}</div></section>
      {best.length > 0 && <><Torn tone="t-pink" /><section className="band pink"><div className="wrap"><Shelf title="Bestsellers" sticker="heart" to="/shop?best=1" products={best} /></div></section></>}
      <Torn tone="t-petal" />
      <section className="band tartan"><div className="wrap"><div className="letter"><span className="tape" /><div className="stack" style={{ justifyItems: 'start', gap: 18 }}><h2>You dream it, <span className="script">we hook it</span></h2><p className="lead">Send a photo, a doodle or just an idea. Pick your colours, tell us when you need it, and we reply with a price before anything is made.</p><Link className="btn" to="/studio">Open the crochet studio</Link></div><div className="letter-art" aria-hidden="true"><PostStamp art="lily" tone="linen" /><PostStamp art="flowers" tone="gingham" /><Sticker name="bow-gingham" /></div></div></div></section>
      <Torn tone="t-ivory" />
      <section className="band"><div className="wrap stack lg"><Title sticker="rose">From our hook to your home</Title><ol className="tags">{[['heart', 'Pay in full by UPI', 'Use Google Pay, PhonePe, Paytm or any UPI app, then send us the screenshot.'], ['yarn', 'We check it ourselves', 'Your order is confirmed once we see the full payment arrive. Then we start crocheting.'], ['special-collections', 'Follow it home', 'Open My orders to see every step, from the first loop to the courier.']].map(([art, h, t]) => <li key={h}><Sticker name={art} /><div className="stack sm"><h3>{h}</h3><p>{t}</p></div></li>)}</ol></div></section>
      <Lace />
      <section className="band insta gingham"><div className="wrap"><div className="label"><Sprig sticker="blossom" /><h2>Come see what we're making</h2><p className="lead">New pieces and restocks go up on Instagram first.</p><a className="btn" href={INSTAGRAM} target="_blank" rel="noreferrer">Follow @yarnery_loops</a></div></div></section>
      <Torn tone="t-pink" />
      <section className="band dots"><div className="wrap stack lg"><div className="row between"><Title sticker="cherries">Loved in real homes</Title>{reviews.length > 0 && <Link className="strong" to="/reviews">Read all reviews</Link>}</div>
        {reviews.length > 0 ? <div className="review-row">{[...reviews].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 6).map((r) => <Review key={r.id} r={r} photo />)}</div>
          : <div className="soon"><Sticker name="heart" /><h3>Your words could be the first ones here</h3><p>Got something from us? Open your order and tell us how it feels at home.</p><div className="row"><Link className="btn pink" to="/orders">Leave a review</Link></div></div>}</div></section>
    </>
  );
}
