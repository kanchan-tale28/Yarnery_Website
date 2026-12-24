// Branded PDF invoice and receipt, drawn in the browser from the saved order.
import { jsPDF } from 'jspdf';
import { logo } from './art.js';
import { day, download } from './util.js';

const COCOA = [79, 56, 47], OAT = [232, 216, 200], IVORY = [247, 241, 232], BEIGE = [232, 216, 200];
const rs = (p) => 'Rs. ' + (p / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

async function picture(src) {
  const img = new Image(); img.src = src; await img.decode();
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; c.getContext('2d').drawImage(img, 0, 0); return { data: c.toDataURL('image/png'), ratio: img.height / img.width };
}

/** PDF base fonts only know Latin letters, so other scripts (Hindi, Marathi...) are drawn as a crisp image. */
function write(pdf, value, x, y, { size = 10, bold = false, align = 'left', colour = COCOA, max = 0 } = {}) {
  const s = String(value ?? '');
  pdf.setFont('helvetica', bold ? 'bold' : 'normal'); pdf.setFontSize(size); pdf.setTextColor(...colour);
  if (/^[\x20-\x7e\u00a0-\u00ff]*$/.test(s)) {
    const lines = max ? pdf.splitTextToSize(s, max) : [s];
    pdf.text(lines, x, y, { align }); return y + (lines.length - 1) * size * 1.15 * 0.3528;
  }
  const c = document.createElement('canvas'), k = 6, px = size * 0.3528 * k, font = `${bold ? 700 : 400} ${px}px sans-serif`;
  let g = c.getContext('2d'); g.font = font;
  const lines = ['']; for (const w of s.split(' ')) { const t = `${lines.at(-1)} ${w}`.trim(); if (max && g.measureText(t).width > max * k && lines.at(-1)) lines.push(w); else lines[lines.length - 1] = t; }
  c.width = Math.ceil(Math.max(...lines.map((l) => g.measureText(l).width))) + 4; c.height = Math.ceil(px * 1.35 * lines.length);
  g = c.getContext('2d'); g.font = font; g.fillStyle = `rgb(${colour})`; lines.forEach((l, i) => g.fillText(l, 0, px * (1 + i * 1.3)));
  const w = c.width / k; pdf.addImage(c.toDataURL('image/png'), 'PNG', align === 'right' ? x - w : x, y - size * 0.3528, w, c.height / k);
  return y + (lines.length - 1) * (px * 1.3) / k;
}

async function sheet(title, number, date) {
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  pdf.setFillColor(...IVORY); pdf.rect(0, 0, 210, 38, 'F');
  pdf.setFillColor(...OAT); pdf.rect(0, 38, 210, 1.2, 'F');
  const mark = await picture(logo.mark), word = await picture(logo.word);
  pdf.addImage(mark.data, 'PNG', 14, 6, 30, 30 * mark.ratio); pdf.addImage(word.data, 'PNG', 48, 8, 46, 46 * word.ratio);
  write(pdf, 'The Little Loops of Love   |   @yarnery_loops', 49, 27, { size: 9.5 });
  write(pdf, title, 196, 17, { size: 18, bold: true, align: 'right' }); write(pdf, number, 196, 24, { align: 'right' }); write(pdf, day(date), 196, 29.5, { align: 'right' });
  return pdf;
}
function parties(pdf, order, seller) {
  const c = order.customer, a = c.address;
  let l = 56, r = 56;
  write(pdf, 'For', 14, l, { bold: true });
  for (const t of [c.name, a.line1, a.line2, `${a.city}, ${a.state} ${a.pincode}`, `+91 ${c.phone}`, c.email].filter(Boolean)) l = write(pdf, t, 14, l + 5.2, { max: 84 });
  write(pdf, 'From', 112, r, { bold: true });
  for (const t of ['Yarnery', seller?.address, seller?.gstin && `GSTIN ${seller.gstin}`].filter(Boolean)) r = write(pdf, t, 112, r + 5.2, { max: 84 });
  return Math.max(l, r) + 12;
}

export async function invoicePdf(order) {
  const pdf = await sheet(order.status === 'Cancelled' ? 'Cancelled invoice' : 'Invoice', order.invoiceNumber, order.invoiceDate);
  let y = parties(pdf, order, order.seller);
  write(pdf, `Order ${order.id}`, 14, y - 4, { bold: true });
  const head = () => { pdf.setFillColor(...BEIGE); pdf.roundedRect(14, y, 182, 9, 2, 2, 'F'); [['Item', 18, 'left'], ['Qty', 128, 'right'], ['Price', 160, 'right'], ['Amount', 192, 'right']].forEach(([t, x, align]) => write(pdf, t, x, y + 6, { bold: true, align })); y += 16; };
  head();
  for (const i of order.items) {
    if (y > 265) { pdf.addPage(); y = 20; head(); }
    write(pdf, i.qty, 128, y, { align: 'right' }); write(pdf, rs(i.price), 160, y, { align: 'right' }); write(pdf, rs(i.price * i.qty), 192, y, { align: 'right' });
    y = write(pdf, i.name, 18, y, { max: 96 }) + 4; pdf.setDrawColor(230, 212, 200); pdf.line(14, y, 196, y); y += 6;
  }
  if (y > 235) { pdf.addPage(); y = 24; }
  const row = (a, b, bold) => { write(pdf, a, 160, y, { align: 'right', bold }); write(pdf, b, 192, y, { align: 'right', bold }); y += 6.5; };
  y += 2; row('Items', rs(order.subtotal)); row('Courier', order.shippingFee === null ? 'To be added' : rs(order.shippingFee));
  row('Total', rs(order.total), true); row('Paid', rs(order.amountPaid)); row('Left to pay', rs(order.balance), true); if (order.refunded > 0) row('Refunded', rs(order.refunded));
  pdf.setFillColor(...IVORY); pdf.roundedRect(14, 268, 182, 16, 3, 3, 'F');
  write(pdf, 'Made by hand, one loop at a time. Thank you for choosing Yarnery.', 20, 278, {});
  await download(`Yarnery-invoice-${order.invoiceNumber.replaceAll('/', '-')}.pdf`, pdf.output('blob'));
}

export async function receiptPdf(order, p) {
  const pdf = await sheet(p.direction === 'out' ? 'Refund note' : 'Payment receipt', p.receiptNumber, p.verifiedAt);
  let y = parties(pdf, order, order.seller) + 2;
  pdf.setFillColor(...IVORY); pdf.roundedRect(14, y, 182, 58, 4, 4, 'F'); y += 14;
  write(pdf, `Received ${rs(p.amount)}`, 22, y, { size: 20, bold: true }); y += 12;
  const kind = { full: 'Payment', short: 'Rest of the payment' }[p.kind] ?? p.kind;
  for (const [a, b] of [['For', `${kind}, order ${order.id}`], ...(p.utr ? [['Reference', p.utr]] : []), ['Checked on', day(p.verifiedAt)]]) { write(pdf, a, 22, y); write(pdf, b, 60, y, { bold: true }); y += 7; }
  write(pdf, 'Thank you for supporting handmade.', 14, y + 18);
  await download(`Yarnery-receipt-${p.receiptNumber.replaceAll('/', '-')}.pdf`, pdf.output('blob'));
}
