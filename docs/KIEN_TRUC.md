# Kiến trúc

```
Solo / chung một máy          Online
 màn hình Play  ───────────────  màn hình Play (dùng chung)
      │                              │
 store/local.ts                 online/store.ts ── nhịp tim, nối lại, dấu chờ xác nhận
      │                              │
 engine/ (hàm thuần)            online/backend.ts ── chỗ duy nhất biết tới Supabase
                                     │  rpc + realtime
                                Postgres: 19 hàm API, luật chơi, RLS
```

| Thư mục | Việc |
|---|---|
| `src/engine` | Tạo vé, bốc số, luật thắng, trạng thái ván. Không đụng tới giao diện |
| `src/audio` | Audio Manager 5 nhóm, nhạc và hiệu ứng tổng hợp, MC, các bộ đọc giọng thay thế được |
| `src/online` | Kết nối, đồng bộ, tự nối lại |
| `src/screens`, `src/components` | Giao diện |
| `supabase/migrations` | Toàn bộ backend |

## Quyết định chính

**Luật online nằm trong hàm Postgres, không phải Edge Function.** Mỗi thao tác khóa dòng của phòng rồi mới đọc và ghi, nên hai lượt gọi số không thể chạy cùng lúc. Chỉ cần dán một tệp SQL, không phải triển khai thêm gì.

**Không máy nào cầm nhịp.** Máy chủ ghi giờ của số kế tiếp. Ai trong phòng cũng có thể hỏi “tới giờ chưa” (`tick`), chỉ máy chủ quyết định và bốc số. Chủ phòng tắt máy thì ván vẫn chạy; hỏi sớm hay hỏi dồn không sinh thêm số.

**Không lưu trước dãy số.** Mỗi số được bốc đúng lúc gọi bằng nguồn ngẫu nhiên mật mã, nên không có gì để nhìn trộm, và quản trò không chọn được kết quả.

**Realtime chỉ báo “phòng có thay đổi”.** Mỗi máy sau đó lấy ảnh chụp trạng thái dành riêng cho mình. Vé của người khác không bao giờ được gửi đi, trừ vé đã thắng. Kênh này hỏng thì game hỏi máy chủ mỗi 2,5 giây.

**Trình duyệt không ghi được bảng nào.** Vai trò `authenticated` chỉ có quyền đọc (lọc bởi RLS) và gọi 19 hàm API.

## Chi tiết luật đã chọn

- Vé in đủ 60 số: 6 cột theo chục, 10 hàng ngang, mỗi hàng 5 số và 1 ô trống vàng, 3 hàng một khối như vé giấy; mỗi cột xáo riêng cho từng vé. Màu của chục giống nhau trên bóng, đầu cột và bảng số.
- Trong một ván, hai vé không trùng nhau dù chỉ một hàng, nên không có cặp vé nào luôn thắng cùng lúc.
- Tối đa 50 vé một phòng, tính cả vé của máy; mỗi người tự chọn 1–10 vé, mỗi máy một vé. Online do máy chủ chặn.
- Thắng theo số hàng ngang (1, 2, 3 hoặc tùy chỉnh 1–9). Bỏ luật “đủ cả vé”: vé nào cũng đủ 60 số nên mọi người sẽ xong cùng lúc.
- Máy tự dò và tự báo ngay lúc số được bốc. Ở kiểu tự đánh dấu, người chơi có 5 giây sau khi MC hô xong số để cùng báo. Online: máy chủ cộng sẵn thời gian quay và hô số.
- Tự đánh dấu: sau khi có người báo đúng, có 5 giây để người khác cùng báo, trong lúc đó không gọi thêm số. Gọi hết 60 số thì có 60 giây dò nốt.
- Vào giữa ván thì xem, ván sau được chia vé. Thoát rồi vào lại giữ nguyên vé và dấu.
- Chủ phòng thoát thì chuyển quyền ngay; mất kết nối quá 45 giây thì chuyển cho người vào sớm nhất còn trực tuyến, không tự trả lại.
- Trong phòng, cách đánh dấu là luật chung do chủ phòng chọn, để mọi người công bằng.
- Phòng không hoạt động 30 ngày bị xóa khi có người tạo phòng mới.
