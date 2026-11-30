const mongoose = require('mongoose');

/* Community boards. Posts keep a `board` slug string; this collection is the
 * controlled list that drives the forum index. */
const boardSchema = new mongoose.Schema({
  slug: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
  name: { type: String, required: true, trim: true },
  description: { type: String, default: '' },
  sortOrder: { type: Number, default: 0 },
  active: { type: Boolean, default: true },
  postCount: { type: Number, default: 0, min: 0 },
}, { timestamps: true, collection: 'boards' });

boardSchema.index({ active: 1, sortOrder: 1 });

module.exports = mongoose.model('Board', boardSchema);
