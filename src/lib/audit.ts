import "server-only";
import { db } from "@/lib/db";
import type { Session } from "@/lib/session";

export interface AuditEntry {
  divisionId: string;
  session: Session;
  action: string;        // voucher_raised | project_updated | pdf_uploaded | ...
  entityType: string;    // voucher | project | subproject | work | pdf_import
  entityId?: string | null;
  entityName?: string | null;
  changes?: unknown;     // { old, new } for updates
  metadata?: unknown;    // { reason, source_pdf, import_status, ... }
}

/**
 * Append one row to forest.audit_log. Best-effort: a logging failure must never
 * break the user's action, so this swallows its own errors.
 */
export async function logAudit(e: AuditEntry): Promise<void> {
  try {
    await db().from("audit_log").insert({
      division_id: e.divisionId,
      actor_id: e.session.sub,
      actor_name: e.session.name || e.session.email || null,
      action: e.action,
      entity_type: e.entityType,
      entity_id: e.entityId ?? null,
      entity_name: e.entityName ?? null,
      changes: e.changes ?? null,
      metadata: e.metadata ?? null,
    });
  } catch {
    /* intentionally ignored — audit logging is best-effort */
  }
}
