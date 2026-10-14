import { useState } from "react";
import { useApp } from "../app/context";
import {
  Panel,
  Kpis,
  Table,
  Badge,
  Field,
  Form,
  money,
  Export,
} from "./components";
import { Chart } from "./components";
import { Audit } from "./Administration";
import { ManagementService } from "../domain/services";
export default function Management({ page }: { page: string }) {
  const { state: s, user, act } = useApp();
  const [period, setPeriod] = useState(12),
    [service, setService] = useState("All"),
    [report, setReport] = useState("Revenue"),
    [accountId, setAccountId] = useState("");
  if (!s || !user) return null;
  const periods = [...new Set(s.bills.map((b) => b.period))].slice(-period);
  const data = periods.map((p) => {
    const bs = s.bills.filter((b) => b.period === p);
    const billed = bs.reduce(
      (v, b) =>
        v +
        (service === "All"
          ? b.currentCharges
          : b.lines
              .filter((l) => l.service === service)
              .reduce((t, l) => t + l.amount, 0)),
      0,
    );
    const collected = s.payments
      .filter((x) => x.date.startsWith(p) && x.status === "SUCCESS")
      .reduce((v, x) => v + x.amount, 0);
    return {
      name: p,
      Billed: Math.round(billed),
      Collected: Math.round(collected),
    };
  });
  const billed = data.reduce((v, x) => v + x.Billed, 0),
    collected = data.reduce((v, x) => v + x.Collected, 0),
    arrears = s.accounts.reduce((v, a) => v + a.overdue, 0);
  const outstanding = s.accounts.filter((a) => a.balance > 0);
  const services = [
    "Electricity",
    "Water",
    "Property rates",
    "Sanitation",
    "Refuse",
  ];
  const controls = (
    <div className="actions">
      <Field label="Reporting period">
        <select
          value={period}
          onChange={(e) => setPeriod(Number(e.target.value))}
        >
          {[6, 12, 24].map((n) => (
            <option key={n} value={n}>
              {n} months
            </option>
          ))}
        </select>
      </Field>
      <Field label="Service">
        <select value={service} onChange={(e) => setService(e.target.value)}>
          {["All", ...services].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </Field>
      <Export
        name="revenue.csv"
        headers={["Period", "Billed", "Collected"]}
        rows={data.map((x) => [x.name, x.Billed, x.Collected])}
      />
    </div>
  );
  if (page === "audit") return <Audit />;
  if (page === "approvals")
    return user.role === "Auditor" ? (
      <Panel title="403">Read-only auditors cannot approve adjustments.</Panel>
    ) : (
      <>
        <h2>Manager approval queue</h2>
        {s.adjustments
          .filter((a) => a.status === "PENDING")
          .map((a) => (
            <Panel key={a.id} title={a.id + " · " + money(a.amount)}>
              <div className="two-col">
                <div>
                  <p>Original invoice: {a.invoiceId}</p>
                  <p>
                    Original charge:{" "}
                    {money(
                      s.bills.find((b) => b.id === a.invoiceId)?.total || 0,
                    )}
                  </p>
                  <p>
                    Requested by:{" "}
                    {s.users.find((u) => u.id === a.requestedBy)?.name}
                  </p>
                  <p>Reason: {a.reason}</p>
                  <p>Evidence: {a.evidence}</p>
                  <p>
                    Policy: separate approver required for every development
                    adjustment. Configured threshold{" "}
                    {money(s.config.adjustmentThreshold)} is advisory until
                    official policy is supplied.
                  </p>
                </div>
                <Form
                  label="Record decision"
                  onSubmit={(p) =>
                    act(String(p.decision), { id: a.id, reason: p.reason })
                  }
                >
                  <Field label="Decision">
                    <select name="decision">
                      <option value="approve">Approve</option>
                      <option value="reject">Reject</option>
                      <option value="return">Return for clarification</option>
                    </select>
                  </Field>
                  <Field label="Decision rationale">
                    <textarea name="reason" required />
                  </Field>
                </Form>
              </div>
            </Panel>
          ))}
        <Panel title="All decisions">
          <Table
            headers={["Reference", "Amount", "Status", "Reason"]}
            rows={s.adjustments.map((a) => [
              a.id,
              money(a.amount),
              <Badge>{a.status}</Badge>,
              a.decisionReason || "Pending",
            ])}
          />
        </Panel>
      </>
    );
  if (page === "arrears")
    return (
      <>
        {controls}
        <Kpis
          items={[
            { label: "Total arrears", value: money(arrears) },
            { label: "Outstanding accounts", value: outstanding.length },
            { label: "Payment arrangements", value: s.arrangements.length },
          ]}
        />
        <Chart
          title="Arrears by account (R)"
          data={outstanding.map((a) => ({
            name: a.number,
            arrears: a.overdue,
          }))}
          keys={["arrears"]}
          type="bar"
        />
        <Panel title="Outstanding account drill-down">
          <Table
            headers={["Account", "Property", "Balance", "Arrears", "Due", ""]}
            rows={outstanding.map((a) => [
              a.number,
              s.properties.find((p) => p.id === a.propertyId)?.address,
              money(a.balance),
              money(a.overdue),
              a.dueDate,
              <button onClick={() => setAccountId(a.id)}>
                Account detail
              </button>,
            ])}
          />
          {accountId && (
            <>
              <h3>Permitted account {accountId}</h3>
              <Table
                headers={["Invoice", "Period", "Amount"]}
                rows={s.bills
                  .filter((b) => b.accountId === accountId)
                  .slice(-6)
                  .map((b) => [b.id, b.period, money(b.total)])}
              />
            </>
          )}
        </Panel>
        <Chart
          title="Arrears ageing (R) · dated fictional ledger"
          data={ManagementService.ageing(s, accountId || undefined, service)}
          keys={["amount"]}
          type="bar"
        />
      </>
    );
  if (page === "reports") {
    const reports: Record<string, { headers: string[]; rows: unknown[][] }> = {
      Revenue: {
        headers: ["Period", "Billed", "Collected"],
        rows: data.map((d) => [d.name, d.Billed, d.Collected]),
      },
      Collections: {
        headers: ["Reference", "Date", "Amount", "Channel"],
        rows: s.payments
          .filter((p) => p.status === "SUCCESS")
          .map((p) => [p.reference, p.date, p.amount, p.method]),
      },
      Arrears: {
        headers: ["Account", "Balance", "Arrears"],
        rows: s.accounts.map((a) => [a.number, a.balance, a.overdue]),
      },
      Payments: {
        headers: ["Reference", "Date", "Amount", "Status"],
        rows: s.payments.map((p) => [p.reference, p.date, p.amount, p.status]),
      },
      Queries: {
        headers: ["Reference", "Category", "Status", "Due"],
        rows: s.queries.map((q) => [q.id, q.category, q.status, q.dueDate]),
      },
      Adjustments: {
        headers: ["Reference", "Amount", "Status", "Reason"],
        rows: s.adjustments.map((a) => [a.id, a.amount, a.status, a.reason]),
      },
      Meters: {
        headers: ["Meter", "Date", "Reading", "Type", "Status"],
        rows: s.readings.map((r) => [
          r.meterId,
          r.date,
          r.reading,
          r.type,
          r.status,
        ]),
      },
      Billing: {
        headers: ["Invoice", "Period", "Charges", "Status"],
        rows: s.bills.map((b) => [b.id, b.period, b.currentCharges, b.status]),
      },
      "Payment allocation": {
        headers: ["Payment", "Account", "Amount", "Date"],
        rows: s.allocations.map((a) => [
          a.paymentId,
          a.accountId,
          a.amount,
          a.date,
        ]),
      },
      Consumption: {
        headers: ["Meter", "Date", "Consumption"],
        rows: s.readings.map((r) => [r.meterId, r.date, r.consumption]),
      },
      "System performance": {
        headers: ["Integration", "Status", "Latency"],
        rows: s.integrations.map((i) => [i.name, i.status, i.latency]),
      },
    };
    const r = reports[report];
    return (
      <>
        {controls}
        <Panel title="Performance reporting">
          <select
            aria-label="Report type"
            value={report}
            onChange={(e) => setReport(e.target.value)}
          >
            {Object.keys(reports).map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
          <Export
            name={report.toLowerCase() + ".csv"}
            headers={r.headers}
            rows={r.rows}
          />
          <p className="muted">
            Source: fictional local records. Revenue uses current charges;
            collections use successful payments. Service filter applies to
            billed revenue only. Transaction reports contain all available
            fixture records.
          </p>
          <Table
            headers={r.headers}
            rows={r.rows.map((r) => r.map((x) => String(x)))}
          />
        </Panel>
      </>
    );
  }
  return (
    <>
      {controls}
      <p className="info">
        Fictional development dataset · Calculated from local account records,
        not live City totals.
      </p>
      <Kpis
        items={[
          { label: "Billed revenue", value: money(billed) },
          {
            label: "Collected revenue",
            value: money(collected),
            detail: "All payment channels",
          },
          {
            label: "Collection rate",
            value: billed
              ? ((collected / billed) * 100).toFixed(1) + "%"
              : "N/A",
            detail:
              service === "All"
                ? "Selected period"
                : "Service-only denominator; not comparable",
          },
          { label: "Outstanding accounts", value: outstanding.length },
          { label: "Total arrears", value: money(arrears) },
          {
            label: "Query resolution rate",
            value: s.queries.length
              ? (
                  (s.queries.filter((q) =>
                    ["RESOLVED", "CLOSED"].includes(q.status),
                  ).length /
                    s.queries.length) *
                  100
                ).toFixed(1) + "%"
              : "N/A",
          },
        ]}
      />
      <div className="two-col">
        <Chart
          title="Revenue & collections trend (R)"
          data={data}
          keys={["Billed", "Collected"]}
        />
        <Chart
          title="Revenue by service (R)"
          data={services.map((name) => ({
            name,
            amount: s.bills
              .filter((b) => periods.includes(b.period))
              .reduce(
                (v, b) =>
                  v + (b.lines.find((l) => l.service === name)?.amount || 0),
                0,
              ),
          }))}
          keys={["amount"]}
          type="donut"
        />
        <Chart
          title="Arrears ageing (R)"
          data={ManagementService.ageing(s, undefined, service)}
          keys={["amount"]}
          type="bar"
        />
        <Chart
          title="Payment channels (R)"
          data={["Card", "Instant EFT", "Bank transfer"].map((name) => ({
            name,
            amount: s.payments
              .filter((p) => p.method === name && p.status === "SUCCESS")
              .reduce((v, p) => v + p.amount, 0),
          }))}
          keys={["amount"]}
          type="bar"
        />
        <Chart
          title="Query performance"
          data={["SUBMITTED", "UNDER REVIEW", "RESOLVED", "CLOSED"].map(
            (name) => ({
              name,
              count: s.queries.filter((q) => q.status === name).length,
            }),
          )}
          keys={["count"]}
          type="bar"
        />
        <Chart
          title="Meter reading quality"
          data={["Actual", "Estimated"].map((name) => ({
            name,
            count: s.readings.filter((r) => r.type === name).length,
          }))}
          keys={["count"]}
          type="donut"
        />
        <Chart
          title="Adjustment volume"
          data={["PENDING", "APPROVED", "REJECTED", "RETURNED"].map((name) => ({
            name,
            count: s.adjustments.filter((a) => a.status === name).length,
          }))}
          keys={["count"]}
          type="bar"
        />
      </div>
      <Kpis
        items={[
          {
            label: "Unallocated payments",
            value: money(
              s.payments.reduce((v, p) => v + p.amount - p.allocated, 0),
            ),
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
          { label: "Billing accuracy", value: "Awaiting verified data" },
          { label: "System performance", value: "Integrations pending" },
        ]}
      />
    </>
  );
}
