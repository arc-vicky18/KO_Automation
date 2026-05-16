import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "@/lib/api";
import type { KnowledgeObject } from "@/lib/types";
import { Database, Search, Star, History, RotateCcw, Copy, Trash2 } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/repository")({
  head: () => ({ meta: [{ title: "Repository — Splunk KnowBot" }] }),
  component: Repository,
});

function Repository() {
  const qc = useQueryClient();
  const kos = useQuery({ queryKey: ["kos"], queryFn: api.listKnowledgeObjects });
  const [q, setQ] = useState("");
  const [type, setType] = useState<string>("");
  const [favOnly, setFavOnly] = useState(false);
  const [sel, setSel] = useState<KnowledgeObject | null>(null);

  const filtered = (kos.data || []).filter(k =>
    (!q || k.name.toLowerCase().includes(q.toLowerCase()) || (k.spl || "").toLowerCase().includes(q.toLowerCase())) &&
    (!type || k.type === type) && (!favOnly || k.favorite)
  );

  const update = useMutation({
    mutationFn: ({ id, patch, note }: { id: string; patch: Partial<KnowledgeObject>; note?: string }) => api.updateKnowledgeObject(id, patch, note),
    onSuccess: (k) => { qc.invalidateQueries({ queryKey: ["kos"] }); setSel(k); },
  });
  const rollback = useMutation({
    mutationFn: ({ id, version }: { id: string; version: number }) => api.rollbackKnowledgeObject(id, version),
    onSuccess: (k) => { qc.invalidateQueries({ queryKey: ["kos"] }); setSel(k); toast.success(`Rolled back to v${k.history[k.history.length-2]?.version}`); },
  });
  const del = useMutation({ mutationFn: api.deleteKnowledgeObject, onSuccess: () => { qc.invalidateQueries({ queryKey: ["kos"] }); setSel(null); toast.success("Deleted"); } });
  const clone = useMutation({
    mutationFn: (k: KnowledgeObject) => api.createKnowledgeObject({ type: k.type, name: k.name + " (copy)", description: k.description, spl: k.spl, config: k.config, tags: k.tags, favorite: false, draft: true }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["kos"] }); toast.success("Cloned as draft"); },
  });

  return (
    <div className="flex h-screen">
      <div className="w-[420px] shrink-0 border-r border-border flex flex-col">
        <div className="p-4 border-b border-border space-y-2">
          <div className="flex items-center gap-2">
            <Database className="size-5 text-primary" />
            <h1 className="text-lg font-semibold">Repository</h1>
          </div>
          <div className="flex items-center gap-2 rounded-md border border-input bg-input px-2.5 py-1.5">
            <Search className="size-4 text-muted-foreground" />
            <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search…" className="flex-1 bg-transparent outline-none text-sm" />
          </div>
          <div className="flex gap-2">
            <select value={type} onChange={e => setType(e.target.value)} className="flex-1 rounded-md bg-input border border-border px-2 py-1.5 text-xs">
              <option value="">All types</option>
              {["alert","dashboard","report","lookup","spl","regex","correlation","threat_hunt","field_extraction","saved_search","data_model","event_type"].map(t => <option key={t}>{t}</option>)}
            </select>
            <button onClick={() => setFavOnly(v => !v)} className={`rounded-md border px-2 py-1.5 text-xs inline-flex items-center gap-1 ${favOnly ? "border-primary text-primary" : "border-border"}`}><Star className="size-3" /> Fav</button>
          </div>
        </div>
        <ul className="flex-1 overflow-y-auto divide-y divide-border">
          {filtered.map(k => (
            <li key={k.id}>
              <button onClick={() => setSel(k)} className={`w-full text-left p-3 hover:bg-muted/40 ${sel?.id === k.id ? "bg-primary/10" : ""}`}>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] uppercase rounded bg-secondary text-secondary-foreground px-1.5 py-0.5">{k.type}</span>
                  {k.draft && <span className="text-[10px] uppercase rounded bg-warning/20 text-warning px-1.5 py-0.5">draft</span>}
                  {k.favorite && <Star className="size-3 text-warning fill-warning" />}
                  <div className="text-sm font-medium truncate flex-1">{k.name}</div>
                </div>
                <div className="text-[11px] text-muted-foreground truncate font-mono mt-0.5">{k.spl || k.description}</div>
              </button>
            </li>
          ))}
          {filtered.length === 0 && <li className="p-6 text-center text-sm text-muted-foreground">Nothing matches.</li>}
        </ul>
      </div>

      <div className="flex-1 min-w-0 overflow-y-auto">
        {sel ? (
          <div className="p-6 space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <div className="text-xs uppercase tracking-widest text-muted-foreground">{sel.type}</div>
                <h2 className="text-xl font-semibold">{sel.name}</h2>
                <p className="text-sm text-muted-foreground">{sel.description}</p>
              </div>
              <div className="flex gap-1.5">
                <button onClick={() => update.mutate({ id: sel.id, patch: { favorite: !sel.favorite }, note: sel.favorite ? "unfavorited" : "favorited" })} className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs"><Star className={`size-3 ${sel.favorite ? "fill-warning text-warning" : ""}`} /> Fav</button>
                <button onClick={() => clone.mutate(sel)} className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs"><Copy className="size-3" /> Clone</button>
                <button onClick={() => confirm("Delete?") && del.mutate(sel.id)} className="inline-flex items-center gap-1 rounded-md border border-destructive/40 text-destructive px-2 py-1 text-xs"><Trash2 className="size-3" /> Delete</button>
              </div>
            </div>

            {sel.spl && <div className="rounded-lg border border-border bg-card p-3"><div className="text-xs text-muted-foreground mb-1">SPL</div><pre className="text-xs font-mono text-primary whitespace-pre-wrap">{sel.spl}</pre></div>}
            <div className="rounded-lg border border-border bg-card p-3"><div className="text-xs text-muted-foreground mb-1">Config</div><pre className="text-xs font-mono whitespace-pre-wrap">{JSON.stringify(sel.config, null, 2)}</pre></div>

            <div className="rounded-lg border border-border bg-card p-3">
              <div className="text-xs text-muted-foreground mb-2 flex items-center gap-1"><History className="size-3" /> Version history</div>
              <ul className="space-y-1 text-xs">
                {sel.history.slice().reverse().map(h => (
                  <li key={h.version} className="flex items-center justify-between border-b border-border/50 py-1">
                    <span>v{h.version} · <span className="text-muted-foreground">{h.note}</span></span>
                    <span className="flex items-center gap-2">
                      <span className="text-muted-foreground">{new Date(h.at).toLocaleString()}</span>
                      {h.version !== sel.version && <button onClick={() => rollback.mutate({ id: sel.id, version: h.version })} className="text-primary inline-flex items-center gap-1 hover:underline"><RotateCcw className="size-3" /> rollback</button>}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ) : (
          <div className="h-full grid place-items-center text-sm text-muted-foreground">Select a knowledge object</div>
        )}
      </div>
    </div>
  );
}
