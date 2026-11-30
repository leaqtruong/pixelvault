const mongoose = require('mongoose');

/* Catalogue of media objects. Binaries live in the GridFS `images` bucket;
 * this collection indexes them by what they belong to so lookups are cheap. */
const mediaAssetSchema = new mongoose.Schema({
  filename: { type: String, default: '', index: true },
  contentType: { type: String, default: '' },
  length: { type: Number, default: 0, min: 0 },
  kind: { type: String, enum: ['cover', 'screenshot', 'avatar', 'toy', 'other'], default: 'other' },
  refId: { type: mongoose.Schema.Types.ObjectId, default: null },
  url: { type: String, default: '' },
  gridFsId: { type: mongoose.Schema.Types.ObjectId, default: null },
  width: { type: Number, default: 0 },
  height: { type: Number, default: 0 },
}, { timestamps: true, collection: 'media_assets' });

mediaAssetSchema.index({ kind: 1, refId: 1 });

module.exports = mongoose.model('MediaAsset', mediaAssetSchema);
