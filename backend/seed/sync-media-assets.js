/* Index the GridFS `images` bucket in the media_assets collection.
 *
 * The 21-collection design keeps binaries in GridFS and metadata in
 * media_assets. Older imports only wrote the bucket, so this backfills the
 * catalogue rows, attaching each object to the game/toy that references it.
 * Safe to re-run: rows are matched by gridFsId.
 *
 *   node seed/sync-media-assets.js
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const mongoose = require('mongoose');
const MediaAsset = require('../models/MediaAsset');

const MEDIA = /^\/api\/media\/([0-9a-fA-F]{24})$/;

(async () => {
  if (!process.env.MONGO_URI) throw new Error('MONGO_URI is not set.');
  await mongoose.connect(process.env.MONGO_URI);
  const db = mongoose.connection.db;

  const links = new Map();
  const link = (value, kind, refId) => {
    const match = MEDIA.exec(String(value || ''));
    if (match && !links.has(match[1])) links.set(match[1], { kind, refId });
  };

  const games = await db.collection('games')
    .find({}, { projection: { coverImage: 1, screenshots: 1 } }).toArray();
  for (const game of games) {
    link(game.coverImage, 'cover', game._id);
    for (const shot of game.screenshots || []) link(shot, 'screenshot', game._id);
  }

  const toys = await db.collection('toys')
    .find({}, { projection: { coverImage: 1, screenshots: 1 } }).toArray();
  for (const toy of toys) {
    link(toy.coverImage, 'cover', toy._id);
    for (const shot of toy.screenshots || []) link(shot, 'toy', toy._id);
  }

  const files = await db.collection('images.files').find({}).toArray();
  let created = 0;
  let kept = 0;
  const kinds = {};

  for (const file of files) {
    const hit = links.get(String(file._id));
    const kind = hit ? hit.kind : 'other';
    kinds[kind] = (kinds[kind] || 0) + 1;

    const existing = await MediaAsset.findOne({ gridFsId: file._id }).select('_id').lean();
    await MediaAsset.updateOne(
      { _id: existing ? existing._id : new mongoose.Types.ObjectId() },
      {
        $set: {
          filename: file.filename || '',
          contentType: file.contentType || '',
          length: file.length || 0,
          kind,
          refId: hit ? hit.refId : null,
          url: '/api/media/' + file._id,
          gridFsId: file._id,
        },
        $setOnInsert: { width: 0, height: 0 },
      },
      { upsert: true },
    );
    if (existing) kept++;
    else created++;
  }

  console.log('[media] files=' + files.length + ' created=' + created + ' existing=' + kept);
  console.log('[media] kinds=' + JSON.stringify(kinds));
  await mongoose.disconnect();
})().catch((e) => { console.error('[media] FAILED:', e.message); process.exit(1); });
