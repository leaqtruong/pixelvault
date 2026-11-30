const mongoose = require('mongoose');

/* A saved product. The same intent is mirrored inside User.wishlist for fast
 * reads; this collection keeps a queryable, timestamped record per entry. */
const wishlistSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  kind: { type: String, enum: ['game', 'toy'], required: true },
  refId: { type: mongoose.Schema.Types.ObjectId, required: true, index: true },
}, { timestamps: true, collection: 'wishlists' });

wishlistSchema.index({ user: 1, kind: 1, refId: 1 }, { unique: true });

module.exports = mongoose.model('Wishlist', wishlistSchema);
