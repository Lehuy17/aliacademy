# ALI Website — Prototype & Workflow v1

Status: proposal, non-production. Homepage prototype at /prototype/; workflows at /prototype/workflows/. No real submissions, no changes to official site.

## Acceptance criteria
- Every prototype interaction works with keyboard and mouse; focus returns from gallery dialog.
- Desktop fixed canvas 1440, tablet 768, mobile based on screen width; native zoom preserved. Check actual device and zoom behavior before acceptance.
- Goal selection carries to mock consultation; sample quiz shows feedback, never claims CEFR.
- Form uses readonly sample data and consent simulation; no network write or persistence.
- Existing routes /tests/, /movies/, /login/, /register/, /teacher/ and /privacy/ are not altered. /toeic/, /speaking/, /ielts/ are practice/test routes, not verified course landing pages.
- Verify assets, font loading, links, contrast, responsive and reduced motion on browsers before release.

## Flows
### 01. Tuyển sinh / tư vấn
- Main flow: Khách truy cập → chọn mục tiêu → xem lộ trình → form → kiểm tra dữ liệu & đồng ý → tạo lead → tư vấn viên tiếp nhận → liên hệ → đặt lịch → kết quả.
- Exception: Nếu trùng số điện thoại: gợi ý đối chiếu; nếu gửi lỗi: cho thử lại, không báo thành công giả. Không lưu lead nếu chưa đồng ý.
- Status: Prototype form mẫu; chưa có endpoint được xác nhận.
- Data: Lead ID, thời gian, tên, điện thoại, trường, khóa học, consent, nguồn, trạng thái, người phụ trách. Trạng thái: Mới → Đang liên hệ → Đặt lịch → Đăng ký / Không phù hợp.

### 02. Kiểm tra trình độ
- Main flow: Trang chủ → câu hỏi mẫu tùy chọn → /tests/ → đăng ký theo luồng hiện có → chọn bài → làm bài → nộp → xem kết quả → lộ trình đề xuất.
- Exception: Thiếu đăng ký: chuyển về /tests/. Mất mạng: giữ tiến độ theo phiên nếu hỗ trợ. Không quy đổi điểm luyện tập thành chứng chỉ.
- Status: Repo có trang tests và workflow lưu phiên; cần kiểm tra đồng bộ kết quả từng loại bài.
- Data: Test ID, loại bài, trạng thái, câu trả lời, kết quả, thời gian. Kết quả lưu/gửi theo đúng cấu hình và consent.

### 03. Khóa học và CEFR
- Main flow: Trang chủ → mục tiêu TOEIC/Giao tiếp/IELTS → thông tin khóa → xem mức CEFR → kiểm tra hoặc tư vấn → quay về đúng mục tiêu.
- Exception: Không chắc trình độ: chuyển test; không thấy mục tiêu: tư vấn chung. Không gắn điểm TOEIC và CEFR như quy đổi tuyệt đối.
- Status: Chọn mục tiêu và trạm hoạt động ở prototype; trang thông tin khóa chi tiết là đề xuất, các đường dẫn /toeic/ hiện là bài luyện.
- Data: Course ID, mục tiêu, mức đầu vào, nội dung, trạng thái công bố; chỉ dùng học phí/lịch được duyệt.

### 04. ALI Cinema
- Main flow: Trang chủ → /movies/ → tìm/lọc phim → chọn phim → phát và phụ đề → bài luyện nếu có → quay lại thư viện.
- Exception: Video/phụ đề lỗi: thông báo và quay lại. Chỉ công bố tài nguyên đã xác nhận quyền sử dụng; không tự xác nhận phụ đề chính xác.
- Status: Thư viện và dữ liệu phim đã có; prototype dẫn sang trang thật. Không thử đăng nhập hoặc phát phim trong kiểm tra lần này.
- Data: Movie ID, danh mục, poster, nguồn, phụ đề, quyền sử dụng, trạng thái QA. Tiến độ xem chỉ lưu nếu tính năng được triển khai và có căn cứ.

### 05. Tài khoản học viên
- Main flow: /login/ hoặc /register/ → xác thực → đọc hồ sơ → truy cập nội dung được phép → đăng xuất.
- Exception: Sai mật khẩu: thông báo phù hợp; quên mật khẩu: quy trình reset hiện có cần kiểm chứng; tài khoản bị khóa: liên hệ hỗ trợ.
- Status: Repo dùng Firebase Authentication và Firestore; không thay đổi cấu hình hay quy tắc truy cập.
- Data: UID, vai trò, hồ sơ tối thiểu. Quyền kiểm tra phía backend/rules, không dựa vào giao diện.

### 06. Giáo viên và vận hành
- Main flow: Đăng nhập → kiểm tra quyền giáo viên → /teacher/ → xem kết quả được phép → nhận xét / xử lý theo tính năng được duyệt.
- Exception: Không đủ quyền: từ chối truy cập. Không đọc dữ liệu học viên ngoài phạm vi; ghi nhật ký thao tác nhạy cảm.
- Status: Có trang giáo viên và mã kết quả; cần rà soát quyền thực tế trước khi mở rộng.
- Data: Teacher UID, quyền, phạm vi học viên, kết quả, nhật ký truy cập. Chức năng nhận xét là đề xuất cần xác minh.

### 07. Quản trị nội dung và tuyển sinh
- Main flow: Nhân sự được phân quyền → cập nhật khóa học / ảnh / sự kiện / phim → kiểm duyệt → preview → công bố → theo dõi lỗi. Lead → phân công → cập nhật trạng thái → báo cáo.
- Exception: Ảnh thiếu: dùng placeholder có nhãn. Dữ liệu chưa duyệt: không công bố. Phải có khả năng rollback.
- Status: Quản trị lead/CMS tập trung là đề xuất, chưa xác nhận hệ thống đang có.
- Data: Content ID, phiên bản, trạng thái draft/review/published, người sửa; lead phân quyền tối thiểu, có thời hạn lưu phù hợp.

## Implementation gates
1. Approve prototype and workflow.
2. Build isolated pages and verify accessibility, zoom and devices.
3. Integrate backend only with confirmed endpoint, access roles, consent, retention and failure handling.
4. Verify complete user journeys with test accounts, no production personal data; deploy staging, obtain approval, then release.

## Skill approach
Taste: visual hierarchy, typography, real assets and browser review. Scroll Craft: journey, distinct section rhythm, meaningful motion and reduced-motion support. Three.js: optional progressive enhancement for CEFR after validating prototype; no 3D engine yet. No skill package installation or engine execution in this phase.
