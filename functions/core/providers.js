// How money can arrive. Today there is one provider: a UPI transfer that the owner
// checks by hand. To add Razorpay later, see docs/RAZORPAY.md: a signed webhook calls
// recordVerifiedPayment() in shop.js, the same function the "Verify" button uses.
export const PROVIDERS = {
  upi_manual: { label: 'UPI', autoVerified: false },
  offline: { label: 'Recorded by hand', autoVerified: false },
  // razorpay: { label: 'Razorpay', autoVerified: true },
};
