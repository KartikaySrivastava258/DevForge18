/**
 * Administration: users (role filter, paging, role change, disable / enable)
 * and the audit log. Admins only — the server enforces this on every route;
 * the page shows a clear "not allowed" state to everyone else.
 */
import { TableScroll } from "../components/TableScroll.tsx";
import { useEffect, useState } from "react";
import { ErrorState, Loading, NotAllowedState } from "../components/States.tsx";
import { api, ApiError } from "../lib/api.ts";
import { useAuth } from "../lib/auth.tsx";
import { formatDateTime, rich, translate, useI18n, type MessageKey } from "../lib/i18n.tsx";
import { navigate } from "../lib/router.tsx";
import type { Role, User } from "../lib/types.ts";
import { useApi, useTitle } from "../lib/useApi.ts";

interface AdminUser extends User {
  disabledAt: string | null;
}
interface UsersResponse {
  users: AdminUser[];
  total: number;
  limit: number;
  offset: number;
}
interface AuditEvent {
  id: string;
  action: string;
  target_type: string | null;
  target_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
  actor_email: string | null;
  actor_name: string | null;
  target_name: string | null;
}

const PAGE = 20;
const ROLES: Role[] = ["student", "faculty", "admin"];
// Message keys, translated at render time so a language switch takes effect.
const ROLE_LABEL: Record<Role, MessageKey> = { student: "admin.roleStudent", faculty: "admin.roleFaculty", admin: "admin.roleAdmin" };
const roleLabel = (role: Role) => translate(ROLE_LABEL[role]);

const when = (iso: string) => formatDateTime(iso);

/** A pending change waiting for the admin's confirmation. */
type Pending = { user: AdminUser; kind: "role"; role: Role } | { user: AdminUser; kind: "status"; disabled: boolean };

function describe(p: Pending): string {
  const who = { name: p.user.displayName, email: p.user.email };
  if (p.kind === "role") return translate("admin.confirmRole", { ...who, from: roleLabel(p.user.role), to: roleLabel(p.role) });
  return p.disabled ? translate("admin.confirmDisable", who) : translate("admin.confirmEnable", who);
}

function UsersSection({ me, onChanged }: { me: User; onChanged: () => void }) {
  const { t } = useI18n();
  const [role, setRole] = useState<Role | "">("");
  const [offset, setOffset] = useState(0);
  const path = `/api/admin/users?limit=${PAGE}&offset=${offset}${role ? `&role=${role}` : ""}`;
  const { data, error, loading, reload } = useApi<UsersResponse>(path);
  const [pending, setPending] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "danger"; text: string } | null>(null);

  const confirm = async () => {
    if (!pending) return;
    setBusy(true);
    setMessage(null);
    try {
      if (pending.kind === "role") {
        await api(`/api/admin/users/${encodeURIComponent(pending.user.id)}/role`, { method: "PATCH", body: { role: pending.role } });
        setMessage({ kind: "ok", text: t("admin.nowRole", { name: pending.user.displayName, role: roleLabel(pending.role) }) });
      } else {
        await api(`/api/admin/users/${encodeURIComponent(pending.user.id)}/status`, { method: "PATCH", body: { disabled: pending.disabled } });
        setMessage({ kind: "ok", text: t(pending.disabled ? "admin.nowDisabled" : "admin.nowEnabled", { name: pending.user.displayName }) });
      }
      reload();
      onChanged();
    } catch (err) {
      // The server's messages are written for people (e.g. 409 last_admin: "You cannot remove the last administrator.").
      setMessage({ kind: "danger", text: err instanceof ApiError ? err.message : t("admin.changeFailed") });
    } finally {
      setPending(null);
      setBusy(false);
    }
  };

  const total = data?.total ?? 0;
  return (
    <section aria-labelledby="users-h">
      <h2 id="users-h">{t("admin.users")}</h2>
      <div className="filters">
        <label htmlFor="role-filter">{t("admin.role")}</label>
        <select
          id="role-filter"
          className="select"
          value={role}
          onChange={(e) => {
            setRole(e.target.value as Role | "");
            setOffset(0);
          }}
        >
          <option value="">{t("admin.allRoles")}</option>
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {t(ROLE_LABEL[r])}
            </option>
          ))}
        </select>
        <span className="muted small" aria-live="polite">
          {data ? (total === 0 ? t("admin.noUsers") : t("admin.showing", { from: offset + 1, to: Math.min(offset + PAGE, total), total })) : ""}
        </span>
      </div>

      {message ? (
        <div className={`notice notice--${message.kind}`} role={message.kind === "danger" ? "alert" : "status"}>
          <p>{message.text}</p>
        </div>
      ) : null}

      {pending ? (
        <div className="notice notice--warn" role="dialog" aria-modal="false" aria-labelledby="confirm-text">
          <p id="confirm-text">{describe(pending)}</p>
          <div className="adr__actions">
            <button type="button" className="btn btn--primary" disabled={busy} onClick={() => void confirm()}>
              {t("admin.confirm")}
            </button>
            <button type="button" className="btn" disabled={busy} onClick={() => setPending(null)}>
              {t("admin.cancel")}
            </button>
          </div>
        </div>
      ) : null}

      {error ? <ErrorState error={error} onRetry={reload} /> : null}
      {loading && !data ? <Loading label={t("admin.loadingUsers")} /> : null}
      {data ? (
        <div className="table-wrap admin-table-wrap">
          <TableScroll>
          <table className="admin-table">
            <thead>
              <tr>
                <th scope="col">{t("admin.colName")}</th>
                <th scope="col">{t("admin.colEmail")}</th>
                <th scope="col">{t("admin.role")}</th>
                <th scope="col">{t("admin.colStatus")}</th>
                <th scope="col">{t("admin.colJoined")}</th>
                <th scope="col">
                  <span className="sr-only">{t("admin.colActions")}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {data.users.map((u) => (
                <tr key={u.id}>
                  <th scope="row">
                    {u.displayName}
                    {u.id === me.id ? <span className="muted small"> {t("admin.you")}</span> : null}
                  </th>
                  <td>{u.email}</td>
                  <td>
                    <label className="sr-only" htmlFor={`role-${u.id}`}>
                      {t("admin.roleOf", { name: u.displayName })}
                    </label>
                    <select
                      id={`role-${u.id}`}
                      className="select"
                      value={u.role}
                      disabled={busy}
                      onChange={(e) => setPending({ user: u, kind: "role", role: e.target.value as Role })}
                    >
                      {ROLES.map((r) => (
                        <option key={r} value={r}>
                          {t(ROLE_LABEL[r])}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td>{u.disabledAt ? <span className="tag">{t("admin.statusDisabled")}</span> : <span className="tag tag--done">{t("admin.statusActive")}</span>}</td>
                  <td>{when(u.createdAt)}</td>
                  <td>
                    {u.id === me.id ? null : (
                      <button
                        type="button"
                        className="btn btn--small"
                        disabled={busy}
                        onClick={() => setPending({ user: u, kind: "status", disabled: !u.disabledAt })}
                      >
                        {rich(u.disabledAt ? "admin.enableUser" : "admin.disableUser", { name: u.displayName, sr: (text) => <span className="sr-only">{text}</span> })}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table></TableScroll>
        </div>
      ) : null}
      <div className="adr__actions admin-pager">
        <button type="button" className="btn btn--small" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE))}>
          {t("admin.previousPage")}
        </button>
        <button type="button" className="btn btn--small" disabled={offset + PAGE >= total} onClick={() => setOffset(offset + PAGE)}>
          {t("admin.nextPage")}
        </button>
      </div>
    </section>
  );
}

function AuditSection({ version }: { version: number }) {
  const { t } = useI18n();
  const [offset, setOffset] = useState(0);
  const { data, error, loading, reload } = useApi<{ events: AuditEvent[] }>(`/api/admin/audit?limit=${PAGE}&offset=${offset}`);
  useEffect(() => {
    if (version > 0) reload();
  }, [version, reload]);
  return (
    <section aria-labelledby="audit-h">
      <h2 id="audit-h">{t("admin.auditLog")}</h2>
      <p className="muted">{t("admin.auditLede")}</p>
      {error ? <ErrorState error={error} onRetry={reload} /> : null}
      {loading && !data ? <Loading label={t("admin.loadingAudit")} /> : null}
      {data ? (
        data.events.length === 0 ? (
          <p className="muted">{t("admin.noEvents")}</p>
        ) : (
          <div className="table-wrap admin-table-wrap">
            <TableScroll>
            <table className="admin-table" aria-label={t("admin.auditLog")}>
              <thead>
                <tr>
                  <th scope="col">{t("admin.colWhen")}</th>
                  <th scope="col">{t("admin.colWho")}</th>
                  <th scope="col">{t("admin.colAction")}</th>
                  <th scope="col">{t("admin.colTarget")}</th>
                  <th scope="col">{t("admin.colDetails")}</th>
                </tr>
              </thead>
              <tbody>
                {data.events.map((e) => (
                  <tr key={e.id}>
                    <td>{when(e.created_at)}</td>
                    <td>{e.actor_name ? <>{e.actor_name} ({e.actor_email ?? ""})</> : <span className="muted">{t("admin.systemOrDeleted")}</span>}</td>
                    <td>
                      <code>{e.action}</code>
                    </td>
                    <td>{e.target_name ? t("admin.targetUser", { name: e.target_name }) : e.target_type ? <>{e.target_type} {e.target_id ?? ""}</> : ""}</td>
                    <td className="admin-table__meta">{Object.keys(e.metadata).length ? JSON.stringify(e.metadata) : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table></TableScroll>
          </div>
        )
      ) : null}
      <div className="adr__actions admin-pager">
        <button type="button" className="btn btn--small" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE))}>
          {t("admin.newerEvents")}
        </button>
        <button type="button" className="btn btn--small" disabled={!data || data.events.length < PAGE} onClick={() => setOffset(offset + PAGE)}>
          {t("admin.olderEvents")}
        </button>
      </div>
    </section>
  );
}

export function AdminPage() {
  const { t } = useI18n();
  useTitle(t("admin.title"));
  const { user } = useAuth();
  const [version, setVersion] = useState(0);
  useEffect(() => {
    if (user === null) navigate("/login?next=%2Fadmin", { replace: true });
  }, [user]);

  if (!user) return <div className="page"><Loading /></div>;
  if (user.role !== "admin") {
    return (
      <div className="page">
        <NotAllowedState message={t("admin.notAllowed")} />
      </div>
    );
  }
  return (
    <div className="page">
      <h1>{t("admin.title")}</h1>
      <p className="lede">{t("admin.lede")}</p>
      <UsersSection me={user} onChanged={() => setVersion((v) => v + 1)} />
      <AuditSection version={version} />
    </div>
  );
}
