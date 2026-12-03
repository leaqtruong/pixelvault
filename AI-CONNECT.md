# AI CONNECT — PIXELVAULT

> File bàn giao nội bộ cho AI/agent khác tiếp quản repo này.
> Cập nhật: **2026-12-03**. Đây không phải tài liệu báo cáo/bài nộp.
>
> **File này không chứa secret.** Nó chỉ ghi tên biến môi trường và cách dùng.
> Nếu agent không chạy trên máy của chủ repo, người dùng phải cấp secret qua
> secret manager của agent đó; không dán key/URI vào chat hoặc commit.

---

## 0. Trạng thái nhanh

| Mục | Giá trị |
|---|---|
| Live app | https://pixelvault-2tm1.onrender.com |
| Health | https://pixelvault-2tm1.onrender.com/api/health |
| Render service | `srv-db7ofmuq1p3s73d76hag` (`pixelvault`) |
| Render dashboard | https://dashboard.render.com/web/srv-db7ofmuq1p3s73d76hag |
| Repo | https://github.com/leaqtruong/pixelvault |
| Branch | `main` |
| Runtime code đang live | commit `30aaac7` (2026-12-03); docs-only commit sau đó không đổi app |
| Atlas database | `test` |
| Atlas UI | https://cloud.mongodb.com (đăng nhập bằng tài khoản chủ cluster) |
| Atlas version | MongoDB `8.0.39`, replica set |
| Collections | 23 = 21 business + `images.files` + `images.chunks` |
| Tài khoản đặc biệt | Atlas `Lean` — `_id 6af50886d984d37cd36e3d56`, role `developer` |

Commit docs `3a828fb` và chính file này chỉ sửa tài liệu, không cần deploy.
Luôn kiểm tra `GET /v1/services/{id}/deploys?limit=3` trước khi kết luận bản
nào đang live.

---

## 1. Quy tắc bắt buộc

1. **Không in, không commit** các giá trị sau:
   `RENDER_API_KEY`, `MONGODB_ATLAS_URI`, `MONGO_URI`, `SESSION_SECRET`,
   `KEY_ENCRYPTION_SECRET`, `VNP_TMN_CODE`, `VNP_HASH_SECRET`.
2. **Không chạy trên database live** các script có thể xoá/ghi đè:
   `backend/seed/check-payment.js`, `reset-demo.js`, `import-steam.js`,
   `seed-toys.js`, `sync-media-assets.js`, `migrate-genres.js`.
   Riêng `check-payment.js` xoá orders/payments/keys — tuyệt đối không chạy.
3. **Giữ nguyên dữ liệu live**: user, order, payment, cart, ảnh GridFS.
   Không upload user `Lean` từ máy local lên Atlas.
4. **Không tạo key stock.** Key chỉ sinh khi đơn `paid` được fulfilment.
   Tồn kho chỉ có `toys.stock` và `games.physical.stock`.
5. **Không thêm collection `sessions`.** Session nằm trong cookie ký
   (`cookie-session`), không lưu MongoDB.
6. **Không thay ảnh GridFS bằng URL Google Drive.** `media_assets` trỏ tới
   `images.files`; cover đang phục vụ qua `/api/media/<id>`.
7. **Không đổi build command về `client/`.** Repo dùng `backend/` và
   `frontend/`; `client/` chỉ còn `dist`/`node_modules` cũ.
8. Trước khi sửa dữ liệu: đọc, đếm, backup hoặc hỏi user. Sau khi sửa: chạy
   lại audit read-only và kiểm tra app thật, không chỉ đọc code.

---

## 2. Render

### 2.1. Thông số service

| Trường | Giá trị |
|---|---|
| Service ID | `srv-db7ofmuq1p3s73d76hag` |
| Loại | Web Service, Node |
| Plan | Free |
| Region | Singapore |
| Root directory | repo root (`""`) |
| Branch | `main` |
| Auto deploy | Bật, trigger `commit` (webhook đôi khi không bắn; deploy tay nếu cần) |
| Health check | `/api/health` |
| Build command | `npm ci --prefix backend --include=dev && npm ci --prefix frontend --include=dev && npm run build --prefix frontend` |
| Start command | `node backend/server.js` |
| Số instance | 1 |
| URL | `https://pixelvault-2tm1.onrender.com` |

`--include=dev` là bắt buộc: `NODE_ENV=production` làm npm bỏ `vite`, và build
sẽ chết với `vite: not found` nếu thiếu cờ này.

### 2.2. Lấy API key (không in ra)

Key nằm trong biến môi trường user của Windows trên máy hiện tại:

```powershell
$key = [Environment]::GetEnvironmentVariable('RENDER_API_KEY','User')
if (-not $key) { throw 'Missing RENDER_API_KEY' }
$headers = @{ Authorization = "Bearer $key"; Accept = 'application/json' }
```

Không dùng `Write-Host $key`, không `echo`, không đưa key vào file `.env` mới.

### 2.3. Biến môi trường trên Render

Các key đang có (giá trị bị ẩn):

```text
NODE_ENV=production
MONGO_URI=<Atlas connection string>
SESSION_SECRET=<hidden>
KEY_ENCRYPTION_SECRET=<hidden>
DEV_REVENUE_CUT=0.7
TAX_RATE=0.08
```

`VNP_*` và `GOOGLE_CLIENT_ID` là tùy chọn, hiện chưa set. Không tự thêm nếu
không có yêu cầu.

### 2.4. Deploy commit hiện tại

Chạy từ repo root, sau khi đã commit/push:

```powershell
$key = [Environment]::GetEnvironmentVariable('RENDER_API_KEY','User')
$headers = @{ Authorization = "Bearer $key"; Accept = 'application/json' }
$sha = (git rev-parse HEAD).Trim()
$body = @{ commitId = $sha; clearCache = 'do_not_clear' } | ConvertTo-Json
$dep = Invoke-RestMethod -Method Post `
  -Uri 'https://api.render.com/v1/services/srv-db7ofmuq1p3s73d76hag/deploys' `
  -Headers $headers -ContentType 'application/json' -Body $body -TimeoutSec 60
$dep | ConvertTo-Json -Depth 6
```

Response có thể là object deploy trực tiếp hoặc bọc trong `.deploy`; đọc cả
hai. Sau đó poll:

```powershell
$list = Invoke-RestMethod `
  -Uri 'https://api.render.com/v1/services/srv-db7ofmuq1p3s73d76hag/deploys?limit=1' `
  -Headers $headers -TimeoutSec 30
$d = if ($list[0].deploy) { $list[0].deploy } else { $list[0] }
"$($d.id) $($d.status) $($d.commit.id.Substring(0,7))"
```

Trạng thái kết thúc: `live` (thành công), `build_failed`, `update_failed`,
`canceled`. Trong lúc build có thể thấy `created`, `build_in_progress`,
`update_in_progress`, `pre_deploy_in_progress`.

### 2.5. Sửa build/start command qua API

PATCH **không tự deploy**. Sau khi PATCH phải gọi deploy ở mục 2.4.

```powershell
$build = 'npm ci --prefix backend --include=dev && npm ci --prefix frontend --include=dev && npm run build --prefix frontend'
$start = 'node backend/server.js'
$body = @{
  serviceDetails = @{
    envSpecificDetails = @{
      buildCommand = $build
      startCommand = $start
    }
  }
} | ConvertTo-Json -Depth 6

Invoke-RestMethod -Method Patch `
  -Uri 'https://api.render.com/v1/services/srv-db7ofmuq1p3s73d76hag' `
  -Headers $headers -ContentType 'application/json' -Body $body -TimeoutSec 60
```

### 2.6. Lỗi Render thường gặp

| Triệu chứng | Nguyên nhân | Cách xử lý |
|---|---|---|
| `npm error code EUSAGE` | Build command trỏ `client/` hoặc root không có lockfile | Dùng đúng command ở 2.1 |
| `vite: not found` | Thiếu `--include=dev` | Thêm cờ vào cả hai `npm ci` |
| Deploy `build_failed` nhưng log cũ | Service chưa nhận config mới | PATCH lại rồi POST deploy |
| App 502 / health fail | Start sai path hoặc DB không kết nối | Start `node backend/server.js`; xem log Render |
| Trang tải chậm lần đầu | Free tier sleep | Đợi 30–60 giây rồi refresh |
| Push không tự deploy | Webhook không bắn | Deploy tay bằng 2.4 |

---

## 3. Atlas

### 3.1. Kết nối

| Môi trường | Biến | Ghi chú |
|---|---|---|
| Máy local | `MONGODB_ATLAS_URI` (User env) | Dùng cho script audit/backup |
| Render | `MONGO_URI` | Giá trị đã set trên service, bị ẩn |
| `backend/.env` local | `MONGO_URI` | **Đang trỏ MongoDB localhost**, không phải Atlas |

Vì `backend/.env` đang trỏ localhost, muốn chạy app/script với Atlas phải
override rõ ràng:

```powershell
$env:MONGO_URI = [Environment]::GetEnvironmentVariable('MONGODB_ATLAS_URI','User')
# hoặc trong Node: process.env.MONGODB_ATLAS_URI
```

Connection string có dạng:

```text
mongodb+srv://<user>:<password>@<cluster>/test?retryWrites=true&w=majority
```

Database name là **`test`** (không phải `pixelvault`). Không đổi tên database
nếu không có yêu cầu rõ ràng.

Nếu kết nối timeout: kiểm tra Atlas **Network Access** đã cho IP hiện tại (và
Render) chưa. Không mở `0.0.0.0/0` thêm nếu không cần thiết.

### 3.2. Collections

21 collection nghiệp vụ:

```text
users, games, genres, toys, gamekeys, orders, payments, posts, reviews,
payouts, carts, cartitems, wishlists, addresses, shipments, coupons,
notifications, auditlogs, media_assets, tags, boards
```

Ngoài ra GridFS bucket `images` tạo ra:

```text
images.files, images.chunks
```

Không có `sessions`, không có `qrlogins` (đã xóa sau khi code mới lên live).

### 3.3. Snapshot số lượng — 2026-12-03 02:58 UTC

```text
users 9, games 74, genres 18, toys 12, gamekeys 1, orders 4, payments 4,
posts 1, reviews 14, payouts 0, carts 4, cartitems 0, wishlists 0,
addresses 0, shipments 0, coupons 2, notifications 0, auditlogs 0,
media_assets 397, tags 327, boards 6
GridFS images.files 397 (397 media_assets đều có gridFsId)
```

Số liệu sẽ thay đổi khi có người dùng thật. Luôn query lại trước khi báo cáo.

### 3.4. Audit read-only

Chạy từ `E:\pixelvault\backend` (để `require('mongoose')` phân giải được).
Đặt biến môi trường trước, không in URI:

```powershell
$env:MONGO_URI = [Environment]::GetEnvironmentVariable('MONGODB_ATLAS_URI','User')
node -e "const m=require('mongoose');(async()=>{await m.connect(process.env.MONGO_URI,{serverSelectionTimeoutMS:30000});const d=m.connection.db;const names=(await d.listCollections({},{nameOnly:true}).toArray()).map(c=>c.name).sort();console.log('db='+d.databaseName+' collections='+names.length);for(const n of names)console.log(n.padEnd(18),await d.collection(n).countDocuments());await m.disconnect()})()"
```

Kiểm tra genre refs và các bất biến:

```powershell
node -e "const m=require('mongoose');(async()=>{await m.connect(process.env.MONGO_URI,{serverSelectionTimeoutMS:30000});const d=m.connection.db;const g=await d.collection('games').find({},{projection:{genres:1}}).toArray();const ids=new Set((await d.collection('genres').find({},{projection:{_id:1}}).toArray()).map(x=>String(x._id)));let bad=0,missing=0,empty=0;for(const x of g){const a=x.genres||[];if(!a.length)empty++;for(const id of a){if(typeof id==='string'||!id||id._bsontype!=='ObjectId')bad++;else if(!ids.has(String(id)))missing++;}}console.log(JSON.stringify({games:g.length,badType:bad,empty,missingRefs:missing,genres:ids.size}));const f=await d.collection('images.files').countDocuments();const ma=await d.collection('media_assets').countDocuments();console.log(JSON.stringify({gridFsFiles:f,mediaAssets:ma}));await m.disconnect()})()"
```

Kỳ vọng: `badType=0`, `empty=0`, `missingRefs=0`, `genres=18`.

### 3.5. Bất biến dữ liệu

- `games.genres` phải là mảng `ObjectId` tham chiếu `genres._id`; không string,
  không rỗng, không ref gãy.
- `payments.gatewayOrderId_1` là **unique + sparse**.
- `media_assets.gridFsId` phải trỏ tới `images.files._id`.
- Atlas `Lean` phải còn nguyên:
  `_id 6af50886d984d37cd36e3d56`, `role developer`, `isBanned false`.
  Local `Lean` có role `user` — không upload.
- Không xoá user/order/payment/cart/ảnh live để "dọn dẹp".
- Không seed lại catalog/keys nếu chưa đối chiếu backup.

### 3.6. Backup

Bản backup đầy đủ gần nhất nằm ngoài repo:

```text
E:\pixelvault-backups\atlas-test-20261203-092609
```

Gồm 12 collection, 394 GridFS files, 141,349,424 bytes, kèm `manifest.json`
và `indexes.json`. Đây là backup trước khi chuẩn hoá 21 collection; dùng để
đối chiếu/khôi phục nếu có sự cố. Không restore đè lên live khi chưa có xác
nhận của user.

---

## 4. Kiểm tra live sau deploy

```powershell
$base = 'https://pixelvault-2tm1.onrender.com'
$h = Invoke-RestMethod "$base/api/health" -TimeoutSec 60
"health=$($h.ok) db=$($h.db)"

$g = Invoke-RestMethod "$base/api/games?limit=1" -TimeoutSec 60
"games=$($g.total) first=$($g.games[0].title) genre=$($g.games[0].genres[0].name)"

$detail = Invoke-RestMethod "$base/api/games/$($g.games[0].slug)" -TimeoutSec 60
"detail=$($detail.game.title) req=$([bool]$detail.game.systemReq)"

$toys = Invoke-RestMethod "$base/api/toys?limit=1" -TimeoutSec 60
"toys=$($toys.total)"

$community = Invoke-RestMethod "$base/api/community?limit=1" -TimeoutSec 60
"posts=$($community.posts.Count)"

$login = Invoke-RestMethod "$base/api/auth/login" -Method Post `
  -ContentType 'application/json' `
  -Body '{"email":"admin@pixelvault.gg","password":"password123"}' `
  -SessionVariable s -TimeoutSec 60
"login=$($login.user.username)/$($login.user.role)"

$coupons = Invoke-RestMethod "$base/api/admin/coupons" -WebSession $s -TimeoutSec 30
"coupons=$($coupons.coupons.Count)"
```

Kỳ vọng tối thiểu: health OK, 74 games, genre là tên (không phải ObjectId),
12 toys, 1 post, admin login OK, coupons 2. Kiểm tra thêm:

- `GET /api/admin` khi chưa login phải trả `401`.
- `GET /api/media/<id>` phải trả `200` và `Content-Type: image/*`.
- Asset JS trên trang chủ phải khớp file mới nhất trong
  `frontend/dist/assets/index-*.js`.

---

## 5. Chạy local với Atlas (nếu cần)

```powershell
cd E:\pixelvault
$env:MONGO_URI = [Environment]::GetEnvironmentVariable('MONGODB_ATLAS_URI','User')
npm run dev
```

`dotenv` không override biến đã có trong process, nên biến set ở trên thắng
`backend/.env`. Không sửa `backend/.env` thành Atlas nếu chỉ muốn thử tạm.

Build kiểm tra:

```powershell
npm run build --prefix frontend
npm test --prefix backend
```

---

## 6. Checklist deploy

1. `git status --short` — chỉ commit file mình định commit; bỏ qua
   `.commandcode/`, `.tools/`, `client/`, `media-export/` nếu là file lạ.
2. `npm test --prefix backend` và `npm run build --prefix frontend`.
3. Commit + push `main`.
4. Kiểm tra deploy list; nếu chưa có deploy mới, POST deploy như mục 2.4.
5. Poll tới `live`.
6. Chạy smoke test mục 4.
7. Nếu deploy lỗi: đọc log, sửa, deploy lại; không sửa database để che lỗi.

---

## 7. Rollback

- **App**: deploy lại commit trước đó bằng cùng API, truyền `commitId` của
  commit tốt gần nhất.
- **Database**: chỉ restore từ backup khi user xác nhận; backup gần nhất ở
  mục 3.6. Không drop collection để "làm lại từ đầu".
- **Render config**: PATCH lại build/start đúng ở mục 2.1 rồi deploy.

---

## 8. Liên hệ với báo cáo

`docs/BAO-CAO.md` và `docs/SO-DO.md` là tài liệu nộp bài. Chúng **không nhắc
Render/Atlas**; chỉ dùng 3 actor: **Khách hàng, Nhà phát hành, Admin**.
VNPay là hệ thống ngoài/participant, không phải actor. Nếu sửa tài liệu, giữ
đúng quy ước này.

---

## 9. Mốc thay đổi gần nhất

| Ngày | Thay đổi |
|---|---|
| 2026-12-03 | Sửa build/start Render; deploy `30aaac7` live |
| 2026-12-03 | Chuẩn hoá Atlas 21 collection; migrate genres; seed tags/boards/coupons |
| 2026-12-03 | Backfill 394 `media_assets` từ GridFS; sau đó phát sinh thêm avatar live |
| 2026-12-03 | Xoá `qrlogins` sau khi code mới lên live |
| 2026-12-03 | Cập nhật báo cáo/sơ đồ/README; commit `3a828fb` |

---

## 10. Nếu bạn là AI không chạy trên máy này

Bạn vẫn đọc được file này, nhưng **không tự có quyền truy cập** Render/Atlas.
Hãy yêu cầu người dùng:

1. Cấp `RENDER_API_KEY` qua secret manager của bạn.
2. Cấp `MONGODB_ATLAS_URI` (hoặc `MONGO_URI`) qua secret manager.
3. Xác nhận bạn được phép deploy và được phép ghi database.

Nếu không có các secret đó, chỉ được đọc code/tài liệu và đề xuất lệnh; không
được giả vờ đã deploy hoặc đã query database.
