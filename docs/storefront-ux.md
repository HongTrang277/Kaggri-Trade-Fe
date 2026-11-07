# Cải tiến storefront — 07/11/2026

Phạm vi: header/footer dùng chung của Buyer, catalog, danh mục, card sản phẩm
và trạng thái giỏ mới. Giữ lại dữ liệu API, bộ lọc, phân trang và luồng mua hiện có.

- Bỏ thanh hotline/thông điệp, banner lớn và các khối lợi ích lặp lại.
- Header tập trung tìm kiếm, giỏ hàng và tài khoản; lịch mua và hỗ trợ đơn hàng
  nằm trong menu tài khoản. Ô tìm kiếm dùng được trên mobile và đồng bộ URL.
- Đưa sản phẩm vào màn hình đầu, bỏ lớp khung quanh bộ lọc và card.
- Danh mục thành một hàng có trạng thái đang chọn, số sản phẩm, cuộn và nút qua lại.
- Bộ lọc mở khi cần; chỉ còn một vị trí lọc danh mục và một ô tìm kiếm chính.
- Card dùng ảnh cùng tỷ lệ, tên, nhà vườn/xuất xứ, giá/đơn vị và số lượng.
  Giữ Mua ngay, thu gọn thêm giỏ thành nút có nhãn truy cập rõ ràng.
- Bỏ thông báo giả trên header và sản phẩm mẫu tự thêm vào giỏ mới. Giỏ đã lưu
  vẫn được giữ. Các màn đặt hàng/thanh toán/đơn mẫu có ghi chú bản thử.
- Bật event replay để giữ thao tác khi Angular hydrate; ưu tiên tải hai ảnh đầu.
- Không sửa backend hoặc dữ liệu database trong lượt thay đổi giao diện này.

Giới hạn: ảnh từ bộ dữ liệu demo chưa được xác minh có khớp từng sản phẩm.
Hiện ghi “Ảnh tham khảo” và có trạng thái khi ảnh lỗi; cần rà soát/chuẩn bị ảnh
đúng riêng. Checkout, thanh toán và đơn mua vẫn là bản giả lập phía FE.
Các màn Vendor/Admin và form chi tiết Buyer chưa được thiết kế lại toàn bộ.

Build FE đạt. Kiểm tra Chrome desktop/mobile gồm danh mục, tìm kiếm, lọc,
phân trang, giỏ và Mua ngay; xem kết quả kiểm tra trong phiên thực hiện.
