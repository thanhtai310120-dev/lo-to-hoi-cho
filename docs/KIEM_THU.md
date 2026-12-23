# Báo cáo kiểm thử

Ngày 16/12/2026. Mọi dòng dưới đây là kết quả chạy thật trong môi trường phát triển.

| Bộ kiểm thử | Kết quả |
|---|---|
| Luật chơi và nội dung MC (`npm test`) | 19/19 |
| Backend trên PostgreSQL 16 (`tests/db.test.ts`) | 18/18 |
| Trình duyệt Chrome thật (`tests/e2e.mjs`) | 126/126 kiểm tra ở 8 nhóm |
| Tải: 60 phòng × 10 người cùng gửi yêu cầu | 0 phòng sai; p95 477 ms khi 600 người hỏi cùng một lúc trên máy 2 nhân |
| Bộ nhớ: 60 lượt gọi (đo ở bản trước khi đổi vé) | 5,6 → 6,2 MB, khung hình p95 16,8 ms |

## Đã kiểm tra

**Gameplay.** 3.000 vé đều đủ 60 số, mỗi hàng 5 số và 1 ô trống, đúng cột; 300 bộ 50 vé không có hai vé nào trùng dù chỉ một hàng; 60 số gọi không trùng; phân bố số đều; đánh dấu đúng, sai, bỏ dấu; một, hai, ba hàng và tùy chỉnh; giới hạn 10 vé; máy tự báo và người cùng báo; ván mới sạch dữ liệu; 800 ván mô phỏng đều có người thắng hợp lệ ở đúng lượt.

**Online.** 20 lượt gọi đồng thời chỉ ra một số; nhiều máy thấy cùng một số; vào muộn; mất mạng rồi nối lại; tải lại trang giữa ván; chủ phòng thoát và mất kết nối; thêm bớt máy; loại người chơi; phòng đầy, đóng, mã sai; hỏng kênh realtime. Luật thắng trong SQL khớp với TypeScript trên 600 trường hợp ngẫu nhiên.

**Bảo mật.** Không ghi thẳng được bảng nào, không gọi được hàm nội bộ, không xem được vé người khác, khách chưa đăng nhập bị chặn, cài đặt bẩn bị ép về khoảng hợp lệ.

**Giao diện.** 1920×1080, 1366×768, 820×1180, 390×844, 320×568, 844×390: không cuộn ngang ngoài ý muốn, nút đủ lớn, ô số rộng từ 40 px; trên điện thoại 390×844 thấy trọn cả vé 60 số.

**Âm thanh.** Không chồng tiếng, đọc lại, tắt tiếng, máy không có giọng Việt, mất tệp giọng. Máy nhận dạng giọng nói được dùng để nghe lại phần thu sẵn và chọn bản đọc đúng số.

## Lỗi đã tìm thấy và sửa

- Máy thắng bị công bố khi lồng còn quay, lộ kết quả trước khi MC hô số.
- Vé phóng to bị lệch khỏi màn hình khi cầm dọc.
- Ô “số vừa gọi” trên bảng số bị mờ do trùng tên hoạt ảnh với Tailwind.
- Nút Báo lô tô che mất hai hàng cuối của vé trên điện thoại, đã gom nút xuống một thanh dưới cùng.
- Nhấn “Đọc lại” và “Tạm dừng” chiếm hai hàng trên điện thoại.
- Link mời dạng `#/join/…` có thể bị cắt ở một số nơi nhúng, đã đổi sang `#join-SEN-0482`.
- Đọc số riêng quá nhanh, khó nghe, đã thu lại chậm hơn.

## Còn tồn tại, chưa kiểm chứng

- **Chưa chạy với dự án Supabase thật và chưa deploy Vercel.** Phần online được thử với Postgres thật và PostgREST thật; đăng nhập ẩn danh và kênh Realtime dùng bản giả lập cùng giao thức. Làm theo danh sách “Kiểm tra sau khi triển khai” trong README.
- Bản Windows được đóng gói trên Linux: phần app đã chạy thử trên Linux, chưa mở trên Windows thật.
- Chưa thử trên iPhone và Safari thật, mới dùng Chrome giả lập kích thước.
- Giọng thu sẵn là giọng tổng hợp, không diễn cảm bằng người thật; một số từ sai nhẹ thanh điệu. Muốn hay hơn thì nối dịch vụ TTS.
- Cả ba MC dùng chung một giọng thu sẵn, khác nhau ở cách dẫn và nhịp đọc. Giọng thu sẵn không đọc được tên người thắng; tên hiện trên màn hình.
