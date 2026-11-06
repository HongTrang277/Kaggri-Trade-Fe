import { useState } from "react";
import {
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  FileText,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { api, download, query, validateFile } from "./api";
import type {
  Agreement,
  Application,
  Eligibility,
  Page,
  Progress,
  SigningSession,
} from "./types";
import {
  Badge,
  date,
  Empty,
  Field,
  formValues,
  History,
  label,
  Options,
  Pagination,
  Resource,
  Title,
  useMutation,
  useResource,
} from "./ui";

const businessTypes = [
  "INDIVIDUAL_PRODUCER",
  "HOUSEHOLD_BUSINESS",
  "COOPERATIVE",
  "ENTERPRISE",
];
const documentTypes = [
  "BUSINESS_REGISTRATION",
  "TAX_REGISTRATION",
  "REPRESENTATIVE_ID",
  "FARM_OR_PRODUCER_EVIDENCE",
  "PRODUCT_CERTIFICATION",
  "OTHER",
];
const fields = [
  ["legalName", "Tên pháp lý", 200],
  ["displayName", "Tên hiển thị", 200],
  ["contactPhone", "Số điện thoại liên hệ", 32],
  ["businessAddress", "Địa chỉ kinh doanh", 500],
  ["province", "Tỉnh / thành phố", 100],
  ["district", "Quận / huyện", 100],
  ["representativeName", "Người đại diện", 150],
  ["representativePosition", "Chức vụ", 150],
  ["registrationNumber", "Số đăng ký kinh doanh", 100],
  ["taxCode", "Mã số thuế", 64],
] as const;
export function VendorOverview() {
  const eligibility = useResource<Eligibility>("/vendor/selling-eligibility");
  const progress = useResource<Progress>("/vendor/onboarding");
  return (
    <>
      <Title
        eyebrow="KHÔNG GIAN NHÀ CUNG CẤP"
        title="Cùng vun trồng cơ hội mới"
        sub="Hoàn thiện hồ sơ để bắt đầu đưa nông sản của bạn lên Kaggri."
      />
      <Resource resource={eligibility}>
        {(e) => (
          <div className={`eligibility-banner ${e.eligible ? "eligible" : ""}`}>
            <ShieldCheck size={35} />
            <div>
              <h2>
                {e.eligible
                  ? "Bạn đã sẵn sàng bán hàng"
                  : "Hoàn thiện điều kiện bán hàng"}
              </h2>
              <p>
                {e.eligible
                  ? "Hồ sơ được duyệt và thỏa thuận đã có hiệu lực."
                  : e.reasons.map(label).join(" · ")}
              </p>
            </div>
            <a
              className="secondary"
              href={e.eligible ? "#/vendor/products" : "#/vendor/onboarding"}
            >
              {e.eligible ? "Quản lý sản phẩm" : "Xem hồ sơ"}
              <ArrowRight size={16} />
            </a>
          </div>
        )}
      </Resource>
      <div className="steps-grid">
        {[
          {
            n: "01",
            icon: ClipboardCheck,
            title: "Hồ sơ nhà cung cấp",
            body: "Thông tin kinh doanh và giấy tờ xác minh.",
            href: "/vendor/onboarding",
          },
          {
            n: "02",
            icon: FileCheck2,
            title: "Thỏa thuận hợp tác",
            body: "Xem văn bản và hoàn tất chữ ký của bạn.",
            href: "/vendor/agreements",
          },
          {
            n: "03",
            icon: Upload,
            title: "Đăng bán nông sản",
            body: "Quản lý sản phẩm, ảnh và số lượng tồn kho.",
            href: "/vendor/products",
          },
        ].map((s) => (
          <a href={`#${s.href}`} className="step-card" key={s.n}>
            <div>
              <s.icon size={26} />
              <span>{s.n}</span>
            </div>
            <h3>{s.title}</h3>
            <p>{s.body}</p>
            <ArrowUp />
          </a>
        ))}
      </div>
      <Resource resource={progress}>
        {(p) => (
          <section className="panel">
            <h2>Tiến độ hồ sơ</h2>
            {p.application ? (
              <>
                <Badge value={p.application.status} />
                <h3>{p.application.displayName || p.application.legalName}</h3>
                <History items={p.application.reviews} />
              </>
            ) : (
              <Empty title="Bắt đầu bằng hồ sơ của bạn">
                Thông tin đầy đủ giúp quá trình xét duyệt thuận lợi hơn.
              </Empty>
            )}
          </section>
        )}
      </Resource>
    </>
  );
}
function ArrowUp() {
  return <ArrowRight size={18} />;
}
export function Onboarding() {
  const resource = useResource<Progress>("/vendor/onboarding");
  const mutation = useMutation();
  return (
    <>
      <Title
        eyebrow="BƯỚC 01 · XÁC MINH NHÀ CUNG CẤP"
        title="Hồ sơ đăng ký bán hàng"
        sub="Lưu thông tin, tải tài liệu và gửi hồ sơ để Kaggri xét duyệt."
      />
      <Resource resource={resource}>
        {(p) => {
          const a = p.application;
          const editable =
            !a || ["DRAFT", "NEEDS_INFORMATION"].includes(a.status);
          return (
            <div className="two-column">
              <section className="panel">
                <div className="section-heading">
                  <h2>Thông tin kinh doanh</h2>
                  {a && <Badge value={a.status} />}
                </div>
                {a?.status === "REJECTED" && (
                  <div className="notice">
                    <p>
                      Hồ sơ này đã bị từ chối. Bạn có thể tạo hồ sơ mới từ thông
                      tin hiện tại và tải lại các tài liệu xác minh.
                    </p>
                    <button
                      className="secondary"
                      disabled={mutation.busy}
                      onClick={() =>
                        void mutation.run(async () => {
                          const keys = [
                            "businessType",
                            ...fields.map(([name]) => name),
                            "businessDescription",
                          ] as const;
                          const draft = Object.fromEntries(
                            keys.map((key) => [key, a[key] || null]),
                          );
                          await api("/vendor/onboarding", "PATCH", draft);
                          resource.reload();
                        }, "Đã tạo hồ sơ nháp mới. Vui lòng kiểm tra thông tin và tải lại tài liệu.")
                      }
                    >
                      Tạo hồ sơ mới
                    </button>
                  </div>
                )}
                <form
                  key={a?.id || "new"}
                  onSubmit={(e) => {
                    const v = formValues(e);
                    void mutation.run(async () => {
                      await api(
                        "/vendor/onboarding",
                        "PATCH",
                        Object.fromEntries(
                          Object.entries(v).map(([key, value]) => [
                            key,
                            value === "" ? null : value,
                          ]),
                        ),
                      );
                      resource.reload();
                    });
                  }}
                >
                  <fieldset disabled={!editable || mutation.busy}>
                    <div className="form-grid">
                      <Field label="Loại hình kinh doanh">
                        <select
                          name="businessType"
                          defaultValue={a?.businessType || "HOUSEHOLD_BUSINESS"}
                        >
                          <Options values={businessTypes} />
                        </select>
                      </Field>
                      {fields.map(([name, text, max]) => (
                        <Field key={name} label={text}>
                          <input
                            name={name}
                            maxLength={max}
                            defaultValue={a?.[name] || ""}
                            {...(name === "contactPhone"
                              ? { type: "tel", pattern: "\\+?[1-9][0-9]{7,14}" }
                              : {})}
                          />
                        </Field>
                      ))}
                      <div className="span-all">
                        <Field label="Giới thiệu hoạt động kinh doanh">
                          <textarea
                            name="businessDescription"
                            rows={4}
                            maxLength={2000}
                            defaultValue={a?.businessDescription || ""}
                          />
                        </Field>
                      </div>
                    </div>
                    {editable && (
                      <button className="primary">Lưu hồ sơ nháp</button>
                    )}
                  </fieldset>
                </form>
                {!editable && (
                  <div className="notice">
                    Hồ sơ ở trạng thái {label(a?.status).toLowerCase()}. Bạn có
                    thể xem phản hồi xét duyệt bên dưới.
                  </div>
                )}
                <h3>Lịch sử xét duyệt</h3>
                <History items={a?.reviews || []} />
              </section>
              <aside>
                <section className="panel">
                  <h2>
                    <FileText size={20} /> Tài liệu xác minh
                  </h2>
                  <p className="muted">
                    PDF, PNG hoặc JPEG, tối đa 10 MB/tệp. Lưu hồ sơ trước khi
                    tải tài liệu.
                  </p>
                  {p.requiredDocuments.length > 0 && (
                    <div className="checklist">
                      {p.requiredDocuments.map((t) => (
                        <div key={t}>
                          <CheckCircle2
                            size={16}
                            className={
                              p.missingDocuments.includes(t)
                                ? "muted"
                                : "green-text"
                            }
                          />
                          <span>
                            {label(t)}
                            {p.missingDocuments.includes(t) && (
                              <small>Cần bổ sung</small>
                            )}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                  <div className="document-list">
                    {a?.documents.map((d) => (
                      <div key={d.id}>
                        <FileText size={18} />
                        <div>
                          <strong>{label(d.documentType)}</strong>
                          <small>
                            {d.originalFileName} · {label(d.verificationStatus)}
                          </small>
                          <button
                            className="text-button"
                            disabled={mutation.busy}
                            onClick={() =>
                              void mutation.run(
                                () =>
                                  download(
                                    `/vendor/onboarding/documents/${d.id}/download`,
                                    d.originalFileName,
                                  ),
                                "Đã tải tài liệu.",
                              )
                            }
                          >
                            Tải xuống
                          </button>
                          {editable && (
                            <button
                              className="text-button danger"
                              disabled={mutation.busy}
                              onClick={() => {
                                if (
                                  window.confirm(
                                    `Gỡ tài liệu ${d.originalFileName}?`,
                                  )
                                )
                                  void mutation.run(async () => {
                                    await api(
                                      `/vendor/onboarding/documents/${d.id}`,
                                      "DELETE",
                                    );
                                    resource.reload();
                                  }, "Đã gỡ tài liệu.");
                              }}
                            >
                              Gỡ
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                  {editable && a && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const form = e.currentTarget;
                        const data = new FormData(form);
                        void mutation.run(async () => {
                          validateFile(data.get("file") as File, 10, [
                            "application/pdf",
                            "image/png",
                            "image/jpeg",
                          ]);
                          for (const k of ["issuedAt", "expiresAt"])
                            if (!data.get(k)) data.delete(k);
                          await api(
                            "/vendor/onboarding/documents",
                            "POST",
                            data,
                          );
                          form.reset();
                          resource.reload();
                        }, "Tải tài liệu thành công.");
                      }}
                    >
                      <Field label="Loại tài liệu">
                        <select name="documentType">
                          <Options values={documentTypes} />
                        </select>
                      </Field>
                      <Field label="Tệp tài liệu">
                        <input
                          name="file"
                          type="file"
                          accept=".pdf,.png,.jpg,.jpeg"
                          required
                        />
                      </Field>
                      <div className="form-grid">
                        <Field label="Ngày cấp">
                          <input name="issuedAt" type="date" />
                        </Field>
                        <Field label="Ngày hết hạn">
                          <input name="expiresAt" type="date" />
                        </Field>
                      </div>
                      <button
                        className="secondary full"
                        disabled={mutation.busy}
                      >
                        <Upload size={16} /> Tải tài liệu lên
                      </button>
                    </form>
                  )}
                </section>
                <section className="panel">
                  <h3>Gửi hồ sơ xét duyệt</h3>
                  <p className="muted">
                    Kiểm tra thông tin và tài liệu trước khi gửi. Hồ sơ sẽ tạm
                    khóa chỉnh sửa trong thời gian xét duyệt.
                  </p>
                  {mutation.feedback}
                  <button
                    className="primary full"
                    disabled={
                      !editable ||
                      !a ||
                      p.missingDocuments.length > 0 ||
                      mutation.busy
                    }
                    onClick={() =>
                      void mutation.run(async () => {
                        await api("/vendor/onboarding/submit", "POST");
                        resource.reload();
                      }, "Đã gửi hồ sơ xét duyệt.")
                    }
                  >
                    <ClipboardCheck size={17} /> Gửi xét duyệt
                  </button>
                </section>
              </aside>
            </div>
          );
        }}
      </Resource>
    </>
  );
}
export function Agreements() {
  const resource = useResource<Agreement[]>("/vendor/agreements");
  return (
    <>
      <Title
        eyebrow="BƯỚC 02 · HỢP TÁC MINH BẠCH"
        title="Thỏa thuận hợp tác"
        sub="Theo dõi trạng thái văn bản và hoàn tất chữ ký điện tử."
      />
      <Resource resource={resource}>
        {(items) =>
          items.length ? (
            <div className="agreement-list">
              {items.map((a) => (
                <a
                  href={`#/vendor/agreements/${a.id}`}
                  key={a.id}
                  className="panel agreement-card"
                >
                  <FileCheck2 size={30} />
                  <div>
                    <h3>{a.agreementNumber}</h3>
                    <p>Thỏa thuận hợp tác nhà cung cấp</p>
                    <small>Tạo ngày {date(a.createdAt)}</small>
                  </div>
                  <Badge value={a.status} />
                  <ArrowRight size={20} />
                </a>
              ))}
            </div>
          ) : (
            <Empty title="Chưa có thỏa thuận">
              Thỏa thuận được tạo sau khi hồ sơ nhà cung cấp được phê duyệt.
            </Empty>
          )
        }
      </Resource>
    </>
  );
}
export function AgreementDetail({
  id,
  admin = false,
}: {
  id: string;
  admin?: boolean;
}) {
  const base = admin ? "/admin/vendor-agreements" : "/vendor/agreements";
  const resource = useResource<Agreement>(`${base}/${id}`);
  const mutation = useMutation();
  const audit = useResource<
    { id: string; action: string; createdAt: string }[]
  >(admin ? null : `${base}/${id}/audit-trail`);
  const [readDocument, setReadDocument] = useState(false);
  const canSign = (a: Agreement) =>
    a.status ===
    (admin ? "PENDING_PLATFORM_SIGNATURE" : "PENDING_VENDOR_SIGNATURE");
  return (
    <>
      <Title
        eyebrow="THỎA THUẬN HỢP TÁC"
        title="Chi tiết & ký kết"
        sub="Đọc văn bản trước khi xác nhận đồng ý và gửi chữ ký."
      />
      <Resource resource={resource}>
        {(a) => (
          <div className="two-column">
            <section className="panel">
              <div className="section-heading">
                <h2>{a.agreementNumber}</h2>
                <Badge value={a.status} />
              </div>
              <div className="document-preview">
                <FileCheck2 size={64} />
                <h3>Thỏa thuận hợp tác nhà cung cấp</h3>
                <p>Bản PDF chứa đầy đủ nội dung thỏa thuận.</p>
                <button
                  className="primary"
                  disabled={mutation.busy}
                  onClick={() =>
                    void mutation.run(async () => {
                      await download(
                        `${base}/${id}/document`,
                        `${a.agreementNumber}.pdf`,
                      );
                      setReadDocument(true);
                    }, "Đã tải văn bản. Vui lòng đọc trước khi ký.")
                  }
                >
                  Tải bản PDF để đọc
                </button>
              </div>
              <h3>Tiến độ ký kết</h3>
              <div className="checklist">
                {["PLATFORM", "VENDOR"].map((role) => {
                  const s = a.signatures?.find((s) => s.signerRole === role);
                  return (
                    <div key={role}>
                      <CheckCircle2
                        size={18}
                        className={s ? "green-text" : "muted"}
                      />
                      <span>
                        {label(role)}
                        <small>
                          {s ? `Đã ký ${date(s.signedAt)}` : "Chưa ký"}
                        </small>
                      </span>
                    </div>
                  );
                })}
              </div>
              {a.effectiveFrom && <p>Hiệu lực từ: {date(a.effectiveFrom)}</p>}
              <h3>Lịch sử văn bản</h3>
              {admin ? (
                <History items={a.auditEvents || []} />
              ) : (
                <Resource resource={audit}>
                  {(items) => <History items={items} />}
                </Resource>
              )}
            </section>
            <section className="panel align-start">
              <h2>Xác nhận chữ ký</h2>
              {canSign(a) ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const data = new FormData(e.currentTarget);
                    void mutation.run(async () => {
                      if (!readDocument || data.get("consent") !== "true")
                        throw new Error(
                          "Vui lòng tải, đọc văn bản và xác nhận đồng ý.",
                        );
                      validateFile(data.get("file") as File, 2, [
                        "image/png",
                        "image/jpeg",
                      ]);
                      const session = await api<SigningSession>(
                        `${base}/${id}/signing-sessions`,
                        "POST",
                      );
                      data.set("method", "UPLOADED");
                      data.set(
                        "expectedDocumentHash",
                        session.expectedDocumentHash,
                      );
                      await api(
                        `${admin ? "/admin" : "/vendor"}/signing-sessions/${session.id}/complete`,
                        "POST",
                        data,
                      );
                      resource.reload();
                      audit.reload();
                      setReadDocument(false);
                    }, "Đã ký thỏa thuận thành công.");
                  }}
                >
                  <p className="muted">
                    Tải ảnh chữ ký PNG hoặc JPEG của bạn, tối đa 2 MB.
                  </p>
                  <Field label="Ảnh chữ ký">
                    <input
                      name="file"
                      type="file"
                      required
                      accept=".png,.jpg,.jpeg"
                    />
                  </Field>
                  <label className="checkbox-label">
                    <input
                      type="checkbox"
                      name="consent"
                      value="true"
                      required
                      disabled={!readDocument}
                    />
                    <span>
                      Tôi đã đọc toàn bộ văn bản và đồng ý ký thỏa thuận này.
                    </span>
                  </label>
                  {!readDocument && (
                    <p className="muted">Tải bản PDF để bật bước xác nhận.</p>
                  )}
                  {mutation.feedback}
                  <button
                    className="primary full"
                    disabled={!readDocument || mutation.busy}
                  >
                    Xác nhận & ký thỏa thuận
                  </button>
                </form>
              ) : (
                <>
                  <p className="muted">
                    {a.status === "SIGNED"
                      ? "Hai bên đã hoàn tất ký kết."
                      : "Văn bản hiện chưa đến lượt ký của bạn."}
                  </p>
                  {mutation.feedback}
                </>
              )}
            </section>
          </div>
        )}
      </Resource>
    </>
  );
}
export function AdminApplications() {
  const [filters, setFilters] = useState<Record<string, string | number>>({
    page: 1,
    limit: 15,
  });
  const resource = useResource<Page<Application>>(
    `/admin/vendor-applications${query(filters)}`,
  );
  return (
    <>
      <Title
        eyebrow="QUẢN TRỊ · NHÀ CUNG CẤP"
        title="Hồ sơ nhà cung cấp"
        sub="Xét duyệt đối tác và theo dõi tiến độ ký thỏa thuận."
      />
      <form
        className="toolbar"
        onSubmit={(e) => setFilters({ ...formValues(e), page: 1, limit: 15 })}
      >
        <input
          name="search"
          aria-label="Tìm hồ sơ"
          placeholder="Tìm theo tên hoặc email…"
        />
        <select name="status" aria-label="Trạng thái hồ sơ">
          <Options
            values={[
              "DRAFT",
              "PENDING_REVIEW",
              "NEEDS_INFORMATION",
              "APPROVED",
              "REJECTED",
            ]}
            empty="Tất cả trạng thái"
          />
        </select>
        <input name="submittedFrom" type="date" aria-label="Gửi từ ngày" />
        <input name="submittedTo" type="date" aria-label="Gửi đến ngày" />
        <button className="secondary">Lọc hồ sơ</button>
      </form>
      <Resource resource={resource}>
        {(data) => (
          <section className="panel table-panel">
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Nhà cung cấp</th>
                    <th>Loại hình</th>
                    <th>Ngày gửi</th>
                    <th>Trạng thái</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((a) => (
                    <tr key={a.id}>
                      <td>
                        <strong>
                          {a.displayName || a.legalName || "Chưa đặt tên"}
                        </strong>
                        <small>{a.vendor?.user.email}</small>
                      </td>
                      <td>{label(a.businessType)}</td>
                      <td>{date(a.submittedAt)}</td>
                      <td>
                        <Badge value={a.status} />
                      </td>
                      <td>
                        <a
                          className="text-button"
                          href={`#/admin/applications/${a.id}`}
                        >
                          Xem hồ sơ →
                        </a>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!data.items.length && <Empty title="Không có hồ sơ phù hợp" />}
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
export function AdminApplicationDetail({ id }: { id: string }) {
  const resource = useResource<Application>(`/admin/vendor-applications/${id}`);
  const mutation = useMutation();
  const [decision, setDecision] = useState("APPROVE");
  return (
    <>
      <a href="#/admin/applications" className="back-link">
        ← Danh sách hồ sơ
      </a>
      <Title title="Xét duyệt nhà cung cấp" />
      <Resource resource={resource}>
        {(a) => (
          <div className="two-column">
            <section className="panel">
              <div className="section-heading">
                <h2>{a.displayName || a.legalName}</h2>
                <Badge value={a.status} />
              </div>
              <div className="spec-grid">
                <Field label="Loại hình">
                  <span>{label(a.businessType)}</span>
                </Field>
                {fields.map(([k, text]) => (
                  <Field key={k} label={text}>
                    <span>{a[k] || "—"}</span>
                  </Field>
                ))}
                <Field label="Email">
                  <span>{a.vendor?.user.email}</span>
                </Field>
              </div>
              <h3>Giới thiệu kinh doanh</h3>
              <p className="preserve-lines">{a.businessDescription || "—"}</p>
              <h3>Tài liệu xác minh</h3>
              {a.documents.length ? (
                a.documents.map((d) => (
                  <div className="document-row" key={d.id}>
                    <FileText size={20} />
                    <div>
                      <strong>{label(d.documentType)}</strong>
                      <small>{d.originalFileName}</small>
                    </div>
                    <button
                      className="secondary"
                      disabled={mutation.busy}
                      onClick={() =>
                        void mutation.run(
                          () =>
                            download(
                              `/admin/vendor-applications/${id}/documents/${d.id}/download`,
                              d.originalFileName,
                            ),
                          "Đã tải tài liệu.",
                        )
                      }
                    >
                      Tải xuống
                    </button>
                  </div>
                ))
              ) : (
                <p className="muted">Chưa có tài liệu.</p>
              )}
              <h3>Lịch sử xét duyệt</h3>
              <History items={a.reviews} />
            </section>
            <aside>
              <section className="panel">
                <h2>Quyết định xét duyệt</h2>
                {a.status === "PENDING_REVIEW" ? (
                  <form
                    onSubmit={(e) => {
                      const v = formValues(e);
                      const requestedDocumentTypes = new FormData(
                        e.currentTarget,
                      ).getAll("requestedDocumentTypes");
                      void mutation.run(async () => {
                        await api(
                          `/admin/vendor-applications/${id}/decision`,
                          "POST",
                          {
                            decision,
                            ...(v.reason ? { reason: v.reason } : {}),
                            ...(decision === "REQUEST_INFORMATION"
                              ? { requestedDocumentTypes }
                              : {}),
                          },
                        );
                        resource.reload();
                      }, "Đã ghi nhận quyết định xét duyệt.");
                    }}
                  >
                    <Field label="Quyết định">
                      <select
                        value={decision}
                        onChange={(e) => setDecision(e.target.value)}
                      >
                        <Options
                          values={["APPROVE", "REQUEST_INFORMATION", "REJECT"]}
                        />
                      </select>
                    </Field>
                    <Field label="Nhận xét / lý do">
                      <textarea
                        name="reason"
                        rows={4}
                        maxLength={2000}
                        required={decision !== "APPROVE"}
                      />
                    </Field>
                    {decision === "REQUEST_INFORMATION" && (
                      <div className="checklist">
                        {documentTypes.map((t) => (
                          <label className="checkbox-label" key={t}>
                            <input
                              type="checkbox"
                              name="requestedDocumentTypes"
                              value={t}
                            />
                            <span>{label(t)}</span>
                          </label>
                        ))}
                      </div>
                    )}
                    {mutation.feedback}
                    <button className="primary full" disabled={mutation.busy}>
                      Xác nhận quyết định
                    </button>
                  </form>
                ) : (
                  <>
                    <p className="muted">
                      Chỉ hồ sơ đang chờ duyệt mới nhận quyết định.
                    </p>
                    {mutation.feedback}
                  </>
                )}
              </section>
              {a.agreement && (
                <section className="panel">
                  <h3>Thỏa thuận hợp tác</h3>
                  <p>{a.agreement.agreementNumber}</p>
                  <Badge value={a.agreement.status} />
                  <a
                    className="secondary full spaced"
                    href={`#/admin/agreements/${a.agreement.id}`}
                  >
                    Xem & ký thỏa thuận <ArrowRight size={16} />
                  </a>
                </section>
              )}
            </aside>
          </div>
        )}
      </Resource>
    </>
  );
}
