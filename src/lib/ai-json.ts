// Parse JSON from AI replies, which may wrap it in markdown fences or prose.

export function parseJson<T>(raw: string): T {
  const clean = raw
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
  try {
    return JSON.parse(clean) as T;
  } catch {
    // Some models add prose around the JSON (which may itself contain brackets):
    // try each "{" / "[" in turn up to the last closing bracket.
    const end = Math.max(clean.lastIndexOf("}"), clean.lastIndexOf("]"));
    for (let i = 0; i < clean.length && i < end; i++) {
      if (clean[i] !== "{" && clean[i] !== "[") continue;
      try {
        return JSON.parse(clean.slice(i, end + 1)) as T;
      } catch {
        /* try the next bracket */
      }
    }
    throw new Error("No JSON in the AI reply");
  }
}

/** The ranking reply should be an array, but models sometimes wrap it: {"results":[...]}. */
export function asArray(v: unknown): any[] {
  if (Array.isArray(v)) return v;
  if (v && typeof v === "object") {
    const inner = Object.values(v).find(Array.isArray);
    if (inner) return inner as any[];
  }
  return [];
}
