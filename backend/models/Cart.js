const mongoose = require('mongoose');

/* Persistent cart header. The cart lives here, not in the signed session: a
 * signed-in user gets one cart keyed by user, while a guest gets one keyed by a
 * random token kept in the cookie. The cookie therefore carries identity only. */
const cartSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', unique: true, sparse: true, index: true },
  guestKey: { type: String, unique: true, sparse: true, index: true },
  status: { type: String, enum: ['active', 'converted', 'abandoned'], default: 'active', index: true },
  itemCount: { type: Number, default: 0, min: 0 },
  subtotal: { type: Number, default: 0, min: 0 },
  currency: { type: String, default: 'USD' },
  lastActivityAt: { type: Date, default: Date.now },
}, { timestamps: true, collection: 'carts' });

cartSchema.index({ status: 1, lastActivityAt: -1 });

module.exports = mongoose.model('Cart', cartSchema);
