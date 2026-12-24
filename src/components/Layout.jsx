import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { PRACTICE } from '../lib/backend/index.js';
import { logo } from '../lib/art.js';
import { useShop } from '../lib/store.jsx';
import { Ambient, MotionSwitch, YarnRoll } from './Motion.jsx';
import { Icon } from './ui.jsx';

export const INSTAGRAM = 'https://instagram.com/yarnery_loops';
const LINKS = [['/shop', 'Shop all'], ['/studio', 'Custom studio'], ['/reviews', 'Reviews'], ['/about', 'About'], ['/contact', 'Contact'], ['/orders', 'My orders']];

export function Layout() {
  const { count, wishlist, toast, offline, settings } = useShop(), [open, setOpen] = useState(false), { pathname } = useLocation();
  useEffect(() => { setOpen(false); window.scrollTo(0, 0); }, [pathname]);
  return (
    <>
      <a className="skip" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main').focus(); }}>Skip to content</a>
      {PRACTICE && <p className="practice">Preview: this is the working site with practice data. Orders stay in this browser and no real payment is taken. <Link to="/admin">Open the owner dashboard</Link></p>}
      <header className="head">
        <Link className="logo" to="/"><img className="logo-mark" src={logo.mark} alt="" /><img className="logo-word" src={logo.word} alt="Yarnery" /></Link>
        <nav className={`nav ${open ? 'open' : ''}`} aria-label="Main">{LINKS.map(([to, t]) => <NavLink key={to} to={to}>{t}</NavLink>)}</nav>
        <div className="row">
          <Link className="icon" to="/shop?focus=search" aria-label="Search"><Icon name="search" /></Link>
          <Link className="icon pink" to="/wishlist" aria-label={`Wishlist, ${wishlist.length} saved`}><Icon name="heart" />{wishlist.length > 0 && <b>{wishlist.length}</b>}</Link>
          <Link className="icon" style={{ background: 'var(--mocha)', color: '#FFFCF7' }} to="/cart" aria-label={`Cart, ${count} items`}><Icon name="bag" />{count > 0 && <b>{count}</b>}</Link>
          <button className="icon menu-btn" aria-expanded={open} aria-label="Menu" onClick={() => setOpen(!open)}><Icon name={open ? 'close' : 'menu'} /></button>
        </div>
      </header>
      <div className="trim" aria-hidden="true" />
      {offline && <div className="wrap"><p className="error" role="alert">We can't load the shop right now. Please check your internet and refresh.</p></div>}
      <Ambient quiet={['/checkout', '/track', '/orders', '/cart'].includes(pathname)} />
      <main id="main" tabIndex={-1} style={{ outline: 0 }}><Outlet />{pathname !== '/' && <YarnRoll key={pathname} />}</main>
      <div className="trim foot-trim" aria-hidden="true" /><footer className="foot"><div className="wrap row between" style={{ alignItems: 'flex-start', gap: 40 }}>
        <div className="stack" style={{ maxWidth: 420 }}><img src={logo['full-ivory']} alt="Yarnery, the little loops of love" width="190" /><p>See what's on the hook today:</p><a href={INSTAGRAM} target="_blank" rel="noreferrer" style={{ color: 'var(--oat)' }}>Instagram @yarnery_loops</a>{settings.facebook && <a href={settings.facebook} target="_blank" rel="noreferrer">Facebook</a>}<div><MotionSwitch /></div></div>
        <nav aria-label="Footer">{LINKS.map(([to, t]) => <Link key={to} to={to}>{t}</Link>)}</nav>
      </div></footer>
      <div aria-live="polite">{toast && <p className="toast">{toast}</p>}</div>
    </>
  );
}
