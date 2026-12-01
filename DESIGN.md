# Sổ ôn tập

Người học chọn đề Word, luyện từng câu hoặc thi thử rồi làm lại các câu chưa đạt đủ điểm. Giao diện tiếng Việt dùng chung trên điện thoại và máy tính.

## Bố cục đã chọn

Phương án A đặt thông tin đề và cấu trúc bốn phần ở cột trái. Cột phải chứa chế độ, thời lượng và nút bắt đầu. Trên điện thoại, hai cột xếp theo chiều dọc. Nút tải mẫu và nhập Word nằm cùng tiêu đề thư viện.

Giao diện phẳng dùng nền xám nhạt, thẻ trắng, màu nhấn xanh đậm và font Inter với font hệ thống dự phòng. Màu và khoảng cách nằm trong `src/style.css`.

## Luồng

- **Nhập đề Word** → chọn môn có sẵn hoặc **Tạo môn mới** → **Lưu đề**. Trong **Quản lý đề**, người học chuyển giữa **Thư mục** và **Mạng lưới** để mở cùng một kho đề.

- **Thư viện đề** → **Nhập đề Word** hoặc chọn đề có sẵn → **Luyện tập** → **Nộp câu** → xem đáp án → **Câu tiếp theo**.
- **Thư viện đề** → **Luyện thi** → chọn số phút → làm bài → **Nộp bài** → xem kết quả và tự đối chiếu ca lâm sàng.
- **Câu sai** → **Làm lại** hoặc **Làm lại nhóm câu** → chấm từng câu theo luồng luyện tập.
- **Tài khoản** → **Lấy link đồng bộ** → mở link trên thiết bị khác → **Thư viện đề** → **Bài đã bắt đầu** → **Tiếp tục**.
