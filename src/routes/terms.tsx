import { createFileRoute, Link } from "@tanstack/react-router";
import { LegalPage, contactLine } from "@/components/site/legal";

export const Route = createFileRoute("/terms")({
  head: () => ({ meta: [{ title: "Terms of Use — VentureApply" }] }),
  component: Terms,
});

function Terms() {
  return (
    <LegalPage title="Terms of Use">
      <p>
        These terms apply when you use VentureApply (the website, the Telegram bot and the VentureApply Assistant
        browser extension). By creating an account you agree to them. Please also read our{" "}
        <Link to="/privacy" className="text-primary underline">Privacy Policy</Link>.
      </p>

      <h2>1. The service</h2>
      <p>
        VentureApply helps you build CVs, find jobs and funding opportunities (grants, prizes, programmes) from public
        sources, prepare proposals, track applications, receive job alerts and fill in application forms. VentureApply does
        not give grants or jobs and has no say in any funder's or employer's decision. It is in <b>beta</b>: features may change, and it is provided free of charge for now. We
        will tell you before introducing any paid plans.
      </p>

      <h2>2. Your account</h2>
      <ul>
        <li>Give accurate information and keep your password safe. You are responsible for activity on your account.</li>
        <li>You must be 16 or older, or use VentureApply with a parent or guardian.</li>
      </ul>

      <h2>3. You stay in control of your applications</h2>
      <ul>
        <li>The assistant fills in forms using the information you provided. <b>You are responsible for checking every application before you submit it</b>, and for the accuracy of what you send to employers.</li>
        <li>The assistant does not submit applications unless you explicitly allow it, and never answers declarations or legal questions for you.</li>
        <li>AI suggestions can be wrong. Only use a suggestion if it is true for you.</li>
      </ul>

      <h2>4. Job sites and third parties</h2>
      <p>
        Job listings come from third parties (for example UN Careers, ReliefWeb, company job boards and Google Jobs). We
        do not control them, cannot guarantee that listings are accurate or still open, and are not responsible for
        employers' decisions. When you apply on another site, that site's own terms apply; using the assistant there
        must respect them.
      </p>

      <h2>5. Acceptable use</h2>
      <ul>
        <li>Use VentureApply only for your own job search.</li>
        <li>Don't submit false information, misuse the Telegram bot, try to access other users' data, overload or attack the service, or copy it with automated tools.</li>
        <li>Don't use it for anything unlawful.</li>
      </ul>
      <p>We may suspend accounts that break these rules.</p>

      <h2>6. Your content</h2>
      <p>
        Your CVs, answers and other content remain yours. You allow us to store and process them only to provide the
        service to you, as described in the Privacy Policy.
      </p>

      <h2>7. No guarantee</h2>
      <p>
        VentureApply is provided "as is". We work to keep it accurate and available, but we do not guarantee
        interviews, job offers, or uninterrupted service. To the extent the law allows, we are not liable for indirect
        losses arising from using the service.
      </p>

      <h2>8. Ending use</h2>
      <p>You can stop using VentureApply and ask us to delete your account at any time.</p>

      <h2>9. Changes</h2>
      <p>We may update these terms; we will change the date above and tell you about important changes in the app.</p>

      <h2>10. Contact</h2>
      <p>Questions about these terms: {contactLine()}.</p>
    </LegalPage>
  );
}
