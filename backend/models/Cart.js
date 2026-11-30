const mongoose = require('mongoose');

/* Persistent cart header. The live cart is still kept in the signed session,
 * but this collection records carts so abandonment and conversion can be
 * measured and a cart can be restored after the session expires. */
const cartSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
  status: { type: String, enum: ['active', 'converted', 'abandoned'], default: 'active', index: true },
  itemCount: { type: Number, default: 0, min: 0 },
  subtotal: { type: Number, default: 0, min: 0 },
  currency: { type: String, default: 'USD' },
  lastActivityAt: { type: Date, default: Date.now },
}, { timestamps: true, collection: 'carts' });

cartSchema.index({ status: 1, lastActivityAt: -1 });

module.exports = mongoose.model('Cart', cartSchema);
