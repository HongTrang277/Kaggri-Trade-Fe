# Rà soát catalog — 07/11/2026

## Nguyên nhân và thay đổi

- API có 9 danh mục. Khối khám phá cũ viết cứng 5 ô, dùng tên không khớp API
  như “Rau ăn lá”, “Củ quả”; một số nút chỉ lọc `all`. Nay hiển thị đủ danh mục
  API, có số sản phẩm và nút cuộn trái/phải, hỗ trợ vuốt trên mobile.
- FE cũ chỉ tải 20 sản phẩm mới nhất và lọc trên 20 sản phẩm này. API sắp xếp
  theo ngày tạo, trong khi dữ liệu được nhập theo nhóm. Vì vậy trang đầu chủ yếu
  là cây cảnh/Cần Thơ, khiến các danh mục khác tưởng như không có hàng.
- API công khai hiện có 228 sản phẩm (không phải toàn bộ sản phẩm trong DB):

| Danh mục | Sản phẩm công khai |
|---|---:|
| Rau củ | 42 |
| Trái cây | 12 |
| Gạo và ngũ cốc | 24 |
| Nấm | 19 |
| Gia vị | 29 |
| Nông sản khô | 15 |
| Hoa và cây trồng | 30 |
| Trà và cà phê | 49 |
| Phụ phẩm nông nghiệp | 8 |

Nguồn gốc trong API: Cần Thơ 45, Đắk Lắk 45, Lâm Đồng 45, Đà Nẵng 45,
Hà Nội 48. Đây là dữ liệu fixture demo, không phải nguồn hàng thật đã xác minh.

Hiện FE đọc đủ các trang public (100 sản phẩm/request), lọc trên toàn bộ kết quả,
render 12 card/trang. Mặc định xen kẽ danh mục và ưu tiên phân bố tỉnh/thành;
người dùng có thể đổi sang sắp xếp giá/tồn kho. Cách đọc toàn bộ public catalog
phù hợp quy mô demo 228 sản phẩm; khi dữ liệu lớn cần đưa cách xếp đa dạng và
các thống kê về server, dùng phân trang/lọc server thay vì tải toàn bộ public.

Khối “Lựa chọn nhỏ. Ý nghĩa lớn” đã thay bằng “Tìm nguồn hàng cho đơn sỉ”,
có lựa chọn rau củ, trái cây và hàng sẵn có. Khối cũ có nút câu chuyện chưa nối
hành động. Nội dung mới đưa người mua đến bộ lọc có tác dụng.

## Card: đúng, sai và giới hạn

| Thông tin | Đánh giá |
|---|---|
| Tên, giá/đơn vị, MOQ, tồn khả dụng, tên người bán | Lấy API thật; dữ liệu bên trong vẫn là demo |
| Xuất xứ Cần Thơ | Đúng với những sản phẩm trang đầu cũ; cách chọn trang đầu gây cảm giác mọi sản phẩm cùng tỉnh |
| Badge VietGAP mặc định, mô tả kiểm định/giao lạnh toàn sàn | Không có dữ liệu chứng minh; đã bỏ khỏi card/phần mô tả catalog và cam kết trên header |
| “Giá theo bậc” | BE hiện không trả bậc giá cho catalog, FE tự tạo một bậc từ MOQ/giá đơn vị; card mới ghi giá theo đơn vị, không quảng cáo giảm giá theo bậc |
| ID Vendor | Trước đây API public thiếu; đã bổ sung vendorId và vendor.id cho bộ lọc/ngóm giỏ, có regression test |
| Ảnh | URL từ dữ liệu nguồn; hiển thị được không đồng nghĩa nội dung ảnh khớp tên sản phẩm. Cần rà soát nguồn ảnh riêng, chưa sửa hàng loạt DB |
| Mua ngay | Thêm MOQ vào giỏ local và mở checkout hiện có. Chưa tạo đơn/thanh toán thật trên BE |

Card mới ưu tiên ảnh cùng tỷ lệ, tên, giá/đơn vị, xuất xứ, MOQ, tồn kho và hai
nút Thêm vào giỏ/Mua ngay. Khi không đủ MOQ và không cho preorder, nút mua bị
khóa; nếu cho preorder, ghi rõ nhận đặt trước.

## UI nào nối API?

| Khu vực | Kết nối |
|---|---|
| Đăng nhập/đăng ký, refresh, logout | Gọi API auth; đã kiểm tra đăng nhập ba vai trò, chưa kiểm thử mọi nhánh lỗi |
| Hồ sơ | Service GET/PATCH users/me; phần hạn mức tín dụng còn ghi cứng |
| Danh mục, số lượng theo danh mục, sản phẩm, ảnh, chi tiết, nguồn gốc, giá, tồn | Dữ liệu API public; lọc/sort/phân trang UI thực hiện phía FE |
| Hero, lợi ích, footer | Nội dung tĩnh; không có API nội dung |
| Thông báo header | Nội dung mẫu; chưa nối notifications API |
| Giỏ hàng | Storage trình duyệt, có dữ liệu mẫu; thêm hàng từ catalog thật vào giỏ local; nút refresh stock có gọi API nhưng dùng ID trong khi detail BE nhận slug, cần tích hợp lại |
| Checkout, phương thức thanh toán, đơn mua | Mock/storage, chưa nối cart/quote/checkout/order/payment BE; không thực hiện thanh toán dựa trên UI này |
| Đơn định kỳ, tranh chấp Buyer | Mock/storage |
| Vendor sản phẩm, onboarding, selling eligibility | Có service API; đã kiểm tra GET trả 200, chưa xác minh toàn bộ thao tác ghi |
| Vendor đơn hàng/nguồn cung/đối soát | Chủ yếu fixture/storage |
| Admin KYC, danh mục | Có API, GET đã kiểm tra; các thao tác ghi chưa kiểm tra toàn bộ |
| Admin moderation, báo cáo, giao dịch, hoàn tiền, đối soát, thông báo | Còn nhiều fixture; không suy ra đã tích hợp từ tên màn |

Không đưa nhãn kỹ thuật API/mock lên các bước mua hàng. Bảng này dùng để đánh
giá tiến độ tích hợp. Chưa mở rộng checkout thật trong thay đổi này.

## Kiểm tra

Build FE/BE đạt, 123 test BE cũ đạt; test hồi quy vendorId trong catalog và detail
đạt (17 test ProductsService). Typecheck/lint BE đạt. Chrome desktop kiểm tra
đủ 9 danh mục, cuộn danh mục, trái cây, phân trang, bộ lọc Vendor, Mua ngay tới
checkout và không có pageerror. Kiểm tra thêm giao diện mobile 390px.

Frontend: http://127.0.0.1:4200/buyer/catalog. Backend demo:
http://localhost:3000/api/v1. Swagger: http://localhost:3000/api/docs.
Không commit/push/merge, không thay/reset dữ liệu neondb.
