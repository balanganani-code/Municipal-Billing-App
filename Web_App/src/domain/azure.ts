import contract from "./azure-contract.json";
export type Operation = (typeof contract)[number];
export const operations = contract;
export class AzureApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export class AzureBillingClient {
  private accessToken = "";
  private signedIn = false;
  readonly origin = (import.meta.env.VITE_AZURE_API_ORIGIN || "").replace(
    /\/$/,
    "",
  );
  get identityConfigured() {
    return true;
  }
  setAccessToken(value: string) {
    this.accessToken = value.trim().replace(/^Bearer\s+/i, "");
  }
  async signIn(username: string, password: string) {
    const value = await this.request("/api/auth/login", "POST", {
      username,
      password,
    });
    this.signedIn = true;
    return (value as { user: { role: string; username: string } }).user;
  }
  async restore() {
    this.signedIn = true;
    try {
      return await this.request("/api/me");
    } catch {
      this.signedIn = false;
      return null;
    }
  }
  async request(path: string, method = "GET", body?: unknown) {
    if (!path.startsWith("/") || path.startsWith("//") || path.includes("://"))
      throw new Error("Invalid API path.");
    if (
      path.startsWith("/api/") &&
      !["/api/auth/login", "/api/auth/register"].includes(path) &&
      !this.accessToken &&
      !this.signedIn
    )
      throw new AzureApiError(
        401,
        "Sign in or supply a valid development API access token first.",
      );
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 30000);
    try {
      const response = await fetch(this.origin + path, {
        method,
        credentials: "include",
        signal: controller.signal,
        headers: {
          Accept: "application/json",
          "X-CoJ-Request": "1",
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
          ...(this.accessToken
            ? { Authorization: "Bearer " + this.accessToken }
            : {}),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      const raw = await response.text();
      let value: unknown;
      try {
        value = raw ? JSON.parse(raw) : null;
      } catch {
        throw new AzureApiError(
          response.status,
          "The API returned a non-JSON response.",
        );
      }
      if (!response.ok) {
        if (response.status === 401) {
          this.accessToken = "";
          this.signedIn = false;
        }
        const detail = (value as { detail?: unknown })?.detail;
        throw new AzureApiError(
          response.status,
          typeof detail === "string"
            ? detail
            : response.status === 401
              ? "The API rejected the token. Check its issuer, audience and expiry."
              : response.status === 403
                ? "Your API identity does not have permission for this operation."
                : JSON.stringify(detail || value),
        );
      }
      return value;
    } catch (e) {
      if (e instanceof AzureApiError) throw e;
      throw new Error(
        "Cannot reach the Azure API. Check connectivity, API availability and its allowed CORS origins.",
      );
    } finally {
      clearTimeout(timer);
    }
  }
  async upload(propertyId: number, file: File) {
    const form = new FormData();
    form.append("property_id", String(propertyId));
    form.append("file", file);
    const r = await fetch(this.origin + "/api/documents", {
      method: "POST",
      credentials: "include",
      headers: {
        "X-CoJ-Request": "1",
        ...(this.accessToken
          ? { Authorization: "Bearer " + this.accessToken }
          : {}),
      },
      body: form,
    });
    const data = await r.json();
    if (!r.ok)
      throw new AzureApiError(
        r.status,
        String(data.detail || "Upload failed."),
      );
    return data;
  }
  async download(path: string) {
    const r = await fetch(this.origin + path, {
      credentials: "include",
      headers: {
        ...(this.accessToken
          ? { Authorization: "Bearer " + this.accessToken }
          : {}),
      },
    });
    if (!r.ok) throw new AzureApiError(r.status, "Document unavailable.");
    const url = URL.createObjectURL(await r.blob());
    const a = document.createElement("a");
    a.href = url;
    a.download = "coj-evidence";
    a.click();
    URL.revokeObjectURL(url);
  }
  async signOut() {
    try {
      await this.request("/api/auth/logout", "POST");
    } finally {
      this.accessToken = "";
      this.signedIn = false;
    }
  }
}
export const azure = new AzureBillingClient();
export function compileRequest(op: Operation, values: Record<string, string>) {
  let path = op.path;
  for (const parameter of op.parameters) {
    const value = values[parameter.name];
    if (!value?.trim())
      throw new Error("Enter " + parameter.name.replaceAll("_", " ") + ".");
    if (parameter.schema.type === "integer" && !/^\d+$/.test(value))
      throw new Error("Use a numeric identifier.");
    path = path.replace("{" + parameter.name + "}", encodeURIComponent(value));
  }
  const schema = op.schema as {
    properties?: Record<
      string,
      {
        type?: string;
        anyOf?: { type?: string }[];
        minimum?: number;
        exclusiveMinimum?: number;
        pattern?: string;
      }
    >;
    required?: string[];
    additionalProperties?: boolean;
  };
  if (schema.additionalProperties) {
    let body;
    try {
      body = JSON.parse(values.payload || "{}");
    } catch {
      throw new Error("Enter a valid JSON object.");
    }
    if (!body || typeof body !== "object" || Array.isArray(body))
      throw new Error("Enter a JSON object.");
    return { path, body };
  }
  if (!schema.properties) return { path, body: undefined };
  const body: Record<string, unknown> = {};
  for (const [key, field] of Object.entries(schema.properties)) {
    const value = values[key];
    if (!value) {
      if (schema.required?.includes(key))
        throw new Error("Enter " + key.replaceAll("_", " ") + ".");
      continue;
    }
    const type =
      field.type || field.anyOf?.find((x) => x.type !== "null")?.type;
    if (type === "number" || type === "integer") {
      const n = Number(value);
      if (!Number.isFinite(n) || (type === "integer" && !Number.isInteger(n)))
        throw new Error("Invalid number for " + key);
      if (
        (field.minimum !== undefined && n < field.minimum) ||
        (field.exclusiveMinimum !== undefined && n <= field.exclusiveMinimum)
      )
        throw new Error("Value out of range for " + key);
      body[key] = n;
    } else if (type === "boolean") body[key] = value === "true";
    else {
      if (field.pattern && !new RegExp(field.pattern).test(value))
        throw new Error("Invalid format for " + key);
      body[key] = value;
    }
  }
  return { path, body };
}
