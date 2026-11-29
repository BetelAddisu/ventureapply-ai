import { createFileRoute } from "@tanstack/react-router";
import { esc, sendMessage, serviceClient, webhookSecret } from "@/lib/telegram.server";
import { runAlertsForUser } from "@/lib/alerts.server";

// POST /api/telegram/webhook — messages sent to the bot. Only Telegram knows the secret header.
// "/start <code>" links the VentureApply account that created the one-time code.
const APP = "https://ventureapply-ai.vercel.app";

export const Route = createFileRoute("/api/telegram/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (request.headers.get("x-telegram-bot-api-secret-token") !== webhookSecret()) {
          return new Response("forbidden", { status: 403 });
        }
        const update: any = await request.json().catch(() => ({}));
        const msg = update.message;
        if (!msg?.chat?.id) return new Response("ok");
        const chatId = String(msg.chat.id);
        const text = String(msg.text ?? "").trim();
        const sb = serviceClient();

        if (text.startsWith("/start")) {
          const code = text.split(/\s+/)[1];
          if (code) {
            const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
            const { data: prof } = await sb
              .from("profiles")
              .select("id, full_name, target_title")
              .eq("telegram_link_code", code)
              .gte("telegram_link_created_at", since)
              .maybeSingle();
            if (prof) {
              await sb
                .from("profiles")
                .update({ telegram_chat_id: chatId, telegram_handle: msg.from?.username ?? null, notify_telegram: true, telegram_link_code: null })
                .eq("id", prof.id);
              await sendMessage(
                chatId,
                `✅ Connected${prof.full_name ? `, ${esc(String(prof.full_name).split(" ")[0])}` : ""}!\n\nLooking for today's jobs for you now… After this you'll get new jobs every morning around 8:00.\n\n/alerts — your alerts · /stop — pause`,
              );
              // No alert yet? Start one from the job title they gave at sign-up.
              const { count } = await sb.from("job_alerts").select("id", { count: "exact", head: true }).eq("user_id", prof.id);
              if (!count && prof.target_title) {
                await sb.from("job_alerts").insert({ user_id: prof.id, query: String(prof.target_title).split(",")[0].trim(), work_type: "any", source: "all" });
              }
              const { alerts } = await runAlertsForUser(sb, prof.id, chatId);
              if (!alerts) {
                await sendMessage(chatId, `Create your first alert on <a href="${APP}/dashboard/jobs">Find Jobs</a>: search, then tap <b>Daily alert</b>.`);
              }
              return new Response("ok");
            }
            // Telegram retries slow webhooks: if this chat is already linked, the code was just used.
            const { data: linked } = await sb.from("profiles").select("id").eq("telegram_chat_id", chatId).maybeSingle();
            if (linked) return new Response("ok");
            await sendMessage(chatId, `That link has expired. In VentureApply open <b>Settings → Connect Telegram</b> to get a new one.`);
            return new Response("ok");
          }
          await sendMessage(chatId, `👋 Welcome to VentureApply.\n\nTo get daily job alerts, open <a href="${APP}/dashboard/settings">Settings → Connect Telegram</a> in VentureApply and tap the link there.`);
          return new Response("ok");
        }

        const { data: prof } = await sb.from("profiles").select("id").eq("telegram_chat_id", chatId).maybeSingle();
        if (text === "/stop" && prof) {
          await sb.from("profiles").update({ notify_telegram: false }).eq("id", prof.id);
          await sendMessage(chatId, "⏸ Alerts paused. Send /resume to turn them back on.");
        } else if (text === "/resume" && prof) {
          await sb.from("profiles").update({ notify_telegram: true }).eq("id", prof.id);
          await sendMessage(chatId, "▶️ Alerts are on again.");
        } else if (text === "/alerts" && prof) {
          const { data: alerts } = await sb.from("job_alerts").select("query, country, work_type").eq("user_id", prof.id).eq("active", true);
          await sendMessage(
            chatId,
            alerts?.length
              ? `Your daily alerts:\n${alerts.map((a) => `• ${esc(a.query)}${a.country ? ` · ${esc(a.country)}` : ""}${a.work_type !== "any" ? ` · ${esc(a.work_type)}` : ""}`).join("\n")}`
              : `No alerts yet. Create one on <a href="${APP}/dashboard/jobs">Find Jobs</a>.`,
          );
        } else {
          await sendMessage(chatId, "Commands: /alerts — your alerts · /stop — pause · /resume — turn back on");
        }
        return new Response("ok");
      },
    },
  },
});
