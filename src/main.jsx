import React, { lazy, Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, MemoryRouter, Route, Routes } from 'react-router-dom';
import { CONFIGURED, start } from './lib/backend/index.js';
import { ShopProvider } from './lib/store.jsx';
import { Layout } from './components/Layout.jsx';
import { Empty, Loading } from './components/ui.jsx';
import Home from './pages/Home.jsx';
import Shop from './pages/Shop.jsx';
import Product from './pages/Product.jsx';
import { Cart, Wishlist } from './pages/Cart.jsx';
import Checkout from './pages/Checkout.jsx';
import Orders from './pages/Orders.jsx';
import Track from './pages/Track.jsx';
import Studio from './pages/Studio.jsx';
import { About, Contact, Reviews } from './pages/Info.jsx';
import './styles.css';

const Admin = lazy(() => import('./admin/Admin.jsx'));
const Router = import.meta.env.MODE === 'preview' ? ({ children }) => <MemoryRouter initialEntries={[location.hash.startsWith('#/') ? location.hash.slice(1) : '/']}>{children}</MemoryRouter> : BrowserRouter;

class Catch extends React.Component {
  state = { broken: false };
  static getDerivedStateFromError() { return { broken: true }; }
  render() { return this.state.broken ? <div className="wrap page"><Empty sticker="yarn" title="We dropped a stitch">Please refresh the page. If it keeps happening, message us on Instagram.<button className="btn" onClick={() => location.reload()}>Refresh</button></Empty></div> : this.props.children; }
}

function App() {
  if (!CONFIGURED) return <div className="wrap page"><Empty sticker="yarn" title="Almost ready">The Firebase settings are missing. Follow step 4 in SETUP.md, or run "npm run practice" to try the shop without Firebase.</Empty></div>;
  return (
    <Router>
      <ShopProvider>
        <Suspense fallback={<Loading />}>
          <Routes>
            <Route path="/admin/*" element={<Admin />} />
            <Route element={<Layout />}>
              <Route index element={<Home />} />
              <Route path="/shop/:category?" element={<Shop />} />
              <Route path="/product/:id" element={<Product />} />
              <Route path="/wishlist" element={<Wishlist />} />
              <Route path="/cart" element={<Cart />} />
              <Route path="/checkout" element={<Checkout />} />
              <Route path="/orders" element={<Orders />} />
              <Route path="/track" element={<Track />} />
              <Route path="/studio" element={<Studio />} />
              <Route path="/about" element={<About />} />
              <Route path="/reviews" element={<Reviews />} />
              <Route path="/contact" element={<Contact />} />
              <Route path="*" element={<div className="wrap page"><Empty sticker="yarn" title="This page has unravelled" to="/shop" action="Go to the shop">The link may be old or mistyped.</Empty></div>} />
            </Route>
          </Routes>
        </Suspense>
      </ShopProvider>
    </Router>
  );
}
try { document.documentElement.classList.toggle('still', localStorage.getItem('yarnery-still') === '1'); } catch { /* storage is off */ }
const root = createRoot(document.getElementById('root'));
start().then(() => root.render(<Catch><App /></Catch>), (e) => { console.error(e); root.render(<p style={{ padding: 32 }}>Yarnery could not load. Please check your internet and refresh.</p>); });
