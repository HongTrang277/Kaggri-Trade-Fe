import { useEffect, useState } from "react";
import { ArrowUpRight, Leaf, ShieldCheck } from "lucide-react";
import { api, getSession, setSession } from "./api";
import type { Session, User } from "./types";
import {
  Badge,
  Brand,
  Field,
  formValues,
  Options,
  Resource,
  Title,
  useMutation,
  useResource,
} from "./ui";

export function useSession() {
  const [session, update] = useState(getSession());
  useEffect(() => {
    const listener = () => update(getSession());
    window.addEventListener("sessionchange", listener);
    return () => window.removeEventListener("sessionchange", listener);
  }, []);
  return session;
}
export const homeFor = (user: User) =>
  user.role === "ADMIN"
    ? "/admin/applications"
    : user.role === "VENDOR"
      ? "/vendor/overview"
      : "/";
export function AuthPage({ register = false }: { register?: boolean }) {
  const [role, setRole] = useState("BUYER");
  const mutation = useMutation();
  return (
    <div className="auth-page">
      <section className="auth-story">
        <Brand />
        <div>
          <span className="eyebrow">TỪ NÔNG TRẠI ĐẾN ĐỐI TÁC</span>
          <h1>
            Kết nối nguồn tốt.
            <br />
            Gieo trồng
            <br />
            <em>niềm tin.</em>
          </h1>
          <p>
            Không gian kết nối người mua và nhà cung cấp nông sản, bắt đầu từ sự
            minh bạch.
          </p>
          <div className="story-seal">
            <Leaf size={28} />
            <span>
              Nông sản từ gốc
              <br />
              <strong>Hợp tác dài lâu</strong>
            </span>
          </div>
        </div>
        <small>© {new Date().getFullYear()} Kaggri Trade</small>
      </section>
      <section className="auth-form">
        <a className="back-link" href="#/">
          ← Trở về khám phá
        </a>
        <div>
          <p className="eyebrow">CHÀO MỪNG ĐẾN KAGGRI</p>
          <h2>
            {register
              ? "Bắt đầu hành trình của bạn"
              : "Rất vui được gặp lại bạn"}
          </h2>
          <p className="muted">
            {register
              ? "Tạo tài khoản để cùng kết nối giá trị nông sản."
              : "Đăng nhập để tiếp tục kết nối và quản lý."}
          </p>
          <form
            onSubmit={(e) => {
              const v = formValues(e);
              void mutation.run(
                async () => {
                  if (register) {
                    await api("/auth/register", "POST", {
                      ...v,
                      role,
                      ...(role === "BUYER" ? {} : { buyerType: undefined }),
                      ...(v.phone ? {} : { phone: undefined }),
                    });
                    window.location.hash = "/login?registered=1";
                  } else {
                    const result = await api<Session>("/auth/login", "POST", v);
                    setSession(result);
                    window.location.hash = homeFor(result.user);
                  }
                },
                register
                  ? "Đăng ký thành công. Vui lòng đăng nhập."
                  : "Đăng nhập thành công.",
              );
            }}
          >
            {!register && window.location.hash.includes("registered=1") && (
              <div className="success" role="status">
                Đăng ký thành công. Vui lòng đăng nhập.
              </div>
            )}
            {register && (
              <>
                <Field label="Bạn muốn tham gia với vai trò">
                  <div className="role-picker">
                    <button
                      type="button"
                      className={role === "BUYER" ? "selected" : ""}
                      onClick={() => setRole("BUYER")}
                    >
                      Người mua
                    </button>
                    <button
                      type="button"
                      className={role === "VENDOR" ? "selected" : ""}
                      onClick={() => setRole("VENDOR")}
                    >
                      Nhà cung cấp
                    </button>
                  </div>
                </Field>
                <Field label="Họ và tên">
                  <input
                    name="fullName"
                    autoComplete="name"
                    minLength={2}
                    maxLength={150}
                    required
                  />
                </Field>
                <Field label="Số điện thoại (không bắt buộc)">
                  <input
                    name="phone"
                    type="tel"
                    autoComplete="tel"
                    pattern="\+?[1-9][0-9]{7,14}"
                  />
                </Field>
                {role === "BUYER" && (
                  <Field label="Loại người mua">
                    <select name="buyerType">
                      <Options values={["INDIVIDUAL", "BUSINESS"]} />
                    </select>
                  </Field>
                )}
              </>
            )}
            <Field label="Địa chỉ email">
              <input
                name="email"
                type="email"
                maxLength={320}
                required
                autoComplete="email"
                placeholder="ban@example.com"
              />
            </Field>
            <Field
              label="Mật khẩu"
              hint={register ? "Từ 10 đến 128 ký tự." : undefined}
            >
              <input
                name="password"
                type="password"
                minLength={register ? 10 : 1}
                maxLength={128}
                required
                autoComplete={register ? "new-password" : "current-password"}
                placeholder="Nhập mật khẩu của bạn"
              />
            </Field>
            {mutation.feedback}
            <button className="primary full" disabled={mutation.busy}>
              {mutation.busy
                ? "Đang xử lý…"
                : register
                  ? "Tạo tài khoản"
                  : "Đăng nhập"}
              <ArrowUpRight size={18} />
            </button>
          </form>
          <p className="auth-switch">
            {register ? "Đã có tài khoản?" : "Chưa có tài khoản?"}{" "}
            <a href={register ? "#/login" : "#/register"}>
              {register ? "Đăng nhập" : "Đăng ký ngay"}
            </a>
          </p>
          <div className="secure-note">
            <ShieldCheck size={17} /> Kết nối minh bạch, hợp tác bền vững
          </div>
        </div>
      </section>
    </div>
  );
}
export function Profile() {
  const resource = useResource<User>("/users/me");
  const mutation = useMutation();
  return (
    <>
      <Title
        eyebrow="TÀI KHOẢN"
        title="Hồ sơ cá nhân"
        sub="Quản lý thông tin liên hệ và thông tin doanh nghiệp của bạn."
      />
      <Resource resource={resource}>
        {(u) => (
          <section className="panel profile-panel">
            <div className="profile-banner">
              <span className="avatar large">{u.fullName.slice(0, 1)}</span>
              <div>
                <h2>{u.fullName}</h2>
                <p>{u.email}</p>
              </div>
              <Badge value={u.role} />
            </div>
            <form
              className="form-grid"
              key={u.id + u.fullName}
              onSubmit={(e) => {
                const v = formValues(e);
                void mutation.run(async () => {
                  const updated = await api<User>("/users/me", "PATCH", {
                    ...v,
                    ...(v.phone ? {} : { phone: undefined }),
                  });
                  const current = getSession();
                  if (current) setSession({ ...current, user: updated });
                  resource.reload();
                });
              }}
            >
              <Field label="Họ và tên">
                <input
                  name="fullName"
                  defaultValue={u.fullName}
                  minLength={2}
                  maxLength={150}
                  required
                />
              </Field>
              <Field label="Email">
                <input value={u.email} disabled />
              </Field>
              <Field label="Số điện thoại">
                <input
                  name="phone"
                  type="tel"
                  defaultValue={u.phone || ""}
                  pattern="\+?[1-9][0-9]{7,14}"
                />
              </Field>
              <Field label="Trạng thái tài khoản">
                <span>
                  <Badge value={u.accountStatus} />
                </span>
              </Field>
              {u.buyerProfile?.buyerType === "BUSINESS" && (
                <>
                  <Field label="Tên doanh nghiệp">
                    <input
                      name="companyName"
                      defaultValue={u.buyerProfile.companyName || ""}
                      maxLength={200}
                    />
                  </Field>
                  <Field label="Mã số thuế">
                    <input
                      name="taxCode"
                      defaultValue={u.buyerProfile.taxCode || ""}
                      maxLength={64}
                    />
                  </Field>
                </>
              )}
              <div className="span-all">
                {mutation.feedback}
                <button className="primary" disabled={mutation.busy}>
                  Lưu thay đổi
                </button>
              </div>
            </form>
          </section>
        )}
      </Resource>
    </>
  );
}
