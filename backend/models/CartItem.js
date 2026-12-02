const mongoose = require('mongoose');

/* One line item inside a persisted cart. Kept out of the Cart document so a
 * cart can grow without rewriting the header on every quantity change. */
const cartItemSchema = new mongoose.Schema({
  cart: { type: mongoose.Schema.Types.ObjectId, ref: 'Cart', required: true, index: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
  key: { type: String, default: '', index: true },
  kind: { type: String, enum: ['game', 'toy'], required: true },
  refId: { type: mongoose.Schema.Types.ObjectId, required: true },
  title: { type: String, default: '' },
  coverImage: { type: String, default: '' },
  edition: { type: String, enum: ['digital', 'physical'], default: 'digital' },
  unitPrice: { type: Number, required: true, min: 0 },
  qty: { type: Number, default: 1, min: 1 },
  weightLb: { type: Number, default: 0 },
  addedAt: { type: Date, default: Date.now },
}, { timestamps: true, collection: 'cartitems' });

cartItemSchema.index({ cart: 1, kind: 1, refId: 1, edition: 1 }, { unique: true });
cartItemSchema.index({ user: 1, createdAt: -1 });

module.exports = mongoose.model('CartItem', cartItemSchema);
