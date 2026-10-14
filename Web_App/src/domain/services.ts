import type { State, User, Role, Payment, Bill } from "./models";
import { seed } from "./seed";
export const config = {
  data: import.meta.env.VITE_DATA_PROVIDER || "mock",
  auth: import.meta.env.VITE_AUTH_PROVIDER || "local",
  base: import.meta.env.VITE_API_BASE_URL || "/api/v1",
};
export class DomainError extends Error {
  constructor(
    public code: string,
    message: string,
    public status = 422,
  ) {
    super(message);
  }
}
export interface IdentityAdapter {
  login(email: string, password: string): Promise<User>;
  logout(): Promise<void>;
  token(): Promise<string | undefined>;
}
let current: User | undefined;
export class HttpClient {
  constructor(
    private getToken: () => Promise<string | undefined> = async () => undefined,
  ) {}
  async request<T>(
    path: string,
    method = "GET",
    body?: unknown,
    params?: Record<string, string | number>,
    retry = true,
  ): Promise<T> {
    const url = new URL(
      config.base.replace(/\/$/, "") + "/" + path.replace(/^\//, ""),
      location.origin,
    );
    Object.entries(params || {}).forEach(([k, v]) =>
      url.searchParams.set(k, String(v)),
    );
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    const token = await this.getToken();
    try {
      const res = await fetch(url, {
        method,
        signal: controller.signal,
        headers: {
          ...(body instanceof FormData
            ? {}
            : { "Content-Type": "application/json" }),
          "X-Correlation-ID": crypto.randomUUID(),
          ...(method !== "GET"
            ? {
                "Idempotency-Key":
                  body && typeof body === "object" && "idempotencyKey" in body
                    ? String(body.idempotencyKey)
                    : crypto.randomUUID(),
              }
            : {}),
          ...(token ? { Authorization: "Bearer " + token } : {}),
        },
        body:
          body instanceof FormData
            ? body
            : body === undefined
              ? undefined
              : JSON.stringify(body),
      });
      if (res.status === 401) {
        sessionStorage.removeItem("coj-session");
        window.dispatchEvent(new Event("coj-expired"));
      }
      if (!res.ok) {
        let e;
        try {
          e = await res.json();
        } catch {
          e = {};
        }
        if (method === "GET" && retry && [502, 503].includes(res.status))
          return this.request(path, method, body, params, false);
        throw new DomainError(
          e.error?.code || "HTTP_" + res.status,
          e.error?.message || `Request failed (${res.status}).`,
          res.status,
        );
      }
      if (res.status === 204) return undefined as T;
      return (await res.json()) as T;
    } catch (e) {
      if (e instanceof DomainError) throw e;
      throw new DomainError(
        "NETWORK_ERROR",
        "Unable to reach the service. Check your connection and retry.",
        0,
      );
    } finally {
      clearTimeout(timer);
    }
  }
}
export class DocumentService {
  static async get(path: string) {
    const token = await identity.token();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    try {
      const res = await fetch(
        config.base.replace(/\/$/, "") + "/" + path.replace(/^\//, ""),
        {
          signal: controller.signal,
          headers: {
            "X-Correlation-ID": crypto.randomUUID(),
            ...(token ? { Authorization: "Bearer " + token } : {}),
          },
        },
      );
      if (!res.ok)
        throw new DomainError(
          "DOCUMENT_UNAVAILABLE",
          "Document could not be downloaded (" + res.status + ").",
          res.status,
        );
      return res.blob();
    } finally {
      clearTimeout(timer);
    }
  }
}
export interface Repository {
  read(): Promise<State>;
  command(
    action: string,
    payload: Record<string, unknown>,
    actor: User,
  ): Promise<State>;
}
export const can = (role: Role, action: string) => {
  if (
    [
      "payment",
      "reading",
      "query",
      "arrangement",
      "rebate",
      "refund",
      "profile",
      "notification",
      "preferences",
      "document",
      "query-message",
      "rebate-renew",
    ].includes(action)
  )
    return role === "Citizen";
  if (
    [
      "customer",
      "customer-update",
      "adjustment",
      "allocation",
      "query-update",
      "query-note",
    ].includes(action)
  )
    return role === "Billing Clerk";
  if (["approve", "reject", "return"].includes(action))
    return role === "Municipal Manager";
  if (["user", "configuration", "role"].includes(action))
    return role === "System Administrator";
  return false;
};
const num = (x: unknown) => {
  const n = Number(x);
  if (!Number.isFinite(n))
    throw new DomainError("INVALID_NUMBER", "Enter a valid number.");
  return n;
};
const round = (n: number) => Math.round(n * 100) / 100;
export class MockRepository implements Repository {
  state: State;
  constructor(private persist = true) {
    try {
      this.state =
        JSON.parse(localStorage.getItem("coj-data-v1") || "null") || seed();
    } catch {
      this.state = seed();
    }
  }
  async read() {
    return structuredClone(this.state);
  }
  private save() {
    if (this.persist)
      localStorage.setItem("coj-data-v1", JSON.stringify(this.state));
  }
  audit(actor: User, action: string, entityId: string, outcome = "SUCCESS") {
    this.state.audit.push({
      id: crypto.randomUUID(),
      timestamp: new Date().toISOString(),
      actor: actor.id,
      role: actor.role,
      action,
      entity: action,
      entityId,
      outcome,
      correlationId: crypto.randomUUID(),
      ip: "Local development",
    });
    this.save();
  }
  async command(action: string, p: Record<string, unknown>, actor: User) {
    const verified = this.state.users.find(
      (u) => u.id === actor.id && u.enabled,
    );
    if (!verified)
      throw new DomainError(
        "SESSION_INVALID",
        "Identity is disabled or unknown.",
        401,
      );
    actor = verified;
    if (!can(actor.role, action))
      throw new DomainError(
        "FORBIDDEN",
        "This role cannot perform this action.",
        403,
      );
    const s = this.state;
    const id = crypto.randomUUID();
    const date = new Date().toISOString().slice(0, 10);
    const account = s.accounts.find((a) => a.id === p.accountId);
    if (
      actor.role === "Citizen" &&
      p.accountId &&
      account?.customerId !== actor.customerId
    )
      throw new DomainError(
        "FORBIDDEN",
        "You cannot access this account.",
        403,
      );
    const settleArrears = (accountId: string, amount: number) => {
      let remaining = amount;
      for (const item of (s.arrearsItems || [])
        .filter((i) => i.accountId === accountId)
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate))) {
        const applied = Math.min(item.amount, remaining);
        item.amount = round(item.amount - applied);
        remaining = round(remaining - applied);
        if (remaining <= 0) break;
      }
    };
    if (action === "payment") {
      if (!account)
        throw new DomainError(
          "ACCOUNT_NOT_FOUND",
          "Select a valid account.",
          404,
        );
      const previous = s.payments.find(
        (x) => x.idempotencyKey === p.idempotencyKey,
      );
      if (previous) return this.read();
      const amount = num(p.amount);
      if (amount <= 0 || amount > account.balance)
        throw new DomainError(
          "INVALID_AMOUNT",
          "Amount must be above zero and no higher than the account balance.",
        );
      const status = String(p.status);
      if (
        !["SUCCESS", "DECLINED", "PENDING", "FAILED", "CANCELLED"].includes(
          status,
        )
      )
        throw new DomainError("INVALID_STATUS", "Invalid payment result.");
      const payment: Payment = {
        id,
        accountId: account.id,
        amount: round(amount),
        method: String(p.method),
        status,
        date,
        reference: "COJ-PAY-" + id.slice(0, 8).toUpperCase(),
        allocated: status === "SUCCESS" ? round(amount) : 0,
        idempotencyKey: String(p.idempotencyKey),
      };
      s.payments.unshift(payment);
      if (status === "SUCCESS") {
        settleArrears(account.id, amount);
        account.balance = round(account.balance - amount);
        account.overdue = Math.max(0, round(account.overdue - amount));
        s.allocations.push({
          id: crypto.randomUUID(),
          paymentId: id,
          accountId: account.id,
          amount: round(amount),
          date,
          actor: actor.id,
        });
        s.notifications.unshift({
          id: crypto.randomUUID(),
          userId: actor.id,
          title: "Payment received",
          body: payment.reference + " · " + amount.toFixed(2),
          date,
          read: false,
          type: "Payment",
        });
      }
    } else if (action === "reading") {
      const meter = s.meters.find((m) => m.id === p.meterId);
      if (
        !meter ||
        s.accounts.find((a) => a.id === meter.accountId)?.customerId !==
          actor.customerId
      )
        throw new DomainError("FORBIDDEN", "Meter access denied.", 403);
      const last = s.readings.filter((r) => r.meterId === meter.id).at(-1)!;
      const value = num(p.reading);
      const rd = String(p.date);
      if (value <= last.reading)
        throw new DomainError(
          "READING_TOO_LOW",
          "Reading must be higher than the last accepted reading.",
        );
      if (rd <= last.date || rd > date)
        throw new DomainError(
          "INVALID_DATE",
          "Choose a date after the previous reading and no later than today.",
        );
      if (s.config.readingPhotoRequired && !p.photoId)
        throw new DomainError("EVIDENCE_REQUIRED", "Upload a meter photo.");
      const consumption = round(value - last.reading);
      s.readings.push({
        id,
        meterId: meter.id,
        reading: value,
        date: rd,
        consumption,
        type: "Actual",
        status:
          consumption > last.consumption * 3 ? "Review required" : "Accepted",
        notes: String(p.notes || ""),
        photoId: p.photoId ? String(p.photoId) : undefined,
      });
    } else if (action === "query") {
      if (!account || String(p.description || "").trim().length < 10)
        throw new DomainError(
          "DESCRIPTION_REQUIRED",
          "Describe the issue in at least 10 characters.",
        );
      const ref =
        "COJ-" +
        date.slice(0, 4) +
        "-" +
        String(s.queries.length + 1).padStart(6, "0");
      s.queries.unshift({
        id: ref,
        accountId: account.id,
        invoiceId: p.invoiceId ? String(p.invoiceId) : undefined,
        category: String(p.category),
        description: String(p.description),
        status: "SUBMITTED",
        priority: "Normal",
        timeline: [
          {
            status: "SUBMITTED",
            date,
            message: "Your query has been received.",
            actor: actor.id,
            internal: false,
          },
        ],
        evidenceIds: (p.evidenceIds || []) as string[],
        channel: String(p.channel || "Email"),
        dueDate: new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10),
      });
    } else if (action === "adjustment") {
      if (
        !account ||
        !s.bills.some((b) => b.id === p.invoiceId && b.accountId === account.id)
      )
        throw new DomainError(
          "INVOICE_NOT_FOUND",
          "Select an invoice for this account.",
        );
      const amount = num(p.amount);
      if (amount === 0 || !p.reason || !p.evidence)
        throw new DomainError(
          "EVIDENCE_REQUIRED",
          "Provide a non-zero amount, reason and evidence reference.",
        );
      s.adjustments.push({
        id,
        accountId: account.id,
        invoiceId: String(p.invoiceId),
        amount: round(amount),
        reason: String(p.reason),
        evidence: String(p.evidence),
        requestedBy: actor.id,
        status: "PENDING",
      });
    } else if (["approve", "reject", "return"].includes(action)) {
      const a = s.adjustments.find((a) => a.id === p.id);
      if (!a || a.status !== "PENDING")
        throw new DomainError(
          "CONFLICT",
          "This adjustment is no longer awaiting a decision.",
          409,
        );
      if (a.requestedBy === actor.id)
        throw new DomainError(
          "SELF_APPROVAL",
          "You cannot decide your own adjustment.",
          403,
        );
      if (!String(p.reason || "").trim())
        throw new DomainError(
          "REASON_REQUIRED",
          "A decision reason is required.",
        );
      a.status =
        action === "approve"
          ? "APPROVED"
          : action === "reject"
            ? "REJECTED"
            : "RETURNED";
      a.decisionReason = String(p.reason);
      a.decidedBy = actor.id;
      s.approvals.push({
        id,
        adjustmentId: a.id,
        actor: actor.id,
        decision: a.status,
        reason: String(p.reason),
        date,
      });
      if (action === "approve") {
        const ac = s.accounts.find((x) => x.id === a.accountId)!;
        ac.balance = round(ac.balance + a.amount);
      }
    } else if (action === "allocation") {
      const pay = s.payments.find((x) => x.id === p.paymentId);
      const amount = num(p.amount);
      if (
        !pay ||
        !account ||
        pay.status !== "SUCCESS" ||
        amount <= 0 ||
        round(pay.allocated + amount) > pay.amount
      )
        throw new DomainError(
          "OVER_ALLOCATION",
          "Allocation exceeds the remaining successful payment or is invalid.",
        );
      pay.allocated = round(pay.allocated + amount);
      settleArrears(account.id, amount);
      account.balance = round(account.balance - amount);
      account.overdue = Math.max(0, round(account.overdue - amount));
      s.allocations.push({
        id,
        paymentId: pay.id,
        accountId: account.id,
        amount: round(amount),
        date,
        actor: actor.id,
      });
    } else if (
      action === "query-update" ||
      action === "query-note" ||
      action === "query-message"
    ) {
      const q = s.queries.find((x) => x.id === p.id);
      if (!q) throw new DomainError("QUERY_NOT_FOUND", "Query not found.", 404);
      if (
        actor.role === "Citizen" &&
        s.accounts.find((a) => a.id === q.accountId)?.customerId !==
          actor.customerId
      )
        throw new DomainError("FORBIDDEN", "Case access denied.", 403);
      if (!String(p.message || "").trim())
        throw new DomainError("MESSAGE_REQUIRED", "Enter a message.");
      const allowed = [
        "SUBMITTED",
        "ASSIGNED",
        "UNDER REVIEW",
        "AWAITING INFORMATION",
        "ESCALATED",
        "ADJUSTMENT PROPOSED",
        "RESOLVED",
        "CLOSED",
      ];
      if (action === "query-update" && !allowed.includes(String(p.status)))
        throw new DomainError("INVALID_STATUS", "Select a valid query status.");
      if (action === "query-update") {
        q.status = String(p.status);
        q.assigned = actor.id;
      }
      q.timeline.push({
        status: q.status,
        date,
        message: String(p.message),
        actor: actor.id,
        internal: action === "query-note",
      });
    } else if (action === "arrangement") {
      if (!account || account.overdue <= 0)
        throw new DomainError(
          "NOT_ELIGIBLE",
          "This account has no arrears eligible for an arrangement.",
        );
      const amount = num(p.amount),
        duration = num(p.duration);
      if (
        amount <= 0 ||
        !Number.isInteger(duration) ||
        duration < 1 ||
        duration > 60 ||
        amount * duration < account.overdue ||
        !p.terms
      )
        throw new DomainError(
          "INVALID_SCHEDULE",
          "Accept the terms and choose 1–60 months covering the arrears.",
        );
      if (
        s.arrangements.some(
          (x) => x.accountId === account.id && x.status === "Submitted",
        )
      )
        throw new DomainError(
          "CONFLICT",
          "An application is already pending.",
          409,
        );
      s.arrangements.push({
        id,
        accountId: account.id,
        amount: round(amount),
        duration,
        startDate: String(p.startDate),
        status: "Submitted",
        evidenceIds: (p.evidenceIds || []) as string[],
      });
    } else if (action === "rebate") {
      if (!account || !(p.evidenceIds as string[])?.length)
        throw new DomainError(
          "EVIDENCE_REQUIRED",
          "Attach eligibility documents.",
        );
      s.rebates.push({
        id,
        accountId: account.id,
        type: String(p.type),
        status: "Submitted",
        date,
        evidenceIds: p.evidenceIds as string[],
      });
    } else if (action === "rebate-renew") {
      const rebate = s.rebates.find(
        (r) => r.id === p.id && r.accountId === account?.id,
      );
      if (!rebate || rebate.status !== "Approved")
        throw new DomainError(
          "NOT_ELIGIBLE",
          "Only an approved rebate can be renewed.",
        );
      rebate.status = "Renewal submitted";
      rebate.date = date;
    } else if (action === "refund") {
      const amount = num(p.amount);
      if (
        !account ||
        account.balance >= 0 ||
        amount <= 0 ||
        amount > Math.abs(account.balance)
      )
        throw new DomainError(
          "NO_CREDIT",
          "Refunds require an available credit balance.",
        );
      s.refunds.push({
        id,
        accountId: account.id,
        amount,
        reason: String(p.reason),
        status: "Submitted",
        date,
        evidenceIds: (p.evidenceIds || []) as string[],
      });
    } else if (action === "document") {
      if (!account)
        throw new DomainError("ACCOUNT_NOT_FOUND", "Select an account.");
      s.documents.push({
        id,
        accountId: account.id,
        name: String(p.name),
        type: "Evidence",
        date,
        mime: String(p.mime),
        data: String(p.data),
        size: num(p.size),
      });
    } else if (action === "profile") {
      const u = s.users.find((x) => x.id === actor.id)!;
      u.phone = String(p.phone || "");
      u.name = String(p.name || u.name);
    } else if (action === "notification") {
      s.notifications
        .filter((n) => n.userId === actor.id && (!p.id || n.id === p.id))
        .forEach((n) => (n.read = true));
    } else if (action === "preferences") {
      s.preferences = { ...s.preferences, ...(p as Record<string, boolean>) };
    } else if (action === "configuration") {
      s.config.adjustmentThreshold = num(p.adjustmentThreshold);
      s.config.readingPhotoRequired = Boolean(p.readingPhotoRequired);
    } else if (action === "user" || action === "role") {
      const u = s.users.find((x) => x.id === p.id);
      if (u) {
        if (
          u.id === actor.id &&
          (p.enabled === false ||
            (p.role !== undefined && p.role !== "System Administrator"))
        )
          throw new DomainError(
            "SELF_LOCKOUT",
            "You cannot remove your own administrator access.",
          );
        if (
          p.role &&
          ![
            "Citizen",
            "Billing Clerk",
            "Municipal Manager",
            "System Administrator",
            "Auditor",
          ].includes(String(p.role))
        )
          throw new DomainError("INVALID_ROLE", "Invalid role.");
        if (p.role) u.role = p.role as Role;
        if (typeof p.enabled === "boolean") u.enabled = p.enabled;
      } else {
        if (!p.name || !p.email)
          throw new DomainError("REQUIRED", "Name and email required.");
        s.users.push({
          id,
          name: String(p.name),
          email: String(p.email),
          role: p.role as Role,
          enabled: true,
        });
      }
    } else if (action === "customer-update") {
      const customer = s.customers.find((c) => c.id === p.id);
      if (!customer)
        throw new DomainError("CUSTOMER_NOT_FOUND", "Customer not found.", 404);
      if (!String(p.reason || "").trim() || !p.name || !p.email || !p.phone)
        throw new DomainError(
          "REQUIRED",
          "Verified contact fields and change reason are required.",
        );
      if (s.customers.some((c) => c.id !== customer.id && c.email === p.email))
        throw new DomainError(
          "DUPLICATE_EMAIL",
          "Email already belongs to another customer.",
          409,
        );
      customer.name = String(p.name);
      customer.email = String(p.email);
      customer.phone = String(p.phone);
    } else if (action === "customer") {
      if (!p.name || !p.email || !p.phone || !p.address)
        throw new DomainError(
          "REQUIRED",
          "Complete customer, property and contact details.",
        );
      if (s.customers.some((c) => c.email === p.email))
        throw new DomainError(
          "DUPLICATE_CUSTOMER",
          "Email already exists.",
          409,
        );
      s.customers.push({
        id,
        name: String(p.name),
        email: String(p.email),
        phone: String(p.phone),
        reference: "C-" + id.slice(0, 6),
      });
      s.properties.push({
        id: "p-" + id,
        address: String(p.address),
        erf: String(p.erf),
        type: "Residential",
        valuation: num(p.valuation),
        category: "Residential",
        valuationPeriod: "2023–2027",
      });
      s.accounts.push({
        id: "a-" + id,
        customerId: id,
        propertyId: "p-" + id,
        number: "ACC-" + id.slice(0, 6).toUpperCase(),
        balance: 0,
        overdue: 0,
        dueDate: date,
        status: "Active",
        type: "Residential",
      });
    }
    this.audit(actor, action, id);
    return this.read();
  }
}
export const mock = new MockRepository();
export class LocalIdentity implements IdentityAdapter {
  async login(email: string, password: string) {
    const registered = JSON.parse(
      localStorage.getItem("coj-credentials") || "{}",
    );
    const expected = registered[email];
    const digest = expected
      ? await passwordHash(password, expected.salt)
      : undefined;
    const u = mock.state.users.find(
      (x) =>
        (x.email === email ||
          (x.customerId &&
            mock.state.accounts.some(
              (a) => a.customerId === x.customerId && a.number === email,
            ))) &&
        x.enabled,
    );
    if (
      !u ||
      (expected ? digest !== expected.hash : password !== "CoJ@Test2026")
    ) {
      if (u) mock.audit(u, "Failed Login", u.id, "FAILED");
      throw new DomainError(
        "INVALID_CREDENTIALS",
        "Incorrect email/account number or password.",
        401,
      );
    }
    current = u;
    mock.audit(u, "Login", u.id);
    return u;
  }
  async logout() {
    if (current) mock.audit(current, "Logout", current.id);
    current = undefined;
    sessionStorage.removeItem("coj-session");
  }
  async token() {
    return undefined;
  }
}
export class EntraIdentity implements IdentityAdapter {
  private instance:
    import("@azure/msal-browser").PublicClientApplication | undefined;
  private async client() {
    if (!this.instance) {
      const { PublicClientApplication } = await import("@azure/msal-browser");
      this.instance = new PublicClientApplication({
        auth: {
          clientId: import.meta.env.VITE_ENTRA_CLIENT_ID,
          authority: import.meta.env.VITE_ENTRA_AUTHORITY,
          redirectUri: location.origin + "/login",
        },
        cache: { cacheLocation: "sessionStorage" },
      });
      await this.instance.initialize();
    }
    return this.instance;
  }
  async login() {
    const c = await this.client();
    await c.loginPopup({ scopes: [import.meta.env.VITE_ENTRA_SCOPE] });
    const u = await api.request<User>("users/me");
    current = u;
    return u;
  }
  async token() {
    const c = await this.client();
    const account = c.getAllAccounts()[0];
    if (!account) return undefined;
    const scopes = [import.meta.env.VITE_ENTRA_SCOPE];
    try {
      return (await c.acquireTokenSilent({ account, scopes })).accessToken;
    } catch {
      return (await c.acquireTokenPopup({ account, scopes })).accessToken;
    }
  }
  async logout() {
    await (await this.client()).logoutPopup();
    current = undefined;
  }
}
export const identity: IdentityAdapter =
  config.auth === "entra" ? new EntraIdentity() : new LocalIdentity();
export const api = new HttpClient(() => identity.token());
export class ApiRepository implements Repository {
  async read() {
    return api.request<State>("workspace");
  }
  async command(action: string, p: Record<string, unknown>, actor: User) {
    const routes: Record<string, [string, string]> = {
      payment: ["payments", "POST"],
      reading: [`meters/${p.meterId}/readings`, "POST"],
      query: [`accounts/${p.accountId}/queries`, "POST"],
      arrangement: [`accounts/${p.accountId}/payment-arrangements`, "POST"],
      rebate: [`accounts/${p.accountId}/rebates`, "POST"],
      refund: [`accounts/${p.accountId}/refunds`, "POST"],
      document: ["documents", "POST"],
      "query-message": [`queries/${p.id}/messages`, "POST"],
      profile: ["users/me", "PATCH"],
      notification: [
        p.id ? `notifications/${p.id}/read` : "notifications/read-all",
        p.id ? "PATCH" : "POST",
      ],
      preferences: ["notification-preferences", "PATCH"],
      adjustment: [`admin/invoices/${p.invoiceId}/adjustments`, "POST"],
      approve: [`admin/adjustments/${p.id}/approve`, "POST"],
      reject: [`admin/adjustments/${p.id}/reject`, "POST"],
      return: [`admin/adjustments/${p.id}/return`, "POST"],
      allocation: [`admin/payments/${p.paymentId}/allocations`, "POST"],
      "query-update": [`admin/queries/${p.id}`, "PATCH"],
      "query-note": [`admin/queries/${p.id}/internal-notes`, "POST"],
      customer: ["admin/customers", "POST"],
      "customer-update": [`admin/customers/${p.id}`, "PATCH"],
      "rebate-renew": [`rebates/${p.id}/renew`, "POST"],
      user: [
        p.id ? `admin/users/${p.id}` : "admin/users",
        p.id ? "PATCH" : "POST",
      ],
      role: [`admin/users/${p.id}/roles`, "PATCH"],
      configuration: ["admin/configuration", "PATCH"],
    };
    const route = routes[action];
    if (!route || !can(actor.role, action))
      throw new DomainError("FORBIDDEN", "Action not permitted.", 403);
    if (action === "payment") {
      const { ProductionPaymentProvider, redirectToProvider } =
        await import("./payment-provider");
      const intent = await new ProductionPaymentProvider().createIntent({
        accountId: String(p.accountId),
        amount: Number(p.amount),
        method: String(p.method),
        idempotencyKey: String(p.idempotencyKey),
      });
      if (intent.redirectUrl) redirectToProvider(intent.redirectUrl);
      return this.read();
    }
    if (action === "document") {
      const blob = dataUrlToBlob(String(p.data));
      const form = new FormData();
      form.append("file", blob, String(p.name));
      form.append("accountId", String(p.accountId));
      form.append("type", "Evidence");
      await api.request("documents", "POST", form);
      return this.read();
    }
    await api.request(route[0], route[1], p);
    return api.request<State>("workspace");
  }
}
const apiRepository = new ApiRepository();
export const repository: Repository =
  config.data === "api" ? apiRepository : mock;
export class BillingService {
  static explain(bill: Bill, previous?: Bill) {
    if (!previous) return "This is the first available billing period.";
    const delta = round(bill.currentCharges - previous.currentCharges);
    const changes = bill.lines
      .map((l) => ({
        service: l.service,
        difference: round(
          l.amount -
            (previous.lines.find((x) => x.service === l.service)?.amount || 0),
        ),
      }))
      .sort((a, b) => Math.abs(b.difference) - Math.abs(a.difference));
    return `Current charges ${delta >= 0 ? "increased" : "decreased"} by R${Math.abs(delta).toFixed(2)} compared with ${previous.period}. ${changes[0].service} contributed R${changes[0].difference.toFixed(2)}. ${bill.lines.some((l) => l.estimated) ? "This bill includes estimated readings." : ""} Previous balance: R${bill.previousBalance.toFixed(2)}. Payments R${bill.payments.toFixed(2)}, credits R${bill.credits.toFixed(2)}, adjustments R${bill.adjustments.toFixed(2)}.`;
  }
}
export class SearchService {
  static search(s: State, text: string, role: Role, accountId: string) {
    const items = [
      ...s.bills
        .filter((x) => role !== "Citizen" || x.accountId === accountId)
        .map((x) => ({
          title: x.id + " " + x.period,
          path: role === "Citizen" ? "/app/bills" : "/app/invoices",
        })),
      ...s.queries
        .filter((x) => role !== "Citizen" || x.accountId === accountId)
        .map((x) => ({ title: x.id + " " + x.category, path: "/app/queries" })),
      ...s.payments
        .filter((x) => role !== "Citizen" || x.accountId === accountId)
        .map((x) => ({ title: x.reference, path: "/app/history" })),
      ...s.documents
        .filter((x) => role !== "Citizen" || x.accountId === accountId)
        .map((x) => ({ title: x.name, path: "/app/documents" })),
      ...(role === "Citizen"
        ? []
        : s.customers.map((x) => ({
            title: x.name + " " + x.reference,
            path: "/app/customers",
          }))),
    ];
    return items
      .filter((x) => x.title.toLowerCase().includes(text.toLowerCase()))
      .slice(0, 20);
  }
}

async function passwordHash(password: string, salt: string) {
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(salt + password),
  );
  return Array.from(new Uint8Array(bytes))
    .map((v) => v.toString(16).padStart(2, "0"))
    .join("");
}
export class AuthService {
  static async register(p: Record<string, unknown>) {
    const email = String(p.email),
      password = String(p.password);
    if (password.length < 12)
      throw new DomainError("WEAK_PASSWORD", "Use at least 12 characters.");
    if (mock.state.users.some((u) => u.email === email))
      throw new DomainError(
        "DUPLICATE_EMAIL",
        "This email is already registered.",
        409,
      );
    const account = mock.state.accounts.find((a) => a.number === p.account);
    if (!account)
      throw new DomainError(
        "ACCOUNT_NOT_FOUND",
        "Use an existing fictional account reference, e.g. ACC-004821.",
        404,
      );
    const salt = crypto.randomUUID(),
      hash = await passwordHash(password, salt);
    const creds = JSON.parse(localStorage.getItem("coj-credentials") || "{}");
    creds[email] = { salt, hash };
    localStorage.setItem("coj-credentials", JSON.stringify(creds));
    const u: User = {
      id: crypto.randomUUID(),
      name: String(p.name),
      email,
      role: "Citizen",
      customerId: account.customerId,
      enabled: false,
    };
    mock.state.users.push(u);
    mock.audit(u, "Register", u.id);
    return email;
  }
  static async verify(email: string, code: string) {
    if (code !== "123456")
      throw new DomainError(
        "INVALID_OTP",
        "Use the local verification code 123456.",
      );
    const u = mock.state.users.find((u) => u.email === email);
    if (!u) throw new DomainError("USER_NOT_FOUND", "Identity not found.", 404);
    u.enabled = true;
    mock.audit(u, "Account Verification", u.id);
  }
  static async forgot(email: string) {
    const token = crypto.randomUUID();
    sessionStorage.setItem(
      "coj-reset",
      JSON.stringify({ email, token, expires: Date.now() + 900000 }),
    );
    return token;
  }
  static async reset(email: string, token: string, password: string) {
    const record = JSON.parse(sessionStorage.getItem("coj-reset") || "null");
    if (
      !record ||
      record.email !== email ||
      record.token !== token ||
      record.expires < Date.now()
    )
      throw new DomainError(
        "INVALID_RESET_TOKEN",
        "Reset token is invalid or expired.",
      );
    if (password.length < 12)
      throw new DomainError("WEAK_PASSWORD", "Use at least 12 characters.");
    const salt = crypto.randomUUID(),
      hash = await passwordHash(password, salt);
    const creds = JSON.parse(localStorage.getItem("coj-credentials") || "{}");
    creds[email] = { salt, hash };
    localStorage.setItem("coj-credentials", JSON.stringify(creds));
    sessionStorage.removeItem("coj-reset");
  }
}
export class BillingApplication {
  constructor(private readonly repository: Repository) {}
  read(): Promise<State> {
    return this.repository.read();
  }
  execute(
    action: string,
    payload: Record<string, unknown>,
    actor: User,
  ): Promise<State> {
    return this.repository.command(action, payload, actor);
  }
}
export const DomainService = new BillingApplication(repository);

export class ManagementService {
  static ageing(s: State, accountId?: string, service = "All") {
    const names = ["0–30", "31–60", "61–90", "90+"];
    const bands = names.map((name) => ({ name, amount: 0 }));
    for (const item of s.arrearsItems || []) {
      if (
        (accountId && item.accountId !== accountId) ||
        (service !== "All" && item.service !== service)
      )
        continue;
      const days = Math.floor(
        (Date.now() - Date.parse(item.dueDate)) / 86400000,
      );
      const i = days <= 30 ? 0 : days <= 60 ? 1 : days <= 90 ? 2 : 3;
      bands[i].amount = round(bands[i].amount + item.amount);
    }
    return bands;
  }
}

export function dataUrlToBlob(data: string) {
  const [header, encoded] = data.split(",");
  const mime = header.match(/^data:([^;]+);base64$/)?.[1];
  if (!mime || !encoded)
    throw new DomainError("INVALID_DOCUMENT", "Document data is invalid.");
  const bytes = Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0));
  return new Blob([bytes], { type: mime });
}
