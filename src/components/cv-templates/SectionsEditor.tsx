import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { SECTION_TYPES, sectionDef, type CvSection, type SectionItem, type SectionType } from "./sections";

const emptyItem = (): SectionItem => ({ title: "", subtitle: "", date: "", url: "", description: "" });
const move = <T,>(a: T[], i: number, d: -1 | 1) => {
  const j = i + d;
  if (j < 0 || j >= a.length) return a;
  const b = [...a];
  [b[i], b[j]] = [b[j], b[i]];
  return b;
};

/** "+ Add section" editor for the CV Builder. Templates decide the layout. */
export function SectionsEditor({ sections, onChange }: { sections: CvSection[]; onChange: (s: CvSection[]) => void }) {
  const used = new Set(sections.map((s) => s.type));
  const add = (type: SectionType) =>
    onChange([
      ...sections,
      { id: `${type}-${Date.now()}`, type, title: sectionDef(type).title, items: [emptyItem()] },
    ]);
  const setSection = (i: number, s: CvSection) => onChange(sections.map((x, k) => (k === i ? s : x)));

  return (
    <div className="space-y-4">
      <p className="text-xs text-muted-foreground">
        Add only what helps your application. Each section appears in every template.
      </p>

      {sections.map((sec, i) => {
        const def = sectionDef(sec.type);
        return (
          <Card key={sec.id} className="border-border p-3">
            <div className="mb-2 flex items-center gap-2">
              <Input
                className="h-8 font-medium"
                value={sec.title}
                onChange={(e) => setSection(i, { ...sec, title: e.target.value })}
                aria-label="Section title"
              />
              <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Move section up" onClick={() => onChange(move(sections, i, -1))}>
                <ArrowUp className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Move section down" onClick={() => onChange(move(sections, i, 1))}>
                <ArrowDown className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="Remove section" onClick={() => onChange(sections.filter((_, k) => k !== i))}>
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>

            <div className="space-y-3">
              {sec.items.map((item, j) => {
                const setItem = (patch: Partial<SectionItem>) =>
                  setSection(i, { ...sec, items: sec.items.map((x, k) => (k === j ? { ...x, ...patch } : x)) });
                return (
                  <div key={j} className="rounded-md border border-border bg-muted/30 p-2">
                    <div className="grid grid-cols-2 gap-2">
                      {def.fields.title && (
                        <Input placeholder={def.fields.title} value={item.title} onChange={(e) => setItem({ title: e.target.value })} />
                      )}
                      {def.fields.subtitle && (
                        <Input placeholder={def.fields.subtitle} value={item.subtitle ?? ""} onChange={(e) => setItem({ subtitle: e.target.value })} />
                      )}
                      {def.fields.date && (
                        <Input placeholder={def.fields.date} value={item.date ?? ""} onChange={(e) => setItem({ date: e.target.value })} />
                      )}
                      {def.fields.url && (
                        <Input placeholder={def.fields.url} value={item.url ?? ""} onChange={(e) => setItem({ url: e.target.value })} />
                      )}
                    </div>
                    {def.fields.description && (
                      <Textarea
                        rows={2}
                        className="mt-2"
                        placeholder={def.fields.description}
                        value={item.description ?? ""}
                        onChange={(e) => setItem({ description: e.target.value })}
                      />
                    )}
                    <div className="mt-1 flex justify-end gap-1">
                      <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => setSection(i, { ...sec, items: move(sec.items, j, -1) })}>
                        <ArrowUp className="h-3 w-3" />
                      </Button>
                      <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" onClick={() => setSection(i, { ...sec, items: move(sec.items, j, 1) })}>
                        <ArrowDown className="h-3 w-3" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 px-2 text-xs"
                        onClick={() => setSection(i, { ...sec, items: sec.items.filter((_, k) => k !== j) })}
                      >
                        <Trash2 className="mr-1 h-3 w-3" /> Remove
                      </Button>
                    </div>
                  </div>
                );
              })}
              <Button variant="outline" size="sm" onClick={() => setSection(i, { ...sec, items: [...sec.items, emptyItem()] })}>
                <Plus className="mr-1.5 h-3.5 w-3.5" /> Add entry
              </Button>
            </div>
          </Card>
        );
      })}

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button>
            <Plus className="mr-1.5 h-4 w-4" /> Add section
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-64">
          {SECTION_TYPES.filter((t) => t.type === "custom" || !used.has(t.type)).map((t) => (
            <DropdownMenuItem key={t.type} onSelect={() => add(t.type)}>
              {t.title}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
