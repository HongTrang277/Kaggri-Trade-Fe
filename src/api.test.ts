import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  api,
  ApiError,
  getSession,
  imageUrl,
  query,
  setSession,
  validateFile,
} from "./api";
import type { Session } from "./types";

const user = {
  id: "u",
  email: "user@example.com",
  fullName: "Test",
  phone: null,
  role: "VENDOR" as const,
  accountStatus: "ACTIVE",
};
const old: Session = { accessToken: "old", refreshToken: "refresh-old", user };
const fresh: Session = {
  accessToken: "fresh",
  refreshToken: "refresh-fresh",
  user,
};
const response = (data: unknown, status = 200) =>
  new Response(JSON.stringify({ data }), { status });
beforeEach(() => {
  vi.stubGlobal(
    "window",
    Object.assign(new EventTarget(), {
      location: { origin: "http://localhost:4200" },
    }),
  );
  const values = new Map<string, string>();
  vi.stubGlobal("sessionStorage", {
    getItem: (key: string) => values.get(key),
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  });
  setSession(null);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("API contract and session handling", () => {
  it("unwraps the BE data envelope and sends bearer authorization", async () => {
    setSession(old);
    const fetch = vi.fn().mockResolvedValue(response({ id: "product" }));
    vi.stubGlobal("fetch", fetch);
    expect(await api("/vendor/products/1")).toEqual({ id: "product" });
    expect(fetch).toHaveBeenCalledWith(
      "/api/v1/vendor/products/1",
      expect.objectContaining({ headers: { Authorization: "Bearer old" } }),
    );
  });
  it("shares one rotating refresh across simultaneous expired requests", async () => {
    setSession(old);
    const fetch = vi.fn(async (url: string, options: RequestInit) => {
      if (url.endsWith("/auth/refresh")) return response(fresh);
      return (options.headers as Record<string, string>).Authorization ===
        "Bearer old"
        ? response({}, 401)
        : response({ ok: true });
    });
    vi.stubGlobal("fetch", fetch);
    expect(
      await Promise.all([api("/vendor/products"), api("/users/me")]),
    ).toEqual([{ ok: true }, { ok: true }]);
    expect(
      fetch.mock.calls.filter(([url]) => url.endsWith("/auth/refresh")),
    ).toHaveLength(1);
    expect(getSession()?.refreshToken).toBe("refresh-fresh");
  });
  it("refreshes identity and logout endpoints too", async () => {
    setSession(old);
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(response({}, 401))
      .mockResolvedValueOnce(response(fresh))
      .mockResolvedValueOnce(response(user));
    vi.stubGlobal("fetch", fetch);
    expect(await api("/auth/me")).toEqual(user);
    expect(fetch.mock.calls[1][0]).toBe("/api/v1/auth/refresh");
  });
  it("clears revoked sessions and never retries refresh recursively", async () => {
    setSession(old);
    const fetch = vi
      .fn()
      .mockImplementation(() => Promise.resolve(response({}, 401)));
    vi.stubGlobal("fetch", fetch);
    await expect(api("/vendor/products")).rejects.toBeInstanceOf(ApiError);
    expect(getSession()).toBeNull();
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it("does not set multipart Content-Type so fetch supplies the boundary", async () => {
    const fetch = vi.fn().mockResolvedValue(response({ id: "file" }));
    vi.stubGlobal("fetch", fetch);
    const form = new FormData();
    form.set("file", new File(["data"], "a.png", { type: "image/png" }));
    await api("/vendor/onboarding/documents", "POST", form);
    expect(fetch.mock.calls[0][1].headers).not.toHaveProperty("Content-Type");
    expect(fetch.mock.calls[0][1].body).toBe(form);
  });
  it("surfaces BE business errors and request IDs without discarding the session", async () => {
    setSession(old);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response(
          JSON.stringify({
            error: { code: "INVENTORY_CONFLICT", message: "Stock changed" },
            meta: { requestId: "r-1" },
          }),
          { status: 409 },
        ),
      ),
    );
    await expect(
      api("/vendor/products/1/inventory", "PATCH", {}),
    ).rejects.toMatchObject({
      message: "Stock changed",
      code: "INVENTORY_CONFLICT",
      requestId: "r-1",
      status: 409,
    });
    expect(getSession()).toBe(old);
  });
  it("does not refresh invalid login credentials", async () => {
    setSession(old);
    const fetch = vi.fn().mockResolvedValue(response({}, 401));
    vi.stubGlobal("fetch", fetch);
    await expect(api("/auth/login", "POST", {})).rejects.toBeInstanceOf(
      ApiError,
    );
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("reports offline failures clearly", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new TypeError("Network error")),
    );
    await expect(api("/products")).rejects.toMatchObject({ status: 0 });
  });
});
describe("query, image and upload boundaries", () => {
  it("omits empty filters and encodes Vietnamese search", () => {
    expect(query({ page: 2, search: "rau cải", categoryId: "" })).toBe(
      "?page=2&search=rau+c%E1%BA%A3i",
    );
  });
  it("resolves images without duplicating the API prefix and rejects non-HTTP protocols", () => {
    expect(imageUrl("/api/v1/products/1/images/2")).toBe(
      "http://localhost:4200/api/v1/products/1/images/2",
    );
    expect(imageUrl("javascript:alert(1)")).toBe("");
  });
  it("rejects empty, wrong-type and oversized uploads", () => {
    expect(() => validateFile(undefined, 2, ["image/png"])).toThrow();
    expect(() =>
      validateFile(new File(["a"], "a.svg", { type: "image/svg+xml" }), 2, [
        "image/png",
      ]),
    ).toThrow();
    expect(() =>
      validateFile(
        new File([new Uint8Array(2097153)], "a.png", { type: "image/png" }),
        2,
        ["image/png"],
      ),
    ).toThrow();
  });
});
