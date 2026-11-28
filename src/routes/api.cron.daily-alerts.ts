import { createFileRoute } from "@tanstack/react-router";
import { searchAllSources, type JobSource, type LocationType } from "@/lib/jobs.functions";
import { esc, sendMessage, serviceClient } from "@/lib/telegram.server";

// GET /api/cron/daily-alerts — run by Vercel Cron once a day (vercel.json). Vercel sends
// "Authorization: Bearer $CRON_SECRET". For each active alert of a Telegram-connected user,
// search, keep only jobs not sent before, send the top 5, remember them.
const APP = "https://ventureapply-ai.vercel.app";
const PER_ALERT = 5;
const BUDGET_MS = 50_000; // stay under the function time limit

export const Route = createFileRoute("/api/cron/daily-alerts")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const secret = process.env.CRON_SECRET;
        if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
          return new Response("unauthorized", { status: 401 });
        }
        const started = Date.now();
        const sb = serviceClient();
        const { data: users } = await sb.from("profiles").select("id, telegram_chat_id").eq("notify_telegram", true).not("telegram_chat_id", "is", null);
        const chatByUser = new Map((users ?? []).map((u) => [u.id as string, u.telegram_chat_id as string]));
        if (!chatByUser.size) return Response.json({ users: 0, sent: 0 });

        const { data: alerts } = await sb
          .from("job_alerts")
          .select("id, user_id, query, country, work_type, source")
          .eq("active", true)
          .in("user_id", [...chatByUser.keys()])
          .order("last_run_at", { ascending: true, nullsFirst: true });

        let sent = 0;
        let processed = 0;
        for (const a of alerts ?? []) {
          if (Date.now() - started > BUDGET_MS) break; // remaining alerts go first tomorrow
          processed++;
          const chatId = chatByUser.get(a.user_id)!;
          try {
            const jobs = (await searchAllSources(a.query, a.work_type as LocationType, a.country ?? undefined, a.source as JobSource)).filter((j) => j.url);
            const { data: already } = await sb.from("alert_sent_jobs").select("job_url").eq("user_id", a.user_id).in("job_url", jobs.map((j) => j.url!));
            const seen = new Set((already ?? []).map((r) => r.job_url));
            const fresh = jobs.filter((j) => !seen.has(j.url!)).slice(0, PER_ALERT);
            if (fresh.length) {
              const where = [a.country, a.work_type !== "any" ? a.work_type : null].filter(Boolean).join(" · ");
              const lines = fresh.map(
                (j, i) => `${i + 1}. <b>${esc(j.job_title)}</b>\n   ${esc(j.company)}${j.location ? ` · ${esc(j.location)}` : ""}\n   <a href="${esc(j.url!)}">Open job</a>`,
              );
              const res = await sendMessage(
                chatId,
                `🔔 <b>${fresh.length} new job${fresh.length > 1 ? "s" : ""}</b> for “${esc(a.query)}”${where ? ` (${esc(where)})` : ""}\n\n${lines.join("\n\n")}\n\n<a href="${APP}/dashboard/jobs">See more in VentureApply</a> · /stop to pause`,
              );
              if (res.ok) {
                await sb.from("alert_sent_jobs").upsert(fresh.map((j) => ({ user_id: a.user_id, job_url: j.url! })), { onConflict: "user_id,job_url" });
                sent += fresh.length;
              }
            }
            await sb.from("job_alerts").update({ last_run_at: new Date().toISOString() }).eq("id", a.id);
          } catch (e: any) {
            console.error(`[daily-alerts] alert ${a.id} failed:`, e?.message);
          }
        }
        console.log(`[daily-alerts] users=${chatByUser.size} alerts=${alerts?.length ?? 0} processed=${processed} sent=${sent} in ${Date.now() - started}ms`);
        return Response.json({ users: chatByUser.size, alerts: alerts?.length ?? 0, processed, sent });
      },
    },
  },
});
