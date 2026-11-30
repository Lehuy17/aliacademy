# ALI Visual Editor – thiết lập xuất bản an toàn

**Tình trạng:** Giao diện xem trước và lưu nháp đang chạy trên GitHub Pages tại `https://anhnguali.com/visual-editor/`. Nút **Xuất bản** chỉ hoạt động sau khi một quản trị viên triển khai dịch vụ Cloudflare Worker dưới đây và cấp quyền Firebase.

## 1. Cấu trúc

- Trang quản trị: `/visual-editor/` (Jekyll permalink của `ali-visual-editor.html`).
- Đổi chữ / chèn ảnh: `/assets/ali-visual-editor.js` và `/assets/ali-visual-runtime.js`.
- Dữ liệu nội dung: `/data/ali-visual-content.json`. Trang chủ tự cập nhật nội dung đã xuất bản.
- Máy chủ ghi dữ liệu: `ali-editor-worker/src/index.js`, xác thực Firebase ID token + danh sách email cấp quyền.
- Ảnh xuất bản: `/assets/ali-editor/uploads/` (GitHub Pages).
- Chưa cần chuyển website hoặc đổi DNS; Worker chạy tại `*.workers.dev` và nhận yêu cầu HTTPS từ website.

## 2. Cấp quyền tài khoản

Trong **Firebase Console → Authentication → Sign-in method**, bật đăng nhập **Google**. Trong **Authentication → Settings → Authorized domains**, thêm `anhnguali.com` nếu chưa có. Bật xác minh email đối với tài khoản Google, sau đó đăng nhập thử tại trang editor.

Cấu hình `ADMIN_EMAILS` chứa **chỉ các địa chỉ email quản trị viên ALI**. Tài khoản Google đăng nhập không được cấp quyền chỉ vì đã có tài khoản Firebase; Worker phải xác minh chữ ký ID token và email thuộc danh sách.

## 3. Cấu hình GitHub token giới hạn quyền

Tạo **fine-grained personal access token** từ GitHub Settings → Developer settings → Personal access tokens → Fine-grained tokens, giới hạn **chỉ repo `Lehuy17/aliacademy`**, quyền **Contents: Read and write**. Không cấp quyền repository khác hoặc quyền admin, không commit token trong code và không dán token vào giao diện editor.

Để giảm rủi ro, nên dùng tài khoản GitHub chuyên dụng với quyền giới hạn, token ngắn hạn và luân phiên thay thế định kỳ. Worker chỉ được viết 2 vùng: `data/ali-visual-content.json` và `assets/ali-editor/uploads/` (kiểm tra trong code).

## 4. Triển khai Cloudflare Worker

Cần tài khoản Cloudflare với khả năng tạo Worker; việc triển khai là hành động riêng của quản trị viên, **chưa được thực hiện từ ChatGPT**.

Có thể dùng terminal và `wrangler`:

```bash
cd ali-editor-worker
npx wrangler login
npx wrangler secret put GITHUB_TOKEN
npx wrangler secret put ADMIN_EMAILS
npx wrangler deploy
```

Trên màn hình cấu hình secret, nhập các giá trị trực tiếp vào CLI hoặc Cloudflare Dashboard. Chúng không đi qua GitHub source hay các trường trong website.

Địa chỉ Worker thường có dạng `https://ali-visual-editor-api.<cloudflare-subdomain>.workers.dev` (Cloudflare cung cấp URL thực tế). Mở `https://anhnguali.com/visual-editor/` → **🔒 Xuất bản** → nhập URL Worker → **Kiểm tra kết nối API** → **Đăng nhập bằng Google**.

Nếu Firebase Google popup báo lỗi domain không được cấp phép, kiểm tra Authorized domains của project `ali-english`.

## 5. Quy trình nhân viên vận hành

1. Mở `/visual-editor/` → chọn nút **Hình ảnh**.
2. Bấm **Chọn ảnh nổi bật**, hoặc **Thêm ảnh vào website**. File được nén và xem trước trên thiết bị.
3. Nhập chú thích và alt text; sắp xếp ảnh bằng các nút ↑ ↓.
4. Xem trước Desktop/Mobile; sửa phần mô tả bằng tab **✍️ Nội dung**.
5. **Lưu bản nháp** cho công việc chưa hoàn thành (trên chính trình duyệt đó).
6. Sau khi đăng nhập quản trị viên và kiểm tra quyền, bấm **Xuất bản**. Worker tải ảnh mới lên repository, rồi ghi nội dung JSON và trả về commit.
7. GitHub Pages triển khai theo quy trình hiện tại; xem thông tin run tại `https://github.com/Lehuy17/aliacademy/actions`.

## 6. Khả năng và giới hạn

- Chỉ quản lý các vùng đã bật: mô tả banner, một ảnh nổi bật và album ảnh bên dưới banner; **chưa** hỗ trợ kéo thả tự do toàn trang, phim song ngữ hay cấu trúc bài thi.
- Người dùng không đăng nhập vẫn có thể thử thiết kế bản nháp cục bộ tại URL editor nếu biết đường dẫn; **không thể thay đổi website công khai**.
- `robots noindex` không phải bảo mật. Nếu chỉ cho nhân viên truy cập giao diện, hãy bảo vệ đường dẫn editor bằng Cloudflare Access hoặc cơ chế tương đương khi đưa vào vận hành chính thức.
- Lưu nháp sử dụng localStorage; không đồng bộ giữa trình duyệt hoặc nhân viên và có thể đầy nếu quá nhiều ảnh. Bản demo không có lịch sử phiên bản riêng nhưng các lần xuất bản có GitHub commit history.
- Ảnh upload được nén tối đa cạnh 1600px và Worker từ chối file trên 4 MB; hỗ trợ JPG, PNG, WebP.
- Không lưu hình ảnh nhạy cảm hoặc dữ liệu học viên khi chưa có cơ sở pháp lý và sự đồng ý phù hợp.
- GitHub Pages sẽ không xuất bản thay đổi tức thì. Các commit tạo bởi Worker sẽ khởi chạy build như những thay đổi repository thông thường.
- Có thể mở rộng sau này để chỉnh sửa đối tác, giáo viên, album sự kiện, video poster bằng cách định nghĩa thêm **slot nội dung** trong file JSON và runtime, không cần sửa code mỗi lần cập nhật ảnh.

## 7. Kiểm tra an toàn trước khi dùng thật

- Tài khoản Google không thuộc `ADMIN_EMAILS` phải bị từ chối `/api/current`, `/api/upload`, `/api/publish`.
- Worker phải từ chối token sai chữ ký, đã hết hạn, không phải project `ali-english`, hoặc email chưa được xác minh.
- Chỉ nhận CORS origin `https://anhnguali.com`, chỉ ghi các đường dẫn cố định.
- GitHub PAT không xuất hiện trong HTML, JS hay tab Network của trang editor.
- Kiểm tra cấu hình token/secret và email ở backend trước khi bật Publish.

## 8. Tham khảo tài liệu

- Firebase: https://firebase.google.com/docs/auth/admin/verify-id-tokens
- GitHub API: https://docs.github.com/en/rest/repos/contents
- Cloudflare Workers secrets: https://developers.cloudflare.com/workers/configuration/secrets/
