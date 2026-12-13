# Anh Sơn SafeMap v4.5 — Web + Ứng dụng Android (widget) + Trợ lý AI

Bản đồ số cảnh báo **ngập lụt & sạt lở đất** tại Anh Sơn, Nghệ An, kết hợp:
- **Firebase Authentication** (Email/Password + duy trì phiên đăng nhập)
- **Cloud Firestore** (thay thế hoàn toàn IndexedDB: CRUD hồ sơ người dùng, báo cáo cộng đồng & luồng tin thời gian thực `onSnapshot`)
- **Firebase App Check** (reCAPTCHA v3 qua biến môi trường)
- **Firestore Security Rules** (`firestore.rules` bảo vệ theo `request.auth.uid` và phân quyền `admin`)
- **Open-Meteo** (dự báo mưa 24h) + **Windy.com** (bản đồ thời tiết động) + **Leaflet** (bản đồ hiện trường)
- **Trợ lý AI (Claude của Anthropic)**: tra cứu nơi đang ngập/sạt lở, tìm nơi trú ẩn, gợi ý tuyến đường an toàn cho sơ tán và cứu hộ
- **Google Maps (tùy chọn)**: ảnh vệ tinh, tìm địa danh và tìm đường chính xác hơn; không có khóa thì dùng OpenStreetMap/OSRM
- **Dùng được khi mất sóng (PWA)**: cài lên màn hình chính như ứng dụng; trang, hướng dẫn và danh bạ khẩn cấp vẫn mở được khi mất mạng; báo cáo gửi lúc mất mạng tự gửi lại khi có sóng

---

## 1. Cấu trúc thư mục

```text
Du_An_KHKT/
├── index.html                  # Giao diện Vite entry: 10 trang (hash route #/...)
├── public/                     # icon (svg/png), manifest.webmanifest, sw.js (Service Worker ngoại tuyến)
├── firebase.json               # Cấu hình Firebase CLI: rules, hosting, emulator
├── package.json                # Vite, Firebase SDK v11, TypeScript
├── tsconfig.json               # Cấu hình TypeScript
├── vite.config.ts              # Cấu hình build -> dist/
├── firestore.rules             # Quy tắc bảo mật Cloud Firestore (production-minded)
├── server/assistant-core.ts    # Máy chủ trung gian gọi Claude (giữ ANTHROPIC_API_KEY phía máy chủ)
├── netlify/functions/assistant.mts  # Netlify Function → /api/assistant
├── api/assistant.ts            # Vercel Function → /api/assistant
├── netlify.toml                # Cấu hình deploy Netlify
├── vercel.json                 # Cấu hình deploy Vercel
├── .env.example                # Mẫu biến môi trường với REPLACE_WITH_YOUR_...
├── .env.local                  # Biến môi trường cục bộ (không commit lên Git)
├── capacitor.config.ts         # Cấu hình ứng dụng Android (Capacitor)
├── android/                    # Dự án Android: widget, thông báo, RiskCalc.java (+ kiểm thử)
└── src/
    ├── main.ts                 # Logic ứng dụng chính, map, biểu đồ, UI & realtime sync
    ├── styles.css              # Giao diện hoàn chỉnh (responsive + in ấn)
    └── lib/
        ├── firebase.ts         # Khởi tạo Firebase App, Auth persistence, Firestore & App Check
        ├── geo.ts              # GPS chính xác, Google Maps/OSM: tìm địa danh, tìm đường, chấm điểm an toàn
        ├── assistant.ts        # Vòng lặp công cụ của Trợ lý AI phía trình duyệt
        ├── native.ts           # Cầu nối với ứng dụng Android (widget, thông báo, mở trang từ widget)
        ├── auth.ts             # Đăng ký (tạo users/{uid}), đăng nhập, đăng xuất & xử lý lỗi
        └── firestore.ts        # CRUD + onSnapshot cho users, memberSafetyProfiles, reports, reportContacts, liveAnnouncements
```

### Bố cục trang (v4.3)

| Menu | Route | Nội dung |
|---|---|---|
| Tổng quan | `#/overview` | Thẻ cảnh báo + điểm R, 4 KPI, lối tắt, điểm nóng, tin mới nhất, số khẩn cấp |
| Dự báo | `#/forecast` | Thời tiết hiện tại, biểu đồ mưa 24h, chỉ số R chi tiết, mô phỏng kịch bản |
| Bản đồ | `#/map` | Leaflet / Google Maps / Windy, **tìm địa danh**, **định vị chính xác**, **tìm đường an toàn**, nơi an toàn gần nhất |
| Trợ lý AI | `#/assistant` | Hỏi đáp bằng tiếng Việt với Claude, bản đồ kết quả và tuyến đường được gợi ý |
| Bảng tin | `#/feed` | Tin hiện trường realtime, lọc theo mức độ, **thông báo khi có tin Nguy hiểm** |
| Báo cáo | `#/reports`, `#/report` | Danh sách (lọc, tìm, in, sao chép liên kết) · Gửi báo cáo mới |
| Tài liệu | `#/guide`, `#/method` | Hướng dẫn, **túi đồ sơ tán**, FAQ · Phương pháp & công thức |
| (header) | `#/account` | Đăng nhập/Đăng ký, hồ sơ an toàn |
| Quản trị | `#/admin` | Chỉ hiện với admin: duyệt, nhật ký, xuất dữ liệu, dữ liệu mẫu |

Liên kết trực tiếp tới một báo cáo: `#/reports?q=<mã báo cáo>`.

---

## 2. Cài đặt & chạy trên máy (Local Development)

1. Cài đặt thư viện:
   ```bash
   npm install
   ```
2. Sao chép `.env.example` thành `.env.local` và điền thông số Firebase Web App của bạn (thay mọi `REPLACE_WITH_YOUR_...`):
   ```bash
   cp .env.example .env.local
   ```
3. Chạy máy chủ phát triển Vite:
   ```bash
   npm run dev
   ```
4. Build kiểm tra trước khi deploy:
   ```bash
   npm run build
   ```
5. *(Khuyến nghị)* Thử nghiệm bằng **Firebase Emulator** để không ghi dữ liệu thử vào dự án thật (cần Java):
   ```bash
   npx firebase-tools emulators:start --only auth,firestore --project demo-safemap
   VITE_USE_EMULATORS=true npm run dev
   ```
   Đăng ký `admin@anhson.vn` trên emulator để có quyền quản trị.

---

## 3. Cấu hình Firebase Console

1. **Authentication:**
   - Vào **Firebase Console → Authentication → Sign-in method** → Bật **Email/Password**.
   - Vào **Settings → Authorized domains** → Thêm domain `.netlify.app` hoặc `.vercel.app` của bạn (giữ `localhost` để test trên máy).
2. **Cloud Firestore:**
   - Tạo database Firestore ở chế độ Production.
   - Mở tab **Rules**, dán toàn bộ nội dung từ tệp `firestore.rules` và bấm **Publish** (hoặc `npx firebase-tools deploy --only firestore:rules`).
   - **Bắt buộc publish lại rules của v4.1**: bản này thêm collection `reportContacts` (số điện thoại riêng tư) — nếu chưa publish, báo cáo vẫn lưu được nhưng số điện thoại sẽ không được lưu.
3. **Firebase App Check (khuyến nghị):**
   - Tạo khóa **reCAPTCHA v3** tại Google reCAPTCHA Admin Console.
   - Vào **Firebase Console → App Check → Apps**, đăng ký ứng dụng Web với reCAPTCHA v3 Site Key.
   - Dán Site Key đó vào `VITE_FIREBASE_RECAPTCHA_SITE_KEY` trong `.env.local` và trên Netlify/Vercel.
   - *(Mẹo test localhost)*: Nếu bật Enforce App Check, hãy thêm debug token khi phát triển cục bộ.
4. **Cấp quyền Quản trị (Admin) để duyệt báo cáo:**
   - Mặc định email quản trị là `admin@anhson.vn`. Đăng ký tài khoản bằng email này trên web → document `users/{uid}` tự động có `role: "admin"` → tab **Quản trị** xuất hiện và mở được.
   - Đổi email quản trị: cập nhật `VITE_ADMIN_EMAILS` trong `.env.local` (và biến môi trường tương tự trên Netlify/Vercel), đồng thời sửa email tương ứng trong `firestore.rules` (`request.auth.token.email == '...'`), rồi build/deploy lại.
   - Cách cũ vẫn dùng được: đăng ký tài khoản thường → vào **Firestore Database → `users/{uid}`** → sửa `role` thành `"admin"`.

---

## 4. Triển khai lên Netlify & Vercel

### Biến môi trường cần khai báo
Cấu hình các biến sau (thay `REPLACE_WITH_YOUR_...`):
- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`
- `VITE_FIREBASE_MEASUREMENT_ID`
- `VITE_FIREBASE_RECAPTCHA_SITE_KEY`
- `VITE_ADMIN_EMAILS` (mặc định `admin@anhson.vn`; phải khớp email được phép trong `firestore.rules`)

> **Lưu ý bảo mật:** Các biến `VITE_FIREBASE_*` là định danh phía client (an toàn để bundle vào trình duyệt khi đi kèm Security Rules & App Check). **Tuyệt đối không** đưa Private Key / Admin SDK JSON (`FIREBASE_SERVICE_ACCOUNT`) hay reCAPTCHA Secret Key vào biến `VITE_*`.

### Trên Netlify
- Đã có sẵn `netlify.toml` (`npm run build`, thư mục `dist`).
- Vào **Site configuration → Environment variables**, thêm toàn bộ biến `VITE_FIREBASE_*` cho **Production** và **Deploy Previews**.
- **Quan trọng:** Vì Vite nhúng `import.meta.env.VITE_*` tại thời điểm build, sau khi thêm hoặc sửa biến môi trường, hãy bấm **Trigger deploy → Clear cache and deploy site**.

### Trên Vercel
- Đã có sẵn `vercel.json` (Framework: Vite, Output: `dist`).
- Vào **Project Settings → Environment Variables**, thêm toàn bộ biến `VITE_FIREBASE_*` và chọn đủ 3 môi trường: **Production**, **Preview**, **Development**.
- Sau khi sửa biến môi trường, vào **Deployments → Redeploy** để build lại với giá trị mới.

### Trợ lý AI (Claude) — biến môi trường phía máy chủ

Trợ lý chạy qua hàm máy chủ `/api/assistant` (Netlify Function hoặc Vercel Function có sẵn trong dự án). Khóa API **không bao giờ** nằm trong mã trình duyệt.

| Biến | Bắt buộc | Ghi chú |
|---|---|---|
| `ANTHROPIC_API_KEY` | Có | Lấy tại console.anthropic.com → API Keys. **Không** thêm tiền tố `VITE_`. |
| `FIREBASE_PROJECT_ID` | Không | Dùng để kiểm tra người dùng đã đăng nhập. Mặc định lấy từ `VITE_FIREBASE_PROJECT_ID`. |
| `ASSISTANT_ALLOW_GUESTS` | Không | `true` để khách chưa đăng nhập cũng dùng được (dễ bị lạm dụng, tốn phí). Mặc định chỉ thành viên đã đăng nhập. |

- Netlify: thêm biến ở **Site configuration → Environment variables** (phạm vi *Functions*), rồi deploy lại.
- Vercel: thêm ở **Project Settings → Environment Variables**, rồi Redeploy. `vercel.json` đã loại `/api/*` khỏi rewrite SPA và cho hàm chạy tối đa 60 giây.
- Chạy trên máy: đặt `ANTHROPIC_API_KEY=...` trong `.env.local`; `npm run dev` tự phục vụ `/api/assistant`.
- Mô hình: `claude-opus-5-5`, thinking thích ứng, effort `low` để trả lời nhanh; bật *server-side fallback* để nếu bộ lọc an toàn từ chối nhầm thì API tự chạy lại trên mô hình dự phòng. Máy chủ giới hạn độ dài câu hỏi, số lượt và tần suất gọi (40 lượt/10 phút/người trên mỗi phiên bản hàm).
- Công cụ trợ lý dùng (chạy trong trình duyệt trên dữ liệu thật của ứng dụng): `get_situation`, `search_reports`, `find_place`, `get_my_location`, `nearest_shelters`, `plan_safe_route`, `show_on_map`.

### Google Maps (tùy chọn)

Đặt `VITE_GOOGLE_MAPS_API_KEY` (khóa phía trình duyệt). Trong Google Cloud Console:
1. Bật **Maps JavaScript API**, **Geocoding API** và **Directions API**. Dự án Google Cloud tạo từ 2025 có thể không bật được Directions API (bản cũ): khi đó bản đồ và tìm địa danh vẫn dùng Google, còn tìm đường tự chuyển sang OSRM.
2. Giới hạn khóa theo **HTTP referrer** (tên miền Netlify/Vercel của bạn) và chỉ cho các API ở trên.

Khi có khóa: thêm chế độ bản đồ **Google Maps** (ảnh vệ tinh), tìm địa danh và tìm đường dùng Google. Khi không có khóa hoặc khóa lỗi: tự chuyển về OpenStreetMap (Nominatim) và OSRM.

**Cách chấm điểm "đường an toàn":** lấy tối đa 3–4 tuyến thay thế, đo khoảng cách từ mỗi tuyến tới các điểm nguy hiểm (báo cáo 72 giờ qua, trừ báo cáo bị từ chối; điểm khảo sát nguy cơ). Điểm nào cách tuyến dưới 350 m thì cộng điểm rủi ro theo mức độ (nghiêm trọng ×3, trung bình ×2, nhẹ ×1; báo cáo chờ xác thực tính một nửa) và theo độ gần. Tuyến có điểm rủi ro thấp nhất được khuyên dùng; hòa điểm thì chọn tuyến nhanh hơn. Đây là gợi ý, không biết đường nào đang ngập ngoài các điểm đã được báo cáo.

---

## 5. Kịch bản Demo Video (8 bước kiểm chứng)

1. **Đăng ký (Sign Up):** Mở tab **Tài khoản → Đăng ký mới**. Kiểm tra Firebase Console thấy tài khoản Auth mới và document `users/{uid}` trong Firestore.
2. **Đăng nhập & Duy trì phiên:** Đăng nhập rồi nhấn `F5` tải lại trang — vẫn giữ nguyên trạng thái đăng nhập.
3. **Lưu dữ liệu thành viên:** Trong **Hồ sơ an toàn & Phương án ứng phó**, nhập khu vực, gói theo dõi, ghi chú và bấm **Lưu hồ sơ**.
4. **Kiểm chứng bền vững:** Nhấn `F5` tải lại trang — hồ sơ `memberSafetyProfiles/{uid}` tự động tải lại đầy đủ từ Firestore.
5. **Mở 2 tab trình duyệt song song:** Đặt Tab 1 và Tab 2 cạnh nhau ở trang **Bảng tin**.
6. **Chứng minh Real-time (`onSnapshot`):** Ở Tab 1, phát một tin ở trang **Bảng tin** (hoặc gửi báo cáo). Tab 2 hiển thị ngay lập tức không cần refresh.
7. **Chứng minh bảo vệ truy cập:** Bấm **Đăng xuất** — Bảng điều khiển riêng tư bị khóa và form gửi báo cáo / phát tin trực tiếp chặn ghi nếu chưa đăng nhập.
8. **Giải thích bảo mật:** Mở `firestore.rules` và `src/lib/firebase.ts` để minh họa cơ chế `request.auth.uid`, App Check và biến môi trường.

---

## 5b. Ứng dụng điện thoại Android & widget màn hình chính

Toàn bộ trang web được đóng gói thành ứng dụng Android bằng **Capacitor 7** (thư mục `android/`). Giao diện nằm sẵn trong ứng dụng nên mở được cả khi mất mạng; Firebase, bản đồ, định vị GPS, chụp ảnh hiện trường dùng như bản web.

**Widget "Rủi ro thiên tai – Anh Sơn"** (mã Android gốc, `android/app/src/main/java/vn/anhson/safemap/`):
- Hiển thị chỉ số **R**, mức **AN TOÀN / CẢNH BÁO / NGUY HIỂM** (nền xanh / cam / đỏ), **mưa 24 giờ tới**, mưa giờ lớn nhất, số báo cáo và điểm nguy hiểm nổi bật trong 24 giờ.
- Nút nhanh: **＋ Báo cáo** (mở thẳng trang gửi báo cáo), **Bản đồ**, **Gọi 112** (mở trình quay số), **⟳** làm mới.
- **Tự cập nhật mỗi 30 phút kể cả khi không mở ứng dụng**: widget tự tải dự báo Open-Meteo và tính lại R bằng đúng công thức của web (`RiskCalc.java`, có kiểm thử `RiskCalcTest.java`), dùng trọng số địa hình và số báo cáo từ lần mở app gần nhất. Khi mở app, số liệu đầy đủ (kể cả báo cáo cộng đồng) được đẩy sang widget ngay.
- Kéo giãn được: cỡ nhỏ (1 hàng) chỉ hiện R + mưa; cỡ 4×2 hiện đầy đủ nút.
- Ứng dụng còn có **thông báo hệ thống** khi có tin "Nguy hiểm" (bật ở nút chuông, Android 13+ sẽ hỏi quyền).

**Cài đặt trên điện thoại:**
1. Chép file `app-debug.apk` vào điện thoại → mở → cho phép "Cài ứng dụng không rõ nguồn" → Cài đặt.
2. Thêm widget: giữ ngón tay trên chỗ trống màn hình chính → **Tiện ích (Widgets)** → **Anh Sơn SafeMap** → kéo "Rủi ro thiên tai – Anh Sơn" ra màn hình.

**Build lại APK** (cần Node 18+, JDK 21, Android SDK 35 hoặc Android Studio):
```bash
npm run android:sync      # build web + chép vào android/
npm run android:build     # tạo android/app/build/outputs/apk/debug/app-debug.apk
npm run android:test      # kiểm thử công thức R phía Android
npm run android:open      # mở bằng Android Studio (chạy máy ảo, ký bản phát hành)
```
Phát hành lên Google Play: Android Studio → *Build → Generate Signed App Bundle* (tạo keystore riêng và giữ kỹ).

**Lưu ý cấu hình cho ứng dụng:**
- `VITE_API_BASE` (trong `.env.local`, chỉ là địa chỉ, không phải khóa bí mật): địa chỉ trang web có máy chủ trợ lý AI, ví dụ `https://ten-trang.netlify.app`. **Firebase Hosting không chạy được `/api/assistant`**, nên nếu để `https://anhsonsm-001.web.app` thì Trợ lý AI trong app báo "chưa triển khai" — các chức năng khác vẫn chạy bình thường. Máy chủ đã cho phép CORS từ ứng dụng (`https://localhost`).
- Firebase Console → Authentication → *Authorized domains*: thêm `localhost` (thường có sẵn). Nếu bật App Check reCAPTCHA v3, thêm `localhost` vào danh sách tên miền của khóa reCAPTCHA.
- Khóa `ANTHROPIC_API_KEY` **không bao giờ** nằm trong ứng dụng — chỉ ở máy chủ.

**iPhone:** widget iOS bắt buộc viết bằng Swift/WidgetKit và build trên máy Mac có Xcode, nên chưa có trong bản này. Trên iPhone, mở trang web bằng Safari → Chia sẻ → **Thêm vào MH chính** để dùng như ứng dụng (PWA, có chế độ ngoại tuyến).

---

## 6. Nhật ký thay đổi

### v4.5 (Bảng tin mới, Cộng đồng, thủy văn, sửa lỗi giao diện)
- **Bảng tin** lên đầu thanh điều hướng, gồm 5 mục: Tin nóng (thông báo của quản trị viên + cảnh báo tự động), Tin hiện trường, Mưa theo khu vực (chọn khu vực, 24 giờ / 3 ngày / 7 ngày), Dự đoán đường ngập (OpenStreetMap + độ cao Copernicus DEM 90 m) và Thủy văn & xả lũ (lưu lượng sông Lam GloFAS, mưa thượng nguồn Bản Vẽ, thông báo xả lũ do quản trị viên nhập). Đường dẫn cũ `#/feed` vẫn dùng được.
- **Cộng đồng**: diễn đàn đăng bài kèm ảnh (tối đa 4, tự nén), video (≤ 6 MB), ghi âm (≤ 2 phút), thích và bình luận theo thời gian thực. Tệp lưu dạng chia nhỏ trong Firestore (`forumPosts/{id}/media/{mid}/chunks`), chạy được trên gói Spark miễn phí.
- **Trợ lý AI** tự mở đúng trang (`open_page`), thêm công cụ mưa theo khu vực, thủy văn, dự đoán đường ngập, đọc diễn đàn; có bộ định tuyến từ khóa dự phòng khi máy chủ AI chưa sẵn sàng.
- **Định vị**: gộp nhiều lần đo GPS (trung bình có trọng số), mục tiêu sai số ≤ 3 m; kéo ghim để chỉnh tay.
- Sửa lỗi: bản đồ nhỏ trang Gửi báo cáo bị xám; chuyển trang cuộn ngay lên đầu; nút về đầu trang không đổi trang; trạng thái Trực tuyến/Ngoại tuyến; dòng chữ App Check thống nhất; khung xương khi đang tải thay cho số liệu minh họa; chú giải ghim bản đồ (mã chữ riêng từng loại); ẩn chú giải khi xem Windy; ảnh phóng to thật; ô tìm kiếm; ký hiệu W<sub>mưa</sub> không bị ngắt dòng; bảng AHP; khóa biểu mẫu báo cáo với khách; hiện/ẩn mật khẩu, nhập lại mật khẩu, quên mật khẩu; thống nhất "Chờ xác thực".
- Trang **Kỹ thuật (giám khảo)** tách riêng kiến trúc, collection, Security Rules, kịch bản trình diễn và FAQ quản trị khỏi trang hướng dẫn người dân; liên kết Quản trị ở chân trang chỉ hiện với admin.
- Security Rules mới cho `forumPosts` (+ media, comments, likes), `hotNews`, `hydroBulletins` — **cần triển khai lại** `firebase deploy --only firestore:rules`.

### v4.4 (ứng dụng Android + widget)
- Ứng dụng Android (Capacitor) với biểu tượng, màn hình khởi động riêng; tự chừa lề thanh trạng thái trên Android 15.
- Widget màn hình chính tự cập nhật rủi ro mỗi 30 phút, nút Báo cáo / Bản đồ / Gọi 112.
- Thông báo hệ thống trong app khi có tin Nguy hiểm; bấm thông báo mở thẳng Bảng tin.
- Máy chủ trợ lý AI hỗ trợ CORS cho ứng dụng (`VITE_API_BASE`).

### v4.3 (hoàn thiện toàn diện)
Rà soát toàn bộ 11 trang trên máy tính và 4 cỡ điện thoại/máy tính bảng (iPhone SE, iPhone 13, Galaxy S9+, iPad Mini), chạy thử trọn vẹn quy trình người dùng và quản trị viên trên Firebase Emulator.
- **Bản đồ hiện trường**: khung bản đồ cao theo màn hình và đứng yên khi cuộn cột bên phải (trước đây thấp và để trống nửa trang); trên điện thoại cao ~60% màn hình. Nhấn **Esc** để thoát toàn màn hình.
- **Điện thoại**: thanh menu vuốt ngang, chữ đủ to, tab đang mở luôn được cuộn vào giữa (trước đây 9 mục bị ép chữ rất nhỏ); sửa lỗi trang Tổng quan bị tràn ngang; nút "Gửi báo cáo" không bị cắt chữ; bộ lọc danh sách báo cáo xếp gọn; ẩn gợi ý phím tắt trên màn hình cảm ứng.
- **Biểu đồ mưa** vẽ theo bề rộng thật của màn hình (trước đây bị thu nhỏ, chữ trục không đọc được trên điện thoại).
- **Hàng đợi kiểm duyệt**: thông tin rõ hơn (mức độ, tọa độ, điểm R) và nút thao tác xếp ngang có biểu tượng thay vì cột 5 nút dọc.
- **Tìm báo cáo không phân biệt dấu** ("xom 5" tìm ra "Xóm 5"), tìm theo nhiều từ.
- **Tìm địa danh** ưu tiên tên trùng khớp ("tuong son" → xã Tường Sơn trước "Trường THCS Tường Sơn").
- **Tọa độ** trong biểu mẫu làm tròn 6 chữ số (trước đây hiện 13–14 chữ số).
- **Mất mạng**: thêm Service Worker + biểu tượng PNG (cài như ứng dụng trên Android/iOS); thanh cảnh báo ngoại tuyến kèm số 112/114/115; thẻ dữ liệu hiện "Chờ có mạng"; gửi báo cáo hoặc tin trực tiếp lúc mất mạng không còn bị treo nút "Đang gửi…" mà lưu tạm và tự gửi khi có mạng.
- Sửa nút "Bật thông báo nguy hiểm" không đổi trạng thái sau khi bật; tên điểm nguy hiểm trên tuyến đường không còn lặp chữ ("Ngập lụt — ngập lụt").
- Cập nhật trang Phương pháp (nguồn dữ liệu & giấy phép: Photon, Nominatim, OSRM, Claude) và FAQ cho đúng tính năng hiện tại; thêm header bảo mật & cache cho Netlify/Vercel/Firebase Hosting.


### v4.2.1 (sửa bản đồ & định vị)
- **Ô tìm địa danh**: gợi ý ngay khi gõ, chấp nhận gõ không dấu ("tuong son"), tìm qua Google (nếu có khóa) → Photon → Nominatim; nhận cả tọa độ ("18.93, 105.07") và link Google Maps; báo rõ khi mất kết nối thay vì im lặng.
- **Định vị**: chờ GPS tới 20 giây và lấy lần đo tốt nhất; khi sai số lớn (máy tính định vị theo mạng có thể lệch vài km) hiện cảnh báo và cho **kéo chấm xanh** hoặc **bấm bản đồ** để đặt đúng vị trí; báo lỗi rõ khi trang không chạy trên https.
- **Phóng to bản đồ không còn trống**: các lớp nền phóng ảnh ở mức zoom cao nhất có sẵn (đường phố 19, vệ tinh 18, địa hình 17) thay vì để trắng; zoom tối đa 20. Nếu máy chủ ảnh nền bị chặn, tự chuyển sang nguồn dự phòng (CARTO / OpenStreetMap).

### v4.2
- **Trợ lý AI cứu hộ** (trang `#/assistant` + nút "Hỏi AI"): hỏi đáp tiếng Việt với Claude; trợ lý tự tra báo cáo, định vị GPS, tìm nơi trú ẩn, tính tuyến đường an toàn và vẽ lên bản đồ.
- **Tìm đường an toàn** trên trang Bản đồ: chọn điểm đi/đến (GPS, trạm, điểm đã chọn, địa danh, nơi an toàn), xe hoặc đi bộ; so sánh các tuyến và cảnh báo điểm nguy hiểm dọc đường; mở tiếp bằng Google Maps.
- **Định vị chính xác**: theo dõi GPS vài giây và giữ lần đo tốt nhất (hiện vòng sai số), dùng cho báo cáo, nơi an toàn và tìm đường.
- **Tìm địa danh** (xã, thôn, cầu…): tìm trong điểm khảo sát/báo cáo trước, rồi Google Maps hoặc OpenStreetMap.
- **Chế độ Google Maps** (ảnh vệ tinh) khi có `VITE_GOOGLE_MAPS_API_KEY`; khóa sai thì tự quay về OpenStreetMap.
- Lược bỏ các dòng chữ kỹ thuật thừa trên giao diện (Firestore, `users/{uid}`, onSnapshot, thẻ lưu trữ, kịch bản demo…); kịch bản demo chuyển hẳn vào README.

### v4.1

**Sửa lỗi**
- Tab *Quản trị* hiện với khách và vẫn hiện sau khi đăng xuất → chỉ hiện với admin.
- Đăng ký xong, quyền admin/tên hiển thị không nhận ngay (đọc `users/{uid}` trước khi kịp ghi) → dùng listener realtime + tự tạo hồ sơ nếu thiếu.
- Nhật ký kiểm toán của admin có thể trống ngay sau khi đăng ký/đăng nhập → tự thử lại listener.
- Mở thẳng `#/admin` luôn bị đẩy về Tổng quan → chờ xác thực xong rồi mới quyết định.
- Khi chưa cấu hình Firebase, header kẹt mãi ở "Đang kiểm tra tài khoản…".
- Liên kết "Bỏ qua điều hướng" (`#main`) và nút "Về đầu trang" làm đổi trang.
- Nhập tọa độ bằng tay bị bỏ qua nếu trước đó đã chọn trên bản đồ; tóm tắt không cập nhật.
- Bấm "Điểm nóng gần đây" không bay tới điểm trên bản đồ.
- Xác thực hàng loạt / xóa dữ liệu mẫu không bắt lỗi (dừng giữa chừng không báo).
- Leaflet tải từ CDN (lỗi khi CDN bị chặn/mất mạng) → đóng gói qua npm; bỏ subdomain OSM đã ngừng hỗ trợ.
- Nội dung lỗi thời: FAQ vẫn nói dữ liệu lưu trong IndexedDB, phím tắt Alt+1…7, nút "Xóa toàn bộ" không tồn tại.

**Bảo mật (firestore.rules)**
- Trước đây *mọi* thành viên có thể tạo báo cáo `demo: true` ở trạng thái "đã xác thực", vượt qua kiểm duyệt → chỉ admin.
- Tác giả không sửa được các trường kiểm duyệt (`verifiedAt`, `verifiedBy`, `rejectReason`, `demo`).
- Số điện thoại người gửi không còn nằm trong `reports` (ai cũng đọc được) mà lưu ở `reportContacts/{id}`, chỉ tác giả và admin đọc.
- Giới hạn kích thước ảnh trong tài liệu báo cáo.

**Tính năng mới**: nơi an toàn gần nhất + chỉ đường; cảnh báo báo cáo trùng (cùng loại, < 200 m, 24h); thông báo trình duyệt khi có tin Nguy hiểm/R chuyển Nguy hiểm; lọc bảng tin; túi đồ sơ tán lưu vào hồ sơ; số khẩn cấp bấm-để-gọi; sao chép liên kết báo cáo; admin xem SĐT; CSV xuất đủ cột; `Ctrl+Enter` gửi báo cáo; phím mũi tên chuyển tab; manifest cài lên màn hình chính; chế độ Firebase Emulator.

Thư mục `assets/` và `backup-v2-*/` là mã cũ (v2), **không còn được dùng** — có thể xóa.
