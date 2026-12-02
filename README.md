# ◈ PixelVault — Game Store (React + Express + MongoDB)

ReactJS SPA + Node.js + Express + MongoDB. Digital key delivery (AES-256-GCM) + toy collectibles, dev portal with revenue, community forums, library with playtime + keys, reviews, wishlist, shipping tracking, light/dark themes, editable profiles with address book.

The repository is split into two top-level apps: **`backend/`** (Express API + MongoDB models + seed scripts) and **`frontend/`** (React + Vite SPA). The root `package.json` is a thin orchestrator that runs either side.

The Mongoose schema declares 21 business collections: `users`, `games`, `genres`, `toys`, `gamekeys`, `orders`, `payments`, `posts`, `reviews`, `payouts`, `carts`, `cartitems`, `wishlists`, `addresses`, `shipments`, `coupons`, `notifications`, `auditlogs`, `media_assets`, `tags`, `boards`.

Catalog metadata (title, capsule art, genres, price, platforms, release date) was imported once and now lives in MongoDB. The running storefront reads only the local catalog; it does not call external game APIs for live player counts, news or prices.

**Catalog** — 74 titles, grown from four batches of appids. Titles that should not be listed are filtered out at import: demos, DLC, playtests, videos, episodes, hardware and unreleased entries are all rejected from the Store API's own `type` and `release_date` fields. One caveat is documented in `backend/seed/block-titles.js`: `content_descriptors.ids` comes back from this endpoint as empty objects, so the mature-content flags cannot be read programmatically and that list is curated by hand.

**System requirements** are mirrored per title from `pc_requirements` / `mac_requirements` / `linux_requirements`, minimum and recommended, parsed by `backend/seed/steamReq.js`. The catalog no longer invents a "GTX 1060 / 8 GB RAM" line for every game. The detail page renders it as a platform table with the verbatim spec lines behind a disclosure.

**Cover art** — the Store API's `header_image` is a 460×215 banner, which renders soft in the card grid on a hi-dpi screen. `backend/seed/steamArt.js` probes for the larger assets Steam publishes (`library_600x900_2x` at 600×900 for portraits, `library_hero` at 1920×620 for the wide hero) and falls back through a chain, keeping the original banner only for the two titles that have nothing else.

**Where the numbers come from.** Nothing on the storefront is invented:

| Shown | Source |
|---|---|
| Title, studio, genres, price, discount, release date, platform list | Imported catalog metadata, stored in MongoDB |
| System requirements (minimum + recommended, per OS) | Imported per title, stored in `game.systemReq` |
| Cover and hero art | Downloaded once into GridFS, served through `/api/media/:id` |
| Feature categories | Imported category list, filtered to the ones a buyer filters on |
| Ledger counts, stock, order totals, revenue | Counted from MongoDB on request |
| Shipping cost | **Sample rates** from `.env` — labelled as such on the checkout screen, not a carrier tariff |
| Tax rate | `TAX_RATE` from `.env` |

Where the source metadata has no value, the field stays unset and the UI says so rather than showing a plausible-looking placeholder. Install size, version string and ESRB rating are not available, so they are never invented — a fabricated rating would also silently defeat the "hide mature titles" preference, which reads that field.

**Store filters** are built from what the catalog actually contains: genres, feature categories (Single-player, Co-op, Achievements, VR Supported…), platforms, price bands and five sort orders.

UI: React SPA. Design tokens and the three layout families live at the top of `frontend/src/index.css`.

| Family | Pages | Structure |
|---|---|---|
| Catalog Front | home, store, toys | split hero + ledger of real counts, category marquee, special offers as a price table, trending as a numbered index, merch shelf, forum strip |
| Workbench | cart, checkout, orders, library, dev console, key vault, toy shelf | line-item tables, KPI strips, hairline filters, inline editing |
| Long Document | game detail, toy detail, profile | editorial column with a sticky purchase rail |

Header is a single masthead in two tiers (identity row, then one nav row) with no duplicate bar inside the content. Light/dark themes, toast notifications, dark glyphs instead of emoji, and a soft shattering-glass backdrop. Display face is Jersey 25 (Sarah Cadigan-Fried), body is Inter, prices and keys use the mono stack. All frames are square.

Figures shown in the hero ledger are counted from MongoDB on each `/api/home` request — nothing is hardcoded.

## Layout

| Path | What |
|---|---|
| `frontend/` | ReactJS SPA (Vite). `npm run dev --prefix frontend` for hot-reload (proxies `/api` to :3000), `npm run build --prefix frontend` for production |
| `backend/server.js` | Express: serves `/api/*` JSON + `frontend/dist` static with SPA fallback |
| `backend/routes/api.js` | All JSON endpoints (auth, games, toys, cart, checkout, orders, library, dev, reviews, users, community) |
| `backend/models/` | 21 collections: `User`, `Game`, `Genre`, `Toy`, `GameKey`, `Order`, `Payment`, `Post`, `Review`, `Payout`, `Cart`, `CartItem`, `Wishlist`, `Address`, `Shipment`, `Coupon`, `Notification`, `AuditLog`, `MediaAsset`, `Tag`, `Board` |
| `backend/seed/` | `import-steam.js` (full reseed of the baseline catalog), `import-more.js` (adds missing appids, `--rebuild` restores a wiped catalog), `enrich-steam.js` (real system requirements, publishers, languages, Steam categories), `upgrade-covers.js` (high-res art pass), `strip-invented-data.js` (clears placeholder fields written by older imports), `check-db-health.js` (15-point database health check: connection, collections, indexes, API-versus-database agreement, write-and-read-back), `steamArt.js` / `steamReq.js` / `seed-reviews.js` / `seed-toys.js` / `block-titles.js` / `prune-catalog.js` / `find-mongo.js` (mongod discovery) / `check-db.js` (catalog verification) / `rotate-key-secret.js` (secret migration) / `reset-demo.js`, `clear-orders.js` |
| `package.json` | Root orchestrator. `npm run dev`, `npm start`, `npm run seed`, `npm run build:client` delegate to `backend/` or `frontend/` |

`npm run seed` (from the root) chains the real importers. There is no longer a seeder that fabricates a fictional catalog — an earlier `backend/seed/seed.js` invented titles, prices and install sizes and was wired to that script; it was removed rather than kept as a trap.

## Run (any machine)

One click: double-click `install-demo.bat` (installs packages, seeds catalog, builds frontend — needs MongoDB running, see below), then `start-website.bat`.

Manual:

```powershell
cd pixelvault
copy backend\.env.example backend\.env   # set MONGO_URI + KEY_ENCRYPTION_SECRET
npm install --prefix backend
npm install --prefix frontend
node backend/seed/import-steam.js  # 74 real games from local Steam manifests + Store API; keys are issued on purchase
node backend/seed/seed-toys.js     # 12 official merch listings into standalone `toys` collection — safe to re-run
npm run build --prefix frontend    # build React frontend
npm run dev                        # http://localhost:3000
```

MongoDB: install MongoDB Community Server (or point `MONGO_URI` at a managed cluster), make sure it listens on `mongodb://127.0.0.1:27017`. The server also runs with an empty DB (pages show empty states).

### `start-website.bat`

Checks Node, frees port 3000, locates and starts MongoDB, installs packages, verifies the catalog, builds the frontend, then starts the store and opens the browser.

- **MongoDB discovery** — `backend/seed/find-mongo.js` does the probing: `MONGOD_EXE`, then `PATH`, then the usual install folders (`C:\Program Files\MongoDB`, `%LOCALAPPDATA%\MongoDB`, `C:\MongoDB`, `D:\`, `E:\MongoDB`, `E:\MongolDB`, `F:\MongoDB`, plus `<repo>\mongodb`). It accepts only a real `mongod.exe` binary — a naive recursive scan once returned MongoDB Compass's folder instead. Override with `MONGOD_EXE=<full path>`.
- **Data folder** — picked by walking up from the discovered binary for an existing `data\db`, so an existing install is reused rather than silently booting a brand-new empty database. Override with `MONGOD_DATA=<path>`. If nothing is found the launcher says so and still starts; set `MONGO_URI` in `backend\.env` and run Mongo yourself.
- **Catalog verification** — `backend/seed/check-db.js` prints the real counts before the server boots (`74 games · 12 toys`) and tells you which seed command to run if the database is empty, so an empty storefront is never silent.
- **Database gate** — while MongoDB is still connecting the API answers `503` instead of letting Mongoose buffer queries and crash the process with `buffering timed out`. The SPA shows a "Connecting to MongoDB" boot screen and polls until it answers.
- **Port 3000** — if a previous run is still listening it stops that process, verifies the port actually came free, and fails with a readable message instead of a Node stack trace.
- **Waits** — polls with `ping`, not `timeout`, because `timeout` silently no-ops when stdin is redirected. MongoDB gets 30s to accept connections; port 3000 gets 10s to release.

### MongoDB without the launcher

On the machine this project was originally built on, a Windows service named `PixelVault MongoDB` was registered (`Running`, start type `Automatic`, dbpath `E:\MongolDB\data\db`), so MongoDB started with Windows. On a fresh machine, install MongoDB Community Server; the redirect below is optional.

```powershell
Get-Service "PixelVault MongoDB"
Start-Service "PixelVault MongoDB"
Stop-Service  "PixelVault MongoDB"
```

Server output for a service install goes to the install's `mongod-service.log`. `mongod --install` refuses to run without `--logpath`, so any install needs it.

On a machine without the service, `start-website.bat` starts MongoDB itself. `start-mongodb-only.bat` is the standalone fallback — it exits immediately when port 27017 is already taken, so it is safe to run twice and never spawns a second `mongod`. It writes to `.mongo-logs/mongod.log` rather than holding a console window open.

To register the service, from an elevated PowerShell:

```powershell
& "<path to>\mongod.exe" --install --serviceName "PixelVault MongoDB" `
  --dbpath "<path to>\data\db" --logpath "<path to>\data\mongod-service.log"
Start-Service "PixelVault MongoDB"
```

## Secrets

`backend/.env` holds `SESSION_SECRET` (signs the session cookie) and `KEY_ENCRYPTION_SECRET` (derives the AES-256-GCM key that encrypts every stored game key). `backend/.env.example` ships placeholders; `start-website.bat` warns while they are still in place.

Rotating `KEY_ENCRYPTION_SECRET` by hand orphans the key inventory: every `GameKey` row is `iv.tag.cipher` sealed under the old secret, so the first purchase after a naive swap fails to decrypt. Use the migration instead:

```powershell
$env:OLD_KEY_ENCRYPTION_SECRET = '<current value>'
$env:NEW_KEY_ENCRYPTION_SECRET = '<new value, 32+ chars>'
node backend/seed/rotate-key-secret.js            # dry run: reports the plan
node backend/seed/rotate-key-secret.js --apply    # re-encrypts and updates .env
```

It decrypts every row with the old secret, verifies a round trip, aborts without writing if any row is unreadable, and rewrites `backend/.env` only after the data is confirmed good. Changing `SESSION_SECRET` just signs everyone out.

## Deploying to a Node host

`render.yaml` is a deployment blueprint: point the host at the repository. The values it sets are:

| Setting | Value | Why |
|---|---|---|
| Build command | `npm ci --prefix backend --include=dev && npm ci --prefix frontend --include=dev && npm run build --prefix frontend` | the backend serves `frontend/dist`, so the SPA must be built first. `--include=dev` is required: `NODE_ENV=production` makes npm skip devDependencies, and vite — the tool that builds the client — is one of them |
| Start command | `node backend/server.js` | |
| Health check | `/api/health` | answers even while MongoDB is still connecting |
| `NODE_ENV` | `production` | marks session cookies `secure` |
| `MONGO_URI` | *paste your own* | see below |
| `SESSION_SECRET`, `KEY_ENCRYPTION_SECRET` | *generated by the platform* | never commit these |

**Use a managed MongoDB cluster.** The service filesystem is ephemeral, so a database started as a file inside the service is wiped on every deploy and every spin-down. Paste the cluster connection string into `MONGO_URI`.

**Populating it.** A fresh deployment has an empty catalog. Run the importers once against the deployed database:

```
$env:MONGO_URI='mongodb+srv://...'; node backend/seed/import-steam.js
```

Run the importers from a machine that can reach the catalog source; the deployed service itself only reads MongoDB.

### Two things that were broken before deployment

`req.protocol` is used to build the payment gateway's return URL. A reverse proxy terminates TLS and forwards the request, so without `app.set('trust proxy', 1)` Express sees `http` and hands the shopper a downgraded redirect on an https site. The setting is in `backend/server.js`.

Sessions live in a signed HttpOnly cookie (`cookie-session`), not in process memory or MongoDB. The browser can read its own payload but cannot change it without invalidating the signature, so a deploy or restart does not silently keep stale server state around.

Every async route handler is wrapped so a rejected promise becomes a JSON error instead of an unhandled rejection — Express 4 does not do this on its own, and a single bad id such as `/api/orders/garbage` used to kill the whole server. While MongoDB is still connecting the API answers `503` rather than letting Mongoose buffer queries; the SPA shows a "Connecting to MongoDB" screen and polls until the database answers.
- **Secret warning** — prints a notice if `backend/.env` still contains the `change-me` placeholders from `backend/.env.example`.

Google login (optional): create an OAuth 2.0 Client ID at `console.cloud.google.com` (Web application, authorized JavaScript origin `http://localhost:3000`), set `GOOGLE_CLIENT_ID` in `backend/.env`, restart. The login page then shows a real "Sign in with Google" button verified server-side.

## Routes (`/api/*` JSON, session-authenticated)

| Mount | What |
|---|---|
| `/api/home` | featured, deals, fresh, toys, category tiles, threads |
| `/api/auth` | register, login, logout, me (session + bcrypt) |
| `/api/games` | Game catalog: q, genre, tag, platform, feature, sort, maxPrice, onSale + pager, detail, wishlist |
| `/api/toys` | Separate merch storefront (own collection): q, category, brand, sort + pager, detail + related game, wishlist |
| `/api/cart` | add / qty / remove, mixed digital games + boxed games + toys (`kind` split) |
| `/api/checkout` + `/api/orders` | quote, price revalidation against MongoDB, atomic order creation, stock guards, tax+shipping math, tracking, advance scan, order detail shows decrypted demo keys |
| `/api/library` | owned games, play +30min, achievements, delivered keys with copy button, toy library + both wishlists (Games / Collectibles / Wishlist tabs), `/api/recommendations` by genre |
| `/api/dev` | apply, dashboard (gross, 70% cut, monthly, by-country, stock alerts), new game, edit/delete game, payout request, `/:id/keys` vault (issued counts, masked list, revoke), toy shelf restock + price edit |
| `/api/dev/sales` | report view + CSV download of monthly revenue (React page at `/dev/sales`) |
| `/api/community` | boards, post detail, new post, replies |
| `/api/reviews` | own-to-review, helpful votes, dev response |
| `/api/users/:username` | profile, library preview, own orders |

## Run

```powershell
cd pixelvault
copy backend\.env.example backend\.env   # set MONGO_URI + KEY_ENCRYPTION_SECRET
npm install --prefix backend
npm install --prefix frontend
node backend/seed/import-steam.js  # 74 real games from local Steam manifests + Store API; keys are issued on purchase
node backend/seed/seed-toys.js     # 12 official merch listings into standalone `toys` collection — safe to re-run
npm run build --prefix frontend    # build React frontend
npm run dev                        # http://localhost:3000
```

Seed logins: `gamer@vault.gg` / `dev@neonforge.gg` / `admin@pixelvault.gg` — password `password123` (`mods@vault.gg` is also seeded as a regular user).

Demo keys are fake `DEMO-XXXXX-XXXXX-XXXXX` placeholders encrypted with AES-256-GCM (`backend/lib/keyCrypto.js`). Not real game keys — coursework only.

## Key delivery model (race-safe)

- `GameKey { game, codeEnc, codeHash unique, status: sold|revoked, order, user, soldAt }` + index `{game:1,status:1}`.
- There is no key stock. A key document is created only when a paid order is fulfilled; `codeHash` is unique, so the same key can never be issued twice.
- Digital orders are fulfilled through `backend/lib/keyProvider.js`; physical stock uses `findOneAndUpdate({_id, stock:{$gte:qty}}, $inc:-qty)` with rollback on failure.
- Only `toys.stock` and `games.physical.stock` represent inventory.

## Shipping model

- `standard`: $4.99 + $0.5/lb, free over $75 · `express`: $14.99 + $1.2/lb · `overnight`: $29.99 + $1.8/lb
- Tax 8%. Tracking `PV-<base36><rand>`. Status flow: packing → shipped → in_transit → out_for_delivery → delivered.
- Dev cut 70% credited to `devProfile.balanceOwed` per order item; a payout request (minimum $10) creates a `pending` Payout and zeroes the displayed balance. Admin marks it paid or rejected; rejection restores the balance.

`users` (game library + toyLibrary, wishlists, addresses, playHistory, `isBanned`), `games` (genres/tags/platforms/features, digital + physical subdoc, stats), `genres` (slug, name, sortOrder, active), `toys` (standalone merch: brand, category, price, stock), `gamekeys` (codeEnc AES-256-GCM, codeHash unique, status, order, user), `orders` (items.kind game/toy, keyIds, shipment, devPayouts), `payments` (gateway order, amount, status), `payouts` (developer, amount, status), `posts` (replies embedded), `reviews`. Sessions are not a collection.
