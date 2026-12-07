# Sổ ôn tập

Web LMS tiếng Việt dùng Vite, IndexedDB và Supabase. Bạn có thể làm đề mẫu ngay khi mở web hoặc nhập tệp Word cùng cấu trúc. Đề, hình, từ đồng nghĩa, bài đang làm, kết quả và câu sai được lưu theo người học.

## Chạy trên máy

Dùng Node.js 22.12 trở lên. Từ thư mục dự án, chạy `npm ci` rồi `npm run dev`. Mở địa chỉ Vite in ra trong terminal. Chạy `npm run build` để tạo bản triển khai trong `dist`, hoặc `npm run preview` để xem bản build.

## Triển khai trên Vercel và bật đồng bộ

1. Mở **SQL Editor** của dự án Supabase. Với dự án mới, chạy lần lượt [001_study_sync.sql](supabase/migrations/001_study_sync.sql) và [002_permanent_sync_links.sql](supabase/migrations/002_permanent_sync_links.sql). Nếu trước đây đã chạy `001`, chỉ chạy `002`. Nên chạy `002` cùng lúc cập nhật web vì phiên bản cũ dùng quyền đồng bộ qua email.
2. Migration `002` giữ nguyên các đề và bài làm đã đồng bộ. Người từng dùng email nên mở web trên thiết bị còn phiên đăng nhập, vào **Tài khoản → Lấy link đồng bộ** và lưu link. Nếu mọi thiết bị đều đã đăng xuất, quản trị viên cần xác minh chủ tài khoản và hỗ trợ khôi phục quyền truy cập vào dữ liệu cũ.
3. Import kho mã vào Vercel. Chọn thư mục gốc chứa `package.json`, preset **Vite**, lệnh build `npm run build` và output `dist`. Trong **Environment Variables**, khai báo hai biến dưới đây cho môi trường muốn triển khai. Lấy giá trị từ hộp **Connect** hoặc mục **API Keys** của dự án Supabase. [Vite trên Vercel](https://vercel.com/docs/frameworks/frontend/vite)

   | Biến | Giá trị |
   |---|---|
   | `VITE_SUPABASE_URL` | Project URL, ví dụ `https://<project-ref>.supabase.co` |
   | `VITE_SUPABASE_PUBLISHABLE_KEY` | Publishable key dành cho trình duyệt. Khóa `anon` kiểu cũ cũng dùng được. Giữ khóa quản trị `service_role` và secret key ở phía máy chủ. |

4. Deploy trên Vercel. Dùng tên miền production cố định khi lấy link cho người học. Sau khi thay đổi biến môi trường, tạo deployment mới.
5. Trên thiết bị thứ nhất, vào **Tài khoản → Lấy link đồng bộ → Sao chép link**. Khi trạng thái hiện **Đã đồng bộ**, mở link trên trình duyệt khác để thấy cùng đề và tiếp tục bài đang làm. Ai giữ link đều có quyền xem và sửa dữ liệu của tài khoản. Link dùng lại được và không có ngày hết hạn. Để link tiếp tục hoạt động, cần duy trì tên miền và dữ liệu Supabase.

Để bật đồng bộ khi chạy local, sao chép `.env.example` thành `.env.local`, điền hai giá trị và khởi động lại Vite.

## Sử dụng

- **Ghi chú và đánh dấu câu.** Trong luyện tập, luyện thi, ôn câu sai hoặc xem kết quả, chọn **Ghi chú** tại câu muốn ghi. Dùng thanh công cụ để định dạng chữ hoặc tạo danh sách. Chọn **Công thức**, nhập LaTeX như `\frac{a}{b}`, xem trước và bấm **Chèn công thức**, sau đó **Lưu ghi chú**. Bấm vào công thức đã chèn để sửa. Xóa hết nội dung và lưu để bỏ ghi chú. Nút **Đánh dấu** bật hoặc tắt dấu sao của câu. Trong bảng chọn câu, chọn **Chỉ hiện câu đã đánh dấu** để tìm lại. Ghi chú và dấu sao gắn với câu của đề trên cùng thiết bị hoặc tài khoản đồng bộ, dùng lại được qua nhiều lượt làm.

- **Kho đề từ Google Sheets.** Trong [bảng Tổng hợp đề](https://docs.google.com/spreadsheets/d/1YFg_ZY1uqPjKds_6slPWhVf3ynVyNeONOldQZyYQsRo/edit), mỗi tab là một môn. Để thêm đề, chèn chip tệp Word hoặc dán liên kết Google Drive/Google Docs vào một ô của tab tương ứng. Với đề muốn mọi người làm trực tiếp, đặt quyền xem của cả bảng và tệp thành **Bất kỳ ai có đường liên kết → Người xem** và cho phép tải tệp. Web đọc danh sách khi mở và kiểm tra lại mỗi phút khi trang đang hiển thị. Đề xuất hiện trong **Thư viện đề** và **Quản lý đề**. Khi người học mở đề lần đầu, web đọc nội dung Word và lưu cùng bài làm trên thiết bị hoặc tài khoản đồng bộ. Nếu Drive yêu cầu quyền xem hoặc Word thiếu cấu trúc để chấm điểm, có thể bấm **Mở tệp gốc**. Đề đã lưu để học vẫn dùng được nếu sau này gỡ liên kết khỏi bảng.

- **Quản lý đề theo môn.** Sau khi chọn tệp Word, chọn môn có sẵn hoặc **Tạo môn mới**, rồi bấm **Lưu đề**. Môn ban đầu là **Chung**. Các đề đã nhập trước đây cũng nằm ở đây. Vào **Quản lý đề → Thư mục** để mở một môn, chọn đề để học hoặc **Chuyển môn**. Chế độ **Mạng lưới** hiển thị liên kết từ kho đề đến từng môn và từng đề. Bấm nút môn để mở thư mục, bấm nút đề để học. Các môn và cách phân đề được đồng bộ cùng tài khoản.

- **Chuỗi ngày học.** Thư viện hiển thị chuỗi hiện tại và kỷ lục trên tất cả các đề. Theo giờ Việt Nam, mỗi ngày có ít nhất một câu đã trả lời và nộp được tính một lần, dù đúng hay sai. Luyện tập và ôn câu sai ghi nhận lúc nộp câu. Luyện thi ghi nhận lúc nộp bài hoặc hết giờ. Chuỗi tính cả lịch sử đã lưu. Với câu luyện tập cũ chỉ có thời điểm chấm, ứng dụng dùng ngày chấm.

- **Nhập đề và tải mẫu.** Tải bản Word bằng **Tải đề mẫu**. Khi soạn đề, có thể đổi thứ tự các phần. Giữ tên dạng bài ở tiêu đề phần và ghi điểm tương ứng trong dòng cách chấm. Ca lâm sàng có thể gồm các ý tự luận a–d hoặc các câu trắc nghiệm đánh số như `61.1`, `61.2` với đáp án và điểm cho từng câu nhỏ. Nếu dãy số câu bị khuyết hoặc tổng điểm thực tế lệch với đầu đề, thư viện hiển thị chênh lệch sau khi nhập.
- **Từ đồng nghĩa.** Trong đáp án Word, phân tách các cách viết được chấp nhận cho cùng một ô bằng `|`. Cũng có thể sửa **Từ đồng nghĩa được chấp nhận** trong thư viện trước khi bắt đầu bài. Đề mẫu có sẵn một số cặp như “thẳng góc” và “vuông góc”. Web đối chiếu theo danh sách, chuẩn hóa chữ hoa, khoảng trắng, dấu gạch khoảng số và dấu thập phân.
- **Luyện tập.** Mỗi màn hiện một câu. Khi nộp câu, điểm bằng điểm nội dung nhân với `1 + 60 / (60 + số giây làm câu)`. Với câu điền từ, nếu một ô bị chấm sai nhưng câu trả lời đồng nghĩa với đáp án mẫu, tích **Chấp nhận đáp án tương đương** ngay dưới đáp án của ô đó. Bỏ tích để quay về điểm tự động. Lựa chọn được lưu riêng cho lượt làm này.
- **Luyện thi.** Chọn số phút trước khi bắt đầu. Bảng số câu chuyển đến từng câu trong toàn đề. Mở ảnh lớn tạm dừng đồng hồ ở cả hai chế độ. Khi hết giờ, ứng dụng nộp bài. Nếu đóng trình duyệt, hạn chót vẫn được lưu và được kiểm tra khi mở lại.
- **Ca lâm sàng.** Sau khi nộp, đối chiếu từng ý đã trả lời với đáp án mẫu và xác nhận điểm. Điểm toàn bài là điểm tạm tính cho đến khi hoàn tất bước này.
- **Câu sai.** Câu bỏ trống hoặc mới đúng một phần được gom theo đề, mỗi câu xuất hiện một lần. Làm lại đúng toàn bộ sẽ gỡ câu khỏi danh sách.
- **Đồng bộ.** Khi tạo tài khoản bằng nút lấy link lần đầu, các đề đã nhập và bài làm trên trình duyệt đó được đưa vào tài khoản. Mở một link có sẵn sẽ chuyển sang tài khoản của link. Nếu còn bài cục bộ riêng, bạn có thể chọn **Chép bài trên thiết bị vào tài khoản**. Những lần sau, trình duyệt tự mở lại tài khoản đã dùng. Ứng dụng lưu thay đổi trên thiết bị trước và đồng bộ khi có mạng. Khi hai thiết bị sửa cùng một bài, bạn có thể chọn bản cần giữ.
