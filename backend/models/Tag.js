const mongoose = require('mongoose');

/* Normalised tag vocabulary. Games keep a string array of tags for fast reads;
 * this collection lets tags be renamed/curated in one place. */
const tagSchema = new mongoose.Schema({
  slug: { type: String, unique: true, index: true },
  name: { type: String, required: true, trim: true },
  // `tag` is a game tag; the other kinds are controlled vocabularies used by
  // the forms and checkout, so a store owner can add a value without editing
  // JSX. Keeping them in this collection avoids a second lookup table.
  kind: { type: String, default: 'tag', index: true },
  value: { type: String, default: '', index: true },
  description: { type: String, default: '' },
  count: { type: Number, default: 0, min: 0 },
  sortOrder: { type: Number, default: 0 },
  meta: { type: mongoose.Schema.Types.Mixed, default: {} },
  active: { type: Boolean, default: true },
}, { timestamps: true, collection: 'tags' });

tagSchema.pre('validate', function (next) {
  if (!this.value && this.name) this.value = this.name;
  if (!this.slug && this.name) {
    this.slug = this.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  }
  next();
});

tagSchema.index({ kind: 1, active: 1, sortOrder: 1, name: 1 });
tagSchema.index({ active: 1, count: -1 });

module.exports = mongoose.model('Tag', tagSchema);
