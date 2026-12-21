<div align="center">

# City SchoolBus · Một ngày đưa đón học sinh trong thành phố

**Mô phỏng 3D tương tác và phim thuyết minh giới thiệu dịch vụ xe buýt đưa đón học sinh nhiều trường trong một đô thị, trên nền iSchoolBus + SchoolCare (Liberal Technology).**

*An interactive 3D web tour and a narrated film that walk visitors through one day of a city-wide school bus service: registration, routing, the morning run, operations, the afternoon run and management.*

[**▶ Xem bản chạy thật**](https://ischoolbus-citybus-introduce.vercel.app) · [Màn TV](https://ischoolbus-citybus-introduce.vercel.app/display) · [Bảng điều khiển](https://ischoolbus-citybus-introduce.vercel.app/control)

![three.js](https://img.shields.io/badge/three.js-0.187-black?logo=threedotjs) ![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white) ![Blender](https://img.shields.io/badge/Blender-5.3-F5792A?logo=blender&logoColor=white) ![Gemini TTS](https://img.shields.io/badge/voice-Gemini%20TTS-1A73E8) ![Vercel](https://img.shields.io/badge/deploy-Vercel-000?logo=vercel) ![Built with Claude Code](https://img.shields.io/badge/built%20with-Claude%20Code-D97757)

<img src="docs/images/01_intro.jpg" alt="Cảnh mở đầu: bay cao trên thành phố" width="100%">

</div>

---

## Bài toán

Đưa đón học sinh trong một đô thị không chỉ là chuyện một trường với vài xe. Nhiều trường, nhiều tuyến, nhiều bên cùng tham gia: phụ huynh, học sinh, giám sinh và tài xế, nhà trường, nhà xe, trung tâm điều hành, cơ quan quản lý. Người nghe giới thiệu cần hiểu nhanh **dịch vụ vận hành thế nào trong một ngày, và mỗi bên thấy gì, làm gì**.

Thay vì liệt kê tính năng, tôi kể **một ngày của dịch vụ**, từ lúc phụ huynh đăng ký tới lúc các em về tới nhà. Mỗi sự việc trả lời đúng 3 câu hỏi:

> **Chuyện gì xảy ra · Ai được báo · Ai làm tiếp**

<table>
<tr>
<td width="50%"><img src="docs/images/02_pickup.jpg" alt="Lên xe tại điểm đón chung"><br><sub><b>Lên xe tại điểm đón chung.</b> Giám sinh điểm danh trên app, phụ huynh và điều hành thấy cùng lúc. Quẹt thẻ hoặc nhận diện khuôn mặt chỉ dùng nếu trường chọn.</sub></td>
<td width="50%"><img src="docs/images/03_traffic.jpg" alt="Tắc đường"><br><sub><b>Tắc đường.</b> Giám sinh báo sự cố qua app, điều hành theo dõi thời gian thực và hỗ trợ.</sub></td>
</tr>
<tr>
<td><img src="docs/images/04_school.jpg" alt="Học sinh tới trường"><br><sub><b>Học sinh tới trường.</b> Nhà trường nắm danh sách và trạng thái đi xe mỗi ngày trên SchoolCare.</sub></td>
<td><img src="docs/images/05_board.jpg" alt="Bảng chung ở trung tâm điều hành"><br><sub><b>Một bảng cho mọi chuyến.</b> Ở trung tâm điều hành, các chuyến xe hiện trên cùng một bảng.</sub></td>
</tr>
<tr>
<td><img src="docs/images/06_manage.jpg" alt="Quản lý thông tin"><br><sub><b>Quản lý thông tin.</b> Nhà tổ chức, cơ quan quản lý, nhà trường và đơn vị vận tải xem số liệu tổng hợp theo phần việc của mình.</sub></td>
<td><img src="docs/images/07_end.jpg" alt="Màn kết"><br><sub><b>Màn kết.</b> Xe chung cho học sinh, dữ liệu chung cho các bên.</sub></td>
</tr>
</table>

---

## Tôi đã làm gì

Tôi đi từ kịch bản tới bản deploy, với AI (Claude Code) làm cộng sự lập trình. Vai trò của tôi: **quyết định cái gì cần kể, cái gì không được phép nói, ai duyệt nội dung, và duyệt từng vòng sửa**. AI giúp tôi biến mỗi quyết định thành bản chạy được ngay trong ngày, để xem, góp ý và sửa tiếp.

### 1. Tư duy quản trị: nội dung có người duyệt, có luật, có điểm dừng
- **Sếp sửa trên Word, không cần đọc code.** Toàn bộ lời đọc và chữ trên màn hình được xuất ra một file Word hai cột (lời đọc · chữ hiển thị). Sếp sửa trực tiếp, tôi đối chiếu từng chỗ sửa, đưa vào web, rồi xuất lại bản ghi nhận cuối.
- **Luật nội dung chạy bằng máy.** Một script quét toàn bộ mã nguồn, bản build và tên file trước khi đưa lên mạng: không tên riêng của đối tác hay địa danh, không dùng từ quảng cáo nói quá, không nhắc năng lực ngoài phạm vi đã chốt. Bản này quét ra 0 lỗi.
- **Claim có nguồn.** Lợi ích viết "góp phần", "hướng tới"; tính năng tùy chọn (quẹt thẻ, khuôn mặt) luôn ghi "nếu trường chọn dùng"; mọi câu về năng lực đối chiếu với bộ claim nội bộ.
- **Điểm dừng duyệt trước bước tốn công.** Cảnh phố đổi thì video cũng đổi, nên tôi duyệt ảnh trước/sau cảnh phố rồi mới cho thu giọng và xuất phim.

### 2. Tư duy hệ thống: một nguồn dữ liệu, ba đầu ra
Kịch bản 24 bước nằm trong [`src/data/steps.js`](src/data/steps.js). Mọi thứ trên màn hình là hàm của thời gian, nên **web tương tác, phim MP4 và file Word kịch bản được dựng từ cùng một nguồn** và không lệch nhau.

```mermaid
flowchart LR
  subgraph Source["Một nguồn sự thật"]
    D["steps.js<br/>24 bước · 6 chương · 7 vai trò<br/>lời đọc · chữ trên màn hình"]
  end
  D --> S["Cảnh 3D<br/>three.js"]
  D --> H["HUD<br/>thẻ sự việc · phụ đề"]
  D --> V["Giọng đọc<br/>Gemini TTS → Whisper kiểm"]
  D --> W["File Word<br/>để sếp sửa"]
  S & H & V --> TV["/display<br/>màn TV"]
  C["/control<br/>laptop thuyết minh"] <-- "BroadcastChannel" --> TV
  TV -- "?mode=film<br/>chụp từng khung" --> P["Puppeteer + ffmpeg"] --> F["Phim MP4 + phụ đề .srt"]
  B["Blender 5.3 (Python headless)"] -- "street.glb" --> S
```

- **Năm cách xem trên một bản đồ:** Quy trình (24 bước), Theo vai (7 vai trò), Tình huống (12 tình huống), Thiết lập (6 bước chuẩn bị dịch vụ), Khám phá (7 khu: trường, điểm đón chung, nhà học sinh, trung tâm điều hành, bãi xe, tuyến xe).
- **Xem tự do mà không mất mạch.** Khi tour đang chiếu, người xem kéo xoay, cuộn phóng tùy ý, tour vẫn chạy. Nút nhỏ **↺ Về góc cảnh** (hoặc phím **C**) đưa camera về đúng góc dựng sẵn trong 0,8 giây.
- **Tất định.** Không dùng số ngẫu nhiên hay giờ hệ thống trong cảnh, nên cùng một giây luôn ra cùng một khung hình. Nhờ vậy test so ảnh, chụp phim và duyệt từng khung đều đáng tin.

### 3. Nâng cấp cảnh phố bằng Blender
Một script Python ([`blender/build_street_kit.py`](blender/build_street_kit.py), chạy Blender không giao diện) dựng **26 mẫu low-poly cùng phong cách thành phố, 5.436 tam giác, 75 KB**: người lớn và học sinh đeo cặp (tay chân tách khối để vung bước bằng shader), xe con, SUV, taxi trơn, xe tải nhỏ, xe máy, 4 loại cây, bụi cây, đèn đường, ghế, thùng rác, biển báo hình, đèn tín hiệu, mái hiên, biển cửa hàng trơn, cục điều hòa, chậu cây ban công. Không chữ, không logo.

Vị trí đặt không đoán bằng mắt: một script khảo sát bắn **45.888 tia** xuống đại lộ để biết đâu là lòng đường, lề, vỉa hè, cỏ, vật cản; rồi đặt đèn, ghế, cây, người đi bộ theo luật khoảng cách, tránh các ô phải để trống cho nhân vật chính.

<img src="docs/images/08_street_before_after.jpg" alt="Cảnh phố trước và sau" width="100%">
<sub>Trái: trước. Phải: sau khi thêm bộ chi tiết phố (xe nhiều mẫu, người đi bộ, cây, đèn, mặt tiền nhà ống).</sub>

### 4. Dùng AI và công cụ để đi nhanh
| Việc | Công cụ | Ghi chú |
|---|---|---|
| Code web 3D, HUD, đồng bộ hai màn | Claude Code + three.js + Vite | Khoảng 5.000 dòng JS, không dùng framework UI |
| Chi tiết phố | Blender 5.3 bằng script Python | Mỗi mẫu là một `InstancedMesh`: cảnh đông nhất 558 lần vẽ, ~1,06 triệu tam giác |
| Giọng thuyết minh | Gemini TTS (giọng Erinome, miền Bắc) | Chuẩn hóa −16 LUFS; chữ trên màn hình giữ nguyên, chỉ sửa cách đọc |
| Kiểm lời đọc | Whisper large-v3-turbo chạy trên máy | Chép lại từng đoạn, so với kịch bản, đoạn nào lệch thì thu lại |
| Kiểm thử | Puppeteer | 36 mục tự động: tất định, khung hình không bị che, người không đi xuyên tường, xe không đè nhau, bảng điều khiển, camera tự do |
| Xuất phim | Puppeteer chụp từng khung + ffmpeg | 1080p, 30 fps, kèm phụ đề `.srt` |
| Deploy | GitHub → Vercel | Mỗi lần push `main` là có bản mới |

---

## Bảng điều khiển cho người thuyết minh

<img src="docs/images/09_control_panel.jpg" alt="Bảng điều khiển trên laptop" width="100%">

- Chọn chế độ xem, nhảy chương, tới / lùi từng bước, dừng, chạy, tốc độ 2×.
- Chọn giờ trong ngày bằng tay hoặc để tự động; bật / tắt nhãn; chất lượng Cao / Vừa cho máy yếu.
- Nút **Về góc** đưa camera trên TV về góc cảnh dựng sẵn.
- Không ai chạm trong 60 giây thì TV tự quay về chế độ Quy trình.

---

## Kịch bản 24 bước

| # | Chương | Bước |
|---|---|---|
| 1–4 | Mở đầu | Buổi sáng hàng ngày · Mô hình dịch vụ · Đi chung một tuyến · Một nguồn dữ liệu chung |
| 5–8 | Đăng ký & xếp tuyến | Đăng ký & Xác nhận · Phụ huynh đăng ký · Hệ thống thông tin · Kết quả xếp tuyến |
| 9–15 | Ca sáng | Báo nghỉ · Lên xe tại điểm đón chung · Học sinh chưa lên xe · Tắc đường · Đến trường · Học sinh tới trường · Kết thúc chuyến |
| 16–17 | Điều hành | Bảng chung · Đổi giờ dự kiến |
| 18–20 | Ca chiều | Học sinh mệt trên xe · Chưa có người đón · Về tới nhà |
| 21–24 | Quản trị & mở rộng | Quản lý thông tin · Nâng cấp & Mở rộng · Một nền tảng chung nhất · Đồng hành cùng các em |

---

## Chạy trên máy

```bash
npm ci
npm run dev          # http://localhost:5174  (/display và /control)
npm test             # 36 mục kiểm tự động (cần Edge)
npm run scan         # build + quét nội dung trước khi đưa lên mạng
npm run video        # dựng lại phim MP4 + .srt từ web (cần Edge + ffmpeg)
npm run docx         # xuất file Word lời đọc + chữ trên màn hình
```

| Trang | Dùng để |
|---|---|
| `/` | Trang giới thiệu, mở màn TV và bảng điều khiển |
| `/display` | Màn TV (nhấn **F** để toàn màn hình, **C** để về góc cảnh) |
| `/control` | Bảng điều khiển. Mở cùng trình duyệt, cùng máy với `/display` |

<details>
<summary>Cấu trúc thư mục</summary>

```
src/
  data/steps.js      24 bước: lời đọc, chữ trên màn hình, camera, giờ (một nguồn cho web, phim, Word)
  data/scenarios.js  12 tình huống · data/setup.js 6 bước thiết lập · data/places.js 7 khu, tuyến, điểm dừng
  display/main.js    màn TV: vòng lặp, chế độ chờ, chế độ quay phim
  display/audio.js   nhạc, hiệu ứng, giọng đọc theo dòng thời gian (Web Audio)
  control/main.js    bảng điều khiển laptop
  scene/             thành phố, xe buýt, camera (có chế độ lệch góc), props, street (bộ chi tiết phố)
  ui/hud.js          thẻ sự việc, phụ đề, màn kết, nút về góc cảnh
public/models/       city, campus, bus, street (GLB nén Draco)
public/vo/           giọng đọc từng bước (WAV)
scripts/             test, quét nội dung, xuất phim, TTS, xuất Word, khảo sát đại lộ
```
</details>

---

## Lưu ý nội dung
- Thành phố, trường, học sinh và số liệu trong mô phỏng là **hư cấu**. Ảnh app trong `public/ui/` đã che dữ liệu.
- Không nêu tên đối tác, địa danh hay cơ quan cụ thể. Biển trường để trung tính.
- Thương hiệu iSchoolBus, SchoolCare và Liberal Technology thuộc Liberal Technology. Dự án dùng để giới thiệu dịch vụ và làm portfolio cá nhân.
