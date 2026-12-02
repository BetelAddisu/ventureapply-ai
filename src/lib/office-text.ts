// Extract plain text from PowerPoint (.pptx) and Word (.docx) files in the browser.
// Both are zip files of XML. We read the zip with the browser's built-in DecompressionStream,
// so no extra library is needed. Old binary formats (.ppt, .doc) are not supported.
import { extractCvText } from "@/lib/cv-file-text";

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([data as BlobPart]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Read the files of a zip whose names pass `want`. */
async function readZip(buf: ArrayBuffer, want: (name: string) => boolean): Promise<Map<string, string>> {
  const v = new DataView(buf);
  const bytes = new Uint8Array(buf);
  // End of central directory: last 22+ bytes, signature 0x06054b50.
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65_557); i--) {
    if (v.getUint32(i, true) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("This file could not be opened. Is it a .pptx or .docx file?");
  const count = v.getUint16(eocd + 10, true);
  let p = v.getUint32(eocd + 16, true);
  const dec = new TextDecoder();
  const out = new Map<string, string>();
  for (let n = 0; n < count && v.getUint32(p, true) === 0x02014b50; n++) {
    const method = v.getUint16(p + 10, true);
    const size = v.getUint32(p + 20, true);
    const nameLen = v.getUint16(p + 28, true);
    const extraLen = v.getUint16(p + 30, true);
    const commentLen = v.getUint16(p + 32, true);
    const local = v.getUint32(p + 42, true);
    const name = dec.decode(bytes.subarray(p + 46, p + 46 + nameLen));
    p += 46 + nameLen + extraLen + commentLen;
    if (!want(name)) continue;
    const start = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true);
    const raw = bytes.subarray(start, start + size);
    if (method === 0) out.set(name, dec.decode(raw));
    else if (method === 8) out.set(name, dec.decode(await inflateRaw(raw)));
  }
  return out;
}

const xmlText = (xml: string, tag: string) =>
  [...xml.matchAll(new RegExp(`<${tag}(?:\\s[^>]*)?>([^<]*)</${tag}>`, "g"))]
    .map((m) =>
      m[1]
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/&amp;/g, "&"),
    )
    .join(" ");

async function pptxText(buf: ArrayBuffer) {
  const files = await readZip(buf, (n) => /^ppt\/(slides\/slide|notesSlides\/notesSlide)\d+\.xml$/.test(n));
  const num = (n: string) => Number(/(\d+)\.xml$/.exec(n)?.[1] ?? 0);
  const slides = [...files.keys()].filter((n) => n.includes("/slides/")).sort((a, b) => num(a) - num(b));
  return slides
    .map((s) => {
      // Paragraph ends → line breaks, then collect the text runs.
      const text = xmlText(files.get(s)!.replace(/<\/a:p>/g, "</a:p>\n<a:t>\n</a:t>"), "a:t");
      const notes = files.get(`ppt/notesSlides/notesSlide${num(s)}.xml`);
      return `Slide ${num(s)}: ${text}${notes ? `\nNotes: ${xmlText(notes, "a:t")}` : ""}`;
    })
    .join("\n\n");
}

async function docxText(buf: ArrayBuffer) {
  const files = await readZip(buf, (n) => n === "word/document.xml");
  const xml = files.get("word/document.xml");
  if (!xml) throw new Error("No text found in this Word file.");
  return xmlText(xml.replace(/<\/w:p>/g, "</w:p>\n<w:t>\n</w:t>"), "w:t");
}

/** PDF, .txt, .pptx or .docx → plain text. */
export async function extractDocumentText(file: File): Promise<string> {
  const name = file.name.toLowerCase();
  let text: string;
  if (name.endsWith(".pptx")) text = await pptxText(await file.arrayBuffer());
  else if (name.endsWith(".docx")) text = await docxText(await file.arrayBuffer());
  else if (name.endsWith(".ppt") || name.endsWith(".doc"))
    throw new Error("Old .ppt / .doc files are not supported. Save as .pptx, .docx or PDF first.");
  else return extractCvText(file);
  text = text.replace(/[ \t]+/g, " ").replace(/\n\s*\n\s*\n+/g, "\n\n").trim();
  if (text.length < 20) throw new Error("No text found in this file (slides made only of images can't be read).");
  return text;
}
