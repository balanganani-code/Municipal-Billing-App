import { useState } from "react";
import { Link } from "react-router-dom";
import { useApp } from "../app/context";
import { Panel, Kpis, Table, Badge, Field, Form, money } from "./components";
import { Audit } from "./Administration";
export default function Staff({ page }: { page: string }) {
  const { state: s, act } = useApp();
  const [search, setSearch] = useState(""),
    [customerId, setCustomerId] = useState("c1"),
    [invoiceId, setInvoiceId] = useState(""),
    [qid, setQid] = useState(""),
    [tab, setTab] = useState("Accounts");
  if (!s) return null;
  const invoice =
      s.bills.find((x) => x.id === invoiceId) ||
      s.bills.filter((b) => b.status === "Issued")[0],
    account = s.accounts.find((x) => x.id === invoice?.accountId),
    query = s.queries.find((x) => x.id === qid) || s.queries[0];
  const queue = (
    <Table
      headers={[
        "Reference",
        "Account",
        "Category",
        "Status",
        "Target date",
        "",
      ]}
      rows={s.queries.map((q) => [
        q.id,
        q.accountId,
        q.category,
        <Badge>{q.status}</Badge>,
        q.dueDate,
        <Link to="/app/queries">Review</Link>,
      ])}
    />
  );
  if (page === "dashboard")
    return (
      <>
        <Kpis
          items={[
            {
              label: "Open queries",
              value: s.queries.filter(
                (q) => !["RESOLVED", "CLOSED"].includes(q.status),
              ).length,
            },
            {
              label: "Unallocated payments",
              value: money(
                s.payments.reduce((v, p) => v + (p.amount - p.allocated), 0),
              ),
            },
            {
              label: "Invoices requiring review",
              value: s.bills.filter(
                (b) =>
                  b.status === "Issued" && b.lines.some((l) => l.estimated),
              ).length,
            },
            {
              label: "Payment success rate",
              value:
                (
                  (s.payments.filter((p) => p.status === "SUCCESS").length /
                    s.payments.length) *
                  100
                ).toFixed(1) + "%",
            },
            {
              label: "Pending adjustments",
              value: s.adjustments.filter((a) => a.status === "PENDING").length,
            },
            {
              label: "SLA breaches",
              value: s.queries.filter(
                (q) =>
                  q.dueDate < new Date().toISOString().slice(0, 10) &&
                  !["RESOLVED", "CLOSED"].includes(q.status),
              ).length,
            },
          ]}
        />
        <div className="actions">
          <Link className="primary" to="/app/customers">
            Create / search customer
          </Link>
          <Link className="secondary" to="/app/allocations">
            Allocate payment
          </Link>
          <Link className="secondary" to="/app/invoices">
            Review invoice
          </Link>
        </div>
        <Panel title="Recent billing queries">{queue}</Panel>
        <Panel title="Reading exceptions">
          <Table
            headers={["Meter", "Date", "Reading", "Status"]}
            rows={s.readings
              .filter((r) => r.status !== "Accepted")
              .map((r) => [
                r.meterId,
                r.date,
                r.reading,
                <Badge>{r.status}</Badge>,
              ])}
          />
        </Panel>
      </>
    );
  if (page === "customers") {
    const customer =
      s.customers.find((c) => c.id === customerId) || s.customers[0];
    const ids = s.accounts
      .filter((a) => a.customerId === customer.id)
      .map((a) => a.id);
    return (
      <>
        <Panel title="Customer search">
          <input
            aria-label="Search customers"
            placeholder="Name, customer reference, email or account"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Table
            headers={["Customer", "Reference", "Email", ""]}
            rows={s.customers
              .filter((c) =>
                (
                  c.name +
                  c.email +
                  c.reference +
                  s.accounts
                    .filter((a) => a.customerId === c.id)
                    .map((a) => a.number)
                    .join()
                )
                  .toLowerCase()
                  .includes(search.toLowerCase()),
              )
              .map((c) => [
                c.name,
                c.reference,
                c.email,
                <button onClick={() => setCustomerId(c.id)}>Open 360</button>,
              ])}
          />
        </Panel>
        <Panel title={"Customer 360 · " + customer.name}>
          <p>
            {customer.email} · {customer.phone} · {customer.reference}
          </p>
          <div className="tabs">
            {[
              "Accounts",
              "Properties",
              "Bills",
              "Payments",
              "Meters",
              "Queries",
              "Documents",
              "Adjustments",
            ].map((t) => (
              <button
                key={t}
                className={tab === t ? "selected" : ""}
                onClick={() => setTab(t)}
              >
                {t}
              </button>
            ))}
          </div>
          {tab === "Accounts" ? (
            <Table
              headers={["Account", "Balance", "Overdue", "Status"]}
              rows={s.accounts
                .filter((a) => ids.includes(a.id))
                .map((a) => [
                  a.number,
                  money(a.balance),
                  money(a.overdue),
                  <Badge>{a.status}</Badge>,
                ])}
            />
          ) : tab === "Properties" ? (
            <Table
              headers={["Address", "ERF", "Valuation"]}
              rows={s.properties
                .filter((p) =>
                  s.accounts.some(
                    (a) => ids.includes(a.id) && a.propertyId === p.id,
                  ),
                )
                .map((p) => [p.address, p.erf, money(p.valuation)])}
            />
          ) : tab === "Bills" ? (
            <Table
              headers={["Invoice", "Period", "Total", "Status"]}
              rows={s.bills
                .filter((b) => ids.includes(b.accountId))
                .slice(-24)
                .map((b) => [b.id, b.period, money(b.total), b.status])}
            />
          ) : tab === "Payments" ? (
            <Table
              headers={["Reference", "Amount", "Status"]}
              rows={s.payments
                .filter((p) => ids.includes(p.accountId))
                .slice(0, 24)
                .map((p) => [p.reference, money(p.amount), p.status])}
            />
          ) : tab === "Meters" ? (
            <Table
              headers={["Meter", "Service", "Account"]}
              rows={s.meters
                .filter((m) => ids.includes(m.accountId))
                .map((m) => [m.number, m.service, m.accountId])}
            />
          ) : tab === "Queries" ? (
            <Table
              headers={["Reference", "Category", "Status"]}
              rows={s.queries
                .filter((q) => ids.includes(q.accountId))
                .map((q) => [q.id, q.category, q.status])}
            />
          ) : tab === "Documents" ? (
            <Table
              headers={["Name", "Type", "Date"]}
              rows={s.documents
                .filter((d) => ids.includes(d.accountId))
                .slice(-24)
                .map((d) => [d.name, d.type, d.date])}
            />
          ) : (
            <Table
              headers={["Reference", "Amount", "Status"]}
              rows={s.adjustments
                .filter((a) => ids.includes(a.accountId))
                .map((a) => [a.id, money(a.amount), a.status])}
            />
          )}
        </Panel>
        <Panel title="Update verified customer contact">
          <Form
            label="Save verified contact update"
            onSubmit={(p) => act("customer-update", { ...p, id: customer.id })}
          >
            <Field label="Name">
              <input name="name" defaultValue={customer.name} required />
            </Field>
            <Field label="Email">
              <input
                name="email"
                type="email"
                defaultValue={customer.email}
                required
              />
            </Field>
            <Field label="Phone">
              <input name="phone" defaultValue={customer.phone} required />
            </Field>
            <Field label="Verification and change reason">
              <textarea name="reason" required />
            </Field>
          </Form>
        </Panel>
        <Panel title="Create a customer account">
          <Form
            label="Create verified development account"
            onSubmit={(p) => act("customer", p)}
          >
            <div className="two-col">
              <Field label="Customer name">
                <input name="name" required />
              </Field>
              <Field label="Email">
                <input name="email" type="email" required />
              </Field>
              <Field label="Phone">
                <input name="phone" required />
              </Field>
              <Field label="Property address">
                <input name="address" required />
              </Field>
              <Field label="ERF / Stand">
                <input name="erf" required />
              </Field>
              <Field label="Valuation (R)">
                <input name="valuation" type="number" required min="0" />
              </Field>
            </div>
            <p className="muted">
              Production activation requires ownership verification and
              supporting documents.
            </p>
          </Form>
        </Panel>
      </>
    );
  }
  if (page === "invoices")
    return (
      <>
        <Panel title="Invoice search">
          <input
            aria-label="Invoice search"
            placeholder="Invoice, period or account"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <select
            aria-label="Select invoice"
            value={invoice.id}
            onChange={(e) => setInvoiceId(e.target.value)}
          >
            {s.bills
              .filter((b) =>
                (b.id + b.accountId + b.period)
                  .toLowerCase()
                  .includes(search.toLowerCase()),
              )
              .slice()
              .reverse()
              .map((b) => (
                <option key={b.id} value={b.id}>
                  {b.id} · {money(b.total)}
                </option>
              ))}
          </select>
        </Panel>
        <div className="two-col">
          <Panel title="Invoice review">
            <span className="eyebrow">{invoice.id}</span>
            <Kpis
              items={[
                { label: "Original amount", value: money(invoice.total) },
                { label: "Status", value: invoice.status },
              ]}
            />
            <p>Account: {account?.number}</p>
            <p>
              Property:{" "}
              {s.properties.find((p) => p.id === account?.propertyId)?.address}
            </p>
            <p>Billing period: {invoice.period}</p>
            <p>
              Generated: {invoice.date} · Due: {invoice.dueDate}
            </p>
            <Link to="/app/audit">View audit log</Link>
          </Panel>
          <Panel title="Invoice items">
            <Table
              headers={["Service", "Quantity", "Rate", "Amount"]}
              rows={invoice.lines.map((l) => [
                l.service,
                l.quantity,
                money(l.rate),
                money(l.amount),
              ])}
            />
          </Panel>
        </div>
        <Panel title="Propose an adjustment">
          <p>
            Original charges stay unchanged. A separate manager records the
            approval decision.
          </p>
          <Form
            label="Request manager approval"
            onSubmit={(p) =>
              act("adjustment", {
                ...p,
                accountId: invoice.accountId,
                invoiceId: invoice.id,
              })
            }
          >
            <Field label="Adjustment amount (negative = credit)">
              <input name="amount" type="number" step="0.01" required />
            </Field>
            <Field label="Reason">
              <textarea name="reason" required />
            </Field>
            <Field label="Evidence reference">
              <input name="evidence" required />
            </Field>
          </Form>
        </Panel>
      </>
    );
  if (page === "allocations")
    return (
      <>
        <Panel title="Unallocated and suspense payments">
          <Table
            headers={["Reference", "Method", "Total", "Allocated", "Remaining"]}
            rows={s.payments
              .filter((p) => p.amount > p.allocated && p.status === "SUCCESS")
              .map((p) => [
                p.reference,
                p.method,
                money(p.amount),
                money(p.allocated),
                money(p.amount - p.allocated),
              ])}
          />
        </Panel>
        <Panel title="Allocate a payment">
          <Form
            label="Confirm allocation"
            onSubmit={(p) => act("allocation", p)}
          >
            <Field label="Payment">
              <select name="paymentId">
                {s.payments
                  .filter(
                    (p) => p.amount > p.allocated && p.status === "SUCCESS",
                  )
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.reference} · {money(p.amount - p.allocated)}
                    </option>
                  ))}
              </select>
            </Field>
            <Field label="Target account">
              <select name="accountId">
                {s.accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.number} ·{" "}
                    {s.properties.find((p) => p.id === a.propertyId)?.address}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Amount (R)">
              <input
                name="amount"
                type="number"
                min="0.01"
                step="0.01"
                required
              />
            </Field>
            <p className="muted">
              Partial allocations are allowed. The payment’s remaining amount
              cannot be exceeded.
            </p>
          </Form>
        </Panel>
        <Panel title="Allocation history">
          <Table
            headers={["Payment", "Account", "Amount", "Date", "Actor"]}
            rows={s.allocations.map((a) => [
              a.paymentId,
              a.accountId,
              money(a.amount),
              a.date,
              a.actor,
            ])}
          />
        </Panel>
      </>
    );
  if (page === "queries")
    return (
      <>
        <Panel title="Query management">
          <Table
            headers={["Reference", "Account", "Category", "Status", "SLA", ""]}
            rows={s.queries.map((q) => [
              q.id,
              q.accountId,
              q.category,
              <Badge>{q.status}</Badge>,
              q.dueDate,
              <button onClick={() => setQid(q.id)}>Open</button>,
            ])}
          />
        </Panel>
        {query && (
          <>
            <Panel title={query.id + " · " + query.category}>
              <p>{query.description}</p>
              <p>
                Account {query.accountId} · Priority {query.priority} · Assigned{" "}
                {query.assigned || "Unassigned"} · Evidence{" "}
                {query.evidenceIds.join(", ") || "None"}
              </p>
              <ol className="timeline">
                {query.timeline.map((e, i) => (
                  <li key={i}>
                    <Badge>{e.status}</Badge>
                    <small>
                      {e.date} {e.internal ? "· STAFF ONLY" : ""}
                    </small>
                    <p>{e.message}</p>
                  </li>
                ))}
              </ol>
            </Panel>
            <div className="two-col">
              <Panel title="Citizen-facing update">
                <Form
                  label="Update case"
                  onSubmit={(p) => act("query-update", { ...p, id: query.id })}
                >
                  <Field label="Status">
                    <select name="status" defaultValue={query.status}>
                      {[
                        "ASSIGNED",
                        "UNDER REVIEW",
                        "AWAITING INFORMATION",
                        "ESCALATED",
                        "ADJUSTMENT PROPOSED",
                        "RESOLVED",
                        "CLOSED",
                      ].map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Message for the citizen">
                    <textarea name="message" required />
                  </Field>
                </Form>
              </Panel>
              <Panel title="Private internal note">
                <Form
                  label="Add private note"
                  onSubmit={(p) => act("query-note", { ...p, id: query.id })}
                >
                  <Field label="Internal note">
                    <textarea name="message" required />
                  </Field>
                </Form>
                <p className="muted">
                  Private notes do not appear in the citizen timeline.
                </p>
              </Panel>
            </div>
          </>
        )}
      </>
    );
  if (page === "audit") return <Audit />;
  return (
    <Panel title="Adjustment requests">
      <Table
        headers={[
          "Reference",
          "Invoice",
          "Amount",
          "Reason",
          "Requested by",
          "Status",
          "Decision",
        ]}
        rows={s.adjustments.map((a) => [
          a.id,
          a.invoiceId,
          money(a.amount),
          a.reason,
          a.requestedBy,
          <Badge>{a.status}</Badge>,
          a.decisionReason || "Awaiting manager",
        ])}
      />
    </Panel>
  );
}
