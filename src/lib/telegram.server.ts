// Server-only Telegram + service-role helpers (never imported by client code).
import { createHash } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const token = () => process.env.TELEGRAM_BOT_TOKEN ?? "";

export async function tg(method: string, body: Record<string, unknown> = {}) {
  if (!token()) throw new Error("TELEGRAM_BOT_TOKEN is not set.");
  const res = await fetch(`https://api.telegram.org/bot${token()}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  const json: any = await res.json().catch(() => ({}));
  if (!json.ok) console.error(`[telegram] ${method} failed:`, json.description ?? res.status);
  return json;
}

export const sendMessage = (chatId: string | number, html: string) =>
  tg("sendMessage", { chat_id: chatId, text: html, parse_mode: "HTML", disable_web_page_preview: true });

let username: string | undefined;
export async function botUsername() {
  if (!username) username = (await tg("getMe")).result?.username ?? "VentureApply_AIBot";
  return username!;
}

/** Secret Telegram echoes back in X-Telegram-Bot-Api-Secret-Token; derived from the bot token. */
export const webhookSecret = () => createHash("sha256").update(`va-webhook:${token()}`).digest("hex").slice(0, 48);

/** Point the bot's webhook at this deployment (idempotent). */
export async function ensureWebhook(origin: string) {
  const url = `${origin}/api/telegram/webhook`;
  const info = await tg("getWebhookInfo");
  if (info.result?.url === url) return;
  await tg("setWebhook", { url, secret_token: webhookSecret(), allowed_updates: ["message"], drop_pending_updates: true });
}

/** Service-role client for background work (webhook, daily run). Bypasses RLS: use carefully. */
export function serviceClient() {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY is not set.");
  return createClient(url, key, { auth: { persistSession: false } });
}

export const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c]!);
