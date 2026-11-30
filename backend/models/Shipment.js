const mongoose = require('mongoose');

/* Shipment tracking for orders that contain physical goods. Digital-only
 * orders never get a row here. */
const shipmentSchema = new mongoose.Schema({
  order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
  carrier: { type: String, default: '' },
  tracking: { type: String, default: '', index: true },
  method: { type: String, enum: ['standard', 'express', 'overnight'], default: 'standard' },
  status: {
    type: String,
    enum: ['packing', 'shipped', 'in_transit', 'out_for_delivery', 'delivered', 'cancelled'],
    default: 'packing',
    index: true,
  },
  cost: { type: Number, default: 0, min: 0 },
  weightLb: { type: Number, default: 0 },
  address: {
    fullName: String,
    street: String,
    city: String,
    region: String,
    postal: String,
    country: String,
    phone: String,
  },
  shippedAt: Date,
  deliveredAt: Date,
}, { timestamps: true, collection: 'shipments' });

shipmentSchema.index({ status: 1, createdAt: -1 });

module.exports = mongoose.model('Shipment', shipmentSchema);
