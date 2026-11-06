import {
  cloneElement,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import type { FormEvent, ReactElement, ReactNode } from "react";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  LoaderCircle,
  Sprout,
} from "lucide-react";
import { api, ApiError } from "./api";
import type { Page } from "./types";

export const labels: Record<string, string> = {
  BUYER: "Người mua",
  VENDOR: "Nhà cung cấp",
  ADMIN: "Quản trị viên",
  ACTIVE: "Đang hoạt động",
  HIDDEN: "Đã ẩn",
  ARCHIVED: "Lưu trữ",
  DRAFT: "Bản nháp",
  PENDING_REVIEW: "Chờ xét duyệt",
  NEEDS_INFORMATION: "Cần bổ sung",
  NEEDS_CHANGES: "Cần chỉnh sửa",
  APPROVED: "Đã duyệt",
  REJECTED: "Từ chối",
  PENDING_PLATFORM_SIGNATURE: "Chờ Kaggri ký",
  PENDING_VENDOR_SIGNATURE: "Chờ nhà cung cấp ký",
  SIGNED: "Đã ký kết",
  EXPIRED: "Hết hiệu lực",
  CANCELLED: "Đã hủy",
  INDIVIDUAL_PRODUCER: "Cá nhân sản xuất",
  HOUSEHOLD_BUSINESS: "Hộ kinh doanh",
  COOPERATIVE: "Hợp tác xã",
  ENTERPRISE: "Doanh nghiệp",
  BUSINESS_REGISTRATION: "Giấy đăng ký kinh doanh",
  TAX_REGISTRATION: "Đăng ký thuế",
  REPRESENTATIVE_ID: "Giấy tờ người đại diện",
  FARM_OR_PRODUCER_EVIDENCE: "Minh chứng sản xuất",
  PRODUCT_CERTIFICATION: "Chứng nhận sản phẩm",
  OTHER: "Tài liệu khác",
  KG: "kg",
  BAG: "bao",
  BOX: "thùng",
  BUNCH: "bó",
  PIECE: "cái",
  IN_STOCK: "Có sẵn",
  PREORDER_AVAILABLE: "Nhận đặt trước",
  OUT_OF_STOCK: "Hết hàng",
  APPROVE: "Phê duyệt",
  REQUEST_INFORMATION: "Yêu cầu bổ sung",
  REJECT: "Từ chối",
  UPLOADED: "Đã tải lên",
  ACCEPTED: "Hợp lệ",
  PLATFORM: "Kaggri Trade",
  SUSPENDED: "Tạm đình chỉ",
  ONBOARDING_REQUIRED: "Cần hoàn thiện hồ sơ",
  INDIVIDUAL: "Cá nhân",
  BUSINESS: "Doanh nghiệp",
  APPLICATION_NOT_APPROVED: "Hồ sơ chưa được phê duyệt",
  AGREEMENT_NOT_SIGNED_OR_ACTIVE: "Thỏa thuận chưa được ký hoặc hết hiệu lực",
  ACCOUNT_NOT_ACTIVE: "Tài khoản chưa hoạt động",
};
export const label = (value?: string | null) =>
  value ? labels[value] || value : "—";
export const money = (value: number) =>
  new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" }).format(
    value,
  );
export const date = (value?: string) =>
  value ? new Date(value).toLocaleString("vi-VN") : "—";
export function Badge({ value }: { value: string }) {
  const tone = [
    "APPROVED",
    "ACTIVE",
    "SIGNED",
    "IN_STOCK",
    "ACCEPTED",
  ].includes(value)
    ? "green"
    : ["REJECTED", "SUSPENDED", "OUT_OF_STOCK", "CANCELLED"].includes(value)
      ? "red"
      : ["DRAFT", "HIDDEN", "ARCHIVED"].includes(value)
        ? "gray"
        : "amber";
  return (
    <span className={`badge ${tone}`}>
      <i />
      {label(value)}
    </span>
  );
}
export function Brand() {
  return (
    <a href="#/" className="brand">
      <span>
        <Sprout size={25} />
      </span>
      <div>
        Kaggri<span>TRADE</span>
      </div>
    </a>
  );
}
export function Title({
  eyebrow,
  title,
  sub,
  action,
}: {
  eyebrow?: string;
  title: string;
  sub?: string;
  action?: ReactNode;
}) {
  return (
    <div className="page-title">
      <div>
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1>{title}</h1>
        {sub && <p className="muted">{sub}</p>}
      </div>
      {action}
    </div>
  );
}
export function Empty({
  title = "Chưa có dữ liệu",
  children,
}: {
  title?: string;
  children?: ReactNode;
}) {
  return (
    <div className="empty">
      <Sprout size={36} />
      <h3>{title}</h3>
      {children && <p>{children}</p>}
    </div>
  );
}
export function Loading() {
  return (
    <div className="loading" role="status">
      <LoaderCircle className="spin" /> Đang tải dữ liệu…
    </div>
  );
}
export function ErrorBox({
  error,
  retry,
}: {
  error: unknown;
  retry?: () => void;
}) {
  const details =
    error instanceof ApiError && error.details
      ? Object.entries(error.details).flatMap(([key, value]) =>
          (Array.isArray(value) ? value : [value])
            .filter((v) => typeof v === "string")
            .map((v) => `${key}: ${label(v)}`),
        )
      : [];
  return (
    <div className="error" role="alert">
      <AlertCircle size={20} />
      <div>
        {error instanceof Error ? error.message : "Đã xảy ra lỗi."}
        {details.map((d, i) => (
          <small key={i}>{d}</small>
        ))}
        {error instanceof ApiError && error.requestId && (
          <small>Mã yêu cầu: {error.requestId}</small>
        )}
        {retry && (
          <button className="text-button" onClick={retry}>
            Thử lại
          </button>
        )}
      </div>
    </div>
  );
}
export function Pagination({
  data,
  onPage,
}: {
  data: Page<unknown>["pagination"];
  onPage: (n: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(data.total / data.limit));
  return (
    <div className="pagination">
      <span>
        {data.total
          ? `${(data.page - 1) * data.limit + 1}–${Math.min(data.page * data.limit, data.total)}`
          : 0}{" "}
        / {data.total} kết quả
      </span>
      <div>
        <button
          className="icon-button"
          aria-label="Trang trước"
          disabled={data.page <= 1}
          onClick={() => onPage(data.page - 1)}
        >
          <ArrowLeft size={17} />
        </button>
        <span>
          Trang {data.page} / {pages}
        </span>
        <button
          className="icon-button"
          aria-label="Trang sau"
          disabled={data.page >= pages}
          onClick={() => onPage(data.page + 1)}
        >
          <ArrowRight size={17} />
        </button>
      </div>
    </div>
  );
}
export function useResource<T>(path: string | null) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState<unknown>();
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  useEffect(() => {
    const controller = new AbortController();
    setData(undefined);
    setError(undefined);
    setLoading(!!path);
    if (path)
      api<T>(path, "GET", undefined, controller.signal)
        .then(setData)
        .catch((e) => {
          if (!controller.signal.aborted) setError(e);
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    return () => controller.abort();
  }, [path, tick]);
  return { data, error, loading, reload };
}
export function Resource<T>({
  resource,
  children,
}: {
  resource: ReturnType<typeof useResource<T>>;
  children: (data: T) => ReactNode;
}) {
  if (resource.loading) return <Loading />;
  if (resource.error)
    return <ErrorBox error={resource.error} retry={resource.reload} />;
  return resource.data !== undefined ? children(resource.data) : null;
}
export function useMutation() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const [success, setSuccess] = useState("");
  const running = useRef(false);
  async function run(fn: () => Promise<void>, message = "Đã lưu thay đổi.") {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError(undefined);
    setSuccess("");
    try {
      await fn();
      setSuccess(message);
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
      running.current = false;
    }
  }
  return {
    busy,
    run,
    feedback: (
      <>
        {error ? <ErrorBox error={error} /> : null}
        {success && (
          <div className="success" role="status">
            <Check size={18} />
            {success}
          </div>
        )}
      </>
    ),
  };
}
export function Field({
  label: text,
  children,
  hint,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
}) {
  const id = useId();
  const control =
    isValidElement(children) &&
    typeof children.type === "string" &&
    ["input", "select", "textarea"].includes(children.type);
  return (
    <div className="field">
      {control ? (
        <label className="field-label" htmlFor={id}>
          {text}
        </label>
      ) : (
        <span className="field-label">{text}</span>
      )}
      {control
        ? cloneElement(
            children as ReactElement<{
              id?: string;
              "aria-describedby"?: string;
            }>,
            { id, "aria-describedby": hint ? `${id}-hint` : undefined },
          )
        : children}
      {hint && <small id={`${id}-hint`}>{hint}</small>}
    </div>
  );
}
export function Options({
  values,
  empty,
}: {
  values: string[];
  empty?: string;
}) {
  return (
    <>
      {empty !== undefined && <option value="">{empty}</option>}
      {values.map((v) => (
        <option value={v} key={v}>
          {label(v)}
        </option>
      ))}
    </>
  );
}
export function formValues(event: FormEvent<HTMLFormElement>) {
  event.preventDefault();
  return Object.fromEntries(new FormData(event.currentTarget)) as Record<
    string,
    string
  >;
}
export function History({
  items,
}: {
  items: {
    id: string;
    createdAt: string;
    reason?: string;
    decision?: string;
    action?: string;
  }[];
}) {
  return items.length ? (
    <div className="timeline">
      {items.map((i) => (
        <div key={i.id}>
          <i />
          <div>
            <strong>{label(i.decision || i.action)}</strong>
            <small>{date(i.createdAt)}</small>
            {i.reason && <p>{i.reason}</p>}
          </div>
        </div>
      ))}
    </div>
  ) : (
    <p className="muted">Chưa có lịch sử.</p>
  );
}
