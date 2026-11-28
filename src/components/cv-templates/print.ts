// Export a rendered CV as a real, text-based, multi-page PDF via the browser's
// "Save as PDF". The CV's own HTML and the app's stylesheets are copied into a
// hidden iframe, so the PDF looks exactly like the preview, text stays
// selectable (readable by applicant tracking systems), and long CVs flow onto
// extra pages. Replaces the old html2canvas screenshot export (one page only,
// image text, separate hand-written HTML per template).

const esc = (s: string) => s.replace(/[<>&"]/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;" })[c]!);

export function printCv(element: HTMLElement, title: string, opts: { footer?: boolean } = {}) {
  const styles = [...document.querySelectorAll('link[rel="stylesheet"], style')].map((n) => n.outerHTML).join("\n");
  const iframe = document.createElement("iframe");
  iframe.setAttribute("aria-hidden", "true");
  iframe.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;";
  document.body.appendChild(iframe);
  const doc = iframe.contentDocument;
  const win = iframe.contentWindow;
  if (!doc || !win) {
    iframe.remove();
    throw new Error("Could not prepare the PDF.");
  }
  const footer = opts.footer
    ? '<p style="margin-top:24px;text-align:center;font:9px Arial,sans-serif;color:#9ca3af">Made with VentureApply</p>'
    : "";
  doc.open();
  doc.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title>${styles}
<style>
  @page { size: A4; margin: 12mm; }
  html, body { background: #fff !important; color: #111; margin: 0; }
  * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .break-inside-avoid { break-inside: avoid; }
</style></head><body>${element.innerHTML}${footer}</body></html>`);
  doc.close();

  const go = () => {
    win.focus();
    win.print();
    // Remove after the print dialog closes (afterprint), with a fallback.
    const cleanup = () => setTimeout(() => iframe.remove(), 500);
    win.addEventListener("afterprint", cleanup, { once: true });
    setTimeout(cleanup, 60_000);
  };
  // Wait for stylesheets and fonts in the iframe before printing.
  if (doc.readyState === "complete") setTimeout(go, 400);
  else iframe.addEventListener("load", () => setTimeout(go, 400), { once: true });
}
