import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "@/lib/api";
import type { Severity, Tag } from "@/lib/types";
import { TagChip } from "@/components/TagChip";
import { Plus, Trash2, Pencil, Save, X } from "lucide-react";
import { toast } from "sonner";
import { motion } from "framer-motion";

export const Route = createFileRoute("/tags")({
  head: () => ({ meta: [{ title: "Tag Studio — Splunk KnowBot" }] }),
  component: TagStudio,
});

const palette = ["#22d3ee", "#a855f7", "#ef4444", "#f97316", "#eab308", "#22c55e", "#06b6d4", "#e11d48", "#fb7185", "#14b8a6"];
const categories = ["Identity", "Network", "Endpoint", "Web", "Cloud", "Application", "Custom"];

function TagStudio() {
  const qc = useQueryClient();
  const tags = useQuery({ queryKey: ["tags"], queryFn: api.listTags });
  const [editing, setEditing] = useState<Tag | null>(null);
  const [creating, setCreating] = useState(false);

  const create = useMutation({
    mutationFn: api.createTag,
    onSuccess: (t) => { qc.invalidateQueries({ queryKey: ["tags"] }); qc.invalidateQueries({ queryKey: ["logs"] }); setCreating(false); toast.success(`Tag "${t.name}" created — ${t.count} matching events auto-tagged`); },
  });
  const update = useMutation({
    mutationFn: ({ id, patch }: { id: string; patch: Partial<Tag> }) => api.updateTag(id, patch),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["tags"] }); setEditing(null); toast.success("Tag updated"); },
  });
  const del = useMutation({
    mutationFn: api.deleteTag,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["tags"] }); qc.invalidateQueries({ queryKey: ["logs"] }); toast.success("Tag deleted"); },
  });

  const grouped = (tags.data || []).reduce<Record<string, Tag[]>>((acc, t) => {
    (acc[t.category] ??= []).push(t); return acc;
  }, {});

  return (
    <div className="p-6 space-y-6">
      <header className="flex items-center justify-between">
        <div>
          <div className="text-xs uppercase tracking-widest text-muted-foreground">Intelligence Repository</div>
          <h1 className="text-2xl font-semibold">Tag Studio</h1>
          <p className="text-sm text-muted-foreground mt-1">Create rule-based tags. New events are auto-tagged on ingest. Click any tag to drill into related logs.</p>
        </div>
        <button onClick={() => { setCreating(true); setEditing(null); }} className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground hover:opacity-90">
          <Plus className="size-4" /> New Tag
        </button>
      </header>

      {creating && <TagForm onCancel={() => setCreating(false)} onSave={(v) => create.mutate(v)} loading={create.isPending} />}
      {editing && <TagForm initial={editing} onCancel={() => setEditing(null)} onSave={(v) => update.mutate({ id: editing.id, patch: v })} loading={update.isPending} />}

      {Object.entries(grouped).map(([cat, list]) => (
        <section key={cat}>
          <h2 className="text-xs uppercase tracking-wider text-muted-foreground mb-2">{cat}</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {list.map(t => (
              <motion.div key={t.id} layout className="rounded-xl border border-border bg-card p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="size-2.5 rounded-full" style={{ background: t.color }} />
                      <h3 className="font-medium truncate">{t.name}</h3>
                      {t.custom && <span className="text-[10px] uppercase tracking-wider rounded bg-accent/20 text-accent px-1.5 py-0.5">custom</span>}
                    </div>
                    <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{t.description}</p>
                  </div>
                  <div className="flex gap-1 shrink-0">
                    <button onClick={() => { setEditing(t); setCreating(false); }} className="p-1.5 rounded hover:bg-muted text-muted-foreground hover:text-foreground"><Pencil className="size-3.5" /></button>
                    <button onClick={() => confirm(`Delete tag "${t.name}"?`) && del.mutate(t.id)} className="p-1.5 rounded hover:bg-destructive/20 text-muted-foreground hover:text-destructive"><Trash2 className="size-3.5" /></button>
                  </div>
                </div>
                {t.rule && <pre className="mt-2 text-[11px] font-mono text-primary bg-background rounded border border-border p-2 overflow-x-auto">{t.rule}</pre>}
                <div className="mt-3 flex items-center justify-between text-xs">
                  <span className="text-muted-foreground tabular-nums">{t.count} events · severity <span className="text-foreground">{t.severity}</span></span>
                  <Link to="/log-explorer" search={{ tag: t.id }} className="text-primary hover:underline">Drill in →</Link>
                </div>
              </motion.div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function TagForm({ initial, onSave, onCancel, loading }: { initial?: Tag; onSave: (v: any) => void; onCancel: () => void; loading: boolean }) {
  const [form, setForm] = useState({
    name: initial?.name ?? "",
    category: initial?.category ?? "Custom",
    color: initial?.color ?? palette[0],
    description: initial?.description ?? "",
    rule: initial?.rule ?? "",
    severity: (initial?.severity ?? "medium") as Severity,
    custom: initial?.custom ?? true,
    mitre: initial?.mitre ?? [],
  });
  return (
    <motion.form
      initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }}
      onSubmit={(e) => { e.preventDefault(); if (!form.name.trim()) return toast.error("Name required"); onSave(form); }}
      className="rounded-xl border border-primary/40 bg-card p-4 grid grid-cols-1 md:grid-cols-2 gap-3"
    >
      <div className="md:col-span-2 flex items-center justify-between">
        <h3 className="font-medium">{initial ? "Edit tag" : "Create tag"}</h3>
        <button type="button" onClick={onCancel} className="text-muted-foreground hover:text-foreground"><X className="size-4" /></button>
      </div>
      <Field label="Name"><input value={form.name} onChange={e => setForm(f => ({ ...f, name: e.target.value }))} className="w-full rounded-md bg-input border border-border px-3 py-2 text-sm" placeholder="VPN Suspicious Activity" /></Field>
      <Field label="Category">
        <select value={form.category} onChange={e => setForm(f => ({ ...f, category: e.target.value }))} className="w-full rounded-md bg-input border border-border px-3 py-2 text-sm">
          {categories.map(c => <option key={c}>{c}</option>)}
        </select>
      </Field>
      <Field label="Severity">
        <select value={form.severity} onChange={e => setForm(f => ({ ...f, severity: e.target.value as Severity }))} className="w-full rounded-md bg-input border border-border px-3 py-2 text-sm">
          {(["info","low","medium","high","critical"] as Severity[]).map(s => <option key={s}>{s}</option>)}
        </select>
      </Field>
      <Field label="Color">
        <div className="flex gap-1.5">{palette.map(c => (
          <button type="button" key={c} onClick={() => setForm(f => ({ ...f, color: c }))} className={`size-6 rounded-full border-2 ${form.color === c ? "border-primary" : "border-transparent"}`} style={{ background: c }} />
        ))}</div>
      </Field>
      <Field label="Description" full><textarea value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} rows={2} className="w-full rounded-md bg-input border border-border px-3 py-2 text-sm" placeholder="What does this tag indicate?" /></Field>
      <Field label="Auto-apply rule (SPL fragment or keyword)" full><input value={form.rule} onChange={e => setForm(f => ({ ...f, rule: e.target.value }))} className="w-full rounded-md bg-input border border-border px-3 py-2 text-sm font-mono" placeholder='vpn OR "geo=RU"' /></Field>
      <div className="md:col-span-2 flex items-center gap-2 pt-2">
        <button disabled={loading} className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50"><Save className="size-4" /> {loading ? "Saving…" : "Save tag"}</button>
        <div className="text-xs text-muted-foreground">On save, the rule is applied to existing logs and all future ingests.</div>
        <div className="ml-auto"><TagChip tag={{ ...form, id: "preview", count: 0, createdAt: "" } as Tag} /></div>
      </div>
    </motion.form>
  );
}
function Field({ label, children, full }: { label: string; children: React.ReactNode; full?: boolean }) {
  return <label className={`flex flex-col gap-1 ${full ? "md:col-span-2" : ""}`}><span className="text-xs text-muted-foreground">{label}</span>{children}</label>;
}
