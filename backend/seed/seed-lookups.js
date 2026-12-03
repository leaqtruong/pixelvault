/* Idempotent lookup seed. These are configuration/taxonomy rows, not demo
 * activity: the forms and checkout read them from MongoDB instead of keeping
 * their own hardcoded arrays. */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const Tag = require('../models/Tag');
const Coupon = require('../models/Coupon');
const Board = require('../models/Board');
const Game = require('../models/Game');
const Post = require('../models/Post');

const slugify = (value) => String(value || '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-|-$/g, '');

const SHIPPING = {
  standard: { base: Number(process.env.SHIPP_STANDARD || 4.99), perLb: Number(process.env.SHIPP_PER_LB || 0.5), freeOver: Number(process.env.SHIPP_FREE_OVER || 75), label: 'Standard' },
  express: { base: Number(process.env.SHIPP_EXPRESS || 14.99), perLb: Number(process.env.SHIPP_EXPRESS_PER_LB || 1.2), freeOver: null, label: 'Express' },
  overnight: { base: Number(process.env.SHIPP_OVERNIGHT || 29.99), perLb: Number(process.env.SHIPP_OVERNIGHT_PER_LB || 1.8), freeOver: null, label: 'Overnight' },
};

const LOOKUPS = [
  ...['Plush', 'Figure', 'Statue', 'Apparel', 'Book', 'Music', 'Pins', 'Other'].map((value, i) => ({
    kind: 'toy_category', value, name: value, slug: 'toy-category-' + value.toLowerCase().replace(/[^a-z0-9]+/g, '-'), sortOrder: i,
  })),
  ...['Windows', 'Mac', 'Linux', 'Steam Deck', 'VR'].map((value, i) => ({
    kind: 'platform', value, name: value, slug: 'platform-' + value.toLowerCase().replace(/[^a-z0-9]+/g, '-'), sortOrder: i,
  })),
  ...['draft', 'pending', 'published', 'rejected', 'delisted'].map((value, i) => ({
    kind: 'game_status', value, name: value[0].toUpperCase() + value.slice(1), slug: 'game-status-' + value, sortOrder: i,
  })),
  ...['published', 'hidden', 'soldout'].map((value, i) => ({
    kind: 'toy_status', value, name: value[0].toUpperCase() + value.slice(1), slug: 'toy-status-' + value, sortOrder: i,
  })),
  ...['user', 'developer', 'admin'].map((value, i) => ({
    kind: 'role', value, name: value[0].toUpperCase() + value.slice(1), slug: 'role-' + value, sortOrder: i,
  })),
  ...Object.entries(SHIPPING).map(([value, r], i) => ({
    kind: 'shipping_method', value, name: r.label, slug: 'shipping-' + value, sortOrder: i,
    meta: { base: r.base, perLb: r.perLb, freeOver: r.freeOver },
  })),
  ...['percent', 'fixed'].map((value, i) => ({
    kind: 'coupon_type', value, name: value[0].toUpperCase() + value.slice(1), slug: 'coupon-type-' + value, sortOrder: i,
  })),
  ...['pending', 'paid', 'failed', 'fulfilled', 'partially_shipped', 'shipped', 'delivered', 'refunded', 'cancelled'].map((value, i) => ({
    kind: 'order_status', value, name: value.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase()),
    slug: 'order-status-' + value, sortOrder: i,
    meta: {
      refundable: ['paid', 'fulfilled', 'partially_shipped', 'shipped', 'delivered'].includes(value),
      terminal: ['delivered', 'cancelled', 'refunded'].includes(value),
    },
  })),
  ...['pending', 'success', 'failed'].map((value, i) => ({
    kind: 'payment_status', value, name: value[0].toUpperCase() + value.slice(1), slug: 'payment-status-' + value, sortOrder: i,
  })),
  ...[
    ['packing', 'Packing', 'shipped'], ['shipped', 'Shipped', 'delivered'],
    ['in_transit', 'In transit', 'out_for_delivery'], ['out_for_delivery', 'Out for delivery', 'delivered'],
    ['delivered', 'Delivered', null], ['returned', 'Returned', null], ['cancelled', 'Cancelled', null],
  ].map(([value, name, next], i) => ({
    kind: 'shipment_status', value, name, slug: 'shipment-status-' + value, sortOrder: i, meta: { next },
  })),
  ...[
    ['invalid-signature', 'The gateway signature did not match. Nothing was delivered.'],
    ['unknown-payment', 'No matching payment was found for this reference.'],
    ['order-missing', 'The order behind this payment no longer exists.'],
    ['order-not-payable', 'This order was cancelled before the payment arrived.'],
    ['amount-mismatch', 'The amount did not match the order.'],
    ['already-settled', 'This payment had already been processed.'],
    ['gateway response 99', 'The payment was cancelled at the gateway.'],
  ].map(([value, message], i) => ({
    kind: 'payment_reason', value, name: value, slug: 'payment-reason-' + value.toLowerCase().replace(/[^a-z0-9]+/g, '-'), sortOrder: i, meta: { message },
  })),
  ...[
    ['os', 'OS'], ['cpu', 'Processor'], ['ram', 'Memory'], ['gpu', 'Graphics'],
    ['api', 'DirectX'], ['storage', 'Storage'], ['sound', 'Sound'],
  ].map(([value, name], i) => ({
    kind: 'spec_label', value, name, slug: 'spec-label-' + value, sortOrder: i,
  })),
  ...[['first-hour', 'First hour'], ['marathon', 'Marathon']].map(([value, name], i) => ({
    kind: 'achievement', value, name, slug: 'achievement-' + value, sortOrder: i,
  })),
  ...[['supplier', 'Publisher'], ['demo', 'DEMO']].map(([value, name], i) => ({
    kind: 'key_source', value, name, slug: 'key-source-' + value, sortOrder: i,
  })),
  ...[['sold', 'Sold'], ['revoked', 'Revoked']].map(([value, name], i) => ({
    kind: 'key_status', value, name, slug: 'key-status-' + value, sortOrder: i,
  })),
  ...[['5', 'Recommend — 5'], ['4', '4'], ['3', '3'], ['2', '2'], ['1', '1']].map(([value, name], i) => ({
    kind: 'review_star', value, name, slug: 'review-star-' + value, sortOrder: i,
  })),
];

const BOARDS = [
  ['general', 'General', 'Anything about games, collecting or the store.'],
  ['lfg', 'Looking for group', 'Find people to play with.'],
  ['guides', 'Guides & tips', 'Walkthroughs, builds and useful advice.'],
  ['support', 'Help & support', 'Ask the community or the store team.'],
  ['deals', 'Deals', 'Sales, bundles and price drops.'],
  ['game', 'Game hubs', 'Threads attached to a specific title.'],
];

(async () => {
  await mongoose.connect(process.env.MONGO_URI);

  // Existing game tags predate the kind field; make them explicit.
  await Tag.updateMany({ kind: { $exists: false } }, [{ $set: { kind: 'tag', value: { $ifNull: ['$value', '$name'] } } }]);
  await Tag.updateMany({ kind: 'tag', $or: [{ value: '' }, { value: null }, { value: { $exists: false } }] }, [{ $set: { value: '$name' } }]);

  await Tag.bulkWrite(LOOKUPS.map((row) => ({
    updateOne: {
      filter: { slug: row.slug },
      update: { $set: { ...row, active: true }, $setOnInsert: { count: 0 } },
      upsert: true,
    },
  })));

  // Real usage counts for the game-tag vocabulary. Upsert as well as count, so
  // a fresh database gets the whole vocabulary instead of only the lookup rows.
  const tagCounts = await Game.aggregate([{ $unwind: '$tags' }, { $group: { _id: '$tags', n: { $sum: 1 } } }]);
  if (tagCounts.length) {
    await Tag.bulkWrite(tagCounts.map((r) => ({
      updateOne: {
        filter: { kind: 'tag', name: r._id },
        update: {
          $set: {
            kind: 'tag', name: r._id, value: r._id, slug: slugify(r._id),
            count: r.n, active: true,
          },
          $setOnInsert: { description: '' },
        },
        upsert: true,
      },
    })));
  }

  await Board.bulkWrite(BOARDS.map(([slug, name, description], i) => ({
    updateOne: {
      filter: { slug },
      update: { $set: { name, description, sortOrder: i, active: true }, $setOnInsert: { postCount: 0 } },
      upsert: true,
    },
  })));
  for (const [slug] of BOARDS) {
    await Board.updateOne({ slug }, { $set: { postCount: await Post.countDocuments({ board: slug }) } });
  }

  await Coupon.updateOne(
    { code: 'PIXEL10' },
    { $set: { type: 'percent', value: 10, minSubtotal: 10, maxUses: 100, active: true, expiresAt: null }, $setOnInsert: { usedCount: 0 } },
    { upsert: true },
  );
  await Coupon.updateOne(
    { code: 'WELCOME5' },
    { $set: { type: 'fixed', value: 5, minSubtotal: 20, maxUses: 0, active: true, expiresAt: null }, $setOnInsert: { usedCount: 0 } },
    { upsert: true },
  );

  const counts = {
    tags: await Tag.countDocuments(),
    lookups: await Tag.countDocuments({ kind: { $ne: 'tag' } }),
    boards: await Board.countDocuments(),
    coupons: await Coupon.countDocuments(),
  };
  console.log(counts);
  await mongoose.disconnect();
})().catch((e) => { console.error(e); process.exit(1); });
