# Trò Chơi Dân Gian Việt

**Chơi ngay:** https://tro-choi-dan-gian-viet.vercel.app/

Trang trên Vercel chỉ là cổng vào (`vercel/index.html`): mỗi lần mở nó nạp bản mới nhất của web từ GitHub Pages (https://thanhtai310120-dev.github.io/tro-choi-dan-gian-viet/), nên chỉ cần đẩy mã lên `main` là cả hai link cùng cập nhật.

Bản này chạy trên GitHub Pages (tự build mỗi lần đẩy mã lên nhánh `main`) và dùng dự án Supabase `lo-to-hoi-cho`. Khóa trong `.env.production` là khóa publishable, được phép công khai.

Lô tô và 6 trò chơi ngày Tết chạy trên trình duyệt. Lô tô: chơi một mình, chơi chung một máy, hoặc mở phòng online cho cả nhóm, mỗi người mua nhiều vé, tối đa 50 vé một phòng. Vé in đủ 60 số, có máy chơi cùng (biết dò vé và lên tiếng), có MC hô 60 câu vần bằng tiếng Việt.

## Tài khoản

Khách vào chơi bằng tên như cũ. Ai muốn giữ ví xu khi đổi máy thì đăng ký bằng **tên đăng nhập và mật khẩu**, không hỏi email hay số điện thoại. Supabase cần một địa chỉ email nên máy tạo địa chỉ giả từ mã băm của tên đăng nhập (không ai nhận thư ở đó); vì vậy mục *Confirm email* trong Supabase phải tắt. Bảng `public.profiles` chỉ lưu tên đăng nhập, tên hiển thị và số xu (migration `0004_accounts.sql`). Quên mật khẩu thì không lấy lại được.

Vé lô tô: 6 cột 1–9, 10–19, 20–29, 30–39, 40–49, 50–60, 12 hàng, mỗi hàng 5 số, đủ 60 số.

- [Kiến trúc và các quyết định kỹ thuật](docs/KIEN_TRUC.md)
- [Báo cáo kiểm thử](docs/KIEM_THU.md)

## Trò chơi ngày Tết

Ngoài lô tô còn có Tiến Lên, Xì Dzách, Bài Cào, Bầu Cua Tôm Cá, Ô Ăn Quan và Cờ Cá Ngựa. Mỗi trò chơi được ba cách: với máy, nhiều người chung một máy, và online theo bàn.

- Luật từng trò nằm trong `src/games/<trò>.ts` (thuần TypeScript, có máy chơi), giao diện trong `src/games/ui/`.
- Bàn online chạy qua kênh realtime của Supabase: máy của chủ bàn chạy luật, người khác gửi nước đi. Bài riêng của mỗi người được mã hóa (ECDH + AES-GCM) nên người khác trong kênh không đọc được. Chủ bàn cần giữ trang mở; khóa màn hình thì bàn tạm dừng tới khi mở lại.
- Khi lắp thêm `supabase/migrations/0002_tet_games.sql` và Edge Function `supabase/functions/games`, bàn mới sẽ tự chạy trên máy chủ (không phụ thuộc máy chủ bàn).
- Ví xu dùng chung cho mọi trò (lưu trên máy của từng người): thắng thua ở trò nào cũng cộng trừ vào ví, mang vào cả bàn online. Hết xu thì được lì xì lại 1.000. Xu chỉ để chơi vui, không đổi ra tiền.

## Chạy trên máy của bạn

Cần [Node.js](https://nodejs.org) bản LTS (từ 22 trở lên).

```bash
npm install
npm run dev        # mở địa chỉ hiện ra, thường là http://localhost:5173
```

Chưa cần tài khoản nào: Solo và chơi chung một máy dùng được ngay. Phòng online cần bước tiếp theo.

## Thiết lập Supabase (cho phòng online)

1. Vào [supabase.com](https://supabase.com), tạo tài khoản rồi nhấn **New project**. Đặt tên, tạo mật khẩu cơ sở dữ liệu (cất riêng, game không dùng tới), chọn vùng **Singapore** cho gần Việt Nam. Chờ dự án khởi tạo xong.
2. **Bật đăng nhập ẩn danh**: Authentication → Sign In / Providers → **Allow anonymous sign-ins** → Save. Nhờ vậy người chơi không cần email hay mật khẩu.
3. **Nới giới hạn**: Authentication → Rate Limits → Anonymous sign-ins. Mặc định là 30 lượt mỗi giờ cho một địa chỉ mạng. Nếu cả nhóm dùng chung một Wi-Fi, tăng lên khoảng 100.
4. **Chạy migration**: SQL Editor → New query → dán toàn bộ `supabase/migrations/0001_loto.sql` → **Run**. Chỉ chạy một lần.
   Nếu đã từng chạy bản 90 số trước đây, chạy `supabase/reset.sql` trước (xóa hết phòng và lịch sử online cũ).
   Quen dùng CLI thì: `npx supabase login`, `npx supabase link --project-ref <mã dự án>`, `npx supabase db push`.
5. **Lấy hai giá trị**: Project URL, và **publishable key** (hoặc `anon` key kiểu cũ) trong Project Settings → API Keys.
   Không lấy `service_role` hay `sb_secret_...`: hai khóa đó bỏ qua mọi lớp bảo mật và không bao giờ được đặt vào game.
6. Chép `.env.example` thành `.env.local`, điền hai giá trị vào, rồi chạy lại `npm run dev`.

Thử: tạo phòng ở cửa sổ thường, mở link mời ở cửa sổ ẩn danh, bắt đầu ván. Biểu tượng Wi-Fi màu vàng ở góc trên nghĩa là kênh thời gian thực đang chạy.

> Gói miễn phí của Supabase tự tạm dừng dự án khi gần như không có hoạt động trong khoảng 7 ngày. Vào trang quản trị nhấn khôi phục là chạy lại. Gói trả phí không bị tạm dừng.

## Đưa lên Internet bằng Vercel

Cách nhanh, không cần GitHub:

```bash
npm run build          # kiểm tra build sạch trước
npx vercel             # lần đầu: đăng nhập, tạo project, giữ nguyên mọi gợi ý
npx vercel env add VITE_SUPABASE_URL production
npx vercel env add VITE_SUPABASE_ANON_KEY production
npx vercel --prod      # in ra link chính thức
```

Hoặc đẩy mã lên GitHub, vào [vercel.com/new](https://vercel.com/new), chọn kho mã, thêm hai biến trên rồi Deploy. Vercel tự nhận ra Vite. Nên để hai biến ở loại thường, không chọn “Sensitive”: chúng là giá trị công khai và phải đọc được lúc build.

Đổi biến môi trường xong phải deploy lại, vì Vite ghi giá trị vào lúc build. Muốn dùng tên miền riêng: Project → Settings → Domains.

### Kiểm tra sau khi triển khai

- [ ] Trang chủ mở được trên điện thoại và máy tính.
- [ ] Chơi Solo: nghe thấy MC và nhạc sau lần chạm đầu tiên.
- [ ] Tạo phòng, mở link mời bằng điện thoại dùng 4G, cả hai máy thấy cùng một số.
- [ ] Tắt Wi-Fi vài giây rồi bật lại: ván tự bắt kịp.
- [ ] Biểu tượng Wi-Fi màu vàng. Nếu luôn mờ, kiểm tra bảng `rooms` có trong Database → Publications → `supabase_realtime`. Khi kênh này hỏng, game vẫn chạy bằng cách hỏi máy chủ mỗi 2,5 giây.

## Cài thành app

**Điện thoại và máy tính, từ bản web.** Sau khi deploy, mở link rồi:
- Android hoặc Chrome trên máy tính: nhấn **Cài thành app** ở trang chủ.
- iPhone: mở bằng Safari, nhấn nút Chia sẻ, chọn **Thêm vào Màn hình chính**.

App cài kiểu này chơi được cả khi mất mạng (trừ phòng online) và tự cập nhật khi bạn deploy bản mới.

**Tệp cho Windows.** `cd desktop`, `npm install`, `npm run win` sẽ tạo `desktop/out/Lo-To-Hoi-Cho-Windows.exe`, mở là chơi, không cần cài. Tệp chưa có chữ ký số nên Windows có thể cảnh báo. Muốn có phòng online trong bản này, điền đủ `.env.local` (gồm cả `VITE_PUBLIC_URL`) trước khi đóng gói.

## Giọng MC

Game tự chọn theo thứ tự: dịch vụ riêng (nếu khai báo) → giọng thu sẵn → giọng tiếng Việt của thiết bị → chỉ phụ đề.

- **Giọng thu sẵn** nằm ở `public/voice`, đủ 60 số, 60 câu hô và mọi lời dẫn. Sửa câu trong `src/data/*.json` thì chạy lại `scripts/make_voice.py` (hướng dẫn ở đầu tệp).
- **Dịch vụ TTS khác** (FPT.AI, Google, Azure…): viết một máy chủ trung gian nhận `POST {"text","rate"}` và trả tệp âm thanh, rồi điền địa chỉ vào `VITE_TTS_ENDPOINT`. Khóa API nằm ở máy chủ đó.

## Kiểm thử

```bash
npm test             # luật chơi, câu hô, gói giọng
npm run test:db      # backend trên Postgres thật (cần cài PostgreSQL 15+)
```

Thử bằng trình duyệt thật: chạy `bash scripts/testdb.sh`, `POSTGREST=<đường dẫn postgrest> node tests/fake-supabase.mjs`, `npx vite build --mode test --outDir /tmp/loto-dist-test`, `npx vite preview --outDir /tmp/loto-dist-test --port 4180 --host 127.0.0.1`, rồi `npm run test:e2e`.

## Nguồn và giấy phép

Câu hô, lời dẫn, nhạc, hiệu ứng âm thanh và hình vẽ: sáng tác cho dự án này. Giọng MC tổng hợp bằng mô hình Piper `vi_VN-vais1000-medium`, dữ liệu [VAIS-1000](https://ieee-dataport.org/documents/vais-1000-vietnamese-speech-synthesis-corpus), **CC BY 4.0**: giữ dòng ghi nguồn ở trang Giới thiệu. Phông Alfa Slab One và Be Vietnam Pro: SIL OFL. Lucide: ISC.
