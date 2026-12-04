import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Check, ChevronLeft, ChevronRight, FileUp, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { completeOnboarding } from "@/lib/applicant.functions";
import { parseCV } from "@/lib/cv.functions";
import { extractCvText } from "@/lib/cv-file-text";
import { rememberSection } from "@/lib/sections";
import { LANGUAGE_LEVELS, type LanguageRow } from "@/lib/applicant-fields";
import { COUNTRIES } from "@/components/jobs/shared";
import { TelegramConnect } from "@/components/telegram-connect";

// Sign-up wizard ("Build your profile"). Only the name is required; every other step can be
// skipped and finished later in Applicant profile / CV Builder. On finish it fills the
// applicant profile AND the first CV, so nobody types the same information twice.

export const Route = createFileRoute("/_authenticated/onboarding")({ component: Onboarding });

const STEPS = ["About you", "Experience", "Languages & skills", "Job preferences"];

const EXPERIENCE_LEVELS = [
  { id: "entry", label: "Entry level", sub: "0–2 years" },
  { id: "mid", label: "Mid level", sub: "2–5 years" },
  { id: "senior", label: "Senior", sub: "5–10 years" },
  { id: "lead", label: "Lead / principal", sub: "8+ years" },
  { id: "executive", label: "Executive", sub: "Director and above" },
];
const URGENCY = [
  { id: "active", label: "Actively applying" },
  { id: "open", label: "Open to opportunities" },
  { id: "exploring", label: "Just exploring" },
];

type Exp = { role: string; company: string; period: string; bullets: string };
type Edu = { degree: string; school: string; year: string };

function Choice({ active, onClick, title, sub }: { active: boolean; onClick: () => void; title: string; sub?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-md border p-3 text-left text-sm transition ${active ? "border-primary bg-primary/5" : "border-border hover:bg-muted/50"}`}
    >
      <p className="font-medium">{title}</p>
      {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
    </button>
  );
}

function Onboarding() {
  const navigate = useNavigate();
  const finishFn = useServerFn(completeOnboarding);
  const queryClient = useQueryClient();
  const parseFn = useServerFn(parseCV);
  const fileRef = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [importing, setImporting] = useState(false);

  // Step 1
  const [name, setName] = useState("");
  // What brings you here: only decides which section opens first (nothing is locked).
  const [interest, setInterest] = useState<"" | "jobs" | "funding" | "both">("");
  const [title, setTitle] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [location, setLocation] = useState("");
  const [nationality, setNationality] = useState("");
  // Step 2
  const [summary, setSummary] = useState("");
  const [exps, setExps] = useState<Exp[]>([{ role: "", company: "", period: "", bullets: "" }]);
  const [edus, setEdus] = useState<Edu[]>([{ degree: "", school: "", year: "" }]);
  // Step 3
  const [langs, setLangs] = useState<{ language: string; level: string }[]>([{ language: "", level: "" }]);
  const [skills, setSkills] = useState("");
  // Step 4
  const [level, setLevel] = useState("");
  const [urgency, setUrgency] = useState("");
  const [country, setCountry] = useState("");
  const [workType, setWorkType] = useState("");
  const [notice, setNotice] = useState("");
  const [salary, setSalary] = useState("");
  const [sponsorship, setSponsorship] = useState("");

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => setEmail((e) => e || data.user?.email || ""));
  }, []);

  const importCv = async (file: File) => {
    setImporting(true);
    try {
      const text = await extractCvText(file);
      const p: any = await parseFn({ data: { raw_text: text } });
      if (p?.profile) {
        setName((v) => v || p.profile.name || "");
        setTitle((v) => v || p.profile.title || "");
        setEmail((v) => v || p.profile.email || "");
        setPhone((v) => v || p.profile.phone || "");
        setSummary((v) => v || p.profile.summary || "");
      }
      if (p?.experiences?.length) setExps(p.experiences);
      if (p?.education?.length) setEdus(p.education);
      if (p?.skills) setSkills((v) => v || p.skills);
      toast.success("CV imported. Check the details below.");
    } catch (e: any) {
      toast.error(e.message ?? "Could not read that file.");
    } finally {
      setImporting(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const finish = async () => {
    if (!name.trim()) {
      setStep(0);
      return toast.error("Please enter your name.");
    }
    setBusy(true);
    const langRows: LanguageRow[] = langs
      .filter((l) => l.language.trim())
      .map((l) => ({ language: l.language.trim(), read: l.level, write: l.level, speak: l.level, understand: l.level }));
    const [first, ...rest] = name.trim().split(/\s+/);
    try {
      await finishFn({
        data: {
          full_name: name.trim(),
          target_title: title.trim(),
          experience_level: level,
          search_urgency: urgency,
          fields: {
            legal_first_name: first,
            legal_last_name: rest.join(" "),
            email,
            phone,
            city: location,
            nationality,
            duty_station_preferences: country,
            preferred_work_type: workType,
            notice_period: notice,
            salary_expectation: salary,
            languages: langRows,
            // Only when answered, so an empty answer never overwrites one saved earlier.
            ...(sponsorship ? { needs_sponsorship: sponsorship } : {}),
          },
          cv: {
            profile: { name: name.trim(), title, email, phone, summary, location },
            experiences: exps.filter((e) => e.role || e.company),
            education: edus.filter((e) => e.degree || e.school),
            skills,
            languages: langRows.map((l) => (l.read ? `${l.language} (${l.read})` : l.language)).join(", "),
            sections: [],
          },
        },
      });
      queryClient.invalidateQueries({ queryKey: ["applicant-profile"] });
      toast.success("Profile ready. Your CV is filled in.");
      rememberSection(interest === "funding" ? "funding" : "jobs");
      if (interest === "funding") navigate({ to: "/dashboard/projects", search: { id: undefined } });
      else navigate({ to: "/dashboard/cv-builder" });
    } catch (e: any) {
      toast.error(e.message ?? "Could not save. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const last = step === STEPS.length - 1;
  const next = () => {
    if (step === 0 && !name.trim()) return toast.error("Please enter your name.");
    if (last) return finish();
    setStep((s) => s + 1);
  };

  return (
    <div className="flex min-h-screen items-start justify-center bg-background px-4 py-10">
      <div className="w-full max-w-2xl space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Build your profile</h1>
          <p className="text-sm text-muted-foreground">
            Fill this in once. We use it for your first CV and to fill job applications for you. Only your name is
            required.
          </p>
        </div>

        <ol className="flex gap-2" aria-label="Steps">
          {STEPS.map((s, i) => (
            <li key={s} className="flex-1">
              <div className={`h-1 rounded-full ${i <= step ? "bg-primary" : "bg-muted"}`} />
              <p className={`mt-1.5 text-xs ${i === step ? "font-medium text-foreground" : "text-muted-foreground"}`}>
                {i + 1}. {s}
              </p>
            </li>
          ))}
        </ol>

        <Card className="space-y-4 border-border p-5">
          {step === 0 && (
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5 sm:col-span-2">
                <Label>What brings you here?</Label>
                <div className="grid gap-2 sm:grid-cols-3">
                  <Choice active={interest === "jobs"} onClick={() => setInterest("jobs")} title="A job" sub="Find jobs and apply" />
                  <Choice active={interest === "funding"} onClick={() => setInterest("funding")} title="Funding" sub="Grants for a project or startup" />
                  <Choice active={interest === "both"} onClick={() => setInterest("both")} title="Both" />
                </div>
                {interest === "funding" && (
                  <p className="text-xs text-muted-foreground">
                    Only your name is needed. The CV steps are optional: press <b>Finish</b> below, then describe your project in My projects.
                  </p>
                )}
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="ob-name">
                  Full name <span className="text-destructive">*</span>
                </Label>
                <Input id="ob-name" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label htmlFor="ob-title">Job title you're aiming for</Label>
                <Input id="ob-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Programme Officer" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ob-email">Email</Label>
                <Input id="ob-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ob-phone">Phone</Label>
                <Input id="ob-phone" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+251 …" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ob-loc">City, country</Label>
                <Input id="ob-loc" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Addis Ababa, Ethiopia" />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ob-nat">Nationality</Label>
                <Input id="ob-nat" value={nationality} onChange={(e) => setNationality(e.target.value)} />
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <div className="rounded-md border border-dashed border-border p-4">
                <p className="text-sm font-medium">Have a CV already?</p>
                <p className="mb-3 text-xs text-muted-foreground">Upload a PDF or text file and we fill in this step for you.</p>
                <input
                  ref={fileRef}
                  type="file"
                  accept=".pdf,.txt"
                  className="hidden"
                  onChange={(e) => e.target.files?.[0] && importCv(e.target.files[0])}
                />
                <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()} disabled={importing}>
                  {importing ? <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" /> : <FileUp className="mr-1.5 h-3.5 w-3.5" />}
                  {importing ? "Reading your CV…" : "Upload CV"}
                </Button>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="ob-sum">Short summary</Label>
                <Textarea id="ob-sum" rows={3} value={summary} onChange={(e) => setSummary(e.target.value)} />
              </div>
              <p className="text-sm font-medium">Work experience</p>
              {exps.map((x, i) => (
                <div key={i} className="space-y-2 rounded-md border border-border p-3">
                  <div className="grid gap-2 sm:grid-cols-3">
                    {(["role", "company", "period"] as const).map((k) => (
                      <Input
                        key={k}
                        placeholder={k === "period" ? "2022 - Present" : k === "role" ? "Role" : "Organisation"}
                        value={x[k]}
                        onChange={(e) => setExps(exps.map((y, j) => (j === i ? { ...y, [k]: e.target.value } : y)))}
                      />
                    ))}
                  </div>
                  <Textarea
                    rows={2}
                    placeholder="What you did (one point per line)"
                    value={x.bullets}
                    onChange={(e) => setExps(exps.map((y, j) => (j === i ? { ...y, bullets: e.target.value } : y)))}
                  />
                  {exps.length > 1 && (
                    <Button variant="ghost" size="sm" onClick={() => setExps(exps.filter((_, j) => j !== i))}>
                      <Trash2 className="mr-1 h-3.5 w-3.5" /> Remove
                    </Button>
                  )}
                </div>
              ))}
              <Button variant="outline" size="sm" onClick={() => setExps([...exps, { role: "", company: "", period: "", bullets: "" }])}>
                <Plus className="mr-1.5 h-3.5 w-3.5" /> Add experience
              </Button>
              <p className="text-sm font-medium">Education</p>
              {edus.map((x, i) => (
                <div key={i} className="grid gap-2 sm:grid-cols-3">
                  {(["degree", "school", "year"] as const).map((k) => (
                    <Input
                      key={k}
                      placeholder={k === "degree" ? "Degree" : k === "school" ? "School / university" : "Year"}
                      value={x[k]}
                      onChange={(e) => setEdus(edus.map((y, j) => (j === i ? { ...y, [k]: e.target.value } : y)))}
                    />
                  ))}
                </div>
              ))}
              <Button variant="outline" size="sm" onClick={() => setEdus([...edus, { degree: "", school: "", year: "" }])}>
                <Plus className="mr-1.5 h-3.5 w-3.5" /> Add education
              </Button>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <p className="text-sm font-medium">Languages</p>
              {langs.map((l, i) => (
                <div key={i} className="grid grid-cols-[1fr_160px_36px] gap-2">
                  <Input
                    placeholder="e.g. Amharic"
                    value={l.language}
                    onChange={(e) => setLangs(langs.map((y, j) => (j === i ? { ...y, language: e.target.value } : y)))}
                  />
                  <Select
                    value={l.level || undefined}
                    onValueChange={(v) => setLangs(langs.map((y, j) => (j === i ? { ...y, level: v } : y)))}
                  >
                    <SelectTrigger aria-label="Level">
                      <SelectValue placeholder="Level" />
                    </SelectTrigger>
                    <SelectContent>
                      {LANGUAGE_LEVELS.map((v) => (
                        <SelectItem key={v} value={v}>
                          {v}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button variant="ghost" size="icon" aria-label="Remove language" onClick={() => setLangs(langs.filter((_, j) => j !== i))}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
              <Button variant="outline" size="sm" onClick={() => setLangs([...langs, { language: "", level: "" }])}>
                <Plus className="mr-1.5 h-3.5 w-3.5" /> Add language
              </Button>
              <p className="text-xs text-muted-foreground">You can set separate read/write/speak levels later in Applicant profile.</p>
              <div className="space-y-1.5">
                <Label htmlFor="ob-skills">Skills (comma-separated)</Label>
                <Textarea id="ob-skills" rows={2} value={skills} onChange={(e) => setSkills(e.target.value)} placeholder="Project management, Excel, Kobo Toolbox…" />
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-5">
              <div>
                <p className="mb-2 text-sm font-medium">Experience level</p>
                <div className="grid gap-2 sm:grid-cols-3">
                  {EXPERIENCE_LEVELS.map((x) => (
                    <Choice key={x.id} active={level === x.id} onClick={() => setLevel(x.id)} title={x.label} sub={x.sub} />
                  ))}
                </div>
              </div>
              <div>
                <p className="mb-2 text-sm font-medium">How soon are you looking?</p>
                <div className="grid gap-2 sm:grid-cols-3">
                  {URGENCY.map((x) => (
                    <Choice key={x.id} active={urgency === x.id} onClick={() => setUrgency(x.id)} title={x.label} />
                  ))}
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Where do you want to work?</Label>
                  <Select value={country || undefined} onValueChange={setCountry}>
                    <SelectTrigger>
                      <SelectValue placeholder="Anywhere" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Anywhere">Anywhere</SelectItem>
                      {COUNTRIES.map((c) => (
                        <SelectItem key={c} value={c}>
                          {c}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Work type</Label>
                  <Select value={workType || undefined} onValueChange={setWorkType}>
                    <SelectTrigger>
                      <SelectValue placeholder="Any" />
                    </SelectTrigger>
                    <SelectContent>
                      {["Any", "Remote", "Hybrid", "On-site"].map((v) => (
                        <SelectItem key={v} value={v}>
                          {v}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Notice period</Label>
                  <Select value={notice || undefined} onValueChange={setNotice}>
                    <SelectTrigger>
                      <SelectValue placeholder="Choose…" />
                    </SelectTrigger>
                    <SelectContent>
                      {["Immediately", "2 weeks", "1 month", "2 months", "3 months or more"].map((v) => (
                        <SelectItem key={v} value={v}>
                          {v}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Do you need visa sponsorship?</Label>
                  <Select value={sponsorship || undefined} onValueChange={setSponsorship}>
                    <SelectTrigger>
                      <SelectValue placeholder="Choose…" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Yes">Yes, to work abroad</SelectItem>
                      <SelectItem value="No">No</SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">If yes, Find Jobs starts with visa-sponsored jobs.</p>
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <p className="text-sm font-medium">Daily job alerts (optional)</p>
                  <TelegramConnect compact />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="ob-sal">Salary expectation</Label>
                  <Input id="ob-sal" value={salary} onChange={(e) => setSalary(e.target.value)} placeholder="e.g. 3,000 USD per month" />
                </div>
              </div>
            </div>
          )}
        </Card>

        <div className="flex items-center justify-between">
          <Button variant="ghost" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0 || busy}>
            <ChevronLeft className="mr-1 h-4 w-4" /> Back
          </Button>
          <div className="flex gap-2">
            {interest === "funding" && !last && (
              <Button variant="outline" onClick={finish} disabled={busy}>
                Finish
              </Button>
            )}
            {step > 0 && !last && (
              <Button variant="outline" onClick={() => setStep((s) => s + 1)} disabled={busy}>
                Skip for now
              </Button>
            )}
            {step > 0 && last && (
              <Button variant="outline" onClick={finish} disabled={busy}>
                Skip and finish
              </Button>
            )}
            <Button onClick={next} disabled={busy || importing}>
              {busy ? (
                <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
              ) : last ? (
                <Check className="mr-1.5 h-4 w-4" />
              ) : null}
              {last ? "Finish" : "Next"}
              {!last && <ChevronRight className="ml-1 h-4 w-4" />}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
