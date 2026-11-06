// Read-only business smoke check. Authentication creates/revokes test sessions only.
// Never prints credentials, tokens, private documents or customer data.
import { readFile } from "node:fs/promises";
import { parseEnv } from "node:util";

const base = process.env.SMOKE_API_BASE || "http://127.0.0.1:3000/api/v1";
async function call(path, token, body) {
  const res = await fetch(`${base}${path}`, {
    signal: AbortSignal.timeout(20000),
    method: body === undefined ? "GET" : "POST",
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return (await res.json()).data;
}
try {
  const categories = await call("/categories");
  const first = await call("/products?page=1&limit=12");
  const second = await call("/products?page=2&limit=12");
  if (
    !Array.isArray(categories) ||
    !first.items.length ||
    !first.pagination.total
  )
    throw new Error("Public catalog contract mismatch");
  if (first.items.some((a) => second.items.some((b) => b.id === a.id)))
    throw new Error("Pagination repeats product IDs");
  await call(`/products/${first.items[0].slug}`);
  console.log(
    JSON.stringify({
      categories: categories.length,
      publicProducts: first.pagination.total,
      paginationDistinct: true,
      productDetail: "OK",
    }),
  );
  if (process.argv.includes("--with-demo-roles")) {
    const env = parseEnv(
      await readFile(
        new URL("../../Kaggri-Trade-Be/.env.demo", import.meta.url),
        "utf8",
      ),
    );
    for (const [role, email, password, path] of [
      [
        "ADMIN",
        env.ADMIN_EMAIL,
        env.ADMIN_PASSWORD,
        "/admin/vendor-applications",
      ],
      [
        "VENDOR",
        env.DEMO_VENDOR_EMAIL,
        env.DEMO_PASSWORD,
        "/vendor/selling-eligibility",
      ],
      ["BUYER", env.DEMO_BUYER_EMAIL, env.DEMO_PASSWORD, "/users/me"],
    ]) {
      if (!email || !password)
        throw new Error(`Missing ${role} demo credentials`);
      const session = await call("/auth/login", undefined, { email, password });
      try {
        if (session.user.role !== role)
          throw new Error("Unexpected authenticated role");
        await call(path, session.accessToken);
        if (role === "VENDOR") {
          await call("/vendor/onboarding", session.accessToken);
          await call("/vendor/agreements", session.accessToken);
          await call("/vendor/products?page=1&limit=5", session.accessToken);
        }
        if (role === "ADMIN")
          await call("/admin/products?page=1&limit=5", session.accessToken);
        console.log(`${role}: login and protected reads OK`);
      } finally {
        await call("/auth/logout", session.accessToken, {});
      }
    }
  }
} catch (error) {
  // Only messages constructed here are printed; network internals may contain hosts.
  console.error(
    error.name === "TimeoutError"
      ? "API request timed out"
      : error.message?.includes("HTTP ")
        ? error.message
        : "Live smoke failed; check local API availability and demo configuration.",
  );
  process.exitCode = 1;
}
