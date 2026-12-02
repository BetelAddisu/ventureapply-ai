// Server-only: run job alerts and send new jobs to Telegram. Shared by the daily cron, the
// bot webhook (right after connecting) and createAlert (right after saving an alert).
import type { SupabaseClient } from "@supabase/supabase-js";
import { searchAllSources, type JobSource, type LocationType } from "@/lib/jobs.functions";
import { esc, sendMessage } from "@/lib/telegram.server";
import { offersRelocation } from "@/lib/relocation";

const APP = "https://ventureapply-ai.vercel.app";
const PER_ALERT = 5;

export type AlertRow = { id: string; user_id: string; query: string; country: string | null; work_type: string; source: string };

/** Search one alert, send only jobs this user hasn't received yet. Returns how many were sent. */
export async function runAlert(sb: SupabaseClient, a: AlertRow, chatId: string, opts: { quietIfNone?: boolean } = {}) {
  // Save SerpAPI searches: alerts use only free sources unless set to "General job boards".
  const source = (a.source === "general" ? "general" : a.source === "all" ? "free" : a.source) as JobSource;
  const jobs = (await searchAllSources(a.query, a.work_type as LocationType, a.country ?? undefined, source)).filter((j) => j.url);
  const { data: already } = jobs.length
    ? await sb.from("alert_sent_jobs").select("job_url").eq("user_id", a.user_id).in("job_url", jobs.map((j) => j.url!))
    : { data: [] as { job_url: string }[] };
  const seen = new Set((already ?? []).map((r) => r.job_url));
  const fresh = jobs.filter((j) => !seen.has(j.url!)).slice(0, PER_ALERT);
  const where = [a.country, a.work_type !== "any" ? a.work_type : null].filter(Boolean).join(" · ");
  const title = `“${esc(a.query)}”${where ? ` (${esc(where)})` : ""}`;
  if (fresh.length) {
    const lines = fresh.map(
      (j, i) => `${i + 1}. <b>${esc(j.job_title)}</b>\n   ${esc(j.company)}${j.location ? ` · ${esc(j.location)}` : ""}\n   ${offersRelocation(j.source, j.job_description) ? "🌍 Visa / relocation\n   " : ""}<a href="${esc(j.url!)}">Open job</a>`,
    );
    const res = await sendMessage(
      chatId,
      `🔔 <b>${fresh.length} new job${fresh.length > 1 ? "s" : ""}</b> for ${title}\n\n${lines.join("\n\n")}\n\n<a href="${APP}/dashboard/jobs">See more in VentureApply</a> · /stop to pause`,
    );
    if (res.ok) await sb.from("alert_sent_jobs").upsert(fresh.map((j) => ({ user_id: a.user_id, job_url: j.url! })), { onConflict: "user_id,job_url" });
  } else if (!opts.quietIfNone) {
    await sendMessage(chatId, `No new jobs for ${title} right now. I'll check again tomorrow morning.`);
  }
  await sb.from("job_alerts").update({ last_run_at: new Date().toISOString() }).eq("id", a.id);
  return fresh.length;
}

/** Run all of a user's active alerts now (used right after they connect Telegram). */
export async function runAlertsForUser(sb: SupabaseClient, userId: string, chatId: string, budgetMs = 25_000) {
  const started = Date.now();
  const { data: alerts } = await sb.from("job_alerts").select("id, user_id, query, country, work_type, source").eq("user_id", userId).eq("active", true);
  let sent = 0;
  for (const a of (alerts ?? []) as AlertRow[]) {
    if (Date.now() - started > budgetMs) break;
    sent += await runAlert(sb, a, chatId).catch((e) => (console.error("[alerts] run failed", e?.message), 0));
  }
  return { alerts: alerts?.length ?? 0, sent };
}
