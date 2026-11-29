import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Save, Mail, MessageCircle, Bell, Bot, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { TelegramConnect } from "@/components/telegram-connect";

export const Route = createFileRoute("/_authenticated/dashboard/settings")({
  component: SettingsPage,
});

function SettingsPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [profile, setProfile] = useState({
    id: "",
    email: "",
    full_name: "",
    phone: "",
    title: "",
    summary: "",
    location: "",
    search_urgency: "active",
    notify_email: true,
    notify_telegram: false,
    notify_whatsapp: false,
    telegram_chat_id: "",
  } as any);

  useEffect(() => {
    fetchProfile();
  }, []);

  const fetchProfile = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;

    const { data } = await supabase
      .from("profiles")
      .select("*")
      .eq("id", user.id)
      .maybeSingle();

    if (data) {
      setProfile({
        id: data.id,
        email: user.email || "",
        full_name: data.full_name || "",
        phone: (data as any).phone || "",
        title: (data as any).title || "",
        summary: (data as any).summary || "",
        location: (data as any).location || "",
        search_urgency: data.search_urgency || "active",
        notify_email: (data as any).notify_email ?? true,
        notify_telegram: (data as any).notify_telegram ?? false,
        notify_whatsapp: (data as any).notify_whatsapp ?? false,
        telegram_chat_id: (data as any).telegram_chat_id || "",
      });
    } else {
      // Create profile if doesn't exist
      const newProfile = {
        id: user.id,
        email: user.email || "",
        full_name: user.user_metadata?.full_name || "",
      } as any;
      await supabase.from("profiles").insert(newProfile);
      setProfile((prev: any) => ({ ...prev, email: user.email || "" }));
    }
    setLoading(false);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const { error } = await supabase
        .from("profiles")
        // Only columns that exist on profiles. Telegram fields are managed by the
        // Connect Telegram flow (bot webhook), never overwritten from this form.
        .update({
          full_name: profile.full_name,
          search_urgency: profile.search_urgency,
        } as any)
        .eq("id", profile.id);

      if (error) throw error;
      toast.success("Profile saved successfully!");
    } catch (err: any) {
      toast.error(`Failed to save: ${err.message}`);
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <p className="text-xs uppercase tracking-widest text-muted-foreground">Console</p>
        <h1 className="text-3xl font-semibold">Settings</h1>
        <p className="text-sm text-muted-foreground mt-1">Manage your profile and notification preferences</p>
      </div>

      {/* Personal Information */}
      <Card className="glass border-border p-6">
        <h2 className="text-lg font-semibold mb-4">Personal Information</h2>
        
        <div className="grid gap-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="full_name">Full Name</Label>
              <Input
                id="full_name"
                value={profile.full_name}
                onChange={(e) => setProfile({ ...profile, full_name: e.target.value })}
                placeholder="John Doe"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                value={profile.email}
                disabled
                className="opacity-60"
              />
              <p className="text-xs text-muted-foreground">Email cannot be changed</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="phone">Phone</Label>
              <Input
                id="phone"
                value={profile.phone}
                onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
                placeholder="+1 (555) 123-4567"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="location">Location</Label>
              <Input
                id="location"
                value={profile.location}
                onChange={(e) => setProfile({ ...profile, location: e.target.value })}
                placeholder="San Francisco, CA"
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="title">Professional Title</Label>
            <Input
              id="title"
              value={profile.title}
              onChange={(e) => setProfile({ ...profile, title: e.target.value })}
              placeholder="Senior Software Engineer"
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="summary">Professional Summary</Label>
            <Textarea
              id="summary"
              value={profile.summary}
              onChange={(e) => setProfile({ ...profile, summary: e.target.value })}
              placeholder="Brief summary of your experience and goals..."
              rows={4}
            />
          </div>
        </div>

        <Button onClick={handleSave} disabled={saving} className="mt-4">
          {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
          Save Changes
        </Button>
      </Card>

      {/* Job Search Preferences */}
      <Card className="glass border-border p-6">
        <h2 className="text-lg font-semibold mb-4">Job Search Preferences</h2>
        
        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Search Urgency</Label>
            <div className="flex gap-2">
              {["active", "open", "exploring"].map((urgency) => (
                <Button
                  key={urgency}
                  variant={profile.search_urgency === urgency ? "default" : "outline"}
                  size="sm"
                  onClick={() => setProfile({ ...profile, search_urgency: urgency })}
                >
                  {urgency.charAt(0).toUpperCase() + urgency.slice(1)}
                </Button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              Active = immediately looking, Open = open to opportunities, Exploring = casually browsing
            </p>
          </div>
        </div>

        <Button onClick={handleSave} disabled={saving} className="mt-4">
          {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
          Save Changes
        </Button>
      </Card>

      {/* Notification Channels */}
      <Card className="glass border-border p-6">
        <h2 className="text-lg font-semibold mb-4 flex items-center gap-2">
          <Bell className="h-5 w-5" />
          Notification Channels
        </h2>
        <p className="text-sm text-muted-foreground mb-4">
          Daily job alerts for the searches you save on Find Jobs, sent around 8:00 (East Africa Time).
        </p>

        <div className="space-y-4">
          <TelegramConnect />
          <div className="flex items-center justify-between rounded-lg border border-border p-4 opacity-70">
            <div className="flex items-center gap-3">
              <Mail className="h-5 w-5" />
              <div>
                <p className="font-medium">Email</p>
                <p className="text-xs text-muted-foreground">Coming soon (needs VentureApply's own email domain).</p>
              </div>
            </div>
          </div>
          <div className="flex items-center justify-between rounded-lg border border-border p-4 opacity-70">
            <div className="flex items-center gap-3">
              <MessageCircle className="h-5 w-5 text-[#25D366]" />
              <div>
                <p className="font-medium">WhatsApp</p>
                <p className="text-xs text-muted-foreground">Coming later.</p>
              </div>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
