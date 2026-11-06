import { useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  Leaf,
  MapPin,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Sprout,
} from "lucide-react";
import { imageUrl, query } from "./api";
import type { Category, Page, PublicProduct } from "./types";
import {
  Badge,
  Empty,
  Field,
  formValues,
  label,
  money,
  Pagination,
  Resource,
  Title,
  useResource,
} from "./ui";

function ProduceArt() {
  return (
    <svg
      className="produce-art"
      viewBox="0 0 500 340"
      role="img"
      aria-label="Minh họa rau củ từ nông trại"
    >
      <defs>
        <linearGradient id="leaf" x2="1" y2="1">
          <stop stopColor="#789a52" />
          <stop offset="1" stopColor="#2e5f3e" />
        </linearGradient>
        <linearGradient id="tomato">
          <stop stopColor="#db6c4d" />
          <stop offset="1" stopColor="#b94933" />
        </linearGradient>
      </defs>
      <ellipse
        cx="270"
        cy="285"
        rx="180"
        ry="28"
        fill="#183d2c"
        opacity=".12"
      />
      <path d="M96 225L405 205 377 292 128 303Z" fill="#b68d59" />
      <path
        d="M111 249L398 230M120 276L388 257M160 226L174 299M237 216L245 298M325 209L322 294"
        stroke="#d6b786"
        strokeWidth="9"
      />
      <g fill="url(#leaf)">
        <ellipse
          cx="203"
          cy="135"
          rx="42"
          ry="88"
          transform="rotate(-32 203 135)"
        />
        <ellipse
          cx="145"
          cy="155"
          rx="32"
          ry="70"
          transform="rotate(-55 145 155)"
        />
        <ellipse
          cx="250"
          cy="122"
          rx="35"
          ry="93"
          transform="rotate(20 250 122)"
        />
        <ellipse
          cx="280"
          cy="168"
          rx="50"
          ry="68"
          transform="rotate(45 280 168)"
        />
      </g>
      <g stroke="#b6c28a" strokeWidth="2" fill="none">
        <path d="M224 236L176 75M227 231L264 46M226 229L103 125M227 233L323 124" />
      </g>
      <path d="M328 218Q348 142 389 102Q415 160 347 232Z" fill="#dd9952" />
      <path
        d="M389 104Q355 72 373 58M389 104Q400 59 417 71M389 104Q422 83 432 94"
        stroke="#6c834b"
        strokeWidth="10"
        fill="none"
        strokeLinecap="round"
      />
      <g fill="url(#tomato)">
        <circle cx="274" cy="229" r="39" />
        <circle cx="352" cy="240" r="34" />
      </g>
      <g fill="#3f633c">
        <path d="M273 197l-17-16 18 6 10-13-2 17 16 7-19-1-7 15Z" />
        <path d="M352 211l-13-10 14 3 7-11 1 13 14 4-16 2-5 10Z" />
      </g>
      <g fill="#c6ca86">
        <ellipse cx="166" cy="228" rx="40" ry="33" />
        <ellipse
          cx="166"
          cy="228"
          rx="28"
          ry="27"
          stroke="#99aa68"
          strokeWidth="2"
        />
        <path
          d="M166 200Q139 225 166 254Q192 229 166 200Z"
          stroke="#99aa68"
          strokeWidth="2"
        />
      </g>
      <circle cx="426" cy="168" r="4" fill="#a8b783" />
      <circle cx="107" cy="76" r="5" fill="#a8b783" />
      <path d="M422 57v18m-9-9h18" stroke="#a8b783" strokeWidth="2" />
    </svg>
  );
}
function ProductPhoto({
  product,
  className = "",
}: {
  product: PublicProduct;
  className?: string;
}) {
  const [broken, setBroken] = useState(false);
  const main = product.images.find((i) => i.isMain) || product.images[0];
  return (
    <div className={`product-photo ${className}`}>
      {main?.url && !broken ? (
        <img
          src={imageUrl(main.url)}
          alt={main.altText || product.name}
          loading="lazy"
          onError={() => setBroken(true)}
        />
      ) : (
        <div className="image-placeholder">
          <Sprout size={48} />
          <span>{main ? "Ảnh chưa khả dụng" : "Chưa có ảnh sản phẩm"}</span>
        </div>
      )}
    </div>
  );
}
export function Catalog() {
  const [filters, setFilters] = useState<Record<string, string | number>>({
    page: 1,
    limit: 12,
    sort: "newest",
  });
  const categories = useResource<Category[]>("/categories");
  const products = useResource<Page<PublicProduct>>(
    `/products${query(filters)}`,
  );
  const update = (v: Record<string, string | number>) =>
    setFilters((f) => ({ ...f, ...v, page: 1 }));
  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">
            <span className="live-dot" /> KẾT NỐI GIÁ TRỊ NÔNG SẢN
          </p>
          <h1>
            Nguồn nông sản tốt.
            <br />
            <em>Khởi đầu hợp tác bền lâu.</em>
          </h1>
          <p>
            Tìm nguồn hàng từ nhà cung cấp đã được xét duyệt.
            <br />
            Thông tin rõ ràng, kết nối an tâm.
          </p>
          <button
            className="primary"
            onClick={() =>
              document
                .getElementById("catalog")
                ?.scrollIntoView({ behavior: "smooth" })
            }
          >
            Khám phá nông sản <ArrowUpRight size={18} />
          </button>
          <div className="hero-proof">
            <span>
              <ShieldCheck size={17} /> Nhà cung cấp đã duyệt
            </span>
            <span>
              <Leaf size={17} /> Thông tin minh bạch
            </span>
          </div>
        </div>
        <div className="hero-visual">
          <div className="orbit" />
          <ProduceArt />
          <div className="floating-note">
            <CheckCircle2 size={20} />
            <div>
              Từ nguồn gốc rõ ràng<small>Đến những hợp tác vững bền</small>
            </div>
          </div>
          <span className="vertical-note">
            GROWN WITH CARE · CONNECTED WITH TRUST
          </span>
        </div>
      </section>
      <div className="value-strip">
        <span>
          <Sprout size={20} /> Nông sản từ gốc
        </span>
        <i />
        <span>
          <ShieldCheck size={20} /> Đối tác được xác minh
        </span>
        <i />
        <span>
          <MapPin size={20} /> Kết nối vùng miền
        </span>
        <i />
        <a href="#/register">
          Trở thành đối tác <ArrowRight size={16} />
        </a>
      </div>
      <section id="catalog" className="catalog-section">
        <Title
          eyebrow="KHÁM PHÁ NGUỒN HÀNG"
          title="Nông sản dành cho bạn"
          sub="Chọn nguồn hàng phù hợp cho nhu cầu của bạn."
        />
        <div className="category-tabs">
          <button
            className={!filters.categoryId ? "active" : ""}
            onClick={() => update({ categoryId: "" })}
          >
            <Leaf size={16} /> Tất cả nông sản
          </button>
          {categories.data?.map((c) => (
            <button
              key={c.id}
              className={filters.categoryId === c.id ? "active" : ""}
              onClick={() => update({ categoryId: c.id })}
            >
              {c.name}
            </button>
          ))}
        </div>
        {categories.error ? (
          <Resource resource={categories}>{() => null}</Resource>
        ) : null}
        <form
          className="catalog-filters"
          onSubmit={(e) => update(formValues(e))}
        >
          <div className="search-field">
            <Search size={19} />
            <input
              aria-label="Tìm nông sản"
              name="search"
              placeholder="Bạn đang tìm nông sản gì?"
              defaultValue={filters.search || ""}
            />
          </div>
          <input
            name="province"
            aria-label="Tỉnh thành"
            placeholder="Tỉnh / thành phố"
          />
          <select name="availability" aria-label="Tình trạng hàng">
            <option value="">Mọi tình trạng</option>
            <option value="IN_STOCK">Có sẵn</option>
            <option value="PREORDER_AVAILABLE">Nhận đặt trước</option>
            <option value="OUT_OF_STOCK">Hết hàng</option>
          </select>
          <input
            name="minPrice"
            type="number"
            min="0"
            step="1"
            aria-label="Giá từ"
            placeholder="Giá từ (₫)"
          />
          <input
            name="maxPrice"
            type="number"
            min="0"
            step="1"
            aria-label="Giá đến"
            placeholder="Giá đến (₫)"
          />
          <button className="secondary">
            <SlidersHorizontal size={16} /> Lọc
          </button>
        </form>
        <div className="results-bar">
          <span>
            {products.data ? (
              <>
                <strong>{products.data.pagination.total}</strong> sản phẩm
              </>
            ) : (
              "Nguồn hàng trên Kaggri"
            )}
          </span>
          <label>
            Sắp xếp:{" "}
            <select
              aria-label="Sắp xếp"
              value={filters.sort}
              onChange={(e) => update({ sort: e.target.value })}
            >
              <option value="newest">Mới nhất</option>
              <option value="priceAsc">Giá tăng dần</option>
              <option value="priceDesc">Giá giảm dần</option>
            </select>
          </label>
        </div>
        <Resource resource={products}>
          {(data) => (
            <>
              {data.items.length ? (
                <div className="product-grid">
                  {data.items.map((p) => (
                    <a
                      className="product-card"
                      href={`#/products/${p.slug}`}
                      key={p.id}
                    >
                      <ProductPhoto product={p} />
                      <div className="card-body">
                        <div className="card-topline">
                          <span>{p.category?.name}</span>
                          <Badge
                            value={p.inventory.availability || "OUT_OF_STOCK"}
                          />
                        </div>
                        <h3>{p.name}</h3>
                        <p className="product-origin">
                          <MapPin size={13} />{" "}
                          {p.originProvince ||
                            p.vendor.province ||
                            "Chưa có xuất xứ"}
                        </p>
                        <div className="product-price">
                          {money(p.unitPriceVnd)}
                          <span> / {label(p.saleUnit)}</span>
                        </div>
                        <p className="minimum">
                          Tối thiểu {p.minimumOrderQuantity} {label(p.saleUnit)}
                        </p>
                        <div className="card-vendor">
                          <span>
                            <ShieldCheck size={14} />{" "}
                            {p.vendor.displayName || "Nhà cung cấp"}
                          </span>
                          <ArrowUpRight size={18} />
                        </div>
                      </div>
                    </a>
                  ))}
                </div>
              ) : (
                <Empty title="Chưa tìm thấy nông sản phù hợp">
                  Thử thay đổi từ khóa hoặc bộ lọc để tìm nguồn hàng khác.
                </Empty>
              )}
              <Pagination
                data={data.pagination}
                onPage={(page) => setFilters((f) => ({ ...f, page }))}
              />
            </>
          )}
        </Resource>
      </section>
      <section className="partner-banner">
        <div>
          <p className="eyebrow">CÙNG KAGGRI PHÁT TRIỂN</p>
          <h2>
            Nguồn hàng của bạn.
            <br />
            Cơ hội kết nối mới.
          </h2>
          <p>Đưa nông sản đến gần hơn với những người đang cần.</p>
        </div>
        <a href="#/register" className="primary light">
          Đăng ký nhà cung cấp <ArrowUpRight size={18} />
        </a>
      </section>
    </>
  );
}
export function ProductDetail({ slug }: { slug: string }) {
  const resource = useResource<PublicProduct>(
    `/products/${encodeURIComponent(slug)}`,
  );
  const [selected, setSelected] = useState(0);
  const [failedImages, setFailedImages] = useState<string[]>([]);
  return (
    <>
      <a className="back-link" href="#/">
        ← Tất cả nông sản
      </a>
      <Resource resource={resource}>
        {(p) => (
          <>
            <div className="product-detail">
              <section>
                <div className="detail-image">
                  {p.images[selected]?.url &&
                  !failedImages.includes(p.images[selected].id) ? (
                    <img
                      src={imageUrl(p.images[selected].url)}
                      alt={p.images[selected].altText || p.name}
                      onError={() =>
                        setFailedImages((ids) => [
                          ...ids,
                          p.images[selected].id,
                        ])
                      }
                    />
                  ) : (
                    <div className="image-placeholder">
                      <Sprout size={80} />
                      <span>
                        {p.images[selected]
                          ? "Ảnh chưa khả dụng"
                          : "Chưa có ảnh sản phẩm"}
                      </span>
                    </div>
                  )}
                </div>
                <div className="thumbnails">
                  {p.images.map((i, n) => (
                    <button
                      aria-label={`Xem ảnh ${n + 1}`}
                      className={n === selected ? "selected" : ""}
                      key={i.id}
                      onClick={() => setSelected(n)}
                    >
                      <img src={imageUrl(i.url)} alt={i.altText || p.name} />
                    </button>
                  ))}
                </div>
              </section>
              <section className="detail-copy">
                <p className="eyebrow">
                  {p.category?.name} · {p.sku}
                </p>
                <h1>{p.name}</h1>
                <Badge value={p.inventory.availability || "OUT_OF_STOCK"} />
                <p className="detail-price">
                  {money(p.unitPriceVnd)} <span>/ {label(p.saleUnit)}</span>
                </p>
                <div className="spec-grid">
                  <div>
                    <small>Đơn hàng tối thiểu</small>
                    <strong>
                      {p.minimumOrderQuantity} {label(p.saleUnit)}
                    </strong>
                  </div>
                  <div>
                    <small>Số lượng khả dụng</small>
                    <strong>
                      {p.inventory.availableQuantity ?? 0} {label(p.saleUnit)}
                    </strong>
                  </div>
                  <div>
                    <small>Xuất xứ</small>
                    <strong>{p.originProvince || "Chưa cập nhật"}</strong>
                  </div>
                  <div>
                    <small>Đặt trước</small>
                    <strong>
                      {p.preorderEnabled
                        ? `${p.preorderLeadDays} ngày chuẩn bị`
                        : "Không áp dụng"}
                    </strong>
                  </div>
                </div>
                <div className="vendor-note">
                  <ShieldCheck size={24} />
                  <div>
                    <strong>{p.vendor.displayName}</strong>
                    <p>Nhà cung cấp đã được xét duyệt trên Kaggri.</p>
                  </div>
                </div>
                <div className="notice">
                  Tham khảo thông tin nguồn hàng và đánh giá nhà cung cấp để tìm
                  đối tác phù hợp với nhu cầu của bạn.
                </div>
              </section>
            </div>
            <section className="panel">
              <h2>Thông tin nông sản</h2>
              <p className="preserve-lines">{p.description}</p>
              <div className="spec-grid">
                {[
                  ["Giống", p.variety],
                  ["Phân hạng", p.grade],
                  ["Đóng gói", p.packagingDescription],
                  ["Bảo quản", p.storageCondition],
                  [
                    "Hạn sử dụng",
                    p.shelfLifeDays ? `${p.shelfLifeDays} ngày` : "",
                  ],
                ].map(
                  ([k, v]) =>
                    v && (
                      <Field label={k!} key={k}>
                        <span>{v}</span>
                      </Field>
                    ),
                )}
              </div>
              {!p.certificationVerified && (
                <p className="muted">
                  Các tuyên bố chứng nhận sản phẩm chưa được xác minh độc lập.
                </p>
              )}
            </section>
          </>
        )}
      </Resource>
    </>
  );
}
