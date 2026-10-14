import { useState, type ReactNode } from "react";
import { Download, LoaderCircle } from "lucide-react";
export const money = (n: number) =>
  new Intl.NumberFormat("en-ZA", { style: "currency", currency: "ZAR" }).format(
    n,
  );
export function Panel({
  title,
  children,
  aside,
}: {
  title?: string;
  children: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <section className="panel">
      {title && (
        <div className="panel-head">
          <h2>{title}</h2>
          {aside}
        </div>
      )}
      {children}
    </section>
  );
}
export function Badge({ children }: { children: ReactNode }) {
  const s = String(children).toLowerCase();
  return (
    <span
      className={
        "badge " +
        (/success|paid|active|approved|accepted|healthy|resolved/.test(s)
          ? "green"
          : /declined|failed|rejected|overdue/.test(s)
            ? "red"
            : "blue")
      }
    >
      {children}
    </span>
  );
}
export function Kpis({
  items,
}: {
  items: { label: string; value: ReactNode; detail?: string }[];
}) {
  return (
    <div className={"kpis kpis-" + items.length}>
      {items.map((x) => (
        <article key={x.label}>
          <span>{x.label}</span>
          <strong>{x.value}</strong>
          {x.detail && <small>{x.detail}</small>}
        </article>
      ))}
    </div>
  );
}
export function Empty({ text = "No records found." }: { text?: string }) {
  return <div className="empty">{text}</div>;
}
export function Table({
  headers,
  rows,
}: {
  headers: string[];
  rows: ReactNode[][];
}) {
  return rows.length ? (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {headers.map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (
                <td key={j}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <Empty />
  );
}
export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}
export function Form({
  onSubmit,
  children,
  label = "Save changes",
}: {
  onSubmit: (p: Record<string, unknown>) => Promise<void>;
  children: ReactNode;
  label?: string;
}) {
  const [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError("");
        const f = e.currentTarget;
        const data = Object.fromEntries(new FormData(f));
        try {
          await onSubmit(data);
        } catch (e) {
          setError((e as Error).message);
        } finally {
          setBusy(false);
        }
      }}
    >
      {children}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button className="primary" disabled={busy}>
        {busy ? <LoaderCircle className="spin" size={18} /> : null}
        {busy ? "Saving…" : label}
      </button>
    </form>
  );
}
export function downloadCsv(
  name: string,
  headers: string[],
  rows: unknown[][],
) {
  const csv = [headers, ...rows]
    .map((r) =>
      r
        .map(
          (v) =>
            '"' +
            String(v ?? "")
              .replace(/"/g, '""')
              .replace(/^[=+@-]/, "'$&") +
            '"',
        )
        .join(","),
    )
    .join("\r\n");
  download(name, new Blob(["\uFEFF" + csv], { type: "text/csv" }));
}
export function download(name: string, blob: Blob) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export async function downloadPdf(
  name: string,
  title: string,
  lines: string[],
) {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF();
  pdf.setFontSize(20);
  pdf.text("CoJ Billing", 18, 22);
  pdf.setFontSize(12);
  pdf.text(title, 18, 34);
  pdf.setFontSize(9);
  pdf.text(
    "Fictional development record - not a municipal financial document",
    18,
    43,
  );
  let y = 58;
  for (const line of lines) {
    const wrapped = pdf.splitTextToSize(line, 170);
    if (y + wrapped.length * 6 > 275) {
      pdf.addPage();
      y = 20;
    }
    pdf.text(wrapped, 18, y);
    y += wrapped.length * 6 + 3;
  }
  pdf.save(name);
}
export function Export({
  name,
  headers,
  rows,
}: {
  name: string;
  headers: string[];
  rows: unknown[][];
}) {
  return (
    <button onClick={() => downloadCsv(name, headers, rows)}>
      <Download size={16} />
      Export CSV
    </button>
  );
}

import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
} from "recharts";

const colors = [
  "#1267e9",
  "#50a3ed",
  "#84c7f8",
  "#103b68",
  "#9ce1df",
  "#f0b75d",
];
export function Chart({
  title,
  data,
  keys,
  type = "area",
}: {
  title: string;
  data: Record<string, string | number>[];
  keys: string[];
  type?: "area" | "bar" | "donut";
}) {
  return (
    <Panel title={title}>
      {!data.length ? (
        <Empty text="No data for this period." />
      ) : (
        <>
          <div
            className="chart"
            role="img"
            aria-label={
              title +
              "; " +
              data.length +
              " data points. Expand the data summary below."
            }
          >
            <ResponsiveContainer width="100%" height={250}>
              {type === "donut" ? (
                <PieChart>
                  <Pie
                    isAnimationActive={false}
                    data={data}
                    dataKey={keys[0]}
                    nameKey="name"
                    innerRadius={65}
                    outerRadius={94}
                    paddingAngle={3}
                  >
                    {data.map((_, i) => (
                      <Cell key={i} fill={colors[i % 6]} />
                    ))}
                  </Pie>
                  <Tooltip />
                  <Legend />
                </PieChart>
              ) : type === "bar" ? (
                <BarChart data={data}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Legend />
                  {keys.map((k, i) => (
                    <Bar
                      isAnimationActive={false}
                      key={k}
                      dataKey={k}
                      fill={colors[i % 6]}
                      radius={[4, 4, 0, 0]}
                    />
                  ))}
                </BarChart>
              ) : (
                <AreaChart data={data}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Legend />
                  {keys.map((k, i) => (
                    <Area
                      isAnimationActive={false}
                      key={k}
                      type="monotone"
                      dataKey={k}
                      stroke={colors[i % 6]}
                      fill={colors[i % 6]}
                      fillOpacity={0.1}
                      strokeWidth={2.5}
                    />
                  ))}
                </AreaChart>
              )}
            </ResponsiveContainer>
          </div>
          <details className="chart-summary">
            <summary>Accessible data summary</summary>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Period / category</th>
                    {keys.map((k) => (
                      <th key={k}>{k}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.map((d, i) => (
                    <tr key={i}>
                      <td>{d.name}</td>
                      {keys.map((k) => (
                        <td key={k}>{d[k]}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </Panel>
  );
}
