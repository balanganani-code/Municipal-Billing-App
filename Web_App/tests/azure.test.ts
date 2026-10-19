import { describe, it, expect, vi, afterEach } from "vitest";
import {
  operations,
  compileRequest,
  AzureBillingClient,
  AzureApiError,
} from "../src/domain/azure";
const find = (path: string, method: string) =>
  operations.find((o) => o.path === path && o.method === method)!;
afterEach(() => vi.unstubAllGlobals());
describe("supplied Azure contract", () => {
  it("covers every supplied operation with substituted path parameters", () => {
    expect(operations).toHaveLength(76);
    for (const op of operations) {
      const values: Record<string, string> = { payload: "{}" };
      for (const p of op.parameters)
        values[p.name] = p.schema.type === "integer" ? "12" : "water";
      const schema = op.schema as {
        required?: string[];
        properties?: Record<
          string,
          { type?: string; enum?: string[]; pattern?: string; format?: string }
        >;
      };
      for (const key of schema.required || []) {
        const f = schema.properties![key];
        values[key] =
          f.enum?.[0] ||
          (f.type === "number" || f.type === "integer"
            ? "10"
            : f.type === "boolean"
              ? "false"
              : f.pattern?.includes("13")
                ? "0000000000000"
                : f.pattern?.includes("10")
                  ? "0000000000"
                  : f.format === "email"
                    ? "test@example.com"
                    : "sample");
      }
      const r = compileRequest(op, values);
      expect(r.path).not.toContain("{");
      expect(r.path).toMatch(/^\//);
    }
  });
  it("uses exact payment body without inventing checkout fields", () =>
    expect(
      compileRequest(find("/api/me/invoices/{invoice_id}/payments", "POST"), {
        invoice_id: "3",
        amount: "12.50",
      }),
    ).toEqual({ path: "/api/me/invoices/3/payments", body: { amount: 12.5 } }));
  it("rejects missing identifiers and negative payments", () => {
    const op = find("/api/me/invoices/{invoice_id}/payments", "POST");
    expect(() => compileRequest(op, { amount: "2" })).toThrow();
    expect(() =>
      compileRequest(op, { invoice_id: "3", amount: "-1" }),
    ).toThrow();
  });
  it("does not invent optional profile changes", () =>
    expect(
      compileRequest(find("/api/me/profile", "PUT"), {
        email: "test@example.com",
      }).body,
    ).toEqual({ email: "test@example.com" }));
  it("uses exact query body and optional invoice id", () =>
    expect(
      compileRequest(find("/api/me/queries", "POST"), {
        category: "Billing",
        description: "Check charges",
        invoice_id: "5",
      }).body,
    ).toEqual({
      category: "Billing",
      description: "Check charges",
      invoice_id: 5,
    }));
  it("refuses unsecured requests to protected API routes", async () => {
    await expect(
      new AzureBillingClient().request("/api/me"),
    ).rejects.toBeInstanceOf(AzureApiError);
  });
  it("sends bearer credentials and reports backend validation details", async () => {
    const fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 422,
      text: async () => JSON.stringify({ detail: [{ msg: "Invalid value" }] }),
    });
    vi.stubGlobal("fetch", fetch);
    const c = new AzureBillingClient();
    c.setAccessToken("test-token");
    await expect(c.request("/api/me/queries", "POST", {})).rejects.toThrow(
      "Invalid value",
    );
    expect(fetch.mock.calls[0][1].headers.Authorization).toBe(
      "Bearer test-token",
    );
  });
  it("does not return fictional data after server failure", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Offline")));
    await expect(new AzureBillingClient().request("/health")).rejects.toThrow(
      "Cannot reach",
    );
  });
  it("clears rejected credentials", async () => {
    const fetch = vi.fn().mockResolvedValue({
      ok: false,
      status: 401,
      text: async () => '{"detail":"expired"}',
    });
    vi.stubGlobal("fetch", fetch);
    const c = new AzureBillingClient();
    c.setAccessToken("expired");
    await expect(c.request("/api/me")).rejects.toThrow("expired");
    await expect(c.request("/api/me")).rejects.toThrow("Sign in");
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
