import { query } from "@/lib/db";

export async function logAdminActivity({
  actorEmail,
  action,
  entityType,
  entityId = "",
  summary,
}: {
  actorEmail: string;
  action: string;
  entityType: string;
  entityId?: string;
  summary: string;
}) {
  try {
    await query(
      `INSERT INTO admin_activity (actor_email, action, entity_type, entity_id, summary)
       VALUES ($1, $2, $3, $4, $5)`,
      [actorEmail, action, entityType, entityId, summary]
    );
  } catch (error) {
    // Activity history must not make an otherwise successful admin change fail.
    console.error("Failed to record admin activity:", error);
  }
}
