import { useState } from "react";
import { ArrowRight, FileText, Package, Plus, Upload } from "lucide-react";
import { api, query, validateFile } from "./api";
import type {
  Adjustment,
  Category,
  Eligibility,
  Inventory,
  Page,
  Product,
  Revision,
} from "./types";
import {
  Badge,
  date,
  Empty,
  Field,
  formValues,
  History,
  label,
  money,
  Options,
  Pagination,
  Resource,
  Title,
  useMutation,
  useResource,
} from "./ui";

const revisionOf = (p: Product) => p.revisions[0] || p.publishedRevision;
const units = ["KG", "BAG", "BOX", "BUNCH", "PIECE"];
const reviewStatuses = [
  "DRAFT",
  "PENDING_REVIEW",
  "NEEDS_CHANGES",
  "APPROVED",
  "REJECTED",
];
export function ProductList({ admin = false }: { admin?: boolean }) {
  const [filters, setFilters] = useState<Record<string, string | number>>({
    page: 1,
    limit: 15,
  });
  const base = admin ? "/admin/products" : "/vendor/products";
  const resource = useResource<Page<Product>>(`${base}${query(filters)}`);
  const eligibility = useResource<Eligibility>(
    admin ? null : "/vendor/selling-eligibility",
  );
  return (
    <>
      <Title
        eyebrow={
          admin ? "QUẢN TRỊ · NÔNG SẢN" : "BƯỚC 03 · ĐƯA NÔNG SẢN LÊN KAGGRI"
        }
        title={admin ? "Xét duyệt sản phẩm" : "Sản phẩm của tôi"}
        sub={
          admin
            ? "Kiểm tra phiên bản và phê duyệt thông tin trước khi công khai."
            : "Quản lý sản phẩm, trạng thái duyệt và số lượng tồn kho."
        }
        action={
          !admin &&
          eligibility.data?.eligible && (
            <a className="primary" href="#/vendor/products/new">
              <Plus size={18} /> Thêm sản phẩm
            </a>
          )
        }
      />
      {!admin && eligibility.data && !eligibility.data.eligible && (
        <div className="notice">
          Bạn cần hoàn tất hồ sơ và ký thỏa thuận trước khi đăng hoặc cập nhật
          sản phẩm. <a href="#/vendor/overview">Xem điều kiện bán hàng →</a>
        </div>
      )}
      {eligibility.error ? (
        <Resource resource={eligibility}>{() => null}</Resource>
      ) : null}
      <form
        className="toolbar"
        onSubmit={(e) => setFilters({ ...formValues(e), page: 1, limit: 15 })}
      >
        <input
          name="search"
          placeholder="Tìm tên sản phẩm…"
          aria-label="Tìm sản phẩm"
        />
        <select name="reviewStatus" aria-label="Trạng thái duyệt">
          <Options values={reviewStatuses} empty="Tất cả trạng thái duyệt" />
        </select>
        <select name="visibility" aria-label="Trạng thái hiển thị">
          <Options
            values={["ACTIVE", "HIDDEN", "ARCHIVED"]}
            empty="Tất cả hiển thị"
          />
        </select>
        <button className="secondary">Lọc sản phẩm</button>
      </form>
      <Resource resource={resource}>
        {(data) => (
          <section className="panel table-panel">
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Sản phẩm</th>
                    <th>Giá bán</th>
                    <th>Tồn kho</th>
                    <th>Trạng thái duyệt</th>
                    <th>Hiển thị</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((p) => {
                    const r = revisionOf(p);
                    return (
                      <tr key={p.id}>
                        <td>
                          <div className="table-product">
                            <span className="product-mini">
                              <Package size={20} />
                            </span>
                            <div>
                              <strong>{r?.name || "Sản phẩm nháp"}</strong>
                              <small>
                                {p.sku} ·{" "}
                                {r?.category?.name || "Chưa có danh mục"}
                              </small>
                            </div>
                          </div>
                        </td>
                        <td>
                          {money(r?.unitPriceVnd || 0)}
                          <small>/ {label(r?.saleUnit)}</small>
                        </td>
                        <td>
                          {p.inventory?.onHandQuantity ?? "—"}
                          {p.inventory && (
                            <small>
                              Đã giữ: {p.inventory.reservedQuantity}
                            </small>
                          )}
                        </td>
                        <td>
                          <Badge value={r?.status || "DRAFT"} />
                        </td>
                        <td>
                          <Badge value={p.visibility} />
                        </td>
                        <td>
                          <a className="text-button" href={`#${base}/${p.id}`}>
                            {admin ? "Xét duyệt" : "Quản lý"} →
                          </a>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            {!data.items.length && (
              <Empty title="Chưa có sản phẩm phù hợp">
                Các sản phẩm sau khi tạo sẽ xuất hiện tại đây.
              </Empty>
            )}
            <Pagination
              data={data.pagination}
              onPage={(page) => setFilters((f) => ({ ...f, page }))}
            />
          </section>
        )}
      </Resource>
    </>
  );
}
export function ProductEditor({ id }: { id?: string }) {
  const categories = useResource<Category[]>("/categories");
  const resource = useResource<Product>(id ? `/vendor/products/${id}` : null);
  const eligibility = useResource<Eligibility>("/vendor/selling-eligibility");
  const mutation = useMutation();
  const render = (product?: Product) => {
    const r = product && revisionOf(product);
    const pending = product?.revisions.some(
      (v) => v.status === "PENDING_REVIEW",
    );
    const editable = !pending && !!eligibility.data?.eligible;
    const editableRevision = product?.revisions.find((v) =>
      ["DRAFT", "NEEDS_CHANGES"].includes(v.status),
    );
    return (
      <>
        <div className="two-column">
          <section className="panel">
            <div className="section-heading">
              <h2>Thông tin sản phẩm</h2>
              {r && <Badge value={r.status} />}
            </div>
            {pending && (
              <div className="notice">
                Phiên bản đang chờ xét duyệt. Bạn có thể xem thông tin nhưng
                chưa thể chỉnh sửa.
              </div>
            )}
            {product && !editableRevision && !pending && (
              <div className="notice">
                Lưu thay đổi sẽ tạo một phiên bản nháp mới. Thông tin đã công
                khai vẫn được giữ cho đến khi phiên bản mới được duyệt.
              </div>
            )}
            <form
              key={r?.id || "new"}
              onSubmit={(e) => {
                const v = formValues(e);
                void mutation.run(
                  async () => {
                    const payload = {
                      ...Object.fromEntries(
                        Object.entries(v).filter(
                          ([key]) => key !== "shelfLifeDays",
                        ),
                      ),
                      unitPriceVnd: Number(v.unitPriceVnd),
                      minimumOrderQuantity: Number(v.minimumOrderQuantity),
                      ...(v.shelfLifeDays
                        ? { shelfLifeDays: Number(v.shelfLifeDays) }
                        : id
                          ? { shelfLifeDays: null }
                          : {}),
                    };
                    if (id) {
                      await api(`/vendor/products/${id}`, "PATCH", payload);
                      resource.reload();
                    } else {
                      const p = await api<Product>(
                        "/vendor/products",
                        "POST",
                        payload,
                      );
                      window.location.hash = `/vendor/products/${p.id}`;
                    }
                  },
                  id ? "Đã lưu phiên bản nháp." : "Đã tạo sản phẩm nháp.",
                );
              }}
            >
              <fieldset disabled={!editable || mutation.busy}>
                <div className="form-grid">
                  <div className="span-all">
                    <Field label="Tên nông sản *">
                      <input
                        name="name"
                        required
                        maxLength={200}
                        defaultValue={r?.name || ""}
                        placeholder="Ví dụ: Bắp cải trắng Đà Lạt"
                      />
                    </Field>
                  </div>
                  <Field label="Danh mục *">
                    <select
                      name="categoryId"
                      defaultValue={r?.categoryId || ""}
                      required
                    >
                      <option value="" disabled>
                        Chọn danh mục
                      </option>
                      {categories.data?.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Đơn vị bán *">
                    <select name="saleUnit" defaultValue={r?.saleUnit || "KG"}>
                      <Options values={units} />
                    </select>
                  </Field>
                  <Field label="Giá bán (VND) *">
                    <input
                      name="unitPriceVnd"
                      type="number"
                      min={1}
                      max={2147483647}
                      step={1}
                      required
                      defaultValue={r?.unitPriceVnd}
                    />
                  </Field>
                  <Field
                    label="Số lượng đặt tối thiểu *"
                    hint="Đơn vị bao, thùng, bó, cái cần số lượng nguyên."
                  >
                    <input
                      name="minimumOrderQuantity"
                      type="number"
                      min={0.001}
                      step={0.001}
                      required
                      defaultValue={r?.minimumOrderQuantity || "1"}
                    />
                  </Field>
                  {[
                    ["originProvince", "Tỉnh / thành phố xuất xứ", 100],
                    ["originDistrict", "Quận / huyện xuất xứ", 100],
                    ["variety", "Giống", 150],
                    ["grade", "Phân hạng", 100],
                    ["packagingDescription", "Quy cách đóng gói", 500],
                    ["storageCondition", "Điều kiện bảo quản", 500],
                  ].map(([name, text, max]) => (
                    <Field key={name} label={String(text)}>
                      <input
                        name={String(name)}
                        maxLength={Number(max)}
                        defaultValue={String(r?.[name as keyof Revision] || "")}
                      />
                    </Field>
                  ))}
                  <Field label="Hạn sử dụng (ngày)">
                    <input
                      name="shelfLifeDays"
                      type="number"
                      min={1}
                      max={3650}
                      step={1}
                      defaultValue={r?.shelfLifeDays}
                    />
                  </Field>
                  <div className="span-all">
                    <Field label="Mô tả sản phẩm *">
                      <textarea
                        name="description"
                        required
                        maxLength={10000}
                        rows={6}
                        defaultValue={r?.description || ""}
                        placeholder="Đặc điểm nông sản, cách sử dụng, thông tin nguồn gốc…"
                      />
                    </Field>
                  </div>
                </div>
                {mutation.feedback}
                <button className="primary">
                  {mutation.busy ? "Đang lưu…" : "Lưu bản nháp"}
                </button>
              </fieldset>
            </form>
            {!editable && mutation.feedback}
          </section>
          <aside>
            <section className="panel">
              <h2>Ảnh sản phẩm</h2>
              <p className="muted">
                Tối đa 5 ảnh PNG/JPEG, mỗi ảnh 5 MB. Ảnh trong bản nháp chưa
                hiển thị công khai.
              </p>
              {r?.images.map((i) => (
                <div className="document-row" key={i.id}>
                  <FileText size={18} />
                  <div>
                    <strong>{i.altText || "Ảnh sản phẩm"}</strong>
                    <small>
                      {i.isMain ? "Ảnh chính" : `Thứ tự ${i.displayOrder}`}
                    </small>
                  </div>
                  {editableRevision?.images.some((e) => e.id === i.id) && (
                    <div className="row-actions">
                      <button
                        className="text-button"
                        disabled={mutation.busy || !editable}
                        onClick={() =>
                          void mutation.run(async () => {
                            await api(
                              `/vendor/products/${id}/images/${i.id}`,
                              "PATCH",
                              { isMain: true },
                            );
                            resource.reload();
                          }, "Đã cập nhật ảnh chính.")
                        }
                      >
                        Ảnh chính
                      </button>
                      <button
                        className="text-button danger"
                        disabled={mutation.busy || !editable}
                        onClick={() => {
                          if (window.confirm("Gỡ ảnh khỏi phiên bản nháp?"))
                            void mutation.run(async () => {
                              await api(
                                `/vendor/products/${id}/images/${i.id}`,
                                "DELETE",
                              );
                              resource.reload();
                            }, "Đã gỡ ảnh.");
                        }}
                      >
                        Gỡ
                      </button>
                    </div>
                  )}
                </div>
              ))}
              {id && editableRevision && editable && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const data = new FormData(e.currentTarget);
                    void mutation.run(async () => {
                      validateFile(data.get("file") as File, 5, [
                        "image/png",
                        "image/jpeg",
                      ]);
                      data.set("isMain", data.has("isMain") ? "true" : "false");
                      await api(`/vendor/products/${id}/images`, "POST", data);
                      resource.reload();
                    }, "Đã tải ảnh.");
                  }}
                >
                  <Field label="Chọn ảnh">
                    <input
                      name="file"
                      type="file"
                      accept=".jpg,.jpeg,.png"
                      required
                    />
                  </Field>
                  <Field label="Mô tả ảnh">
                    <input name="altText" maxLength={250} />
                  </Field>
                  <Field label="Thứ tự ảnh">
                    <input
                      name="displayOrder"
                      type="number"
                      min={0}
                      step={1}
                      defaultValue={r?.images.length || 0}
                    />
                  </Field>
                  <label className="checkbox-label">
                    <input
                      type="checkbox"
                      name="isMain"
                      defaultChecked={!r?.images.length}
                    />
                    Đặt làm ảnh chính
                  </label>
                  <button
                    className="secondary full"
                    disabled={
                      mutation.busy || editableRevision.images.length >= 5
                    }
                  >
                    <Upload size={16} /> Tải ảnh lên
                  </button>
                </form>
              )}
              {!id && (
                <p className="notice">
                  Lưu bản nháp để tải ảnh và quản lý tồn kho.
                </p>
              )}
            </section>
            {id && (
              <>
                <section className="panel">
                  <h3>Gửi sản phẩm xét duyệt</h3>
                  <p className="muted">
                    Lưu các thay đổi trước khi gửi. Phiên bản sẽ được khóa để
                    Admin kiểm tra.
                  </p>
                  <button
                    className="primary full"
                    disabled={!editableRevision || !editable || mutation.busy}
                    onClick={() =>
                      void mutation.run(async () => {
                        await api(`/vendor/products/${id}/submit`, "POST");
                        resource.reload();
                      }, "Đã gửi sản phẩm xét duyệt.")
                    }
                  >
                    Gửi xét duyệt <ArrowRight size={16} />
                  </button>
                  <a
                    href={`#/vendor/products/${id}/inventory`}
                    className="secondary full spaced"
                  >
                    <Package size={17} /> Quản lý tồn kho
                  </a>
                </section>
                <section className="panel">
                  <h3>Hiển thị sản phẩm</h3>
                  <form
                    onSubmit={(e) => {
                      const v = formValues(e);
                      void mutation.run(async () => {
                        await api(
                          `/vendor/products/${id}/visibility`,
                          "PATCH",
                          v,
                        );
                        resource.reload();
                      });
                    }}
                  >
                    <Field label="Trạng thái hiển thị">
                      <select
                        name="visibility"
                        defaultValue={product?.visibility}
                      >
                        <Options values={["ACTIVE", "HIDDEN", "ARCHIVED"]} />
                      </select>
                    </Field>
                    <button
                      className="secondary full"
                      disabled={mutation.busy || !eligibility.data?.eligible}
                    >
                      Cập nhật hiển thị
                    </button>
                  </form>
                </section>
              </>
            )}
          </aside>
        </div>
        {product && (
          <section className="panel">
            <h2>Phiên bản & lịch sử xét duyệt</h2>
            <div className="revision-list">
              {product.revisions.map((v) => (
                <div key={v.id}>
                  <strong>Phiên bản {v.revisionNumber}</strong>
                  <span>{v.name}</span>
                  <Badge value={v.status} />
                </div>
              ))}
            </div>
            <History items={product.reviews || []} />
          </section>
        )}
      </>
    );
  };
  return (
    <>
      <a className="back-link" href="#/vendor/products">
        ← Sản phẩm của tôi
      </a>
      <Title
        title={id ? "Quản lý sản phẩm" : "Thêm nông sản mới"}
        sub="Thông tin đầy đủ giúp người mua tìm đúng nguồn hàng."
      />
      <Resource resource={eligibility}>
        {(e) =>
          e.eligible ? null : (
            <div className="notice">
              Chưa đủ điều kiện bán hàng.{" "}
              <a href="#/vendor/overview">Hoàn thiện hồ sơ & thỏa thuận →</a>
            </div>
          )
        }
      </Resource>
      <Resource resource={categories}>
        {() =>
          id ? (
            <Resource resource={resource}>{(p) => render(p)}</Resource>
          ) : (
            render()
          )
        }
      </Resource>
    </>
  );
}
export function InventoryPage({ id }: { id: string }) {
  const resource = useResource<Inventory>(`/vendor/products/${id}/inventory`);
  const history = useResource<Adjustment[]>(
    `/vendor/products/${id}/inventory/history`,
  );
  const product = useResource<Product>(`/vendor/products/${id}`);
  const eligibility = useResource<Eligibility>("/vendor/selling-eligibility");
  const mutation = useMutation();
  const refresh = () => {
    resource.reload();
    history.reload();
    product.reload();
  };
  return (
    <>
      <a className="back-link" href={`#/vendor/products/${id}`}>
        ← Chi tiết sản phẩm
      </a>
      <Title
        eyebrow="QUẢN LÝ NGUỒN HÀNG"
        title="Tồn kho & đặt trước"
        sub={
          product.data
            ? revisionOf(product.data)?.name
            : "Theo dõi số lượng và ghi nhận mọi điều chỉnh."
        }
      />
      <Resource resource={resource}>
        {(i) => (
          <div className="stats-grid">
            {[
              ["Tồn thực tế", i.onHandQuantity],
              ["Đã giữ chỗ", i.reservedQuantity],
              ["Khả dụng", i.availableQuantity ?? 0],
            ].map(([k, v]) => (
              <div className="stat-card" key={k}>
                <p>{k}</p>
                <strong>
                  {v}
                  <small>
                    {" "}
                    {label(product.data && revisionOf(product.data)?.saleUnit)}
                  </small>
                </strong>
              </div>
            ))}
          </div>
        )}
      </Resource>
      <div className="two-column">
        <section className="panel">
          <h2>Điều chỉnh tồn kho</h2>
          <p className="muted">
            Nhập số dương để nhập thêm, số âm để xuất giảm. Tồn thực tế không
            được thấp hơn số lượng đã giữ chỗ.
          </p>
          <form
            onSubmit={(e) => {
              const v = formValues(e);
              const form = e.currentTarget;
              void mutation.run(async () => {
                if (!Number(v.changeQuantity))
                  throw new Error("Số lượng điều chỉnh phải khác 0.");
                await api(`/vendor/products/${id}/inventory`, "PATCH", {
                  ...v,
                  changeQuantity: Number(v.changeQuantity),
                });
                form.reset();
                refresh();
              }, "Đã điều chỉnh tồn kho.");
            }}
          >
            <Field label="Số lượng cộng / trừ">
              <input
                name="changeQuantity"
                type="number"
                step={
                  product.data && revisionOf(product.data)?.saleUnit !== "KG"
                    ? 1
                    : 0.001
                }
                required
                placeholder="Ví dụ: 100 hoặc -10"
              />
            </Field>
            <Field label="Lý do điều chỉnh">
              <textarea name="reason" required maxLength={500} rows={3} />
            </Field>
            {mutation.feedback}
            <button
              className="primary"
              disabled={mutation.busy || !eligibility.data?.eligible}
            >
              Xác nhận điều chỉnh
            </button>
          </form>
        </section>
        <section className="panel">
          <h2>Cấu hình đặt trước</h2>
          <Resource resource={product}>
            {(p) => (
              <form
                key={String(p.preorderEnabled) + p.preorderLeadDays}
                onSubmit={(e) => {
                  e.preventDefault();
                  const data = new FormData(e.currentTarget);
                  const enabled = data.has("preorderEnabled");
                  void mutation.run(async () => {
                    const days = Number(data.get("preorderLeadDays"));
                    if (
                      enabled &&
                      (!Number.isInteger(days) || days < 1 || days > 365)
                    )
                      throw new Error(
                        "Thời gian chuẩn bị cần từ 1 đến 365 ngày.",
                      );
                    await api(`/vendor/products/${id}/preorder`, "PATCH", {
                      preorderEnabled: enabled,
                      ...(enabled ? { preorderLeadDays: days } : {}),
                    });
                    refresh();
                  });
                }}
              >
                <p className="muted">
                  Cho phép nhận đặt trước khi hết hàng với thời gian chuẩn bị rõ
                  ràng.
                </p>
                <label className="checkbox-label">
                  <input
                    name="preorderEnabled"
                    type="checkbox"
                    defaultChecked={p.preorderEnabled}
                  />{" "}
                  Cho phép đặt trước
                </label>
                <Field label="Thời gian chuẩn bị (ngày)">
                  <input
                    name="preorderLeadDays"
                    type="number"
                    min={1}
                    max={365}
                    step={1}
                    defaultValue={p.preorderLeadDays || ""}
                  />
                </Field>
                <button
                  className="secondary"
                  disabled={mutation.busy || !eligibility.data?.eligible}
                >
                  Lưu cấu hình
                </button>
              </form>
            )}
          </Resource>
        </section>
      </div>
      <section className="panel table-panel">
        <h2 className="table-title">Lịch sử điều chỉnh</h2>
        <Resource resource={history}>
          {(items) =>
            items.length ? (
              <div className="table-scroll">
                <table>
                  <thead>
                    <tr>
                      <th>Thời điểm</th>
                      <th>Thay đổi</th>
                      <th>Trước → Sau</th>
                      <th>Lý do</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((i) => (
                      <tr key={i.id}>
                        <td>{date(i.createdAt)}</td>
                        <td
                          className={
                            Number(i.changeQuantity) > 0
                              ? "green-text"
                              : "danger"
                          }
                        >
                          {Number(i.changeQuantity) > 0 ? "+" : ""}
                          {i.changeQuantity}
                        </td>
                        <td>
                          {i.previousQuantity} → {i.newQuantity}
                        </td>
                        <td>{i.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty title="Chưa có điều chỉnh tồn kho" />
            )
          }
        </Resource>
      </section>
    </>
  );
}
export function AdminProductDetail({ id }: { id: string }) {
  const resource = useResource<Product>(`/admin/products/${id}`);
  const mutation = useMutation();
  const [selected, setSelected] = useState("");
  const [decision, setDecision] = useState("APPROVE");
  return (
    <>
      <a className="back-link" href="#/admin/products">
        ← Danh sách sản phẩm
      </a>
      <Title title="Kiểm tra & xét duyệt sản phẩm" />
      <Resource resource={resource}>
        {(p) => {
          const r =
            p.revisions.find((v) => v.id === selected) || p.revisions[0];
          return r ? (
            <div className="two-column">
              <section className="panel">
                <Field label="Chọn phiên bản">
                  <select
                    value={r.id}
                    onChange={(e) => setSelected(e.target.value)}
                  >
                    {p.revisions.map((v) => (
                      <option key={v.id} value={v.id}>
                        Phiên bản {v.revisionNumber} · {label(v.status)}
                      </option>
                    ))}
                  </select>
                </Field>
                <div className="section-heading">
                  <h2>{r.name}</h2>
                  <Badge value={r.status} />
                </div>
                <p className="preserve-lines">{r.description}</p>
                <div className="spec-grid">
                  {[
                    ["Mã SKU", p.sku],
                    ["Danh mục", r.category?.name],
                    ["Giá", `${money(r.unitPriceVnd)} / ${label(r.saleUnit)}`],
                    ["Tối thiểu", r.minimumOrderQuantity],
                    [
                      "Xuất xứ",
                      [r.originDistrict, r.originProvince]
                        .filter(Boolean)
                        .join(", "),
                    ],
                    ["Đóng gói", r.packagingDescription],
                    ["Bảo quản", r.storageCondition],
                    [
                      "Giống / phân hạng",
                      [r.variety, r.grade].filter(Boolean).join(" / "),
                    ],
                  ].map(([k, v]) => (
                    <Field label={k!} key={k}>
                      <span>{v || "—"}</span>
                    </Field>
                  ))}
                </div>
                <h3>Thông tin ảnh ({r.images.length})</h3>
                {r.images.map((i) => (
                  <p key={i.id}>
                    {i.altText || "Ảnh sản phẩm"} ·{" "}
                    {i.isMain ? "Ảnh chính" : `Thứ tự ${i.displayOrder}`}
                  </p>
                ))}
                <p className="notice">
                  Chưa thể xem trước ảnh của phiên bản đang chờ duyệt. Thông tin
                  ảnh được liệt kê ở trên để bạn đối chiếu.
                </p>
                <h3>Lịch sử xét duyệt</h3>
                <History items={p.reviews || []} />
              </section>
              <section className="panel align-start">
                <h2>Quyết định cho phiên bản {r.revisionNumber}</h2>
                {r.status === "PENDING_REVIEW" ? (
                  <form
                    onSubmit={(e) => {
                      const v = formValues(e);
                      void mutation.run(async () => {
                        await api(`/admin/products/${id}/decision`, "POST", {
                          revisionId: r.id,
                          decision,
                          ...(v.reason ? { reason: v.reason } : {}),
                        });
                        resource.reload();
                      }, "Đã ghi nhận quyết định sản phẩm.");
                    }}
                  >
                    <Field label="Quyết định">
                      <select
                        value={decision}
                        onChange={(e) => setDecision(e.target.value)}
                      >
                        <Options
                          values={["APPROVE", "NEEDS_CHANGES", "REJECT"]}
                        />
                      </select>
                    </Field>
                    <Field label="Lý do / nhận xét">
                      <textarea
                        name="reason"
                        required={decision !== "APPROVE"}
                        rows={4}
                        maxLength={2000}
                      />
                    </Field>
                    {mutation.feedback}
                    <button className="primary full" disabled={mutation.busy}>
                      Xác nhận quyết định
                    </button>
                  </form>
                ) : (
                  <>
                    <p className="muted">
                      Chỉ phiên bản đang chờ xét duyệt mới nhận quyết định.
                    </p>
                    {mutation.feedback}
                  </>
                )}
              </section>
            </div>
          ) : (
            <Empty title="Sản phẩm chưa có phiên bản" />
          );
        }}
      </Resource>
    </>
  );
}
export function Categories() {
  const resource = useResource<Category[]>("/categories");
  const mutation = useMutation();
  const [editing, setEditing] = useState<Category>();
  return (
    <>
      <Title
        eyebrow="QUẢN TRỊ · DANH MỤC"
        title="Danh mục nông sản"
        sub="Tạo và cập nhật các nhóm sản phẩm đang hoạt động."
      />
      <div className="two-column">
        <Resource resource={resource}>
          {(items) => (
            <section className="panel">
              <h2>Danh mục đang hoạt động</h2>
              {items.map((c) => (
                <div className="document-row" key={c.id}>
                  <Package size={20} />
                  <div>
                    <strong>{c.name}</strong>
                    <small>{c.slug}</small>
                  </div>
                  <button className="text-button" onClick={() => setEditing(c)}>
                    Chỉnh sửa
                  </button>
                </div>
              ))}
              {!items.length && <Empty title="Chưa có danh mục" />}
              <p className="muted">
                Danh sách hiển thị các danh mục đang hoạt động. Danh mục ngừng
                hoạt động sẽ không còn xuất hiện tại đây.
              </p>
            </section>
          )}
        </Resource>
        <section className="panel">
          <h2>{editing ? "Chỉnh sửa danh mục" : "Thêm danh mục"}</h2>
          <form
            key={editing?.id || "new"}
            onSubmit={(e) => {
              const v = formValues(e);
              const form = e.currentTarget;
              const data = new FormData(form);
              void mutation.run(async () => {
                await api(
                  `/admin/categories${editing ? `/${editing.id}` : ""}`,
                  editing ? "PATCH" : "POST",
                  {
                    name: v.name,
                    slug: v.slug,
                    description: v.description,
                    displayOrder: Number(v.displayOrder),
                    isActive: data.has("isActive"),
                  },
                );
                setEditing(undefined);
                form.reset();
                resource.reload();
              });
            }}
          >
            <Field label="Tên danh mục">
              <input
                name="name"
                defaultValue={editing?.name}
                required
                maxLength={120}
              />
            </Field>
            <Field
              label="Slug"
              hint="Chữ thường không dấu, phân cách bằng dấu gạch ngang."
            >
              <input
                name="slug"
                defaultValue={editing?.slug}
                required
                maxLength={140}
                pattern="[a-z0-9]+(-[a-z0-9]+)*"
              />
            </Field>
            <Field label="Mô tả">
              <textarea
                name="description"
                defaultValue={editing?.description || ""}
                maxLength={2000}
                rows={3}
              />
            </Field>
            <Field label="Thứ tự">
              <input
                name="displayOrder"
                type="number"
                step={1}
                defaultValue={editing?.displayOrder || 0}
              />
            </Field>
            <label className="checkbox-label">
              <input
                name="isActive"
                type="checkbox"
                defaultChecked={editing?.isActive ?? true}
              />
              Đang hoạt động
            </label>
            {mutation.feedback}
            <div className="button-row">
              <button className="primary" disabled={mutation.busy}>
                Lưu danh mục
              </button>
              {editing && (
                <button
                  type="button"
                  className="secondary"
                  onClick={() => setEditing(undefined)}
                >
                  Hủy chỉnh sửa
                </button>
              )}
            </div>
          </form>
        </section>
      </div>
    </>
  );
}
