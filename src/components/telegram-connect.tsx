import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Loader2, MessageCircle } from "lucide-react";
import { toast } from "sonner";
import { createTelegramLink, disconnectTelegram, getTelegramStatus } from "@/lib/alerts.functions";

/** "Connect Telegram": opens t.me/<bot>?start=<one-time code>; pressing Start links the account. */
export function TelegramConnect({ compact = false }: { compact?: boolean }) {
  const qc = useQueryClient();
  const statusFn = useServerFn(getTelegramStatus);
  const linkFn = useServerFn(createTelegramLink);
  const offFn = useServerFn(disconnectTelegram);
  const [busy, setBusy] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const { data: status } = useQuery({
    queryKey: ["telegram-status"],
    queryFn: () => statusFn(),
    refetchInterval: waiting ? 3000 : false, // poll while the user is in Telegram
  });

  if (status?.connected && waiting) setWaiting(false);

  const connect = async () => {
    setBusy(true);
    try {
      const { url } = await linkFn();
      window.open(url, "_blank", "noopener");
      setWaiting(true);
      toast.info("In Telegram, press Start. You'll get a confirmation and your first jobs within a minute.", { duration: 8000 });
    } catch (e: any) {
      toast.error(e.message ?? "Could not create the link.");
    } finally {
      setBusy(false);
    }
  };

  const disconnect = async () => {
    await offFn();
    qc.invalidateQueries({ queryKey: ["telegram-status"] });
    toast.success("Telegram disconnected");
  };

  return (
    <div className={`flex flex-col gap-3 rounded-lg border border-border p-4 sm:flex-row sm:items-center sm:justify-between ${compact ? "" : "bg-card"}`}>
      <div className="flex items-center gap-3">
        <MessageCircle className="h-5 w-5 text-[#0088cc]" />
        <div>
          <p className="font-medium">Telegram</p>
          <p className="text-xs text-muted-foreground">
            {status?.connected
              ? `Connected${status.handle ? ` as @${status.handle}` : ""}. ${status.enabled ? "Daily alerts are on." : "Alerts paused (send /resume to the bot)."}`
              : waiting
                ? "Press Start in Telegram. You'll get a confirmation message and today's jobs within a minute. If nothing arrives, click Connect again."
                : "Get your daily job alerts in Telegram. One tap to connect."}
          </p>
        </div>
      </div>
      {status?.connected ? (
        <Button variant="outline" size="sm" onClick={disconnect}>
          Disconnect
        </Button>
      ) : (
        <Button size="sm" onClick={connect} disabled={busy}>
          {busy || waiting ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : null}
          {waiting ? "Waiting…" : "Connect Telegram"}
        </Button>
      )}
    </div>
  );
}
