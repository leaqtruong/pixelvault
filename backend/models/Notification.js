const mongoose = require('mongoose');

/* In-app notification for a user (order settled, review replied, payout paid...). */
const notificationSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  type: { type: String, enum: ['order', 'payment', 'review', 'community', 'system'], default: 'system' },
  title: { type: String, required: true },
  body: { type: String, default: '' },
  link: { type: String, default: '' },
  read: { type: Boolean, default: false },
  readAt: { type: Date, default: null },
}, { timestamps: true, collection: 'notifications' });

notificationSchema.index({ user: 1, read: 1, createdAt: -1 });

module.exports = mongoose.model('Notification', notificationSchema);
