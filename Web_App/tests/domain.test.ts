import { beforeEach, describe, it, expect, vi } from "vitest";
const storage = () => {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => m.get(k) || null,
    setItem: (k: string, v: string) => m.set(k, v),
    removeItem: (k: string) => m.delete(k),
  };
};
vi.stubGlobal("localStorage", storage());
vi.stubGlobal("sessionStorage", storage());
const {
  MockRepository,
  LocalIdentity,
  can,
  BillingService,
  AuthService,
  mock,
} = await import("../src/domain/services");
const { seed } = await import("../src/domain/seed");
let repo: InstanceType<typeof MockRepository>;
let users: ReturnType<typeof seed>["users"];
beforeEach(() => {
  repo = new MockRepository(false);
  repo.state = seed();
  users = repo.state.users;
});
describe("Financial controls", () => {
  it("records and allocates successful payments exactly once", async () => {
    const balance = repo.state.accounts[0].balance;
    const p = {
      accountId: "a0",
      amount: 100,
      method: "Card",
      status: "SUCCESS",
      idempotencyKey: "one",
    };
    await repo.command("payment", p, users[0]);
    await repo.command("payment", p, users[0]);
    expect(repo.state.accounts[0].balance).toBe(balance - 100);
    expect(repo.state.allocations).toHaveLength(1);
  });
  for (const status of ["DECLINED", "PENDING", "FAILED", "CANCELLED"])
    it(status + " never changes the balance", async () => {
      const balance = repo.state.accounts[0].balance;
      await repo.command(
        "payment",
        {
          accountId: "a0",
          amount: 100,
          method: "Card",
          status,
          idempotencyKey: status,
        },
        users[0],
      );
      expect(repo.state.accounts[0].balance).toBe(balance);
    });
  it("rejects zero and excessive amounts", async () => {
    for (const amount of [0, -1, 999999])
      await expect(
        repo.command(
          "payment",
          { accountId: "a0", amount, method: "Card", status: "SUCCESS" },
          users[0],
        ),
      ).rejects.toThrow();
  });
  it("prevents over-allocation", async () => {
    await expect(
      repo.command(
        "allocation",
        { paymentId: "pay-suspense", accountId: "a0", amount: 3000 },
        users[1],
      ),
    ).rejects.toThrow(/exceeds/);
    await repo.command(
      "allocation",
      { paymentId: "pay-suspense", accountId: "a0", amount: 500 },
      users[1],
    );
    expect(
      repo.state.payments.find((p) => p.id === "pay-suspense")?.allocated,
    ).toBe(500);
  });
  it("adjustments preserve invoice and require separate approval", async () => {
    const bill = structuredClone(repo.state.bills[23]),
      balance = repo.state.accounts[0].balance;
    await repo.command(
      "adjustment",
      {
        accountId: "a0",
        invoiceId: bill.id,
        amount: -100,
        reason: "Correction",
        evidence: "DOC-1",
      },
      users[1],
    );
    const a = repo.state.adjustments.at(-1)!;
    expect(repo.state.accounts[0].balance).toBe(balance);
    await expect(
      repo.command("approve", { id: a.id, reason: "Reviewed" }, users[1]),
    ).rejects.toThrow();
    await repo.command(
      "approve",
      { id: a.id, reason: "Evidence checked" },
      users[2],
    );
    expect(repo.state.bills[23]).toEqual(bill);
    expect(repo.state.accounts[0].balance).toBe(balance - 100);
    await expect(
      repo.command("approve", { id: a.id, reason: "Again" }, users[2]),
    ).rejects.toThrow();
  });
  it("rejects self approval after a role change", async () => {
    repo.state.adjustments[0].requestedBy = users[2].id;
    await expect(
      repo.command("approve", { id: "ADJ-001", reason: "Self" }, users[2]),
    ).rejects.toThrow(/own adjustment/);
  });
  it("refund requires a credit balance", async () => {
    await expect(
      repo.command(
        "refund",
        { accountId: "a0", amount: 100, reason: "Refund" },
        users[0],
      ),
    ).rejects.toThrow(/credit/);
  });
});
describe("Meter and case controls", () => {
  it("rejects lower, duplicate and future readings", async () => {
    const last = repo.state.readings
      .filter((r) => r.meterId === "m-a0-0")
      .at(-1)!;
    await expect(
      repo.command(
        "reading",
        {
          accountId: "a0",
          meterId: "m-a0-0",
          reading: last.reading,
          date: "2026-10-04",
        },
        users[0],
      ),
    ).rejects.toThrow();
    await expect(
      repo.command(
        "reading",
        {
          accountId: "a0",
          meterId: "m-a0-0",
          reading: last.reading + 10,
          date: "2099-01-01",
        },
        users[0],
      ),
    ).rejects.toThrow();
  });
  it("flags extreme consumption and enforces configured evidence", async () => {
    const last = repo.state.readings
      .filter((r) => r.meterId === "m-a0-0")
      .at(-1)!;
    repo.state.config.readingPhotoRequired = true;
    await expect(
      repo.command(
        "reading",
        {
          accountId: "a0",
          meterId: "m-a0-0",
          reading: last.reading + 9999,
          date: "2026-10-04",
        },
        users[0],
      ),
    ).rejects.toThrow(/photo/);
    repo.state.config.readingPhotoRequired = false;
    await repo.command(
      "reading",
      {
        accountId: "a0",
        meterId: "m-a0-0",
        reading: last.reading + 9999,
        date: "2026-10-04",
      },
      users[0],
    );
    expect(repo.state.readings.at(-1)?.status).toBe("Review required");
  });
  it("creates a unique query reference and citizen timeline", async () => {
    await repo.command(
      "query",
      {
        accountId: "a0",
        category: "Missing Payment",
        description: "Payment was made but not reflected.",
      },
      users[0],
    );
    const q = repo.state.queries[0];
    expect(q.id).toMatch(/^COJ-\d{4}-\d{6}$/);
    await repo.command(
      "query-note",
      { id: q.id, message: "Private investigation" },
      users[1],
    );
    await repo.command(
      "query-update",
      { id: q.id, status: "RESOLVED", message: "Payment reconciled" },
      users[1],
    );
    expect(
      q.timeline
        .filter((e) => !e.internal)
        .some((e) => e.message === "Private investigation"),
    ).toBe(false);
    expect(q.status).toBe("RESOLVED");
  });
  it("rejects short queries and invalid case states", async () => {
    await expect(
      repo.command(
        "query",
        { accountId: "a0", description: "short" },
        users[0],
      ),
    ).rejects.toThrow();
    await expect(
      repo.command(
        "query-update",
        { id: "COJ-2026-000001", status: "nonsense", message: "text" },
        users[1],
      ),
    ).rejects.toThrow();
  });
  it("checks repayment schedule coverage", async () => {
    await expect(
      repo.command(
        "arrangement",
        {
          accountId: "a0",
          amount: 10,
          duration: 2,
          terms: true,
          startDate: "2026-11-01",
        },
        users[0],
      ),
    ).rejects.toThrow();
    await repo.command(
      "arrangement",
      {
        accountId: "a0",
        amount: 300,
        duration: 6,
        terms: true,
        startDate: "2026-11-01",
      },
      users[0],
    );
    expect(repo.state.arrangements).toHaveLength(1);
  });
});
describe("Roles, accounts, identity and data", () => {
  it("citizens cannot access another customer account", async () => {
    repo.state.accounts[1].customerId = "c2";
    await expect(
      repo.command(
        "payment",
        { accountId: "a1", amount: 10, status: "SUCCESS" },
        users[0],
      ),
    ).rejects.toThrow(/access/);
  });
  it("enforces role segregation and auditor read-only access", () => {
    expect(can("Billing Clerk", "approve")).toBe(false);
    expect(can("Municipal Manager", "adjustment")).toBe(false);
    expect(can("Auditor", "payment")).toBe(false);
    expect(can("System Administrator", "role")).toBe(true);
  });
  it("disabled users cannot perform commands", async () => {
    repo.state.users[0].enabled = false;
    await expect(
      repo.command(
        "query",
        { accountId: "a0", description: "Long enough description" },
        users[0],
      ),
    ).rejects.toThrow(/disabled/);
  });
  it("prevents admin self lockout", async () => {
    await expect(
      repo.command("user", { id: users[3].id, enabled: false }, users[3]),
    ).rejects.toThrow(/own administrator/);
  });
  it("records audit events for role changes", async () => {
    await repo.command(
      "role",
      { id: users[4].id, role: "Billing Clerk" },
      users[3],
    );
    expect(repo.state.audit.at(-1)?.action).toBe("role");
  });
  it("has 3 properties, 24 bills per account, meters and no fake health", () => {
    expect(repo.state.accounts).toHaveLength(3);
    expect(repo.state.bills.filter((b) => b.accountId === "a0")).toHaveLength(
      24,
    );
    expect(repo.state.readings).toHaveLength(144);
    expect(repo.state.integrations.every((i) => i.status === "PENDING")).toBe(
      true,
    );
  });
  it("explains bills from real fixture differences", () => {
    expect(
      BillingService.explain(repo.state.bills[23], repo.state.bills[22]),
    ).toContain("Current charges");
  });
  it("local identity supports login and logout", async () => {
    mock.state = seed();
    const auth = new LocalIdentity();
    expect((await auth.login("citizen@coj.test", "CoJ@Test2026")).role).toBe(
      "Citizen",
    );
    await expect(auth.login("citizen@coj.test", "bad")).rejects.toThrow(
      /Incorrect/,
    );
    await auth.logout();
    expect(await auth.token()).toBeUndefined();
  });
  it("registration verification and local reset use entered credentials", async () => {
    mock.state = seed();
    const email = "new@example.test";
    await AuthService.register({
      email,
      password: "new-strong-password",
      account: "ACC-004821",
      name: "New Resident",
    });
    await expect(
      new LocalIdentity().login(email, "new-strong-password"),
    ).rejects.toThrow();
    await AuthService.verify(email, "123456");
    expect(
      (await new LocalIdentity().login(email, "new-strong-password")).role,
    ).toBe("Citizen");
    const token = await AuthService.forgot(email);
    await AuthService.reset(email, token, "reset-strong-password");
    expect(
      (await new LocalIdentity().login(email, "reset-strong-password")).email,
    ).toBe(email);
  });
});
