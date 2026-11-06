import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  ChevronRight,
  ClipboardCheck,
  FileCheck2,
  LayoutDashboard,
  Leaf,
  LogOut,
  Menu,
  Package,
  Settings2,
  ShieldCheck,
  UserRound,
  X,
} from "lucide-react";
import { api, getSession, setSession } from "./api";
import { AuthPage, homeFor, Profile, useSession } from "./auth";
import { Catalog, ProductDetail } from "./catalog";
import {
  AdminApplicationDetail,
  AdminApplications,
  AgreementDetail,
  Agreements,
  Onboarding,
  VendorOverview,
} from "./onboarding";
import {
  AdminProductDetail,
  Categories,
  InventoryPage,
  ProductEditor,
  ProductList,
} from "./products";
import type { Role, User } from "./types";
import { Brand, Empty, ErrorBox, label, useMutation } from "./ui";

function useRoute() {
  const read = () =>
    window.location.hash.replace(/^#/, "").split("?")[0] || "/";
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const listener = () => {
      setRoute(read());
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", listener);
    return () => window.removeEventListener("hashchange", listener);
  }, []);
  return route;
}
export default function App() {
  const route = useRoute();
  const session = useSession();
  const [open, setOpen] = useState(false);
  const logout = useMutation();
  useEffect(() => {
    setOpen(false);
  }, [route]);
  // Revalidate the stored identity before trusting it for navigation.
  useEffect(() => {
    const current = getSession();
    if (current)
      void api<User>("/auth/me")
        .then((user) => {
          if (getSession()?.accessToken === current.accessToken)
            setSession({ ...current, user });
        })
        .catch((error) => {
          if (error.status === 401 || error.status === 403) setSession(null);
        });
  }, []);
  const out = () =>
    void logout.run(async () => {
      await api("/auth/logout", "POST");
      setSession(null);
      window.location.hash = "/login";
    }, "Đã đăng xuất.");
  const required: Role | null = route.startsWith("/admin")
    ? "ADMIN"
    : route.startsWith("/vendor")
      ? "VENDOR"
      : null;
  if (route === "/login" || route === "/register")
    return <AuthPage key={route} register={route === "/register"} />;
  const isWorkspace = !!required || route === "/profile";
  function content() {
    if ((required || route === "/profile") && !session)
      return (
        <Empty title="Vui lòng đăng nhập">
          <a href="#/login" className="primary">
            Đăng nhập để tiếp tục
          </a>
        </Empty>
      );
    if (required && session?.user.role !== required)
      return (
        <Empty title="Bạn không có quyền truy cập khu vực này">
          <a href={`#${homeFor(session!.user)}`}>Trở về khu vực của bạn →</a>
        </Empty>
      );
    if (route === "/") return <Catalog />;
    if (route === "/profile") return <Profile />;
    if (route === "/vendor/overview") return <VendorOverview />;
    if (route === "/vendor/onboarding") return <Onboarding />;
    if (route === "/vendor/agreements") return <Agreements />;
    if (route === "/vendor/products") return <ProductList />;
    if (route === "/vendor/products/new") return <ProductEditor />;
    if (route === "/admin/applications") return <AdminApplications />;
    if (route === "/admin/products") return <ProductList admin />;
    if (route === "/admin/categories") return <Categories />;
    const parts = route.split("/").filter(Boolean);
    if (parts[0] === "products" && parts.length === 2)
      return <ProductDetail key={route} slug={parts[1]} />;
    if (
      parts[0] === "vendor" &&
      parts[1] === "agreements" &&
      parts.length === 3
    )
      return <AgreementDetail key={route} id={parts[2]} />;
    if (parts[0] === "vendor" && parts[1] === "products" && parts.length === 3)
      return <ProductEditor key={route} id={parts[2]} />;
    if (
      parts[0] === "vendor" &&
      parts[1] === "products" &&
      parts[3] === "inventory" &&
      parts.length === 4
    )
      return <InventoryPage key={route} id={parts[2]} />;
    if (
      parts[0] === "admin" &&
      parts[1] === "applications" &&
      parts.length === 3
    )
      return <AdminApplicationDetail key={route} id={parts[2]} />;
    if (parts[0] === "admin" && parts[1] === "agreements" && parts.length === 3)
      return <AgreementDetail key={route} id={parts[2]} admin />;
    if (parts[0] === "admin" && parts[1] === "products" && parts.length === 3)
      return <AdminProductDetail key={route} id={parts[2]} />;
    return (
      <Empty title="Không tìm thấy trang">
        <a href="#/">Trở về trang chủ</a>
      </Empty>
    );
  }
  const nav =
    session?.user.role === "VENDOR"
      ? [
          {
            href: "/vendor/overview",
            text: "Tổng quan",
            icon: LayoutDashboard,
          },
          {
            href: "/vendor/onboarding",
            text: "Hồ sơ nhà cung cấp",
            icon: ClipboardCheck,
          },
          {
            href: "/vendor/agreements",
            text: "Thỏa thuận hợp tác",
            icon: FileCheck2,
          },
          {
            href: "/vendor/products",
            text: "Sản phẩm & tồn kho",
            icon: Package,
          },
        ]
      : session?.user.role === "ADMIN"
        ? [
            {
              href: "/admin/applications",
              text: "Duyệt nhà cung cấp",
              icon: ClipboardCheck,
            },
            { href: "/admin/products", text: "Duyệt sản phẩm", icon: Package },
            {
              href: "/admin/categories",
              text: "Danh mục nông sản",
              icon: Settings2,
            },
          ]
        : [];
  return (
    <div className={isWorkspace ? "app workspace" : "app storefront"}>
      <header className="site-header">
        <Brand />
        <nav className="desktop-nav">
          <a href="#/" className={route === "/" ? "active" : ""}>
            Khám phá nông sản
          </a>
          {session && session.user.role !== "BUYER" && (
            <a
              href={`#${homeFor(session.user)}`}
              className={isWorkspace ? "active" : ""}
            >
              {session.user.role === "ADMIN"
                ? "Khu vực quản trị"
                : "Kênh nhà cung cấp"}
            </a>
          )}
          {!session && (
            <a href="#/register">
              Trở thành đối tác <ArrowUpRight size={14} />
            </a>
          )}
        </nav>
        <div className="header-actions">
          {session ? (
            <>
              <a className="account-link" href="#/profile">
                <span className="avatar">
                  {session.user.fullName.slice(0, 1)}
                </span>
                <span>
                  {session.user.fullName}
                  <small>{label(session.user.role)}</small>
                </span>
              </a>
              <button
                className="icon-button logout-button"
                title="Đăng xuất"
                aria-label="Đăng xuất"
                disabled={logout.busy}
                onClick={out}
              >
                <LogOut size={18} />
              </button>
            </>
          ) : (
            <>
              <a href="#/login" className="login-link">
                Đăng nhập
              </a>
              <a href="#/register" className="primary compact">
                Đăng ký <ArrowUpRight size={16} />
              </a>
            </>
          )}
          <button
            className="icon-button mobile-menu"
            aria-label={open ? "Đóng menu" : "Mở menu"}
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            {open ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </header>
      {logout.feedback}
      {open && (
        <nav className="mobile-nav">
          <a href="#/">Khám phá nông sản</a>
          {nav.map((n) => (
            <a href={`#${n.href}`} key={n.href}>
              {n.text}
            </a>
          ))}
          {session && (
            <>
              <a href="#/profile">Hồ sơ cá nhân</a>
              <button className="text-button" onClick={out}>
                Đăng xuất
              </button>
            </>
          )}
        </nav>
      )}
      <div className={isWorkspace ? "workspace-body" : ""}>
        {isWorkspace && session && (
          <aside className="sidebar">
            <p className="eyebrow">{label(session.user.role)}</p>
            <nav>
              {nav.map((n) => (
                <a
                  key={n.href}
                  href={`#${n.href}`}
                  className={route.startsWith(n.href) ? "active" : ""}
                >
                  <n.icon size={19} />
                  {n.text}
                  <ChevronRight size={14} />
                </a>
              ))}
              <a
                href="#/profile"
                className={route === "/profile" ? "active" : ""}
              >
                <UserRound size={19} />
                Hồ sơ cá nhân
                <ChevronRight size={14} />
              </a>
            </nav>
            <div className="sidebar-bottom">
              <Leaf size={25} />
              <strong>Cùng kết nối giá trị.</strong>
              <p>Mỗi hợp tác tốt bắt đầu từ niềm tin.</p>
              <a href="#/">
                Khám phá nông sản <ArrowUpRight size={15} />
              </a>
            </div>
          </aside>
        )}
        <main className={isWorkspace ? "workspace-main" : "store-main"}>
          <AppBoundary key={route + session?.user.id}>{content()}</AppBoundary>
        </main>
      </div>
      {!isWorkspace && (
        <footer className="site-footer">
          <div>
            <Brand />
            <p>
              Kết nối nguồn nông sản.
              <br />
              Cùng xây giá trị bền vững.
            </p>
          </div>
          <div>
            <strong>Khám phá</strong>
            <a href="#/">Nông sản trên Kaggri</a>
            <a href="#/register">Đăng ký đối tác</a>
          </div>
          <div>
            <strong>Tài khoản của bạn</strong>
            <a href="#/login">Đăng nhập</a>
            <a href="#/profile">Hồ sơ cá nhân</a>
          </div>
          <div className="footer-note">
            <ShieldCheck size={22} />
            <span>
              Minh bạch từ nguồn gốc.
              <br />
              Bền vững từ kết nối.
            </span>
          </div>
          <small>© {new Date().getFullYear()} Kaggri Trade</small>
        </footer>
      )}
    </div>
  );
}

import { Component } from "react";
import type { ReactNode } from "react";
class AppBoundary extends Component<
  { children: ReactNode },
  { error?: Error }
> {
  state: { error?: Error } = {};
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    return this.state.error ? (
      <ErrorBox
        error={
          new Error("Không thể hiển thị trang này. Vui lòng tải lại trang.")
        }
        retry={() => window.location.reload()}
      />
    ) : (
      this.props.children
    );
  }
}
