# Naval Command — Hải Chiến Tọa Độ Chiến Thuật Online

[![License: MIT](https://img.shields.io/badge/License-MIT-38bdf8.svg)](./LICENSE)
[![Audio: CC0 Public Domain](https://img.shields.io/badge/Audio-CC0%201.0-14b8a6.svg)](./THIRD_PARTY_NOTICES.md)

**Naval Command** là tựa game đối kháng chiến thuật tọa độ thời gian thực **2 người Online & Đấu với Máy (AI)** trên trình duyệt web, thiết kế theo tông màu Hải Quân tối giản hiện đại, gọn trong 1 màn hình và tích hợp cơ chế chống gian lận phía máy chủ (*Authoritative WebSocket Server*).

---

## Điểm Nhấn Gameplay

* **3 Quy Mô Vùng Biển Cân Bằng**:
  * `12×12` (*Nhanh*): 6 Tàu (22 ô) • 10 Đá ngầm • 3 Thuỷ lôi • 10 Pháo đặc biệt khởi đầu.
  * `16×16` (*Chuẩn*): 9 Tàu (37 ô) • 18 Đá ngầm • 5 Thuỷ lôi • 17 Pháo đặc biệt khởi đầu.
  * `20×20` (*Đại chiến*): 13 Tàu (53 ô) • 30 Đá ngầm • 8 Thuỷ lôi • 27 Pháo đặc biệt khởi đầu.
* **8 Lớp Tàu Đa Hình Dạng & Nội Tại Chiến Thuật**:
  * Gồm các tàu chữ **L, T, Z, U, Khối `2×2`, Kép `2×3`, Tàu Ngầm `1×3`, Tuần Tiễu `1×2`** (xoay `90°`, lật đối xứng và cho phép đặt chạm sát nhau để đánh lạc hướng).
  * **Giáp Bọc Thép (2 HP)** trên Thiết giáp hạm `2×3`, **Liên Lạc Tiếp Tế** trên Trạm Radar `2×2`, và **Tàng Hình Thuỷ Âm** trên Tàu ngầm `1×3`.
* **Nhịp Độ 2 Phát / Lượt & Thưởng Liên Hoàn**:
  * Mỗi lượt có **2 hành động khai hoả**. Bắn trúng đốt tàu mới hoặc làm nứt giáp sẽ **không bị trừ hành động** (được bắn tiếp ngay). Giới hạn tối đa **1 quả đạn đặc biệt mỗi lượt**.
* **6 Loại Vũ Khí & Tiếp Tế Đạn Trên Biển**:
  * Pháo Thường (`∞`), Pháo Chùm `+`, Ngư Lôi Xuyên Tuyến, Không Kích Rải Thảm `3×3`, Đạn Cháy Napalm và Pháo Sáng Sonar `3×3`.
  * Thu thập thêm đạn qua **Hòm Đạn Ẩn** ở ô nước trống và **Kiện Hàng Thả Dù** xuất hiện định kỳ (tuyệt đối không trùng vị trí tàu địch, đá ngầm hay thuỷ lôi).
* **Đá Ngầm & Thuỷ Lôi Phản Đòn**:
  * Đá ngầm hiển thị công khai và chặn đường đi của Ngư lôi.
  * Người chơi tự gài ẩn Thuỷ lôi đầu trận: kẻ bắn trúng mìn sẽ bị **kết thúc lượt ngay lập tức** và bị lộ ngẫu nhiên 1 tọa độ chưa mở trên bàn cờ nhà.
* **Âm Thanh Sống Động & Bản Quyền Sạch**:
  * Nhạc nền Sảnh & Chiến đấu tách biệt thuộc chuẩn **CC0 1.0 Public Domain** kết hợp hiệu ứng nổ Web Audio API thời gian thực.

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
