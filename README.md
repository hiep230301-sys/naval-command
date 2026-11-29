# Naval Command with Citron — Hải Chiến Tọa Độ Chiến Thuật Online

[![License: MIT](https://img.shields.io/badge/License-MIT-E5C146.svg)](./LICENSE)
[![Audio: CC0 Public Domain](https://img.shields.io/badge/Audio-CC0%201.0-7BAE96.svg)](./THIRD_PARTY_NOTICES.md)
[![Live Demo](https://img.shields.io/badge/Play%20Online-naval--command--online.onrender.com-76ADA8.svg)](https://naval-command-online.onrender.com)

> **Hãy có những phút giây thú vị và vui vẻ cùng với đồng đội của bạn! Merci**

👉 **Chơi trực tuyến ngay tại:** [https://naval-command-online.onrender.com](https://naval-command-online.onrender.com) *(Hỗ trợ cả Máy tính & Điện thoại — Mở được ngay cả khi máy cá nhân đã tắt)*

**Naval Command with Citron** là tựa game đối kháng chiến thuật tọa độ thời gian thực **2 người Online & Đấu với Máy (AI)** trên trình duyệt web, thiết kế theo phong cách Boardgame Giấy Nhám Pastel tinh tế (hỗ trợ **Chế độ Sáng / Tối** cùng **5 bảng màu Pastel thủ công**) và tích hợp cơ chế chống gian lận phía máy chủ (*Authoritative WebSocket Server*).

---

## Điểm Nhấn Gameplay

* **3 Quy Mô Vùng Biển & Lối Chơi Săn Hòm Đạn Ngẫu Nhiên**:
  * `12×12` (*Giao Tranh Nhanh*): 6 Tàu (22 ô) • 14 Hòm đạn ẩn • 3 Thuỷ lôi • Khởi đầu 1 Sonar + 1 Đạn đặc biệt ngẫu nhiên.
  * `16×16` (*Chiến Thuật Chuẩn*): 9 Tàu (37 ô) • 24 Hòm đạn ẩn • 5 Thuỷ lôi • Khởi đầu 1 Sonar + 1 Đạn đặc biệt ngẫu nhiên.
  * `20×20` (*Đại Hải Chiến*): 13 Tàu (53 ô) • 36 Hòm đạn ẩn • 8 Thuỷ lôi • Khởi đầu 1 Sonar + 1 Đạn đặc biệt ngẫu nhiên.
  * **Hòm Đôi May Mắn (+2 Đạn)**: Khui trúng hòm bí ẩn dưới biển có tỉ lệ 35% nổ Jackpot nhận liền 2 quả đạn hạng nặng cùng lúc, kết hợp Kiện hàng Thả dù mỗi 2 lượt!
  * **Đồng hồ Lượt 60s**: Không giới hạn tổng thời gian ván đấu; đứng im quá 60 giây không thao tác sẽ tự động bị bỏ qua lượt.
* **8 Lớp Tàu Đa Hình Dạng & Nội Tại Chiến Thuật**:
  * Gồm các tàu chữ **L, T, Z, U, Khối `2×2`, Kép `2×3`, Tàu Ngầm `1×3`, Tuần Tiễu `1×2`** (xoay `90°`, lật đối xứng và cho phép đặt chạm sát nhau để đánh lạc hướng).
  * **Giáp Bọc Thép (2 HP)** trên Thiết giáp hạm `2×3`, **Liên Lạc Tiếp Tế** trên Trạm Radar `2×2`, và **Tàng Hình Thuỷ Âm** trên Tàu ngầm `1×3`.
* **Nhịp Độ 2 Phát / Lượt & Thưởng Liên Hoàn**:
  * Mỗi lượt có **2 hành động khai hoả**. Bắn trúng đốt tàu mới hoặc làm nứt giáp sẽ **không bị trừ hành động** (được bắn tiếp ngay). Giới hạn tối đa **1 quả đạn đặc biệt mỗi lượt**.
* **6 Loại Vũ Khí & Tiếp Tế Đạn Trên Biển**:
  * Pháo Thường (`∞`), Pháo Chùm `+`, Ngư Lôi Xuyên Tuyến, Không Kích Rải Thảm `3×3`, Đạn Cháy Napalm và Pháo Sáng Sonar `3×3`.
  * Thu thập thêm đạn qua **Hòm Đạn Ẩn** ở ô nước trống và **Kiện Hàng Thả Dù** xuất hiện định kỳ (tuyệt đối không trùng vị trí tàu địch, đá ngầm hay thuỷ lôi).
* **Đá Ngầm Ẩn Dưới Nước & Thuỷ Lôi Phản Đòn**:
  * Mỗi bên có địa hình rạn đá ngầm riêng biệt **ẩn dưới mặt biển đối phương** — chỉ lộ diện bất ngờ khi đạn pháo dội trúng hoặc chặn đứng đường bay của Ngư lôi!
  * Người chơi tự gài ẩn Thuỷ lôi đầu trận: kẻ bắn trúng mìn sẽ bị **kết thúc lượt ngay lập tức** và bị lộ ngẫu nhiên 1 tọa độ chưa mở trên bàn cờ nhà.
* **Tài Khoản Dùng Chung (SSO), Bảo Mật Email & Bảng Xếp Hạng Rank ELO**:
  * Đăng ký/Đăng nhập nhanh bằng **Tên đăng nhập hoặc Email bảo mật** (mật khẩu băm `scrypt` an toàn + Mã khôi phục riêng), tự động khoá và giữ nguyên Tên hiển thị + Lịch sử đấu xuyên suốt các phòng chơi và hệ sinh thái các tựa game tiếp theo.
  * Tính điểm xếp hạng **Rank ELO PvP** công bằng theo thời gian thực trên **Bảng Xếp Hạng Top Đô Đốc**, đồng thời vẫn hỗ trợ chế độ Khách chơi nhanh 1 chạm.
* **Đài Nhạc Nền Sôi Động & Hiệu Ứng Combo Arcade**:
  * Tích hợp 4 bản nhạc nền vui tươi chuẩn **CC0 1.0 Public Domain** (có nút đổi bài ngay trong trận), âm báo khi đến lượt bắn và tự động chuyển góc nhìn sang **Vùng biển Địch / Hạm đội Nhà** theo lượt đấu.

---

## Cài Đặt & Khởi Chạy

Yêu cầu: **Node.js >= 20**.

```bash
# Cài đặt thư viện
npm install

# Chạy môi trường phát triển (Server cổng 3001 + Vite Client cổng 5173)
npm run dev

# Đóng gói Production & chạy trên 1 cổng duy nhất (http://localhost:3001)
npm run build
npm start

# Chạy bộ kiểm thử tự động (Unit + Live Socket.IO E2E)
npm test
```

### Mở nhanh trên Windows
* **Chơi trên máy / Mạng LAN:** Nháy đúp `start-local.bat`.
* **Mở phòng Online qua Internet (1-Click Cloudflare Quick Tunnel):** Nháy đúp `start-online.bat` để nhận đường dẫn `https://....trycloudflare.com` gửi bạn bè vào chơi ngay không cần mở port modem.
* **Triển khai Cloud 24/7:** Đã cấu hình sẵn `Dockerfile` và `render.yaml` tương thích Render / Railway / Fly.io.

---

## Phím Tắt Nhanh

* **Giai đoạn Xếp tàu:** `R` hoặc Chuột phải (Xoay `90°`), `F` (Lật đối xứng), `M` (Chuyển sang Gài thuỷ lôi).
* **Giai đoạn Chiến đấu:** Phím `1` – `6` (Chọn nhanh 6 loại vũ khí), `R` hoặc Chuột phải khi cầm Ngư lôi (Đổi hướng phóng từ 4 cạnh bản đồ).

---

## Giấy Phép, Bản Quyền & Miễn Trừ Trách Nhiệm

* **Giấy phép mã nguồn:** Phát hành theo [Giấy phép MIT (MIT License)](./LICENSE).
* **Miễn trừ trách nhiệm pháp lý & Nhãn hiệu:** Xem toàn văn song ngữ Anh – Việt tại [DISCLAIMER.md](./DISCLAIMER.md). Đây là dự án trò chơi chiến thuật độc lập, được cung cấp nguyên trạng (*"AS IS"*), không liên kết với bất kỳ nhà xuất bản hay nhãn hiệu thương mại nào.
* **Kiểm toán tài nguyên bên thứ ba:** Toàn bộ thư viện mã nguồn mở và nguồn gốc chứng nhận **CC0 1.0 Public Domain** của nhạc nền được ghi nhận đầy đủ tại [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).
