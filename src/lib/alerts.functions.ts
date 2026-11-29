import { createServerFn } from "@tanstack/react-start";
import { randomBytes } from "node:crypto";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { botUsername, ensureWebhook, serviceClient } from "@/lib/telegram.server";
import { runAlert, type AlertRow } from "@/lib/alerts.server";

export type JobAlert = { id: string; query: string; country: string | null; work_type: string; source: string; active: boolean; last_run_at: string | null };

export const getTelegramStatus = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase.from("profiles").select("telegram_chat_id, telegram_handle, notify_telegram").eq("id", context.userId).maybeSingle();
    return { connected: !!data?.telegram_chat_id, handle: (data?.telegram_handle as string | null) ?? null, enabled: !!data?.notify_telegram };
  });

/** One-time deep link: t.me/<bot>?start=<code>. Pressing Start in Telegram links the account. */
export const createTelegramLink = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const code = randomBytes(18).toString("base64url");
    const { error } = await serviceClient()
      .from("profiles")
      .update({ telegram_link_code: code, telegram_link_created_at: new Date().toISOString() })
      .eq("id", context.userId);
    if (error) throw new Error(error.message);
    // Always the production URL: previews are access-protected, so Telegram couldn't reach them.
    await ensureWebhook("https://ventureapply-ai.vercel.app").catch((e) => console.error("[telegram] webhook setup failed", e));
    return { url: `https://t.me/${await botUsername()}?start=${code}` };
  });

export const disconnectTelegram = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { error } = await serviceClient()
      .from("profiles")
      .update({ telegram_chat_id: null, telegram_handle: null, notify_telegram: false, telegram_link_code: null })
      .eq("id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const listAlerts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("job_alerts")
      .select("id, query, country, work_type, source, active, last_run_at")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: false });
    if (error) throw new Error(error.message);
    return (data ?? []) as JobAlert[];
  });

export const MAX_ALERTS = 3;

export const createAlert = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { query: string; country?: string; work_type: string; source: string }) => d)
  .handler(async ({ data, context }) => {
    const q = data.query.trim();
    if (!q) throw new Error("Type a job title or skill first.");
    const { count } = await context.supabase.from("job_alerts").select("id", { count: "exact", head: true }).eq("user_id", context.userId);
    if ((count ?? 0) >= MAX_ALERTS) throw new Error(`You can have up to ${MAX_ALERTS} daily alerts. Delete one first.`);
    const { data: row, error } = await context.supabase
      .from("job_alerts")
      .insert({ user_id: context.userId, query: q, country: data.country || null, work_type: data.work_type, source: data.source })
      .select("id, user_id, query, country, work_type, source")
      .single();
    if (error) throw new Error(error.message);
    // Telegram already connected? Send today's jobs now instead of waiting for 8:00.
    const sb = serviceClient();
    const { data: prof } = await sb.from("profiles").select("telegram_chat_id, notify_telegram").eq("id", context.userId).maybeSingle();
    if (prof?.telegram_chat_id && prof.notify_telegram) {
      const sent = await runAlert(sb, row as AlertRow, prof.telegram_chat_id).catch(() => 0);
      return { ok: true, sentNow: sent, connected: true };
    }
    return { ok: true, sentNow: 0, connected: false };
  });

export const deleteAlert = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string }) => d)
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.from("job_alerts").delete().eq("id", data.id).eq("user_id", context.userId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });
