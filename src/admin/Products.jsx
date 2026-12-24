import { useState } from 'react';
import { AVAILABILITY, CATEGORIES } from '@core/constants.js';
import { availabilityText, categoryName, ErrorBox, Field, Photo, priceText } from '../components/ui.jsx';
import { admin } from '../lib/backend/index.js';
import { formData, readImage, toPaise, toRupees, useAction } from '../lib/util.js';
import { useData } from './Admin.jsx';
import { ExportButtons, Modal, Sure } from './parts.jsx';

const MAX = 12;
const move = (list, from, to) => { const l = [...list]; l.splice(to, 0, ...l.splice(from, 1)); return l; };

function Photos({ images, setImages, up }) {
  const [over, setOver] = useState(false), [left, setLeft] = useState(0);
  const add = (files) => up.run(async () => {
    const list = [...files].slice(0, MAX - images.length); setLeft(list.length);
    try { for (const f of list) { const { url } = await admin('uploadPhoto', { folder: 'products', image: await readImage(f, 1500) }); setImages((l) => [...l, { url, alt: '' }]); setLeft((n) => n - 1); } } finally { setLeft(0); }
  });
  const full = images.length >= MAX;
  return <section className="stack"><h3>Photos</h3>
    {!full && <label className={`drop ${over ? 'over' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); if (!up.busy) add(e.dataTransfer.files); }}>
      <span>{left ? `Uploading, ${left} to go` : images.length ? 'Add more photos' : 'Add photos'}</span><span className="small" style={{ fontWeight: 400 }}>Choose several at once, or drop them here. Up to {MAX}.</span>
      <input className="sr" type="file" accept="image/*" multiple disabled={up.busy} aria-label="Add photos" onChange={(e) => { const files = [...e.target.files]; e.target.value = ''; add(files); }} /></label>}
    <ErrorBox>{up.error}</ErrorBox>
    {images.length > 0 && <div className="shots">{images.map((img, i) => <div key={img.url.slice(-60) + i}><Photo product={{ name: `Photo ${i + 1}`, images: [img] }} />{i === 0 && <span className="small strong">Main photo</span>}
      <input aria-label={`Describe photo ${i + 1}`} placeholder="Describe it" maxLength={160} value={img.alt} onChange={(e) => setImages(images.map((x, j) => (j === i ? { ...x, alt: e.target.value } : x)))} />
      <div className="row" style={{ gap: '0 14px' }}>{i > 0 && <button type="button" className="link small" onClick={() => setImages(move(images, i, 0))}>Make main</button>}{i > 1 && <button type="button" className="link small" aria-label={`Move photo ${i + 1} earlier`} onClick={() => setImages(move(images, i, i - 1))}>Earlier</button>}<button type="button" className="link small" aria-label={`Remove photo ${i + 1}`} onClick={() => setImages(images.filter((_, j) => j !== i))}>Remove</button></div></div>)}</div>}
    <p className="small">The shop shows photos in a tall 4:5 frame, so leave a little space around your piece.</p></section>;
}

function Editor({ product: p = {}, onClose }) {
  const { busy, error, run } = useAction(), up = useAction(), [images, setImages] = useState(p.images ?? []), [availability, setAvailability] = useState(p.availability ?? 'unset');
  const [variants, setVariants] = useState(() => (p.variants ?? []).map((x) => ({ id: x.id, name: x.name, price: toRupees(x.price), stock: x.stock ?? '' }))), stocked = availability === 'in_stock';
  const change = (i, k) => (e) => { const value = e.target.value; setVariants((l) => l.map((x, j) => (j === i ? { ...x, [k]: value } : x))); };
  const save = (e) => { const f = formData(e); run(async () => {
    await admin('saveProduct', { id: p.id, name: f.name, category: f.category, description: f.description, price: toPaise(f.price), availability, stock: f.stock ? Number(f.stock) : 0, stockWas: p.stock ?? undefined, leadDays: f.leadDays ? Number(f.leadDays) : null, size: f.size, material: f.material, care: f.care, images, variants: variants.map((x) => ({ id: x.id, name: x.name, price: toPaise(x.price), stock: Number(x.stock || 0) })), featured: f.featured === 'on', bestseller: f.bestseller === 'on', published: f.published === 'on' });
    onClose();
  }); };
  return <Modal title={p.id ? 'Edit product' : 'New product'} onClose={onClose}><form className="stack lg" onSubmit={save}>
    <Photos images={images} setImages={setImages} up={up} />
    <section className="editor-part"><h3>Details</h3><Field label="Product name" name="name" required maxLength={120} defaultValue={p.name} /><Field label="Description" name="description" as="textarea" maxLength={3000} defaultValue={p.description} hint="The first lines also show on the product card." />
      <div className="pair"><Field label="Category" name="category" as="select" defaultValue={p.category ?? 'keychains'}>{CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Field><Field label="Size" name="size" maxLength={120} defaultValue={p.size} /><Field label="Yarn" name="material" maxLength={160} defaultValue={p.material} /></div><Field label="Care" name="care" maxLength={300} defaultValue={p.care} /></section>
    <section className="editor-part"><h3>Price and stock</h3><div className="pair"><Field label="Selling price (₹)" name="price" inputMode="decimal" defaultValue={toRupees(p.price)} hint="If empty, the shop says Price coming soon." /><Field label="Availability" hint="Customers can order only In stock or Made to order." as="select" value={availability} onChange={(e) => setAvailability(e.target.value)}>{Object.entries(AVAILABILITY).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</Field></div>
      {stocked && !variants.length && <Field label="Pieces in stock" name="stock" type="number" inputMode="numeric" min="0" max="9999" required defaultValue={p.stock ?? ''} />}{availability === 'made_to_order' && <Field label="Days to make" name="leadDays" type="number" inputMode="numeric" min="1" max="180" defaultValue={p.leadDays ?? ''} />}</section>
    <section className="editor-part"><h3>Variants</h3><p>Optional. Use these when one product comes in different colours or sizes.</p>
      {variants.map((x, i) => <div key={i} className="variant"><Field label="Name" value={x.name} onChange={change(i, 'name')} required maxLength={60} placeholder="Pink, or Large" /><Field label="Price (₹)" value={x.price} onChange={change(i, 'price')} inputMode="decimal" placeholder="Same" />{stocked ? <Field label="Stock" type="number" inputMode="numeric" min="0" max="9999" required value={x.stock} onChange={change(i, 'stock')} /> : <span />}<button type="button" className="link" aria-label={`Remove variant ${x.name || i + 1}`} onClick={() => setVariants(variants.filter((_, j) => j !== i))}>Remove</button></div>)}
      {variants.length > 0 && <p className="small">Leave a price empty to use the selling price above.</p>}<div><button type="button" className="btn sm white" disabled={variants.length >= 30} onClick={() => setVariants([...variants, { name: '', price: '', stock: '' }])}>Add a variant</button></div></section>
    <section className="editor-part"><h3>Where it shows</h3><label className="row"><input type="checkbox" name="published" defaultChecked={p.published ?? true} />Show on the website</label><label className="row"><input type="checkbox" name="featured" defaultChecked={p.featured} />Featured on the home page</label><label className="row"><input type="checkbox" name="bestseller" defaultChecked={p.bestseller} />Bestseller</label></section>
    <ErrorBox>{error}</ErrorBox><div className="row between"><button className="btn" disabled={busy || up.busy}>{busy ? 'Saving' : 'Save product'}</button>{p.id && <Sure label="Delete product" question="Delete this product? Past orders keep their details." onYes={() => run(async () => { await admin('deleteProduct', { id: p.id }); onClose(); })} />}</div></form></Modal>;
}

const missing = (p) => [!p.images?.length && 'photo', priceText(p) === 'Price coming soon' && 'price', p.availability === 'unset' && 'availability'].filter(Boolean);
export default function Products() {
  const { products } = useData(), [edit, setEdit] = useState(null), [q, setQ] = useState(''), [cat, setCat] = useState('');
  const rows = products.filter((p) => (!cat || p.category === cat) && p.name.toLowerCase().includes(q.trim().toLowerCase())).sort((a, b) => a.name.localeCompare(b.name));
  return <><div className="row between"><h1>Products</h1><div className="row"><ExportButtons kind="products" rows={rows} /><button className="btn sm" onClick={() => setEdit({})}>Add product</button></div></div>
    {products.length > 0 && <div className="pair"><Field label="Search" type="search" value={q} onChange={(e) => setQ(e.target.value)} /><Field label="Category" as="select" value={cat} onChange={(e) => setCat(e.target.value)}><option value="">All</option>{CATEGORIES.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Field></div>}
    <section className="panel">{rows.length ? <div className="shelf">{rows.map((p) => { const need = missing(p); return <div key={p.id} className="shelf-row"><Photo product={p} />
      <div className="stack sm"><h3>{p.name}</h3><p className="small">{categoryName(p.category)}{p.variants?.length ? `, ${p.variants.length} variants` : ''}</p><div className="row" style={{ gap: 6 }}>{!p.published && <span className="tag petal">Hidden</span>}{p.featured && <span className="tag">Featured</span>}{p.bestseller && <span className="tag">Bestseller</span>}{need.length > 0 && <span className="tag blush">Needs {need.join(', ')}</span>}</div></div>
      <div><p className="price">{priceText(p)}</p><p className="small">{availabilityText(p)}{p.stock !== null && `, ${p.stock} in total`}</p></div><div><button className="btn sm white" aria-label={`Edit ${p.name}`} onClick={() => setEdit(p)}>Edit</button></div></div>; })}</div>
      : products.length ? <p>No products match.</p> : <div className="stack" style={{ justifyItems: 'start' }}><h2>Add your first product</h2><p>You need a photo, a name and your price. Everything else can wait.</p><button className="btn" onClick={() => setEdit({})}>Add product</button></div>}</section>
    {edit && <Editor product={edit} onClose={() => setEdit(null)} />}</>;
}
