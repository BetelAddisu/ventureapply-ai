import { createFileRoute } from "@tanstack/react-router";
import { LegalPage, contactLine } from "@/components/site/legal";

export const Route = createFileRoute("/privacy")({
  head: () => ({ meta: [{ title: "Privacy Policy — VentureApply" }] }),
  component: Privacy,
});

function Privacy() {
  return (
    <LegalPage title="Privacy Policy">
      <p>
        VentureApply helps you build your CV, find jobs and grants, prepare applications and fill in application forms. This policy explains, in plain
        language, what information we keep, why, who helps us process it, and the choices you have. VentureApply is in
        beta and free to use.
      </p>

      <h2>1. What we collect</h2>
      <ul>
        <li><b>Account:</b> your email address and password (passwords are handled by our authentication provider and never stored in readable form).</li>
        <li><b>Your CVs and profile:</b> what you enter or upload: name, contact details, work history, education, skills, languages and other CV sections.</li>
        <li><b>Your grant projects and proposals:</b> the project details, documents' text and proposal drafts you save. Only you can see them.</li>
        <li><b>Applicant profile:</b> answers to common application questions (for example address, date of birth, nationality, work eligibility, notice period, salary expectation). Some are sensitive and optional (gender, marital status, disability); we only use them if you fill them in.</li>
        <li><b>Saved answers:</b> your answers to application questions, so you don't have to type them again.</li>
        <li><b>Job activity:</b> searches you run, jobs you save, applications you track, and daily job alerts you set up.</li>
        <li><b>Telegram (optional):</b> if you connect Telegram, your Telegram chat ID and username, so our bot can send you job alerts.</li>
        <li><b>Saved job-portal logins (optional):</b> if you ask the VentureApply Assistant to remember a login for a job site, we store the username and the password <b>encrypted</b>; it is only decrypted to sign you in on that site at your request.</li>
        <li><b>Browser extension:</b> the VentureApply Assistant only reads a web page when you use it on that page (or when you start "Fill my saved jobs"), to fill in forms. If you turn on "Automatically save what I type", it saves the details you type on application forms to your profile.</li>
      </ul>

      <h2>2. How we use it</h2>
      <ul>
        <li>To run the service: build and export your CVs, search for jobs, rank jobs against your CV, track applications, and fill in application forms for you to review.</li>
        <li>To send you the alerts you asked for (for example daily Telegram job alerts).</li>
        <li>To keep the service secure and fix problems (for example short-lived server logs).</li>
      </ul>
      <p>
        We do <b>not</b> sell your information and we do not use it for advertising. The assistant never submits an
        application for you unless you explicitly allow it, and it never answers declarations or legal questions on
        your behalf.
      </p>

      <h2>3. AI processing</h2>
      <p>
        Some features use AI: reading an uploaded CV, scoring how well a job matches your CV, tailoring suggestions,
        and suggested answers to job-specific questions. For these, the relevant text (for example your CV and the job
        description or question) is sent to an AI provider: <b>Google Gemini</b>, and as fallbacks <b>Groq</b> or{" "}
        <b>OpenRouter</b>. Declarations and sensitive questions are not sent for AI suggestions. The grant finder sends
        the project text you add to the same AI providers to summarise it and rank funding calls; it is not stored.
        Its search words (not your document) are sent to Grants.gov and the EU Funding &amp; Tenders portal.
      </p>

      <h2>4. Who helps us (service providers)</h2>
      <ul>
        <li><b>Supabase</b>: database and sign-in (data hosted in the European Union, Ireland).</li>
        <li><b>Vercel</b>: hosting of the website and its servers.</li>
        <li><b>Google, Groq, OpenRouter</b>: AI features described above.</li>
        <li><b>Telegram</b>: delivering job alerts if you connect it.</li>
        <li><b>SerpAPI (Google Jobs)</b>, <b>UN Careers</b>, <b>ReliefWeb</b> and public company job boards: we send your search terms to find jobs; we do not send your profile.</li>
        <li><b>Grants.gov</b> and the <b>EU Funding &amp; Tenders portal</b>: we send the grant finder's search words to find funding calls; we do not send your project documents.</li>
      </ul>
      <p>These providers process data on our behalf to run the service. Some are located outside your country.</p>

      <h2>5. How we protect it</h2>
      <ul>
        <li>Each user can only access their own data (database row-level security).</li>
        <li>Connections are encrypted (HTTPS). Saved portal passwords are additionally encrypted with a key that only our server holds.</li>
        <li>Access to production systems is limited to the VentureApply team.</li>
      </ul>
      <p>No system is perfectly secure; please use a unique password for VentureApply.</p>

      <h2>6. How long we keep it</h2>
      <p>
        We keep your information while your account is active. You can delete CVs, saved answers, saved logins, alerts
        and applications at any time in the app, disconnect Telegram in Settings, and ask us to delete your account and
        all its data.
      </p>

      <h2>7. Your choices and rights</h2>
      <ul>
        <li>See, correct or download what we hold about you, and ask us to delete it.</li>
        <li>Turn off optional features: Telegram alerts (/stop in the bot), saved logins, automatic saving in the extension.</li>
        <li>Withdraw consent for optional data at any time by removing it.</li>
      </ul>

      <h2>8. Children</h2>
      <p>VentureApply is meant for job seekers aged 16 and over. If you are younger, please use it only with a parent or guardian.</p>

      <h2>9. Changes</h2>
      <p>If we change this policy, we will update the date above and, for important changes, tell you in the app.</p>

      <h2>10. Contact</h2>
      <p>Questions or requests about your data: {contactLine()}.</p>
    </LegalPage>
  );
}
