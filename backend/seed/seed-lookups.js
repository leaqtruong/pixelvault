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

  // Real usage counts for the game-tag vocabulary.
  const tagCounts = await Game.aggregate([{ $unwind: '$tags' }, { $group: { _id: '$tags', n: { $sum: 1 } } }]);
  if (tagCounts.length) {
    await Tag.bulkWrite(tagCounts.map((r) => ({
      updateOne: { filter: { kind: 'tag', name: r._id }, update: { $set: { count: r.n } } },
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
