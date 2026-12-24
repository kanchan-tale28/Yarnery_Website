export const CATEGORIES = [
  { id: 'keychains', name: 'Keychains' },
  { id: 'plushies', name: 'Plushies' },
  { id: 'flowers', name: 'Flowers' },
  { id: 'hampers', name: 'Hampers' },
  { id: 'home-decor', name: 'Home decor' },
  { id: 'special-collections', name: 'Special collections' },
];

export const STATUSES = [
  'Received', 'Payment Pending', 'Confirmed', 'Processing',
  'Ready to Ship', 'Shipped', 'Delivered', 'Cancelled',
];

// Which status the owner may choose next. "Confirmed" is missing on purpose for
// unpaid orders: only a verified payment can confirm an order.
export const NEXT_STATUS = {
  'Received': ['Cancelled'],
  'Payment Pending': ['Cancelled'],
  'Confirmed': ['Processing', 'Ready to Ship', 'Cancelled'],
  'Processing': ['Confirmed', 'Ready to Ship', 'Cancelled'],
  'Ready to Ship': ['Processing', 'Shipped', 'Cancelled'],
  'Shipped': ['Delivered'],
  'Delivered': [],
  'Cancelled': [],
};

export const AVAILABILITY = {
  unset: 'Not set yet',
  in_stock: 'In stock',
  made_to_order: 'Made to order',
  sold_out: 'Sold out',
};

export const EXPENSE_CATEGORIES = [
  'Yarn', 'Tools', 'Stuffing and parts', 'Packaging', 'Courier', 'Marketing', 'Platform fees', 'Other',
];

export const REVIEW_SOURCES = ['Instagram', 'WhatsApp', 'Facebook', 'In person'];

/** Places on the site that can show the owner's own photo. */
export const PAGE_PHOTOS = [...CATEGORIES.map((c) => ({ id: c.id, name: `${c.name} card` })), { id: 'about', name: 'About page' }, { id: 'studio', name: 'Custom studio page' }];
