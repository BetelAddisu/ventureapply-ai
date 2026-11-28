// Extract plain text from an uploaded CV file (.pdf or .txt), in the browser.
// Same approach as the CV Builder's import (pdfjs-dist, worker from unpkg).
export async function extractCvText(file: File): Promise<string> {
  if (file.type === "text/plain" || file.name.endsWith(".txt")) return file.text();
  if (file.type === "application/pdf" || file.name.endsWith(".pdf")) {
    const pdfjsLib = await import("pdfjs-dist");
    pdfjsLib.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjsLib.version}/build/pdf.worker.min.mjs`;
    const pdf = await pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
    const pages: string[] = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const content = await (await pdf.getPage(i)).getTextContent();
      pages.push(content.items.map((it: any) => ("str" in it ? it.str : "")).join(" ").replace(/\s{2,}/g, "\n"));
    }
    return pages.join("\n\n");
  }
  throw new Error("Only .pdf and .txt files are supported.");
}
