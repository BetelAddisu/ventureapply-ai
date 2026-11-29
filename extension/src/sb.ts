// Shared Supabase client + save helpers for the side panel and the background worker.
// Same signed-in session in both (stored in chrome.storage.local, not visible to websites).
import { createClient } from "@supabase/supabase-js";
import { questionKey } from "../../src/lib/applicant-fields";
import type { Collected } from "./content";

declare const chrome: any;

export const SUPABASE_URL = "https://kbnyuzkaqojydujotars.supabase.co";
export const SUPABASE_KEY = "sb_publishable_5OfsCi8OhSTNQKDXt7Mp7Q_Bt3fhz9J"; // public by design

const storage = {
  getItem: async (k: string) => (await chrome.storage.local.get(k))[k] ?? null,
  setItem: async (k: string, v: string) => chrome.storage.local.set({ [k]: v }),
  removeItem: async (k: string) => chrome.storage.local.remove(k),
};
export const sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { storage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
});

/** One application per job: UNDP/Oracle steps (/apply/section/2…) and query strings collapse to the job URL. */
export const jobUrl = (u?: string) => {
  if (!u) return null;
  try {
    const x = new URL(u);
    return `${x.origin}${x.pathname.replace(/\/apply(\/section\/\d+)?\/?.*$/i, "").replace(/\/$/, "")}`;
  } catch {
    return u;
  }
};

/** Save what the applicant typed: changed profile fields + their answers. Returns counts. */
export async function saveCollected(got: Collected) {
  const { data: u } = await sb.auth.getUser();
  if (!u.user) throw new Error("Not signed in.");
  const { data: row } = await sb.from("applicant_profiles").select("fields").eq("user_id", u.user.id).maybeSingle();
  const current = (row?.fields as Record<string, unknown>) ?? {};
  const changed = Object.fromEntries(Object.entries(got.profile).filter(([k, v]) => String(current[k] ?? "") !== v));
  const now = new Date().toISOString();
  if (Object.keys(changed).length) {
    await sb.from("applicant_profiles").upsert({ user_id: u.user.id, fields: { ...current, ...changed }, updated_at: now });
  }
  if (got.answers.length) {
    await sb.from("saved_answers").upsert(
      got.answers.map((a) => ({ user_id: u.user!.id, question_key: questionKey(a.question_text), question_text: a.question_text, answer: a.answer, updated_at: now })),
      { onConflict: "user_id,question_key" },
    );
  }
  return { profile: Object.keys(changed).length, answers: got.answers.length };
}
