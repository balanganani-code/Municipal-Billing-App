import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  Building2,
  Wallet,
  FileText,
  Gauge,
  MessageSquare,
  House,
  ShieldCheck,
  Phone,
  ChevronDown,
} from "lucide-react";
import { useApp } from "../app/context";
import { config, api, AuthService } from "../domain/services";
import { Field, Form } from "./components";
const services = [
  ["View statements", FileText, "bills"],
  ["Submit meter reading", Gauge, "meters"],
  ["Log a billing query", MessageSquare, "queries"],
  ["Property rates", House, "property"],
  ["Payment arrangement", Wallet, "arrangements"],
  ["Rebates & assistance", ShieldCheck, "rebates"],
] as const;
export default function Public() {
  const loc = useLocation(),
    nav = useNavigate();
  const { login, user } = useApp();
  const [mode, setMode] = useState("login"),
    [pending, setPending] = useState(""),
    [message, setMessage] = useState("");
  const isAuth = [
    "/login",
    "/register",
    "/forgot-password",
    "/reset-password",
    "/verify",
  ].includes(loc.pathname);
  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <header className="public-header">
        <Link to="/" className="brand">
          <Building2 size={32} />
          <div>
            CoJ <b>Billing</b>
            <small>CITY OF JOHANNESBURG</small>
          </div>
        </Link>
        <nav>
          <Link to="/services">Services</Link>
          <Link to="/help">Help centre</Link>
          <Link to="/contact">Contact</Link>
          <Link className="primary" to={user ? "/app/dashboard" : "/login"}>
            {user ? "My account" : "Sign in / Register"}
          </Link>
        </nav>
      </header>
      {isAuth ? (
        <main id="main" className="auth-layout">
          <aside className="auth-art">
            <span className="eyebrow">COJ BILLING</span>
            <h1>Your municipal account</h1>
            <p>
              One place for your bills, payments, properties and municipal
              service queries.
            </p>
            <div className="trust">
              <ShieldCheck />
              Account transparency · Secure identity · Traceable requests
            </div>
          </aside>
          <section className="auth-card">
            <Link to="/">Back to home</Link>
            <h1>
              {mode === "otp"
                ? "Verify your sign-in"
                : loc.pathname === "/register"
                  ? "Create your account"
                  : loc.pathname === "/forgot-password"
                    ? "Reset your password"
                    : loc.pathname === "/reset-password"
                      ? "Choose a new password"
                      : "Sign in to your account"}
            </h1>
            <p className="muted">
              {config.auth === "local"
                ? "Local development identity · use fictional information only."
                : "Sign in through your configured Microsoft identity provider."}
            </p>
            {mode === "otp" ? (
              <Form
                label="Verify and continue"
                onSubmit={async (p) => {
                  if (p.code !== "123456")
                    throw Error("Use the local verification code 123456.");
                  const [email, password] = pending.split("|");
                  if (password) await AuthService.verify(email, String(p.code));
                  await login(email, password);
                  nav("/app/dashboard");
                }}
              >
                <Field label="Verification code (local: 123456)">
                  <input
                    name="code"
                    inputMode="numeric"
                    required
                    maxLength={6}
                  />
                </Field>
              </Form>
            ) : loc.pathname === "/register" ? (
              <Form
                label="Register and verify"
                onSubmit={async (p) => {
                  if (config.data === "api") {
                    await api.request("auth/register", "POST", p);
                    setMessage(
                      "Check your verified contact channel for the next step.",
                    );
                    return;
                  }
                  await AuthService.register(p);
                  setPending(p.email + "|" + p.password);
                  setMode("otp");
                  setMessage(
                    "Local verification code: 123456. This does not establish real municipal account ownership.",
                  );
                }}
              >
                <Field label="Full name">
                  <input name="name" required />
                </Field>
                <Field label="Municipal account reference">
                  <input name="account" required placeholder="ACC-004821" />
                </Field>
                <Field label="Email">
                  <input type="email" name="email" required />
                </Field>
                <Field label="Password (production registration)">
                  <input
                    type="password"
                    name="password"
                    minLength={12}
                    required
                  />
                </Field>
                <p className="muted">
                  Local verification code: 123456. No live ownership
                  verification is connected.
                </p>
              </Form>
            ) : ["/forgot-password", "/reset-password"].includes(
                loc.pathname,
              ) ? (
              <Form
                label={
                  loc.pathname === "/reset-password"
                    ? "Reset password"
                    : "Request reset"
                }
                onSubmit={async (p) => {
                  if (config.auth === "local") {
                    if (loc.pathname === "/reset-password") {
                      await AuthService.reset(
                        String(p.email),
                        String(p.token),
                        String(p.password),
                      );
                      setMessage(
                        "Password reset complete. Sign in with your new password.",
                      );
                    } else {
                      const token = await AuthService.forgot(String(p.email));
                      setMessage("Local reset token (no email sent): " + token);
                    }
                    return;
                  }
                  await api.request(
                    loc.pathname === "/reset-password"
                      ? "auth/reset-password"
                      : "auth/forgot-password",
                    "POST",
                    p,
                  );
                  setMessage(
                    "If the account exists, recovery instructions will be sent.",
                  );
                }}
              >
                <Field label="Email">
                  <input type="email" name="email" required />
                </Field>
                {loc.pathname === "/reset-password" && (
                  <>
                    <Field label="Recovery token">
                      <input name="token" required />
                    </Field>
                    <Field label="New password">
                      <input
                        name="password"
                        type="password"
                        minLength={12}
                        required
                      />
                    </Field>
                  </>
                )}
              </Form>
            ) : (
              <Form
                label={
                  config.auth === "entra"
                    ? "Continue with Microsoft"
                    : "Sign in"
                }
                onSubmit={async (p) => {
                  if (p.mfa === "on" && config.auth === "local") {
                    setPending(p.email + "|" + p.password);
                    setMode("otp");
                    return;
                  }
                  await login(String(p.email || ""), String(p.password || ""));
                  nav("/app/dashboard");
                }}
              >
                {config.auth === "local" && (
                  <>
                    <Field label="Email or account number">
                      <input
                        name="email"
                        defaultValue="citizen@coj.test"
                        autoComplete="username"
                        required
                      />
                    </Field>
                    <Field label="Password">
                      <input
                        name="password"
                        type="password"
                        defaultValue="CoJ@Test2026"
                        autoComplete="current-password"
                        required
                      />
                    </Field>
                    <label className="check">
                      <input name="mfa" type="checkbox" />
                      Try local OTP verification
                    </label>
                  </>
                )}
              </Form>
            )}
            {message && (
              <p className="success" role="status">
                {message}
              </p>
            )}
            <div className="auth-links">
              <Link to="/register">Create account</Link>
              <Link to="/forgot-password">Forgot password?</Link>
              <Link to="/reset-password">Enter reset token</Link>
              <Link
                to="/login"
                onClick={() => {
                  setMode("login");
                  setMessage("");
                }}
              >
                Sign in
              </Link>
            </div>
            {config.auth === "local" && (
              <details open className="test-credentials">
                <summary>Test credentials</summary>
                <p>
                  All roles use <b>CoJ@Test2026</b>
                </p>
                <div className="credential-grid">
                  {["citizen", "clerk", "manager", "admin", "auditor"].map(
                    (r) => (
                      <button
                        key={r}
                        onClick={async () => {
                          await login(r + "@coj.test", "CoJ@Test2026");
                          nav("/app/dashboard");
                        }}
                      >
                        {r}@coj.test
                      </button>
                    ),
                  )}
                </div>
              </details>
            )}
          </section>
        </main>
      ) : loc.pathname === "/" ? (
        <main id="main">
          <section className="hero">
            <div className="hero-copy">
              <span className="eyebrow">
                CITY OF JOHANNESBURG · DIGITAL SERVICES
              </span>
              <h1>
                Municipal accounts,
                <br />
                made easier.
              </h1>
              <p>
                Manage your municipal bills, payments and properties. Understand
                your usage. Get answers that you can track.
              </p>
              <div className="actions">
                <Link className="primary" to="/app/dashboard">
                  View my account
                </Link>
                <Link className="light-button" to="/app/payments">
                  Pay my bill
                </Link>
              </div>
              <div className="hero-foot">
                <ShieldCheck size={18} />
                Statements, payments and service requests.
              </div>
            </div>
            <figure className="hero-feature">
              <img
                className="city-photo"
                src="/assets/images/johannesburg/skyline.jpg"
                alt="Johannesburg city centre"
                width="834"
                height="557"
              />
              <figcaption>Johannesburg · Municipal account services</figcaption>
            </figure>
          </section>
          <div className="service-strip">
            <span>DEVELOPMENT ENVIRONMENT</span>Fictional account records. No
            real payments or live City statistics.
          </div>
          <section className="public-section">
            <div className="section-title">
              <div>
                <span className="eyebrow">EVERYDAY SERVICES</span>
                <h2>What would you like to do?</h2>
              </div>
              <Link to="/services">All services</Link>
            </div>
            <div className="service-grid">
              {services.map(([name, Icon, path]) => (
                <Link to={"/app/" + path} key={path}>
                  <span className="service-icon">
                    <Icon size={26} />
                  </span>
                  <h3>{name}</h3>
                  <p>Manage and track online</p>
                </Link>
              ))}
            </div>
          </section>
          <section className="public-section public-duo">
            <div>
              <span className="eyebrow">STAY INFORMED</span>
              <h2>Important notices</h2>
              <article className="notice-card">
                <BadgeText text="PLATFORM NOTICE" />
                <h3>Welcome to the CoJ Billing development platform</h3>
                <p>
                  Explore your account, compare bills and follow your requests.
                  Live municipal integrations are pending.
                </p>
              </article>
            </div>
            <div>
              <span className="eyebrow">HERE TO HELP</span>
              <h2>Billing questions</h2>
              {[
                "How do I understand an estimated reading?",
                "What happens if my payment is pending?",
                "How can I track a billing dispute?",
              ].map((t, i) => (
                <details className="faq" key={t}>
                  <summary>
                    {t}
                    <ChevronDown size={18} />
                  </summary>
                  <p>
                    {
                      [
                        "An estimated reading is calculated from prior usage rather than a verified meter reading. Submit your actual reading with evidence to request review.",
                        "A pending payment has not been confirmed. Wait for the provider and reconciliation result; do not assume the bill has been paid.",
                        "Open Queries from your account to see the reference, timeline and next action.",
                      ][i]
                    }
                  </p>
                </details>
              ))}
            </div>
          </section>
        </main>
      ) : (
        <main id="main" className="public-section">
          <span className="eyebrow">CoJ BILLING</span>
          <h1>
            {loc.pathname === "/contact"
              ? "Contact and support"
              : loc.pathname === "/services"
                ? "Your municipal services"
                : loc.pathname === "/help"
                  ? "Help centre"
                  : "Page not found"}
          </h1>
          {loc.pathname === "/services" ? (
            <div className="service-grid">
              {services.map(([name, Icon, path]) => (
                <Link key={path} to={"/app/" + path}>
                  <Icon />
                  <h2>{name}</h2>
                </Link>
              ))}
            </div>
          ) : (
            <>
              <p>
                For account-specific billing questions, submit a tracked request
                through your portal.
              </p>
              <Link className="primary" to="/app/queries">
                Open billing queries
              </Link>
              <p className="muted">
                This development platform is not an official City contact
                channel. Confirm contact details through the municipality’s
                official website.
              </p>
            </>
          )}
        </main>
      )}
      <footer>
        <div className="brand">
          <Building2 />
          CoJ Billing
        </div>
        <p>City of Johannesburg municipal billing platform</p>
        <div>
          <Link to="/help">Help centre</Link>
          <Link to="/contact">
            <Phone size={14} />
            Contact
          </Link>
        </div>
        <small>
          Development environment · fictional records · integration pending
          <br />
          Skyline photo: (WT-shared) NJR ZA / Wikimedia Commons ·{" "}
          <a href="https://creativecommons.org/licenses/by-sa/3.0/">
            CC BY-SA 3.0
          </a>{" "}
          ·{" "}
          <a href="https://commons.wikimedia.org/wiki/File:South_Africa-Johannesburg-Skyline02_(2).jpg">
            Source
          </a>
        </small>
      </footer>
    </>
  );
}
function BadgeText({ text }: { text: string }) {
  return <span className="eyebrow">{text}</span>;
}
