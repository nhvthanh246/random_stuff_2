# Sổ ôn tập

Web LMS tiếng Việt dùng Vite, IndexedDB và Supabase. Bạn có thể làm đề mẫu ngay khi mở web hoặc nhập tệp Word cùng cấu trúc. Đề, hình, từ đồng nghĩa, bài đang làm, kết quả và câu sai được lưu theo người học.

## Chạy trên máy

Dùng Node.js 22.12 trở lên. Từ thư mục dự án, chạy `npm ci` rồi `npm run dev`. Mở địa chỉ Vite in ra trong terminal. Chạy `npm run build` để tạo bản triển khai trong `dist`, hoặc `npm run preview` để xem bản build.

## Triển khai trên Vercel và bật đồng bộ

1. Tạo một dự án Supabase. Mở **SQL Editor** và chạy toàn bộ [migration đồng bộ](supabase/migrations/001_study_sync.sql). Bảng dữ liệu có chính sách đọc theo tài khoản. Hàm ghi kiểm tra người đăng nhập và phiên bản dữ liệu.
2. Trong Supabase **Authentication**, bật đăng nhập bằng email và cho phép người dùng mới đăng ký nếu muốn người học tự tạo tài khoản. Ứng dụng gửi liên kết đăng nhập qua email. Để gửi cho người học ngoài nhóm quản trị dự án, cấu hình máy chủ SMTP cho Supabase. [Hướng dẫn email đăng nhập](https://supabase.com/docs/guides/auth/auth-email-passwordless) · [Thiết lập SMTP](https://supabase.com/docs/guides/auth/auth-smtp)
3. Import kho mã vào Vercel. Chọn thư mục gốc chứa `package.json`, preset **Vite**, lệnh build `npm run build` và output `dist`. Trong **Environment Variables**, khai báo hai biến dưới đây cho môi trường muốn triển khai. Lấy giá trị từ hộp **Connect** hoặc mục **API Keys** của dự án Supabase. [Vite trên Vercel](https://vercel.com/docs/frameworks/frontend/vite)

   | Biến | Giá trị |
   |---|---|
   | `VITE_SUPABASE_URL` | Project URL, ví dụ `https://<project-ref>.supabase.co` |
   | `VITE_SUPABASE_PUBLISHABLE_KEY` | Publishable key dành cho trình duyệt. Khóa `anon` kiểu cũ cũng dùng được. Giữ khóa quản trị `service_role` và secret key ở phía máy chủ. |

4. Deploy trên Vercel, sau đó đặt **Site URL** trong Supabase **Authentication → URL Configuration** thành địa chỉ HTTPS của web. Cho phép địa chỉ chuyển hướng `https://<tên-miền-của-bạn>/`. Thêm địa chỉ preview cụ thể nếu cần đăng nhập trên bản preview. Sau khi thay đổi biến môi trường Vercel, tạo deployment mới.
5. Mở **Tài khoản**, nhập email và mở liên kết trên chính thiết bị đang đăng nhập. Làm tương tự trên thiết bị thứ hai với cùng email. Bắt đầu bài trên thiết bị thứ nhất, kiểm tra trạng thái **Đã đồng bộ**, rồi mở **Thư viện đề → Bài đã bắt đầu → Tiếp tục** trên thiết bị thứ hai.

Để bật đồng bộ khi chạy local, sao chép `.env.example` thành `.env.local`, điền hai giá trị và khởi động lại Vite. Cho phép địa chỉ local của Vite trong cấu hình redirect của Supabase.

## Sử dụng

- **Chuỗi ngày học.** Thư viện hiển thị chuỗi hiện tại và kỷ lục trên tất cả các đề. Theo giờ Việt Nam, mỗi ngày có ít nhất một câu đã trả lời và nộp được tính một lần, dù đúng hay sai. Luyện tập và ôn câu sai ghi nhận lúc nộp câu. Luyện thi ghi nhận lúc nộp bài hoặc hết giờ. Chuỗi tính cả lịch sử đã lưu. Với câu luyện tập cũ chỉ có thời điểm chấm, ứng dụng dùng ngày chấm.

- **Nhập đề và tải mẫu.** Tải bản Word bằng **Tải đề mẫu**. Khi soạn đề, có thể đổi thứ tự các phần. Giữ tên dạng bài ở tiêu đề phần và ghi điểm tương ứng trong dòng cách chấm. Ca lâm sàng có thể gồm các ý tự luận a–d hoặc các câu trắc nghiệm đánh số như `61.1`, `61.2` với đáp án và điểm cho từng câu nhỏ. Nếu dãy số câu bị khuyết hoặc tổng điểm thực tế lệch với đầu đề, thư viện hiển thị chênh lệch sau khi nhập.
- **Từ đồng nghĩa.** Trong đáp án Word, phân tách các cách viết được chấp nhận cho cùng một ô bằng `|`. Cũng có thể sửa **Từ đồng nghĩa được chấp nhận** trong thư viện trước khi bắt đầu bài. Đề mẫu có sẵn một số cặp như “thẳng góc” và “vuông góc”. Web đối chiếu theo danh sách, chuẩn hóa chữ hoa, khoảng trắng, dấu gạch khoảng số và dấu thập phân.
- **Luyện tập.** Mỗi màn hiện một câu. Khi nộp câu, điểm bằng điểm nội dung nhân với `1 + 60 / (60 + số giây làm câu)`. Xem lại câu đã nộp sẽ hiện đáp án và điểm đã chấm.
- **Luyện thi.** Chọn số phút trước khi bắt đầu. Bảng số câu chuyển đến từng câu trong toàn đề. Mở ảnh lớn tạm dừng đồng hồ ở cả hai chế độ. Khi hết giờ, ứng dụng nộp bài. Nếu đóng trình duyệt, hạn chót vẫn được lưu và được kiểm tra khi mở lại.
- **Ca lâm sàng.** Sau khi nộp, đối chiếu từng ý đã trả lời với đáp án mẫu và xác nhận điểm. Điểm toàn bài là điểm tạm tính cho đến khi hoàn tất bước này.
- **Câu sai.** Câu bỏ trống hoặc mới đúng một phần được gom theo đề, mỗi câu xuất hiện một lần. Làm lại đúng toàn bộ sẽ gỡ câu khỏi danh sách.
- **Đồng bộ.** Trước khi đăng nhập, bài làm nằm trên trình duyệt hiện tại. Trong **Tài khoản**, chọn **Chép bài trên thiết bị vào tài khoản** để đưa các mục chưa có lên tài khoản. Sau khi đăng nhập, ứng dụng lưu thay đổi trên thiết bị trước và đồng bộ khi có mạng. Khi hai thiết bị sửa cùng một bài dựa trên hai bản khác nhau, web hiển thị lựa chọn giữ bản thiết bị hoặc lấy bản tài khoản.
