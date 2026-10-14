import type { State, Role } from "./models";
export const roles: Role[] = [
  "Citizen",
  "Billing Clerk",
  "Municipal Manager",
  "System Administrator",
  "Auditor",
];
export const seed = (): State => {
  const users = roles.map((role, i) => ({
    id: "u" + i,
    name: [
      "Thandi Mokoena",
      "Bongi Dlamini",
      "Naledi Khumalo",
      "Alex Naidoo",
      "Aisha Patel",
    ][i],
    email: ["citizen", "clerk", "manager", "admin", "auditor"][i] + "@coj.test",
    role,
    enabled: true,
    customerId: i === 0 ? "c1" : undefined,
  }));
  const customers = [
    {
      id: "c1",
      name: "Thandi Mokoena",
      email: "citizen@coj.test",
      phone: "010 000 0101",
      reference: "C-004821",
    },
    {
      id: "c2",
      name: "Sibusiso Ndlovu",
      email: "sibusiso@example.test",
      phone: "010 000 0102",
      reference: "C-004822",
    },
  ];
  const properties = [
    "12 Sandton Drive, Sandton",
    "46 Juta Street, Braamfontein",
    "8 Main Road, Melville",
  ].map((address, i) => ({
    id: "p" + i,
    address,
    erf: String(1234 + i),
    type: i === 1 ? "Commercial" : "Residential",
    valuation: 950000 + i * 380000,
    category: i === 1 ? "Business" : "Residential",
    valuationPeriod: "2023–2027",
  }));
  const accounts = properties.map((p, i) => ({
    id: "a" + i,
    customerId: "c1",
    propertyId: p.id,
    number: "ACC-00482" + (i + 1),
    balance: 0,
    overdue: 1230 + i * 210,
    dueDate: "2026-10-18",
    status: "Active",
    type: p.type,
  }));
  const bills = accounts.flatMap((a, ai) =>
    Array.from({ length: 24 }, (_, i) => {
      const date = new Date(Date.UTC(2024, 10 + i, 1));
      const period = date.toISOString().slice(0, 7);
      const quantities = [
        310 + ai * 85 + Math.round(Math.sin(i) * 60) + i * 4,
        16 + ai * 3 + Math.round(Math.sin(i * 0.8) * 4),
        1,
        1,
        1,
      ];
      const rates = [4.98, 38, 1304 + ai * 80, 520, 570];
      const lines = [
        "Electricity",
        "Water",
        "Property rates",
        "Sanitation",
        "Refuse",
      ].map((service, j) => ({
        service,
        quantity: quantities[j],
        unit: j === 0 ? "kWh" : j === 1 ? "kL" : "month",
        rate: rates[j],
        amount: Math.round(quantities[j] * rates[j] * 100) / 100,
        estimated: j < 2 && i % 5 === 0,
      }));
      const sum = lines.reduce((s, l) => s + l.amount, 0);
      return {
        id: `INV-${a.id}-${period}`,
        accountId: a.id,
        period,
        date: period + "-01",
        dueDate: period + "-18",
        previousBalance: i === 23 ? a.overdue : 0,
        payments: 0,
        credits: 0,
        adjustments: 0,
        lines,
        currentCharges: sum,
        total: sum + (i === 23 ? a.overdue : 0),
        status: i === 23 ? "Issued" : "Paid",
      };
    }),
  );
  accounts.forEach((a) => {
    a.balance = bills.filter((b) => b.accountId === a.id).at(-1)!.total;
  });
  const meters = accounts.flatMap((a) =>
    ["Electricity", "Water"].map((service, j) => ({
      id: `m-${a.id}-${j}`,
      accountId: a.id,
      number: `COJ-${a.id}-00${j + 1}`,
      service,
      unit: j === 0 ? "kWh" : "kL",
    })),
  );
  const readings = meters.flatMap((m) => {
    let reading = m.service === "Electricity" ? 9000 : 500;
    return bills
      .filter((b) => b.accountId === m.accountId)
      .map((b, i) => {
        const line = b.lines.find((l) => l.service === m.service)!;
        reading += line.quantity;
        return {
          id: `r-${m.id}-${i}`,
          meterId: m.id,
          reading,
          date: b.date,
          consumption: line.quantity,
          type: line.estimated ? "Estimated" : "Actual",
          status: "Accepted",
        };
      });
  });
  const payments = accounts.flatMap((a) =>
    bills
      .filter((b) => b.accountId === a.id)
      .slice(0, -1)
      .map((b, i) => ({
        id: `pay-${a.id}-${i}`,
        accountId: a.id,
        amount: b.total,
        method: i % 2 ? "Card" : "Instant EFT",
        status: "SUCCESS",
        date: b.period + "-15",
        reference: `COJ-PAY-${a.id}-${i}`,
        allocated: b.total,
        idempotencyKey: `seed-${a.id}-${i}`,
      })),
  );
  payments.push({
    id: "pay-suspense",
    accountId: "",
    amount: 2486.7,
    method: "Bank transfer",
    status: "SUCCESS",
    date: "2026-10-01",
    reference: "SUSP-2026-001",
    allocated: 0,
    idempotencyKey: "susp-1",
  });
  const queries = [
    {
      id: "COJ-2026-000001",
      accountId: "a0",
      category: "Estimated Reading",
      description: "Please verify my September electricity reading.",
      status: "UNDER REVIEW",
      priority: "Normal",
      assigned: "u1",
      timeline: [
        {
          status: "SUBMITTED",
          date: "2026-09-29",
          message: "Your query has been received.",
          actor: "u0",
          internal: false,
        },
        {
          status: "UNDER REVIEW",
          date: "2026-09-30",
          message: "A billing officer is checking your reading.",
          actor: "u1",
          internal: false,
        },
      ],
      evidenceIds: [],
      channel: "Email",
      dueDate: "2026-10-07",
    },
  ];
  payments.sort((a, b) => b.date.localeCompare(a.date));
  const arrearsItems = accounts.flatMap((a) =>
    ["2026-09-18", "2026-08-18", "2026-07-18", "2026-05-18"].map(
      (dueDate, i) => ({
        id: "age-" + a.id + "-" + i,
        accountId: a.id,
        dueDate,
        service: i % 2 ? "Water" : "Electricity",
        amount: Math.round(a.overdue * [0.4, 0.25, 0.2, 0.15][i] * 100) / 100,
      }),
    ),
  );
  const valuations = properties.flatMap((p) =>
    [2023, 2024, 2025, 2026].map((year, i) => ({
      id: "val-" + p.id + "-" + year,
      propertyId: p.id,
      period: year + "/" + (year + 1),
      value: p.valuation - (3 - i) * 50000,
      category: p.category,
    })),
  );
  return {
    arrearsItems,
    valuations,
    users,
    customers,
    properties,
    accounts,
    bills,
    meters,
    readings,
    payments,
    allocations: [],
    queries,
    adjustments: [
      {
        id: "ADJ-001",
        accountId: "a0",
        invoiceId: bills.at(23)!.id,
        amount: -120,
        reason: "Estimated reading correction",
        evidence: "Meter comparison verified; fictional fixture",
        requestedBy: "u1",
        status: "PENDING",
      },
    ],
    approvals: [],
    arrangements: [],
    rebates: [],
    refunds: [],
    documents: bills.map((b) => ({
      id: "doc-" + b.id,
      accountId: b.accountId,
      name: b.period + " statement",
      type: "Statement",
      date: b.date,
      mime: "application/pdf",
    })),
    notifications: [
      {
        id: "n1",
        userId: "u0",
        title: "October statement available",
        body: "Your new statement is ready to view.",
        date: "2026-10-01",
        read: false,
        type: "Statement",
      },
      {
        id: "n2",
        userId: "u0",
        title: "Query update",
        body: "Your meter query is under review.",
        date: "2026-09-30",
        read: false,
        type: "Query",
      },
    ],
    audit: [],
    integrations: [
      "Billing API",
      "Payment Gateway",
      "Meter Data",
      "Notifications",
      "Identity",
      "Database/API Backend",
      "Document Service",
      "Legacy Integration",
    ].map((name, i) => ({
      id: "int" + i,
      name,
      status: "PENDING",
      latency: 0,
      lastSuccess: "Not connected",
      retryCount: 0,
      failureCount: 0,
    })),
    preferences: { email: true, sms: false, readingReminder: true },
    config: { adjustmentThreshold: 500, readingPhotoRequired: false },
  };
};
