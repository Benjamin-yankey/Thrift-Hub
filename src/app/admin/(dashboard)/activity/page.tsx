import { query } from "@/lib/db";

export const dynamic = "force-dynamic";

type ActivityRow = {
  id: string;
  actor_email: string;
  action: string;
  entity_type: string;
  summary: string;
  created_at: string;
};

export default async function AdminActivityPage() {
  const activities = await query<ActivityRow>(
    `SELECT id, actor_email, action, entity_type, summary, created_at
     FROM admin_activity ORDER BY created_at DESC LIMIT 200`
  );

  return (
    <div>
      <h1 className="font-display text-3xl text-ink">Admin activity</h1>
      <p className="mt-2 text-sm text-ink/60">
        Recent product, order, and promotion changes.
      </p>
      {activities.length === 0 ? (
        <p className="mt-6 rounded-lg border border-paper-line bg-white p-5 text-sm text-ink/60">
          No admin activity recorded yet.
        </p>
      ) : (
        <ol className="mt-6 flex flex-col divide-y divide-paper-line rounded-lg border border-paper-line bg-white">
          {activities.map((activity) => (
            <li key={activity.id} className="flex flex-wrap justify-between gap-2 p-4">
              <div>
                <p className="text-sm text-ink">{activity.summary}</p>
                <p className="mt-1 text-xs text-ink/45">
                  {activity.actor_email} · {activity.entity_type} · {activity.action}
                </p>
              </div>
              <time className="text-xs text-ink/45">
                {new Date(activity.created_at).toLocaleString("en-GH", {
                  timeZone: "Africa/Accra",
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </time>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
