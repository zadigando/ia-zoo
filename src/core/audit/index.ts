import { db } from "@/db";
import { auditLogs } from "@/db/schema";
import { nowIso } from "@/lib/format";

export type AuditInput = {
  userId?: number | null;
  userName?: string;
  action: string;
  entityType: string;
  entityId?: number | null;
  before?: Record<string, unknown> | null;
  after?: Record<string, unknown> | null;
  result?: "sucesso" | "erro";
  detail?: string;
};

export function audit(input: AuditInput) {
  db.insert(auditLogs)
    .values({
      userId: input.userId ?? null,
      userName: input.userName ?? "sistema",
      action: input.action,
      entityType: input.entityType,
      entityId: input.entityId ?? null,
      before: input.before ?? null,
      after: input.after ?? null,
      result: input.result ?? "sucesso",
      detail: input.detail,
      createdAt: nowIso(),
    })
    .run();
}
