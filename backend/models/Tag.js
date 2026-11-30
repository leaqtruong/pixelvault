const mongoose = require('mongoose');

/* Normalised tag vocabulary. Games keep a string array of tags for fast reads;
 * this collection lets tags be renamed/curated in one place. */
const tagSchema = new mongoose.Schema({
  slug: { type: String, unique: true, index: true },
  name: { type: String, required: true, trim: true },
  description: { type: String, default: '' },
  count: { type: Number, default: 0, min: 0 },
  active: { type: Boolean, default: true },
}, { timestamps: true, collection: 'tags' });

tagSchema.pre('validate', function (next) {
  if (!this.slug && this.name) {
    this.slug = this.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  }
  next();
});

tagSchema.index({ active: 1, count: -1 });

module.exports = mongoose.model('Tag', tagSchema);
