import { expect, test } from "@playwright/test";
import type { Page, Route } from "@playwright/test";

const category = {
  id: "category-1",
  name: "Rau ăn lá",
  slug: "rau-an-la",
  isActive: true,
};
const revision = {
  id: "revision-1",
  revisionNumber: 1,
  name: "Bắp cải trắng Đà Lạt",
  categoryId: category.id,
  category,
  description: "Nông sản từ nhà vườn Đà Lạt.",
  status: "DRAFT",
  saleUnit: "KG",
  unitPriceVnd: 18000,
  minimumOrderQuantity: "5",
  originProvince: "Lâm Đồng",
  images: [],
};
const inventory = {
  onHandQuantity: "100",
  reservedQuantity: "10",
  availableQuantity: 90,
  availability: "IN_STOCK",
};
const product = {
  id: "product-1",
  sku: "KGR-001",
  slug: "bap-cai",
  visibility: "ACTIVE",
  revisions: [revision],
  inventory,
  preorderEnabled: false,
  preorderLeadDays: null,
  reviews: [],
};
const publicProduct = {
  ...revision,
  ...product,
  vendor: { displayName: "Nhà vườn An Nhiên", province: "Lâm Đồng" },
  certificationVerified: false,
};
const application = {
  id: "application-1",
  status: "DRAFT",
  businessType: "HOUSEHOLD_BUSINESS",
  legalName: "Hộ kinh doanh An Nhiên",
  displayName: "An Nhiên",
  contactPhone: "+84901234567",
  businessAddress: "20 Đường Hoa, Đà Lạt",
  province: "Lâm Đồng",
  district: "Đà Lạt",
  representativeName: "Nguyễn An",
  representativePosition: "Chủ hộ",
  registrationNumber: "123456",
  taxCode: "1234567890",
  businessDescription: "Trồng rau",
  documents: [],
  reviews: [],
  vendor: { user: { email: "vendor@example.com" } },
};
const eligible = {
  eligible: true,
  requirements: {
    accountActive: true,
    applicationApproved: true,
    agreementSigned: true,
  },
  reasons: [],
};
const pageData = <T>(items: T[], total = items.length) => ({
  items,
  pagination: { page: 1, limit: 12, total },
});
async function identity(page: Page, role: "VENDOR" | "ADMIN" | "BUYER") {
  await page.addInitScript((role) => {
    sessionStorage.setItem(
      "kaggri.session",
      JSON.stringify({
        accessToken: "access",
        refreshToken: "refresh",
        user: {
          id: "user-1",
          email: "test@example.com",
          fullName: "Nguyễn An",
          phone: null,
          role,
          accountStatus: "ACTIVE",
        },
      }),
    );
  }, role);
}
type Handler = (
  route: Route,
  path: string,
  method: string,
) => Promise<boolean | void>;
async function mock(page: Page, handler?: Handler) {
  await page.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname.replace("/api/v1", "");
    const method = route.request().method();
    if (await handler?.(route, path, method)) return;
    if (path === "/auth/me") {
      const session = await page.evaluate(() =>
        JSON.parse(sessionStorage.getItem("kaggri.session") || "null"),
      );
      return route.fulfill({ json: { data: session?.user } });
    }
    const data: Record<string, unknown> = {
      "/categories": [category],
      "/products": pageData([publicProduct], 24),
      "/products/bap-cai": publicProduct,
      "/vendor/products": pageData([product]),
      "/vendor/products/product-1": product,
      "/vendor/products/product-1/inventory": inventory,
      "/vendor/products/product-1/inventory/history": [],
      "/vendor/selling-eligibility": eligible,
      "/vendor/onboarding": {
        application,
        requiredDocuments: [],
        missingDocuments: [],
        nextActions: ["UPDATE_DRAFT", "SUBMIT"],
      },
      "/admin/vendor-applications": pageData([
        { ...application, status: "PENDING_REVIEW" },
      ]),
      "/admin/products": pageData([
        { ...product, revisions: [{ ...revision, status: "PENDING_REVIEW" }] },
      ]),
    };
    if (method === "GET" && path in data)
      return route.fulfill({ json: { data: data[path] } });
    return route.fulfill({
      status: 404,
      json: { error: { message: `Unexpected ${method} ${path}` } },
    });
  });
}

test("catalog uses BE pagination and filters; product detail shows real fields", async ({
  page,
}) => {
  await mock(page);
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Nông sản dành cho bạn" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: revision.name }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Khám phá nông sản", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Nông sản dành cho bạn" }),
  ).toBeVisible();
  await expect(page).not.toHaveURL(/#catalog/);
  const next = page.waitForRequest((r) => r.url().includes("page=2"));
  await page.getByRole("button", { name: "Trang sau" }).click();
  await next;
  await page.getByRole("textbox", { name: "Tìm nông sản" }).fill("cải");
  const filtered = page.waitForRequest((r) =>
    r.url().includes("search=c%E1%BA%A3i"),
  );
  await page.getByRole("button", { name: "Lọc", exact: true }).click();
  await filtered;
  await page.getByRole("heading", { name: revision.name }).click();
  await expect(
    page.getByRole("heading", { name: "Thông tin nông sản" }),
  ).toBeVisible();
  await expect(page.getByText("90 kg", { exact: true })).toBeVisible();
});

test("responsive catalog and auth have no horizontal overflow", async ({
  page,
}) => {
  await mock(page);
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: revision.name }),
  ).toBeVisible();
  await page.screenshot({
    path: "test-results/catalog-desktop.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBeTruthy();
  await page.screenshot({
    path: "test-results/catalog-mobile.png",
    fullPage: true,
  });
  await page.goto("/#/register");
  await expect(
    page.getByRole("heading", { name: "Bắt đầu hành trình của bạn" }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBeTruthy();
});

test("offline catalog offers retry without presenting fake data", async ({
  page,
}) => {
  let failed = true;
  await mock(page, async (route, path) => {
    if (path === "/products" && failed) {
      await route.fulfill({
        status: 503,
        json: { error: { message: "Backend tạm ngừng" } },
      });
      return true;
    }
  });
  await page.goto("/");
  await expect(page.getByRole("alert")).toContainText("Backend tạm ngừng");
  failed = false;
  await page.getByRole("button", { name: "Thử lại" }).click();
  await expect(
    page.getByRole("heading", { name: revision.name }),
  ).toBeVisible();
});

test("registration uses buyerType and redirects to login, without inventing a session", async ({
  page,
}) => {
  let payload: Record<string, unknown> = {};
  await mock(page, async (route, path, method) => {
    if (path === "/auth/register" && method === "POST") {
      payload = route.request().postDataJSON();
      await route.fulfill({ status: 201, json: { data: { id: "new-user" } } });
      return true;
    }
  });
  await page.goto("/#/register");
  await page.getByLabel("Họ và tên", { exact: true }).fill("Người mua mới");
  await page.getByLabel("Địa chỉ email").fill("new@example.com");
  await page.getByLabel("Mật khẩu", { exact: true }).fill("TestPassword123!");
  await page
    .getByRole("button", { name: "Tạo tài khoản", exact: true })
    .click();
  await expect(page).toHaveURL(/login\?registered=1/);
  expect(payload).toMatchObject({ role: "BUYER", buyerType: "INDIVIDUAL" });
  expect(
    await page.evaluate(() => sessionStorage.getItem("kaggri.session")),
  ).toBeNull();
});

test("buyer cannot open vendor or admin pages", async ({ page }) => {
  await identity(page, "BUYER");
  await mock(page);
  await page.goto("/#/admin/products");
  await expect(
    page.getByRole("heading", {
      name: "Bạn không có quyền truy cập khu vực này",
    }),
  ).toBeVisible();
  await page.goto("/#/vendor/products");
  await expect(
    page.getByRole("heading", {
      name: "Bạn không có quyền truy cập khu vực này",
    }),
  ).toBeVisible();
});

test("vendor saves onboarding draft with exact DTO and pending review locks edits", async ({
  page,
}) => {
  await identity(page, "VENDOR");
  let saved: Record<string, unknown> = {};
  let pending = false;
  await mock(page, async (route, path, method) => {
    if (path === "/vendor/onboarding" && method === "PATCH") {
      saved = route.request().postDataJSON();
      await route.fulfill({ json: { data: application } });
      return true;
    }
    if (path === "/vendor/onboarding/submit") {
      pending = true;
      await route.fulfill({
        json: { data: { ...application, status: "PENDING_REVIEW" } },
      });
      return true;
    }
    if (path === "/vendor/onboarding" && method === "GET" && pending) {
      await route.fulfill({
        json: {
          data: {
            application: { ...application, status: "PENDING_REVIEW" },
            requiredDocuments: [],
            missingDocuments: [],
            nextActions: ["WAIT_FOR_REVIEW"],
          },
        },
      });
      return true;
    }
  });
  await page.goto("/#/vendor/onboarding");
  await page.getByLabel("Tên hiển thị", { exact: true }).fill("Vườn An Nhiên");
  await page.getByRole("button", { name: "Lưu hồ sơ nháp" }).click();
  await expect(page.getByRole("status")).toContainText("Đã lưu");
  expect(saved.displayName).toBe("Vườn An Nhiên");
  await page
    .getByRole("button", { name: "Gửi xét duyệt", exact: true })
    .click();
  await expect(page.getByLabel("Tên hiển thị", { exact: true })).toBeDisabled();
});

test("rejected vendor can create a new draft without reusing old documents", async ({
  page,
}) => {
  await identity(page, "VENDOR");
  let recreated = false;
  await mock(page, async (route, path, method) => {
    if (path === "/vendor/onboarding" && method === "PATCH") {
      recreated = true;
      await route.fulfill({
        json: { data: { ...application, id: "new-draft" } },
      });
      return true;
    }
    if (path === "/vendor/onboarding" && method === "GET") {
      await route.fulfill({
        json: {
          data: {
            application: {
              ...application,
              id: recreated ? "new-draft" : application.id,
              status: recreated ? "DRAFT" : "REJECTED",
              documents: [],
            },
            requiredDocuments: ["BUSINESS_REGISTRATION"],
            missingDocuments: ["BUSINESS_REGISTRATION"],
            nextActions: [],
          },
        },
      });
      return true;
    }
  });
  await page.goto("/#/vendor/onboarding");
  await expect(page.getByLabel("Tên hiển thị", { exact: true })).toBeDisabled();
  await page
    .getByRole("button", { name: "Tạo hồ sơ mới", exact: true })
    .click();
  await expect(page.getByLabel("Tên hiển thị", { exact: true })).toBeEnabled();
  await expect(
    page.getByRole("button", { name: "Gửi xét duyệt", exact: true }),
  ).toBeDisabled();
});

test("vendor creates product with numeric prices and adjusts stock with a reason", async ({
  page,
}) => {
  await identity(page, "VENDOR");
  let created: Record<string, unknown> = {};
  let adjusted: Record<string, unknown> = {};
  await mock(page, async (route, path, method) => {
    if (path === "/vendor/products" && method === "POST") {
      created = route.request().postDataJSON();
      await route.fulfill({ json: { data: product } });
      return true;
    }
    if (path.endsWith("/inventory") && method === "PATCH") {
      adjusted = route.request().postDataJSON();
      await route.fulfill({ json: { data: inventory } });
      return true;
    }
  });
  await page.goto("/#/vendor/products/new");
  await page.getByLabel("Tên nông sản *").fill(revision.name);
  await page
    .getByLabel("Danh mục *", { exact: true })
    .selectOption(category.id);
  await page.getByLabel("Giá bán (VND) *").fill("18000");
  await page.getByLabel("Mô tả sản phẩm *").fill(revision.description);
  await page.getByRole("button", { name: "Lưu bản nháp" }).click();
  await expect(page).toHaveURL(/vendor\/products\/product-1$/);
  expect(created).toMatchObject({
    unitPriceVnd: 18000,
    minimumOrderQuantity: 1,
    categoryId: category.id,
  });
  await page.getByRole("link", { name: "Quản lý tồn kho" }).click();
  await page.getByLabel("Số lượng cộng / trừ").fill("-5");
  await page.getByLabel("Lý do điều chỉnh").fill("Kiểm kê thực tế");
  await page.getByRole("button", { name: "Xác nhận điều chỉnh" }).click();
  await expect(
    page.getByText("Đã điều chỉnh tồn kho.", { exact: true }),
  ).toBeVisible();
  expect(adjusted).toEqual({ changeQuantity: -5, reason: "Kiểm kê thực tế" });
});

test("admin requests changes for the selected product revision", async ({
  page,
}) => {
  await identity(page, "ADMIN");
  let decision: Record<string, unknown> = {};
  await mock(page, async (route, path, method) => {
    if (path === "/admin/products/product-1" && method === "GET") {
      await route.fulfill({
        json: {
          data: {
            ...product,
            revisions: [{ ...revision, status: "PENDING_REVIEW" }],
          },
        },
      });
      return true;
    }
    if (path.endsWith("/decision")) {
      decision = route.request().postDataJSON();
      await route.fulfill({ json: { data: revision } });
      return true;
    }
  });
  await page.goto("/#/admin/products/product-1");
  await page
    .getByLabel("Quyết định", { exact: true })
    .selectOption("NEEDS_CHANGES");
  await page.getByLabel("Lý do / nhận xét").fill("Bổ sung thông tin đóng gói");
  await page.getByRole("button", { name: "Xác nhận quyết định" }).click();
  await expect(page.getByRole("status")).toContainText("Đã ghi nhận");
  expect(decision).toEqual({
    revisionId: revision.id,
    decision: "NEEDS_CHANGES",
    reason: "Bổ sung thông tin đóng gói",
  });
});

test("signing requires PDF review and sends server-provided hash in multipart", async ({
  page,
}) => {
  await identity(page, "VENDOR");
  let signed = false;
  let multipart = "";
  const agreement = {
    id: "agreement-1",
    agreementNumber: "KGR-2026-001",
    status: "PENDING_VENDOR_SIGNATURE",
    signatures: [{ signerRole: "PLATFORM", signedAt: "2026-11-06T00:00:00Z" }],
  };
  await mock(page, async (route, path) => {
    if (path === "/vendor/agreements/agreement-1") {
      await route.fulfill({
        json: {
          data: { ...agreement, status: signed ? "SIGNED" : agreement.status },
        },
      });
      return true;
    }
    if (path.endsWith("/audit-trail")) {
      await route.fulfill({ json: { data: [] } });
      return true;
    }
    if (path.endsWith("/document")) {
      await route.fulfill({
        contentType: "application/pdf",
        body: "%PDF-1.4 demo",
      });
      return true;
    }
    if (path.endsWith("/signing-sessions")) {
      await route.fulfill({
        json: {
          data: {
            id: "session-1",
            expectedDocumentHash: "a".repeat(64),
            expiresAt: "2099-01-01",
          },
        },
      });
      return true;
    }
    if (path.endsWith("/session-1/complete")) {
      multipart = route.request().postDataBuffer()!.toString();
      signed = true;
      await route.fulfill({
        json: { data: { ...agreement, status: "SIGNED" } },
      });
      return true;
    }
  });
  await page.goto("/#/vendor/agreements/agreement-1");
  await expect(
    page.getByRole("button", { name: "Xác nhận & ký thỏa thuận" }),
  ).toBeDisabled();
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Tải bản PDF để đọc" }).click();
  await downloading;
  await page.getByLabel("Ảnh chữ ký", { exact: true }).setInputFiles({
    name: "signature.png",
    mimeType: "image/png",
    buffer: Buffer.from("fixture"),
  });
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Xác nhận & ký thỏa thuận" }).click();
  await expect(page.getByText("Hai bên đã hoàn tất ký kết.")).toBeVisible();
  expect(multipart).toContain("a".repeat(64));
  expect(multipart).toContain("UPLOADED");
  expect(multipart).toContain("true");
});
