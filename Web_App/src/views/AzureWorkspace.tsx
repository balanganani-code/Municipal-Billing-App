import { useEffect, useState } from "react";
import { Building2, LogOut, Menu } from "lucide-react";
import {
  azure,
  operations,
  compileRequest,
  type Operation,
} from "../domain/azure";
import { Panel, Field } from "./components";
const labels: Record<string, string> = {
  Health: "Service status",
  "Database Health": "Database status",
  Me: "My identity",
  "My Properties": "My properties",
  "My Invoices": "My invoices",
  "My Payments": "My payments",
  "My Queries": "My queries",
  "My Summary": "Account summary",
  "My Profile": "My profile",
};
function title(op: Operation) {
  return labels[op.title] || op.title.replaceAll("_", " ");
}
function Result({ value }: { value: unknown }) {
  if (value === null || value === undefined)
    return <p className="muted">The API returned no content.</p>;
  if (Array.isArray(value)) {
    if (!value.length) return <p>No records returned.</p>;
    if (value.every((v) => v && typeof v === "object" && !Array.isArray(v))) {
      const keys = [...new Set(value.flatMap((v) => Object.keys(v)))];
      return (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                {keys.map((k) => (
                  <th key={k}>{k.replaceAll("_", " ")}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {value.map((v, i) => (
                <tr key={i}>
                  {keys.map((k) => (
                    <td key={k}>{format(v[k])}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
  }
  if (typeof value === "object" && !Array.isArray(value))
    return (
      <dl className="api-record">
        {Object.entries(value).map(([key, item]) => (
          <div key={key}>
            <dt>{key.replaceAll("_", " ")}</dt>
            <dd>
              {item && typeof item === "object" ? (
                <Result value={item} />
              ) : (
                format(item)
              )}
            </dd>
          </div>
        ))}
      </dl>
    );
  return <p>{format(value)}</p>;
}
function format(value: unknown): string {
  return value === null || value === undefined
    ? "—"
    : typeof value === "object"
      ? JSON.stringify(value)
      : String(value);
}
export default function AzureWorkspace() {
  const [upload, setUpload] = useState<File | null>(null);
  const [signedIn, setSignedIn] = useState(false),
    [token, setToken] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [group, setGroup] = useState("My account"),
    [operation, setOperation] = useState<Operation>(
      operations.find((o) => o.path === "/api/me/summary")!,
    ),
    [values, setValues] = useState<Record<string, string>>({}),
    [result, setResult] = useState<unknown>(),
    [loaded, setLoaded] = useState(false),
    [notice, setNotice] = useState(""),
    [open, setOpen] = useState(false),
    [health, setHealth] = useState<unknown>();
  const [username, setUsername] = useState(""),
    [password, setPassword] = useState(""),
    [role, setRole] = useState("");
  useEffect(() => {
    void azure.restore().then((user) => {
      if (user) {
        setRole((user as { role: string }).role);
        setSignedIn(true);
      }
    });
  }, []);
  const groups =
    role === "Citizen"
      ? ["My account", "Service status"]
      : ["My account", "Billing operations", "Service status"];
  const list = operations.filter((o) =>
    group === "Service status"
      ? o.path.startsWith("/health")
      : group === "Billing operations"
        ? o.path.startsWith("/api/admin")
        : o.path.startsWith("/api/me") ||
          o.path.startsWith("/api/queries") ||
          o.path.startsWith("/api/documents") ||
          o.path === "/api/auth/change-password",
  );
  async function auth(paste = false) {
    setBusy(true);
    setError("");
    try {
      if (paste) azure.setAccessToken(token);
      else await azure.signIn(username, password);
      const user = await azure.request("/api/me");
      setRole((user as { role: string }).role);
      setPassword("");
      setSignedIn(true);
      setToken("");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function select(op: Operation) {
    setOperation(op);
    setValues({});
    setLoaded(false);
    setResult(undefined);
    setError("");
    setNotice("");
  }
  async function run() {
    setBusy(true);
    setError("");
    setNotice("");
    setLoaded(false);
    try {
      const { path, body } = compileRequest(operation, values);
      if (path === "/api/documents" && operation.method === "POST") {
        if (!upload) throw new Error("Choose an evidence file.");
        setResult(await azure.upload(Number(values.property_id), upload));
      } else if (path.endsWith("/download")) {
        await azure.download(path);
        setResult({ message: "Download complete." });
      } else setResult(await azure.request(path, operation.method, body));
      setLoaded(true);
      if (path === "/api/auth/change-password") {
        setSignedIn(false);
        setPassword("");
      }
      if (operation.method !== "GET")
        setNotice(
          "The Billing API accepted the request. Reload the relevant list to verify the saved record.",
        );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const schema = operation.schema as {
    properties?: Record<
      string,
      {
        type?: string;
        anyOf?: { type?: string; enum?: string[] }[];
        enum?: string[];
        minimum?: number;
        exclusiveMinimum?: number;
        format?: string;
        pattern?: string;
      }
    >;
    required?: string[];
    additionalProperties?: boolean;
  };
  function field(
    name: string,
    description: typeof schema.properties extends
      Record<string, infer X> | undefined
      ? X
      : never,
    required = false,
  ) {
    const f = description as {
      type?: string;
      anyOf?: { type?: string; enum?: string[] }[];
      enum?: string[];
      minimum?: number;
      format?: string;
      pattern?: string;
    };
    const type = f.type || f.anyOf?.find((x) => x.type !== "null")?.type;
    const choices = f.enum || f.anyOf?.find((x) => x.enum)?.enum;
    return (
      <Field
        key={name}
        label={name.replaceAll("_", " ") + (required ? " *" : "")}
      >
        {choices || type === "boolean" ? (
          <select
            name={name}
            value={values[name] || ""}
            required={required}
            onChange={(e) => setValues({ ...values, [name]: e.target.value })}
          >
            <option value="">Select</option>
            {(choices || ["true", "false"]).map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
          </select>
        ) : name === "description" ? (
          <textarea
            name={name}
            required={required}
            value={values[name] || ""}
            onChange={(e) => setValues({ ...values, [name]: e.target.value })}
          />
        ) : (
          <input
            name={name}
            type={
              name.toLowerCase().includes("password")
                ? "password"
                : type === "integer" || type === "number"
                  ? "number"
                  : f.format === "email"
                    ? "email"
                    : "text"
            }
            min={f.minimum}
            step={type === "integer" ? "1" : "any"}
            pattern={f.pattern}
            required={required}
            value={values[name] || ""}
            onChange={(e) => setValues({ ...values, [name]: e.target.value })}
          />
        )}
      </Field>
    );
  }
  if (!signedIn)
    return (
      <>
        <header className="public-header">
          <a className="brand" href="/">
            <Building2 size={32} />
            <div>
              CoJ <b>Billing</b>
              <small>CITY OF JOHANNESBURG</small>
            </div>
          </a>
        </header>
        <main className="auth-layout">
          <aside className="auth-art">
            <span className="eyebrow">COJ BILLING</span>
            <h1>Your municipal account</h1>
            <p>
              Accounts, invoices and service queries connected to the supplied
              Billing API.
            </p>
            <img
              className="city-photo"
              src="/assets/images/johannesburg/skyline.jpg"
              alt="Johannesburg city centre"
            />
          </aside>
          <section className="auth-card">
            <h1>Sign in to CoJ Billing</h1>
            <p>Your API identity determines which records you can access.</p>
            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void auth();
              }}
            >
              <Field label="Username">
                <input
                  autoComplete="username"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                />
              </Field>
              <Field label="Password">
                <input
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </Field>
              <button className="primary" disabled={busy}>
                {busy ? "Signing in…" : "Sign in"}
              </button>
            </form>
            <details>
              <summary>Developer access</summary>
              <p>
                Use an API access token issued by your identity administrator.
                It stays in memory and clears on refresh. Do not use an ID token
                or share tokens in chat.
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void auth(true);
                }}
              >
                <Field label="API access token">
                  <input
                    type="password"
                    autoComplete="off"
                    required
                    value={token}
                    onChange={(e) => setToken(e.target.value)}
                  />
                </Field>
                <button disabled={busy}>Connect to API</button>
              </form>
            </details>
            <button
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setError("");
                try {
                  const [api, database] = await Promise.all([
                    azure.request("/health"),
                    azure.request("/health/database"),
                  ]);
                  setHealth({ api, database });
                } catch (e) {
                  setError((e as Error).message);
                } finally {
                  setBusy(false);
                }
              }}
            >
              Check API and database connection
            </button>
            {health !== undefined && <Result value={health} />}
          </section>
        </main>
      </>
    );
  return (
    <div className="workspace">
      <aside className={"sidebar " + (open ? "open" : "")}>
        <a className="brand" href="/">
          <Building2 />
          <div>
            CoJ <b>Billing</b>
            <small>CITY OF JOHANNESBURG</small>
          </div>
        </a>
        <span className="workspace-label">COJ BILLING PLATFORM</span>
        <nav>
          {groups.map((g) => (
            <button
              key={g}
              className={g === group ? "api-group active" : "api-group"}
              onClick={() => {
                setGroup(g);
                setOpen(false);
                const first = operations.find((o) =>
                  g === "Service status"
                    ? o.path.startsWith("/health")
                    : g === "Billing operations"
                      ? o.path.startsWith("/api/admin")
                      : o.path === "/api/me/summary",
                );
                if (first) select(first);
              }}
            >
              {g}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <button
            onClick={async () => {
              await azure.signOut();
              setSignedIn(false);
              setResult(undefined);
              setValues({});
              setHealth(undefined);
            }}
          >
            <LogOut size={18} />
            Sign out
          </button>
        </div>
      </aside>
      <div className="workspace-body">
        <header className="topbar">
          <button
            className="menu-toggle"
            aria-label="Open navigation"
            onClick={() => setOpen(!open)}
          >
            <Menu />
          </button>
          <strong>CoJ Billing</strong>
          <span className="badge blue">Billing API</span>
        </header>
        <main className="main-content">
          <div className="workspace-heading">
            <div>
              <span className="eyebrow">CITY OF JOHANNESBURG</span>
              <h1>{group}</h1>
              <p>Records and operations supplied by your billing API.</p>
            </div>
          </div>
          <div className="api-layout">
            <section className="panel api-operation-list">
              <h2>Choose a task</h2>
              {list.map((op) => (
                <button
                  key={op.method + op.path}
                  className={op === operation ? "selected" : ""}
                  onClick={() => select(op)}
                >
                  <span>{title(op)}</span>
                  <small>
                    {op.method === "GET"
                      ? "View"
                      : op.method === "POST"
                        ? "Create"
                        : "Update"}
                  </small>
                </button>
              ))}
            </section>
            <Panel title={title(operation)}>
              {operation.path.startsWith("/api/admin") && (
                <p className="info">
                  Staff operation. The API must verify your staff permissions.
                </p>
              )}
              {operation.path.includes("/payments") &&
                operation.method === "POST" && (
                  <p className="info">
                    Payments remain pending until staff reconcile them against
                    external evidence. Creating a record does not charge a bank
                    card.
                  </p>
                )}
              {operation.path.includes("validate-registration") && (
                <p className="info">
                  The registration payload is not specified by the API owner.
                  Obtain the required fields before submitting.
                </p>
              )}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void run();
                }}
              >
                {operation.path === "/api/documents" &&
                  operation.method === "POST" && (
                    <Field label="Evidence file">
                      <input
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg"
                        required
                        onChange={(e) => setUpload(e.target.files?.[0] || null)}
                      />
                    </Field>
                  )}
                {operation.parameters.map((p) =>
                  field(p.name, { type: p.schema.type }, true),
                )}
                {Object.entries(schema.properties || {}).map(([name, f]) =>
                  field(name, f, schema.required?.includes(name)),
                )}
                {schema.additionalProperties && (
                  <Field label="Registration JSON payload">
                    <textarea
                      value={values.payload || ""}
                      onChange={(e) =>
                        setValues({ ...values, payload: e.target.value })
                      }
                      required
                    />
                  </Field>
                )}
                <button className="primary" disabled={busy}>
                  {busy
                    ? "Connecting…"
                    : operation.method === "GET"
                      ? "Load records"
                      : "Submit to Billing API"}
                </button>
              </form>
              {error && (
                <p className="error" role="alert">
                  {error}
                </p>
              )}
              {notice && (
                <p className="success" role="status">
                  {notice}
                </p>
              )}
              {loaded && (
                <section className="api-result">
                  <h3>API result</h3>
                  <Result value={result} />
                </section>
              )}
            </Panel>
          </div>
        </main>
        <footer className="workspace-footer">
          CoJ Billing · Supplied Azure development API · Persistent database
          records
        </footer>
      </div>
    </div>
  );
}
