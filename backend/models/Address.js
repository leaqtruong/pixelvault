const mongoose = require('mongoose');

/* A shipping address in the user's address book. User.addresses still holds
 * the embedded copy used by checkout; this collection is the normalised store. */
const addressSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  label: { type: String, default: 'Home' },
  fullName: { type: String, required: true },
  street: { type: String, required: true },
  city: { type: String, required: true },
  region: { type: String, default: '' },
  postal: { type: String, default: '' },
  country: { type: String, default: 'VN' },
  phone: { type: String, default: '' },
  isDefault: { type: Boolean, default: false },
}, { timestamps: true, collection: 'addresses' });

addressSchema.index({ user: 1, isDefault: -1 });

module.exports = mongoose.model('Address', addressSchema);
