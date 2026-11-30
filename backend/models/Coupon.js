const mongoose = require('mongoose');

/* Discount codes. maxUses = 0 means unlimited. usedCount is incremented
 * atomically when an order that redeemed the code is settled. */
const couponSchema = new mongoose.Schema({
  code: { type: String, required: true, unique: true, uppercase: true, trim: true, index: true },
  type: { type: String, enum: ['percent', 'fixed'], default: 'percent' },
  value: { type: Number, required: true, min: 0 },
  minSubtotal: { type: Number, default: 0, min: 0 },
  maxUses: { type: Number, default: 0, min: 0 },
  usedCount: { type: Number, default: 0, min: 0 },
  active: { type: Boolean, default: true },
  expiresAt: { type: Date, default: null },
}, { timestamps: true, collection: 'coupons' });

couponSchema.index({ active: 1, expiresAt: 1 });

module.exports = mongoose.model('Coupon', couponSchema);
