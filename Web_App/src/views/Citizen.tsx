import type { Payment } from "../domain/models";
import { useState, useRef, useEffect } from "react";
import { Link } from "react-router-dom";
import { useApp } from "../app/context";
import {
  BillingService,
  repository,
  config,
  DocumentService,
  dataUrlToBlob,
} from "../domain/services";
import {
  Panel,
  Kpis,
  Table,
  Badge,
  Field,
  Form,
  money,
  downloadPdf,
  download,
  Export,
} from "./components";
import { Chart } from "./components";
export default function Citizen({ page }: { page: string }) {
  const { state: s, user, accountId, act, setAccountId, setNotice } = useApp();
  const [preview, setPreview] = useState<{
    url: string;
    mime: string;
    name: string;
  } | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (preview) dialog.current?.showModal();
    return () => {
      if (preview) URL.revokeObjectURL(preview.url);
    };
  }, [preview]);
  const [period, setPeriod] = useState(12),
    [selectedBill, setSelectedBill] = useState(""),
    [filter, setFilter] = useState(""),
    [step, setStep] = useState(0),
    [amount, setAmount] = useState(""),
    [method, setMethod] = useState("Card"),
    [outcome, setOutcome] = useState("SUCCESS"),
    [paymentKey, setPaymentKey] = useState(crypto.randomUUID()),
    [lastPayment, setLastPayment] = useState(""),
    [error, setError] = useState(""),
    [queryId, setQueryId] = useState(""),
    [meterId, setMeterId] = useState(""),
    [evidence, setEvidence] = useState<string[]>([]),
    [schedule, setSchedule] = useState({ amount: 300, duration: 6 });
  if (!s || !user) return null;
  const accounts = s.accounts.filter((a) => a.customerId === user.customerId),
    account = accounts.find((a) => a.id === accountId) || accounts[0];
  if (!account)
    return (
      <Panel title="No linked accounts">
        Contact support to link a municipal account.
      </Panel>
    );
  const property = s.properties.find((p) => p.id === account.propertyId)!;
  const bills = s.bills.filter((b) => b.accountId === account.id);
  const bill = bills.find((b) => b.id === selectedBill) || bills.at(-1)!;
  const payments = s.payments.filter((p) => p.accountId === account.id);
  const meters = s.meters.filter((m) => m.accountId === account.id);
  const meter = meters.find((m) => m.id === meterId) || meters[0];
  const readings = s.readings.filter((r) => r.meterId === meter?.id);
  const lastReading = readings.at(-1);
  const queries = s.queries.filter((q) => q.accountId === account.id);
  const query = queries.find((q) => q.id === queryId) || queries[0];
  if (
    !bills.length &&
    ["dashboard", "bills", "consumption", "property"].includes(page)
  )
    return (
      <Panel title="No billing records yet">
        <p>
          This account has no posted invoices. Your first statement will appear
          after a billing run.
        </p>
      </Panel>
    );
  const months = bills.slice(-period).map((b) => ({
    name: b.period,
    total: b.currentCharges,
    ...Object.fromEntries(b.lines.map((l) => [l.service, l.quantity])),
  }));
  const periodControl = (
    <select
      aria-label="Chart period"
      value={period}
      onChange={(e) => setPeriod(Number(e.target.value))}
    >
      {[6, 12, 24].map((n) => (
        <option key={n} value={n}>
          {n} months
        </option>
      ))}
    </select>
  );
  const billPdf = () =>
    config.data === "api"
      ? DocumentService.get("statements/" + bill.id + "/pdf").then((blob) =>
          download(bill.id + ".pdf", blob),
        )
      : downloadPdf(bill.id + ".pdf", "Statement " + bill.period, [
          `Account ${account.number} | ${property.address}`,
          `Statement ${bill.id} | Due ${bill.dueDate}`,
          ...bill.lines.map(
            (l) =>
              `${l.service}: ${l.quantity} ${l.unit} x ${money(l.rate)} = ${money(l.amount)} ${l.estimated ? "(Estimated)" : ""}`,
          ),
          `Previous balance ${money(bill.previousBalance)}`,
          `Payments ${money(bill.payments)} | Credits ${money(bill.credits)} | Adjustments ${money(bill.adjustments)}`,
          `Total ${money(bill.total)}`,
        ]);
  const receiptPdf = (p: Payment) =>
    config.data === "api"
      ? DocumentService.get("payments/" + p.id + "/receipt").then((blob) =>
          download(p.reference + ".pdf", blob),
        )
      : downloadPdf(p.reference + ".pdf", "Sandbox payment receipt", [
          p.reference,
          account.number,
          p.date,
          money(p.amount),
          p.method,
          p.status,
        ]);
  async function upload(file: File | undefined) {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setError("Maximum file size is 2 MB.");
      return;
    }
    if (!["application/pdf", "image/png", "image/jpeg"].includes(file.type)) {
      setError("Upload a PDF, PNG or JPEG.");
      return;
    }
    const data = await new Promise<string>((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result));
      r.onerror = reject;
      r.readAsDataURL(file);
    });
    await act("document", {
      accountId: account.id,
      name: file.name,
      mime: file.type,
      size: file.size,
      data,
    });
    const fresh = await repository.read();
    setEvidence((prev) => [
      ...prev,
      fresh.documents.find((d) => d.data === data)?.id || "",
    ]);
    setNotice(
      "Evidence uploaded. Attachments will be scanned by the production backend.",
    );
  }
  const Upload = (
    <Field label="Supporting document / photo (PDF, PNG, JPEG; max 2 MB)">
      <input
        type="file"
        accept="application/pdf,image/png,image/jpeg"
        onChange={async (e) => {
          try {
            await upload(e.target.files?.[0]);
          } catch (e) {
            setError((e as Error).message);
          }
        }}
      />
      {evidence.length > 0 && (
        <small>{evidence.length} attachment(s) selected</small>
      )}
    </Field>
  );
  if (page === "dashboard")
    return (
      <>
        <div className="account-banner">
          <div>
            <span className="eyebrow">{account.number}</span>
            <h2>{property.address}</h2>
            <p>Everything you need to manage your municipal services.</p>
          </div>
          <Link className="light-button" to="/app/payments">
            Pay now
          </Link>
        </div>
        <Kpis
          items={[
            {
              label: "Current balance",
              value: money(account.balance),
              detail: "Posted account balance",
            },
            { label: "Amount due", value: money(account.balance) },
            { label: "Account status", value: account.status },
            {
              label: "Overdue",
              value: money(account.overdue),
              detail: "Review your payment options",
            },
            {
              label: "Last payment",
              value: money(
                payments.find((p) => p.status === "SUCCESS")?.amount || 0,
              ),
            },
            {
              label: "Next due date",
              value: account.dueDate,
              detail: account.status,
            },
          ]}
        />
        <div className="actions">
          <Link className="primary" to="/app/payments">
            Make a payment
          </Link>
          <Link className="secondary" to="/app/bills">
            View statement
          </Link>
          {periodControl}
        </div>
        <div className="two-col">
          <Chart
            title="Bill composition"
            type="donut"
            data={bill.lines.map((l) => ({
              name: l.service,
              amount: l.amount,
            }))}
            keys={["amount"]}
          />
          <Chart
            title="Monthly municipal charges (R)"
            data={months}
            keys={["total"]}
          />
        </div>
        <div className="two-col">
          <Panel title="Quick actions">
            <div className="quick-grid">
              {[
                ["meters", "Submit meter reading"],
                ["queries", "Log a billing query"],
                ["arrangements", "Arrange arrears"],
                ["property", "Understand property rates"],
              ].map(([p, t]) => (
                <Link className="quick" key={p} to={"/app/" + p}>
                  {t}
                </Link>
              ))}
            </div>
          </Panel>
          <Panel title="Recent activity">
            <Table
              headers={["Date", "Activity", "Status"]}
              rows={[
                ...payments
                  .slice(0, 2)
                  .map((p) => [p.date, p.reference, <Badge>{p.status}</Badge>]),
                ...queries
                  .slice(0, 2)
                  .map((q) => [
                    q.timeline.at(-1)?.date,
                    q.category,
                    <Badge>{q.status}</Badge>,
                  ]),
              ]}
            />
          </Panel>
        </div>
      </>
    );
  if (page === "accounts")
    return (
      <Panel title="My municipal accounts">
        <Table
          headers={[
            "Account",
            "Property",
            "Type",
            "Balance",
            "Overdue",
            "Due",
            "Status",
            "",
          ]}
          rows={accounts.map((a) => [
            a.number,
            s.properties.find((p) => p.id === a.propertyId)?.address,
            a.type,
            money(a.balance),
            money(a.overdue),
            a.dueDate,
            <Badge>{a.status}</Badge>,
            <button
              onClick={() => {
                setAccountId(a.id);
                setNotice(
                  "Account selected. All account screens now use this property.",
                );
              }}
            >
              Select
            </button>,
          ])}
        />
      </Panel>
    );
  if (page === "bills")
    return (
      <>
        <Panel
          title="Bills & statements"
          aside={
            <select
              aria-label="Billing period"
              value={bill.id}
              onChange={(e) => setSelectedBill(e.target.value)}
            >
              {bills
                .slice()
                .reverse()
                .map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.period} · {money(b.total)}
                  </option>
                ))}
            </select>
          }
        >
          <div className="bill-summary">
            <div>
              <span className="eyebrow">{bill.id}</span>
              <h2>{bill.period} statement</h2>
              <p>
                {account.number} · {property.address}
              </p>
              <Badge>{bill.status}</Badge>
            </div>
            <div>
              <small>Total statement amount</small>
              <h1>{money(bill.total)}</h1>
              <p>Due {bill.dueDate}</p>
            </div>
          </div>
          <div className="actions">
            <button onClick={() => void billPdf()}>Download PDF</button>
            <button onClick={() => window.print()}>Print</button>
            <button
              onClick={() => {
                window.location.href =
                  "mailto:" +
                  user.email +
                  "?subject=" +
                  encodeURIComponent("CoJ statement " + bill.period) +
                  "&body=" +
                  encodeURIComponent(
                    "Please find your statement " +
                      bill.id +
                      ". Download it from your secure account.",
                  );
                setNotice(
                  "Email draft opened. Download and attach the statement before sending.",
                );
              }}
            >
              Email draft
            </button>
            <Link className="secondary" to="/app/queries">
              Dispute this bill
            </Link>
            <Link className="primary" to="/app/payments">
              Pay account
            </Link>
          </div>
          <Table
            headers={["Service", "Quantity", "Tariff", "Amount", "Reading"]}
            rows={bill.lines.map((l) => [
              l.service,
              l.quantity + " " + l.unit,
              money(l.rate),
              money(l.amount),
              l.estimated ? "Estimated" : "Actual",
            ])}
          />
          <Kpis
            items={[
              { label: "Previous balance", value: money(bill.previousBalance) },
              {
                label: "Payments / credits",
                value: money(bill.payments + bill.credits),
              },
              { label: "Adjustments", value: money(bill.adjustments) },
              { label: "Current charges", value: money(bill.currentCharges) },
            ]}
          />
        </Panel>
        <Panel title="Explain my bill">
          <p>{BillingService.explain(bill, bills[bills.indexOf(bill) - 1])}</p>
        </Panel>
        <Chart
          title="Compare monthly charges (R)"
          data={months}
          keys={["total"]}
        />
      </>
    );
  if (page === "payments") {
    const paid = payments.find((p) => p.idempotencyKey === lastPayment);
    return (
      <Panel title="Make a payment">
        <div className="steps">
          {["Details", "Method", "Review", "Result"].map((x, i) => (
            <span className={step === i ? "current" : ""} key={x}>
              {i + 1} · {x}
            </span>
          ))}
        </div>
        <p className="info">
          {config.data === "mock"
            ? "Sandbox payment provider. No card details or real funds are accepted."
            : "You will continue to the configured hosted payment provider. Card details stay with the provider."}
        </p>
        {step === 0 ? (
          <>
            <Field label="Account">
              <select
                value={accountId}
                onChange={(e) => {
                  setAccountId(e.target.value);
                  setAmount("");
                }}
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.number}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Payment amount">
              <select
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              >
                <option value="">
                  Full balance · {money(account.balance)}
                </option>
                <option
                  value={String(Math.min(account.overdue, account.balance))}
                >
                  Overdue amount · {money(account.overdue)}
                </option>
                <option value="custom">Custom amount</option>
              </select>
            </Field>
            {amount === "custom" && (
              <Field label="Custom amount (R)">
                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  id="custom-payment"
                />
              </Field>
            )}
            <button
              className="primary"
              onClick={() => {
                const v =
                  amount === "custom"
                    ? (
                        document.getElementById(
                          "custom-payment",
                        ) as HTMLInputElement
                      ).value
                    : amount || String(account.balance);
                if (Number(v) <= 0 || Number(v) > account.balance) {
                  setError(
                    "Enter an amount above zero and within the balance.",
                  );
                  return;
                }
                setAmount(v);
                setError("");
                setStep(1);
              }}
            >
              Continue
            </button>
          </>
        ) : step === 1 ? (
          <>
            <Field label="Payment method">
              <select
                value={method}
                onChange={(e) => setMethod(e.target.value)}
              >
                {["Card", "Instant EFT", "Bank transfer"].map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            </Field>
            <p>Saved methods require a connected payment provider.</p>
            <button onClick={() => setStep(0)}>Back</button>
            <button className="primary" onClick={() => setStep(2)}>
              Review payment
            </button>
          </>
        ) : step === 2 ? (
          <>
            <h2>{money(Number(amount))}</h2>
            <p>
              {account.number} · {method}
            </p>
            {config.data === "mock" && (
              <Field label="Sandbox provider result">
                <select
                  value={outcome}
                  onChange={(e) => setOutcome(e.target.value)}
                >
                  {[
                    "SUCCESS",
                    "DECLINED",
                    "PENDING",
                    "FAILED",
                    "CANCELLED",
                  ].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </Field>
            )}
            <button onClick={() => setStep(1)}>Back</button>
            <button
              className="primary"
              onClick={async () => {
                try {
                  await act("payment", {
                    accountId: account.id,
                    amount,
                    method,
                    status: outcome,
                    idempotencyKey: paymentKey,
                  });
                  setLastPayment(paymentKey);
                  setStep(3);
                  setError("");
                } catch (e) {
                  setError((e as Error).message);
                }
              }}
            >
              {config.data === "mock"
                ? "Submit to sandbox provider"
                : "Continue to payment provider"}
            </button>
          </>
        ) : (
          <>
            <h2>
              Payment <Badge>{paid?.status}</Badge>
            </h2>
            <p>{paid?.reference}</p>
            <p>
              {paid?.status === "SUCCESS"
                ? "Payment confirmed and allocated. The account balance has been updated."
                : paid?.status === "PENDING"
                  ? "Awaiting provider confirmation. The balance has not changed."
                  : "The balance has not changed. You can try again."}
            </p>
            {paid?.status === "SUCCESS" && (
              <button onClick={() => void receiptPdf(paid)}>
                Download receipt
              </button>
            )}
            <button
              className="primary"
              onClick={() => {
                setStep(0);
                setPaymentKey(crypto.randomUUID());
                setAmount("");
              }}
            >
              New payment
            </button>
          </>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
      </Panel>
    );
  }
  if (page === "history")
    return (
      <Panel
        title="Payment history"
        aside={
          <Export
            name="payments.csv"
            headers={["Date", "Reference", "Amount", "Method", "Status"]}
            rows={payments.map((p) => [
              p.date,
              p.reference,
              p.amount,
              p.method,
              p.status,
            ])}
          />
        }
      >
        <input
          aria-label="Filter payments"
          placeholder="Filter date, method or status"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        <Table
          headers={[
            "Date",
            "Reference",
            "Method",
            "Amount",
            "Status",
            "Receipt",
          ]}
          rows={payments
            .filter((p) =>
              JSON.stringify(p).toLowerCase().includes(filter.toLowerCase()),
            )
            .map((p) => [
              p.date,
              p.reference,
              p.method,
              money(p.amount),
              <Badge>{p.status}</Badge>,
              p.status === "SUCCESS" ? (
                <button onClick={() => void receiptPdf(p)}>Download</button>
              ) : (
                "Awaiting confirmation"
              ),
            ])}
        />
      </Panel>
    );
  if (page === "meters")
    return (
      <>
        <Panel title="My meters">
          <Table
            headers={["Meter", "Service", "Last reading", "Date", ""]}
            rows={meters.map((m) => {
              const r = s.readings.filter((x) => x.meterId === m.id).at(-1);
              return [
                m.number,
                m.service,
                r?.reading,
                r?.date,
                <button onClick={() => setMeterId(m.id)}>Select</button>,
              ];
            })}
          />
        </Panel>
        <div className="two-col">
          <Panel title="Submit a meter reading">
            <Form
              label="Submit reading"
              onSubmit={(p) =>
                act("reading", {
                  ...p,
                  accountId: account.id,
                  meterId: meter.id,
                  photoId: evidence[0],
                })
              }
            >
              <Field label="Meter">
                <select
                  value={meter.id}
                  onChange={(e) => setMeterId(e.target.value)}
                >
                  {meters.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.service} · {m.number}
                    </option>
                  ))}
                </select>
              </Field>
              <p>
                Previous reading:{" "}
                <b>
                  {lastReading?.reading} {meter.unit}
                </b>{" "}
                on {lastReading?.date}
              </p>
              <Field label="New cumulative reading">
                <input
                  required
                  name="reading"
                  type="number"
                  min={lastReading?.reading}
                  step="0.01"
                />
              </Field>
              <Field label="Reading date">
                <input
                  required
                  name="date"
                  type="date"
                  defaultValue={new Date().toISOString().slice(0, 10)}
                />
              </Field>
              {Upload}
              <Field label="Notes">
                <textarea name="notes" />
              </Field>
            </Form>
            {error && <p className="error">{error}</p>}
          </Panel>
          <Chart
            title={meter.service + " consumption (" + meter.unit + ")"}
            data={readings.slice(-period).map((r) => ({
              name: r.date.slice(0, 7),
              Actual: r.type === "Actual" ? r.consumption : 0,
              Estimated: r.type === "Estimated" ? r.consumption : 0,
            }))}
            keys={["Actual", "Estimated"]}
            type="bar"
          />
        </div>
        <Panel title="Reading history" aside={periodControl}>
          <Table
            headers={["Date", "Reading", "Consumption", "Type", "Status"]}
            rows={readings
              .slice()
              .reverse()
              .map((r) => [
                r.date,
                r.reading,
                r.consumption + " " + meter.unit,
                r.type,
                <Badge>{r.status}</Badge>,
              ])}
          />
        </Panel>
      </>
    );
  if (page === "consumption")
    return (
      <>
        <div className="actions">{periodControl}</div>
        <div className="two-col">
          {meters.map((m) => {
            const rs = s.readings
              .filter((r) => r.meterId === m.id)
              .slice(-period);
            const avg = rs.reduce((v, r) => v + r.consumption, 0) / rs.length;
            return (
              <div key={m.id}>
                <Kpis
                  items={[
                    {
                      label: m.service + " average",
                      value: avg.toFixed(1) + " " + m.unit,
                    },
                    {
                      label: "Peak",
                      value:
                        Math.max(...rs.map((r) => r.consumption)) +
                        " " +
                        m.unit,
                    },
                    {
                      label: "Change vs prior month",
                      value:
                        rs.length > 1
                          ? (
                              (rs.at(-1)!.consumption / rs.at(-2)!.consumption -
                                1) *
                              100
                            ).toFixed(1) + "%"
                          : "N/A",
                    },
                  ]}
                />
                <Chart
                  title={m.service + " actual vs estimated"}
                  data={rs.map((r) => ({
                    name: r.date.slice(0, 7),
                    Actual: r.type === "Actual" ? r.consumption : 0,
                    Estimated: r.type === "Estimated" ? r.consumption : 0,
                  }))}
                  keys={["Actual", "Estimated"]}
                  type="bar"
                />
              </div>
            );
          })}
        </div>
        <Chart
          title="Monthly charges by service (R)"
          data={bills.slice(-period).map((b) => ({
            name: b.period,
            ...Object.fromEntries(b.lines.map((l) => [l.service, l.amount])),
          }))}
          keys={[
            "Electricity",
            "Water",
            "Property rates",
            "Sanitation",
            "Refuse",
          ]}
        />
        <Chart
          title="Payment history (R)"
          data={payments
            .slice(-period)
            .map((p) => ({ name: p.date.slice(0, 7), amount: p.amount }))}
          keys={["amount"]}
        />
      </>
    );
  if (page === "queries")
    return (
      <>
        <div className="two-col">
          <Panel title="Log a billing query">
            <Form
              label="Submit query"
              onSubmit={(p) =>
                act("query", {
                  ...p,
                  accountId: account.id,
                  evidenceIds: evidence.filter(Boolean),
                  invoiceId: bill.id,
                })
              }
            >
              <Field label="Category">
                <select name="category">
                  {[
                    "Incorrect Reading",
                    "Estimated Reading",
                    "Missing Payment",
                    "Duplicate Charge",
                    "Incorrect Tariff",
                    "Property Rates",
                    "Refund",
                    "Account Ownership",
                    "Other",
                  ].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </Field>
              <Field label="Describe the issue">
                <textarea name="description" required minLength={10} />
              </Field>
              {Upload}
              <Field label="Preferred contact">
                <select name="channel">
                  <option>Email</option>
                  <option>Phone</option>
                </select>
              </Field>
            </Form>
          </Panel>
          <Panel title="Your queries">
            <Table
              headers={["Reference", "Category", "Status", ""]}
              rows={queries.map((q) => [
                q.id,
                q.category,
                <Badge>{q.status}</Badge>,
                <button onClick={() => setQueryId(q.id)}>View timeline</button>,
              ])}
            />
          </Panel>
        </div>
        {query && (
          <Panel title={query.id + " · Timeline"}>
            <p>{query.description}</p>
            <p>Target response date: {query.dueDate}</p>
            <ol className="timeline">
              {query.timeline
                .filter((e) => !e.internal)
                .map((e, i) => (
                  <li key={i}>
                    <Badge>{e.status}</Badge>
                    <small>{e.date}</small>
                    <p>{e.message}</p>
                  </li>
                ))}
            </ol>
            <Form
              label="Send case message"
              onSubmit={(p) =>
                act("query-message", {
                  ...p,
                  id: query.id,
                  accountId: account.id,
                })
              }
            >
              <Field label="Message to the billing officer">
                <textarea name="message" required />
              </Field>
            </Form>
          </Panel>
        )}
      </>
    );
  if (page === "arrangements")
    return (
      <>
        <Kpis
          items={[
            { label: "Outstanding balance", value: money(account.balance) },
            { label: "Arrears", value: money(account.overdue) },
            {
              label: "Application eligibility",
              value: account.overdue > 0 ? "Arrears present" : "No arrears",
            },
          ]}
        />
        <div className="two-col">
          <Panel title="Apply for a payment arrangement">
            <Form
              label="Submit application"
              onSubmit={(p) =>
                act("arrangement", {
                  ...p,
                  accountId: account.id,
                  terms: p.terms === "on",
                  evidenceIds: evidence.filter(Boolean),
                })
              }
            >
              <Field label="Monthly amount (R)">
                <input
                  name="amount"
                  type="number"
                  min="1"
                  required
                  value={schedule.amount}
                  onChange={(e) =>
                    setSchedule({ ...schedule, amount: Number(e.target.value) })
                  }
                />
              </Field>
              <Field label="Duration (months)">
                <input
                  name="duration"
                  type="number"
                  min="1"
                  max="60"
                  required
                  value={schedule.duration}
                  onChange={(e) =>
                    setSchedule({
                      ...schedule,
                      duration: Number(e.target.value),
                    })
                  }
                />
              </Field>
              <Field label="Start date">
                <input
                  type="date"
                  name="startDate"
                  required
                  defaultValue="2026-11-01"
                />
              </Field>
              {Upload}
              <label className="check">
                <input name="terms" type="checkbox" required />I accept the
                proposed schedule, subject to municipal approval.
              </label>
            </Form>
          </Panel>
          <Chart
            title="Proposed arrears repayment (R)"
            data={Array.from(
              { length: Math.min(schedule.duration, 60) },
              (_, i) => ({
                name: "M" + (i + 1),
                remaining: Math.max(
                  0,
                  account.overdue - schedule.amount * (i + 1),
                ),
              }),
            )}
            keys={["remaining"]}
          />
        </div>
        <Panel title="Applications">
          <Table
            headers={["Reference", "Amount", "Months", "Start", "Status"]}
            rows={s.arrangements
              .filter((x) => x.accountId === account.id)
              .map((x) => [
                x.id.slice(0, 8),
                money(x.amount),
                x.duration,
                x.startDate,
                <Badge>{x.status}</Badge>,
              ])}
          />
        </Panel>
      </>
    );
  if (page === "property")
    return (
      <>
        <Panel title="Property overview">
          <Kpis
            items={[
              {
                label: "Municipal valuation",
                value: money(property.valuation),
              },
              { label: "Category", value: property.category },
              { label: "ERF / Stand", value: property.erf },
              { label: "Valuation period", value: property.valuationPeriod },
            ]}
          />
          <p>
            {property.address} · {property.type} · {account.number}
          </p>
        </Panel>
        <Panel title="How my rates are calculated">
          <p>
            This fixture uses a configured monthly rates charge of{" "}
            <b>
              {money(
                bill.lines.find((l) => l.service === "Property rates")
                  ?.amount || 0,
              )}
            </b>
            . This is fictional and is not the City’s official tariff
            calculation.
          </p>
          <Table
            headers={["Basis", "Value"]}
            rows={[
              ["Municipal valuation", money(property.valuation)],
              ["Rebate", "Not yet approved"],
              [
                "Posted monthly rates",
                money(
                  bill.lines.find((l) => l.service === "Property rates")
                    ?.amount || 0,
                ),
              ],
              ["Applicable official tariff", "Awaiting municipal API"],
            ]}
          />
          <h3>Valuation history · fictional records</h3>
          <Table
            headers={["Period", "Valuation", "Category"]}
            rows={(s.valuations || [])
              .filter((v) => v.propertyId === property.id)
              .map((v) => [v.period, money(v.value), v.category])}
          />
        </Panel>
      </>
    );
  if (page === "rebates" || page === "refunds")
    return (
      <div className="two-col">
        <Panel
          title={
            page === "rebates" ? "Rebate application" : "Refund application"
          }
        >
          <p className="info">
            Applications require municipal eligibility verification. Never enter
            banking credentials.
          </p>
          <Form
            label="Submit application"
            onSubmit={(p) =>
              act(page === "rebates" ? "rebate" : "refund", {
                ...p,
                accountId: account.id,
                evidenceIds: evidence.filter(Boolean),
              })
            }
          >
            {page === "rebates" ? (
              <>
                <Field label="Rebate type">
                  <select name="type">
                    <option>Pensioner rebate</option>
                    <option>Rates rebate</option>
                    <option>Social assistance</option>
                  </select>
                </Field>
                <p>
                  Provide proof of the selected eligibility category. Official
                  rules are supplied by the municipal API.
                </p>
              </>
            ) : (
              <>
                <p>Available credit: {money(Math.max(0, -account.balance))}</p>
                <Field label="Refund amount">
                  <input
                    type="number"
                    name="amount"
                    required
                    min="0.01"
                    step="0.01"
                  />
                </Field>
                <Field label="Reason">
                  <textarea name="reason" required />
                </Field>
              </>
            )}
            {Upload}
          </Form>
        </Panel>
        <Panel title="Application status">
          <Table
            headers={["Reference", "Type / Amount", "Status", "Date"]}
            rows={
              page === "rebates"
                ? s.rebates
                    .filter((x) => x.accountId === account.id)
                    .map((x) => [
                      x.id.slice(0, 8),
                      x.type,
                      <Badge>{x.status}</Badge>,
                      x.date,
                    ])
                : s.refunds
                    .filter((x) => x.accountId === account.id)
                    .map((x) => [
                      x.id.slice(0, 8),
                      money(x.amount),
                      <Badge>{x.status}</Badge>,
                      x.date,
                    ])
            }
          />
          {page === "rebates" &&
            s.rebates
              .filter((r) => r.accountId === account.id)
              .map((r) => (
                <button
                  key={r.id}
                  disabled={r.status !== "Approved"}
                  onClick={() =>
                    void act("rebate-renew", {
                      id: r.id,
                      accountId: account.id,
                    })
                  }
                >
                  Renew {r.type}
                </button>
              ))}
          <p className="muted">
            {page === "refunds"
              ? "Submitted → Documents verified → Finance review → Approved → Processing → Paid"
              : "Submitted → Eligibility review → Decision → Renewal"}
          </p>
        </Panel>
      </div>
    );
  if (page === "documents")
    return (
      <>
        <dialog
          ref={dialog}
          className="document-modal"
          onClose={() => setPreview(null)}
        >
          {preview && (
            <>
              <div className="panel-head">
                <h2>{preview.name}</h2>
                <button onClick={() => dialog.current?.close()}>
                  Close preview
                </button>
              </div>
              {preview.mime.startsWith("image/") ? (
                <img alt={preview.name} src={preview.url} />
              ) : (
                <iframe title={preview.name} src={preview.url} />
              )}
            </>
          )}
        </dialog>
        <Panel title="Document centre">
          <input
            aria-label="Search documents"
            placeholder="Search name, type or date"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
          <Table
            headers={["Document", "Type", "Date", "Download"]}
            rows={s.documents
              .filter(
                (d) =>
                  d.accountId === account.id &&
                  JSON.stringify(d)
                    .toLowerCase()
                    .includes(filter.toLowerCase()),
              )
              .sort((a, b) => b.date.localeCompare(a.date))
              .map((d) => [
                d.name,
                d.type,
                d.date,
                <div className="actions">
                  <button
                    onClick={async () => {
                      try {
                        const blob =
                          config.data === "api"
                            ? await DocumentService.get(
                                "documents/" + d.id + "/download",
                              )
                            : d.data
                              ? dataUrlToBlob(d.data)
                              : null;
                        if (blob) download(d.name, blob);
                        else {
                          const b = bills.find((b) => "doc-" + b.id === d.id);
                          await downloadPdf(d.id + ".pdf", d.name, [
                            account.number,
                            ...(b?.lines.map(
                              (l) => l.service + " " + money(l.amount),
                            ) || []),
                          ]);
                        }
                      } catch (e) {
                        setNotice((e as Error).message);
                      }
                    }}
                  >
                    Download
                  </button>
                  <button
                    onClick={async () => {
                      try {
                        if (d.data) {
                          const blob = dataUrlToBlob(d.data);
                          setPreview({
                            url: URL.createObjectURL(blob),
                            mime: d.mime,
                            name: d.name,
                          });
                        } else if (config.data === "api") {
                          const blob = await DocumentService.get(
                            "documents/" + d.id + "/download",
                          );
                          setPreview({
                            url: URL.createObjectURL(blob),
                            mime: d.mime,
                            name: d.name,
                          });
                        } else
                          setNotice(
                            "Generated statements can be previewed by downloading their PDF. Uploaded evidence supports inline preview.",
                          );
                      } catch (e) {
                        setNotice((e as Error).message);
                      }
                    }}
                  >
                    Preview
                  </button>
                </div>,
              ])}
          />
        </Panel>
      </>
    );
  if (page === "notifications")
    return (
      <Panel
        title="Notification centre"
        aside={
          <button onClick={() => void act("notification", {})}>
            Mark all read
          </button>
        }
      >
        <Table
          headers={["Notification", "Date", "Status", ""]}
          rows={s.notifications
            .filter((n) => n.userId === user.id)
            .map((n) => [
              <div>
                <b>{n.title}</b>
                <p>{n.body}</p>
              </div>,
              n.date,
              n.read ? "Read" : "Unread",
              <button onClick={() => void act("notification", { id: n.id })}>
                Mark read
              </button>,
            ])}
        />
      </Panel>
    );
  return (
    <div className="two-col">
      <Panel title="Profile">
        <Form onSubmit={(p) => act("profile", p)}>
          <Field label="Name">
            <input
              name="name"
              defaultValue={
                s.users.find((u) => u.id === user.id)?.name || user.name
              }
              required
            />
          </Field>
          <Field label="Phone">
            <input name="phone" defaultValue={user.phone} />
          </Field>
          <p>
            Verified email: {user.email}. Sensitive identity changes require
            production re-verification.
          </p>
        </Form>
      </Panel>
      <Panel title="Notification preferences">
        <Form
          onSubmit={(p) =>
            act(
              "preferences",
              Object.fromEntries(
                Object.keys(s.preferences).map((k) => [k, p[k] === "on"]),
              ),
            )
          }
        >
          {Object.entries(s.preferences).map(([k, v]) => (
            <label key={k} className="check">
              <input type="checkbox" name={k} defaultChecked={v} />
              {k}
            </label>
          ))}
        </Form>
      </Panel>
    </div>
  );
}
