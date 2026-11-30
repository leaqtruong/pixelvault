/* Create every collection the application declares and build its indexes.
 *
 * Safe to run repeatedly: existing collections are kept and only their indexes
 * are (re)built. The demo database grows from the ten business collections to
 * the twenty-one the report documents, with the eleven new ones created empty
 * here so `listCollections()` matches the model layer exactly.
 *
 * Run with:  npm run db:init        (from backend/, or `npm run db:init` at root)
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const mongoose = require('mongoose');

const MODELS = [
  // the original business collections
  require('../models/User'),
  require('../models/Game'),
  require('../models/Genre'),
  require('../models/Toy'),
  require('../models/GameKey'),
  require('../models/Order'),
  require('../models/Payment'),
  require('../models/Post'),
  require('../models/Review'),
  require('../models/Payout'),
  // the eleven added so the schema matches the twenty-one-collection design
  require('../models/Cart'),
  require('../models/CartItem'),
  require('../models/Wishlist'),
  require('../models/Address'),
  require('../models/Shipment'),
  require('../models/Coupon'),
  require('../models/Notification'),
  require('../models/AuditLog'),
  require('../models/MediaAsset'),
  require('../models/Tag'),
  require('../models/Board'),
];

(async () => {
  const uri = process.env.MONGO_URI;
  if (!uri) {
    console.error('[db:init] MONGO_URI is not set (expected in backend/.env).');
    process.exit(1);
  }
  await mongoose.connect(uri);
  const db = mongoose.connection.db;

  const existing = new Set((await db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name));
  for (const Model of MODELS) {
    const name = Model.collection.collectionName;
    if (!existing.has(name)) {
      await db.createCollection(name);
      console.log('[db:init] created ' + name);
    } else {
      console.log('[db:init] exists  ' + name);
    }
    await Model.createIndexes();
  }

  const all = (await db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name).sort();
  console.log('[db:init] total collections: ' + all.length);
  console.log(all.join('\n'));

  await mongoose.disconnect();
})().catch((e) => { console.error('[db:init] FAILED: ' + e.message); process.exit(1); });
