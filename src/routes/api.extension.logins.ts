import { createFileRoute } from "@tanstack/react-router";
import { cors, decrypt, encrypt, hostOf, json, userFromBearer } from "@/lib/credentials.server";

// /api/extension/logins — saved portal logins for the VentureApply Assistant (owner only).
//  GET ?host=…  → { username, password } or { found: false }
//  POST { host, username, password } → save (encrypted)
export const Route = createFileRoute("/api/extension/logins")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: cors }),
      GET: async ({ request }) => {
        const me = await userFromBearer(request);
        if (!me) return json({ error: "Not signed in." }, 401);
        const host = hostOf(new URL(request.url).searchParams.get("host") ?? "");
        const { data } = await me.sb.from("portal_credentials").select("username, password_enc").eq("user_id", me.userId).eq("host", host).maybeSingle();
        if (!data) return json({ found: false });
        try {
          return json({ found: true, username: data.username, password: decrypt(data.password_enc) });
        } catch {
          return json({ error: "Could not read the saved login. Save it again." }, 500);
        }
      },
      POST: async ({ request }) => {
        const me = await userFromBearer(request);
        if (!me) return json({ error: "Not signed in." }, 401);
        const b = (await request.json().catch(() => ({}))) as { host?: string; username?: string; password?: string };
        const host = hostOf(b.host ?? "");
        if (!host || !b.username || !b.password) return json({ error: "Host, username and password are required." }, 400);
        const { error } = await me.sb.from("portal_credentials").upsert(
          { user_id: me.userId, host, username: b.username.slice(0, 320), password_enc: encrypt(b.password), updated_at: new Date().toISOString() },
          { onConflict: "user_id,host" },
        );
        return error ? json({ error: error.message }, 500) : json({ ok: true, host });
      },
    },
  },
});
