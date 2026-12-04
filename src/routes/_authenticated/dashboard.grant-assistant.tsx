import { createFileRoute, Link } from "@tanstack/react-router";
import { CheckCircle2, Puzzle, ShieldCheck } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/dashboard/grant-assistant")({
  component: GrantAssistantPage,
});

const DOES = [
  "Fills empty fields on a funder's online form: organisation details from your project, and long questions with the matching answer from your proposal.",
  "Lists questions your proposal doesn't answer yet, and drafts them with AI from your project's facts. Drafts are saved to the proposal.",
  "Insert: click into any field and put an answer at the cursor. Copy: for editors it can't reach.",
  "Flags answers that are too long for a field instead of cutting them.",
];
const NEVER = [
  "Never submits an application or clicks a submit button.",
  "Never ticks boxes, and never fills declarations, consents, certifications or signatures.",
  "Never replaces text you typed.",
  "Only works on the tab you're on, when you click it.",
];

function GrantAssistantPage() {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <p className="text-xs uppercase tracking-widest text-muted-foreground">Funding</p>
        <h1 className="mt-1 flex items-center gap-2 text-3xl font-semibold">
          <Puzzle className="h-7 w-7 text-primary" /> Grant Assistant
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          A browser extension for Brave, Chrome and Edge that fills grant application forms from your VentureApply
          project and proposals. You stay in control: check everything and submit on the funder's site yourself.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="space-y-2 border-border p-5">
          <h2 className="flex items-center gap-2 font-semibold">
            <CheckCircle2 className="h-4 w-4 text-primary" /> What it does
          </h2>
          <ul className="ml-5 list-disc space-y-1 text-sm">
            {DOES.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </Card>
        <Card className="space-y-2 border-border p-5">
          <h2 className="flex items-center gap-2 font-semibold">
            <ShieldCheck className="h-4 w-4 text-primary" /> What it never does
          </h2>
          <ul className="ml-5 list-disc space-y-1 text-sm">
            {NEVER.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </Card>
      </div>

      <Card className="space-y-3 border-border p-5">
        <h2 className="font-semibold">Before you start</h2>
        <ol className="ml-5 list-decimal space-y-1 text-sm">
          <li>
            Describe your project once in{" "}
            <Link to="/dashboard/projects" search={{ id: undefined }} className="underline">
              My projects
            </Link>
            .
          </li>
          <li>
            In{" "}
            <Link to="/dashboard/proposals" search={{ id: undefined, project: undefined, from: undefined }} className="underline">
              Proposals
            </Link>
            , paste the funding call (with its questions), choose the project and draft the answers. Check and edit them.
          </li>
        </ol>
      </Card>

      <Card className="space-y-3 border-border p-5">
        <h2 className="font-semibold">Install (beta)</h2>
        <p className="text-sm text-muted-foreground">
          The extension is not in the Chrome Web Store yet. During the beta the VentureApply team shares it as a zip file.
        </p>
        <ol className="ml-5 list-decimal space-y-1 text-sm">
          <li>Unzip the file (ventureapply-grant-assistant.zip).</li>
          <li>
            Open <code className="rounded bg-muted px-1">brave://extensions</code> (Chrome: <code className="rounded bg-muted px-1">chrome://extensions</code>,
            Edge: <code className="rounded bg-muted px-1">edge://extensions</code>) and turn on <b>Developer mode</b>.
          </li>
          <li>
            Click <b>Load unpacked</b> and choose the unzipped folder (the one with manifest.json). Pin it from the puzzle-piece icon.
          </li>
          <li>Open a grant application form, click the extension, sign in with your VentureApply email and password.</li>
          <li>
            Choose the proposal → <b>Fill this page</b>. Check the green-outlined fields, answer the declarations yourself, then submit.
          </li>
        </ol>
      </Card>

      <div className="flex flex-wrap gap-2">
        <Button asChild>
          <Link to="/dashboard/proposals" search={{ id: undefined, project: undefined, from: undefined }}>
            Go to Proposals
          </Link>
        </Button>
        <Button variant="outline" asChild>
          <Link to="/dashboard/funding">Funding home</Link>
        </Button>
      </div>
    </div>
  );
}
