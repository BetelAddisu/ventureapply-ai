import { createFileRoute } from "@tanstack/react-router";
import { runAlert, type AlertRow } from "@/lib/alerts.server";
import { serviceClient } from "@/lib/telegram.server";

// GET /api/cron/daily-alerts — run by Vercel Cron once a day (vercel.json). Vercel sends
// "Authorization: Bearer $CRON_SECRET". For each active alert of a Telegram-connected user,
// search, keep only jobs not sent before, send the top 5, remember them.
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
            sent += await runAlert(sb, a as AlertRow, chatId, { quietIfNone: true });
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
