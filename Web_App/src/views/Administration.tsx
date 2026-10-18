import { useState } from "react";
import { useApp } from "../app/context";
import { Panel, Kpis, Table, Badge, Field, Form, Export } from "./components";
import { roles } from "../domain/seed";
import { can } from "../domain/services";
export function Audit() {
  const { state: s } = useApp();
  const [filter, setFilter] = useState("");
  if (!s) return null;
  const events = s.audit
    .filter((e) =>
      JSON.stringify(e).toLowerCase().includes(filter.toLowerCase()),
    )
    .slice()
    .reverse();
  return (
    <Panel
      title="Audit activity"
      aside={
        <Export
          name="audit.csv"
          headers={[
            "Timestamp",
            "Actor",
            "Role",
            "Action",
            "Entity",
            "Outcome",
            "Correlation ID",
          ]}
          rows={events.map((e) => [
            e.timestamp,
            e.actor,
            e.role,
            e.action,
            e.entityId,
            e.outcome,
            e.correlationId,
          ])}
        />
      }
    >
      <p className="muted">
        Append-only local development events. Production storage must enforce
        immutability and retention independently.
      </p>
      <input
        aria-label="Search audit activity"
        placeholder="Search actor, action, date, outcome or entity"
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
      />
      <Table
        headers={[
          "Timestamp",
          "Actor / Role",
          "Action",
          "Entity ID",
          "Outcome",
          "Correlation ID",
        ]}
        rows={events.map((e) => [
          e.timestamp,
          e.actor + " · " + e.role,
          e.action,
          e.entityId,
          <Badge>{e.outcome}</Badge>,
          e.correlationId,
        ])}
      />
    </Panel>
  );
}
export default function Administration({ page }: { page: string }) {
  const { state: s, act } = useApp();
  const [filter, setFilter] = useState("");
  if (!s) return null;
  if (page === "audit") return <Audit />;
  if (page === "users")
    return (
      <>
        <Panel title="User management">
          <input
            aria-label="Search users"
            placeholder="Search name, email or role"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
          <Table
            headers={["Name", "Email", "Role", "Access", "Action"]}
            rows={s.users
              .filter((u) =>
                JSON.stringify(u).toLowerCase().includes(filter.toLowerCase()),
              )
              .map((u) => [
                u.name,
                u.email,
                <Form
                  label="Change role"
                  onSubmit={(p) => act("role", { ...p, id: u.id })}
                >
                  <select name="role" defaultValue={u.role}>
                    {roles.map((r) => (
                      <option key={r}>{r}</option>
                    ))}
                  </select>
                </Form>,
                <Badge>{u.enabled ? "Active" : "Disabled"}</Badge>,
                <Form
                  label={u.enabled ? "Disable" : "Enable"}
                  onSubmit={() =>
                    act("user", { id: u.id, enabled: !u.enabled })
                  }
                >
                  <span />
                </Form>,
              ])}
          />
        </Panel>
        <Panel title="Create staff access">
          <Form
            label="Create local user record"
            onSubmit={(p) => act("user", p)}
          >
            <Field label="Name">
              <input name="name" required />
            </Field>
            <Field label="Email">
              <input name="email" type="email" required />
            </Field>
            <Field label="Role">
              <select name="role">
                {roles
                  .filter((r) => r !== "Citizen")
                  .map((r) => (
                    <option key={r}>{r}</option>
                  ))}
              </select>
            </Field>
            <p className="muted">
              Production creation must provision or link an Entra identity.
              Local users use the shared test password.
            </p>
          </Form>
        </Panel>
      </>
    );
  if (page === "roles")
    return (
      <Panel title="Role and permission matrix">
        <Table
          headers={["Operation", ...roles]}
          rows={[
            "payment",
            "reading",
            "query",
            "adjustment",
            "allocation",
            "query-update",
            "approve",
            "reject",
            "user",
            "role",
            "configuration",
          ].map((action) => [
            action,
            ...roles.map((r) => (can(r, action) ? "Allowed" : "—")),
          ])}
        />
        <p>
          Auditor access is read-only. Clerks cannot approve. Managers cannot
          create their own adjustment proposals. APIs must enforce these
          permissions and account ownership independently.
        </p>
      </Panel>
    );
  if (page === "configuration")
    return (
      <Panel title="System configuration">
        <Form
          onSubmit={(p) =>
            act("configuration", {
              ...p,
              readingPhotoRequired: p.readingPhotoRequired === "on",
            })
          }
        >
          <Field label="Advisory adjustment threshold (R)">
            <input
              name="adjustmentThreshold"
              type="number"
              min="0"
              defaultValue={s.config.adjustmentThreshold}
              required
            />
          </Field>
          <label className="check">
            <input
              name="readingPhotoRequired"
              type="checkbox"
              defaultChecked={s.config.readingPhotoRequired}
            />
            Require a photo for meter submissions
          </label>
          <p>
            All development adjustments require manager approval, regardless of
            threshold.
          </p>
        </Form>
      </Panel>
    );
  const integrations = (
    <Table
      headers={[
        "Integration",
        "Status",
        "Latency",
        "Last success",
        "Retries",
        "Failures",
      ]}
      rows={s.integrations.map((i) => [
        i.name,
        <Badge>{i.status}</Badge>,
        i.latency ? i.latency + " ms" : "No telemetry",
        i.lastSuccess,
        i.retryCount,
        i.failureCount,
      ])}
    />
  );
  if (page === "integrations")
    return (
      <Panel title="Integration monitor">
        {integrations}
        <p className="muted">
          No external integration has been configured. Pending indicates
          connection work is required; it does not imply service health.
        </p>
      </Panel>
    );
  if (page === "health")
    return (
      <>
        <Kpis
          items={[
            { label: "API response time", value: "Not connected" },
            { label: "Error rate", value: "No telemetry" },
            { label: "Availability", value: "No telemetry" },
            { label: "Request volume", value: "No telemetry" },
          ]}
        />
        <Panel title="Health and resilience">
          <Table
            headers={["Component", "State", "Required production integration"]}
            rows={[
              ["Database health", "Pending", "PostgreSQL metrics via backend"],
              ["Backup status", "Pending", "Azure backup verification"],
              ["Security alerts", "Pending", "Azure Monitor / identity logs"],
              [
                "Integration failures",
                "No telemetry",
                "Backend integration monitor",
              ],
            ]}
          />
        </Panel>
      </>
    );
  return (
    <>
      <Kpis
        items={[
          {
            label: "Enabled identities",
            value: s.users.filter((u) => u.enabled).length,
          },
          { label: "Configured roles", value: roles.length },
          { label: "Audit events", value: s.audit.length },
          { label: "External integrations", value: "0 connected" },
        ]}
      />
      <Panel title="System integration overview">{integrations}</Panel>
      <Panel title="Operational boundaries">
        <p>
          The browser uses an application API. PostgreSQL and Key Vault remain
          private backend resources. Displayed account data is not sourced from
          a live City system, and system-health statistics are not live.
        </p>
      </Panel>
    </>
  );
}
