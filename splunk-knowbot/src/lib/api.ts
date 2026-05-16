// API client. Reads VITE_API_BASE_URL — when set, calls the Python backend.
// When unset (default in this Lovable preview), uses the in-memory mock store
// so the entire UI is fully interactive end-to-end without a backend.
//
// See API_CONTRACT.md for the full HTTP/WebSocket contract.

import type { LogEvent, Tag, TagDrilldown, KnowledgeObject, Integration, ActivityEntry, Severity, CorrelationRule, Playbook, IncidentCase, ScheduledReport, Hunt } from "./types";
import { seedTags, seedLogs, seedKnowledgeObjects, seedIntegrations, seedActivity, seedCorrelationRules, seedPlaybooks, seedCases, seedReports, seedHunts } from "./mock";

const BASE = "http://127.0.0.1:8001";
// --- in-memory mock store (mutable) ---
const store = {
  tags: [...seedTags],
  logs: [...seedLogs],
  kos: [...seedKnowledgeObjects],
  integrations: [...seedIntegrations],
  activity: [...seedActivity],
  rules: [...seedCorrelationRules],
  playbooks: [...seedPlaybooks],
  cases: [...seedCases],
  reports: [...seedReports],
  hunts: [...seedHunts],
};

function delay<T>(v: T, ms = 180): Promise<T> {
  return new Promise(r => setTimeout(() => r(v), ms));
}

async function http<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
  });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText}`);
  return res.json() as Promise<T>;
}

export const api = {
  usingMock: !BASE,

  // ---- Tags ----
  async listTags(): Promise<Tag[]> {
    if (BASE) return http("/tags");
    return delay(store.tags);
  },
  async createTag(input: Omit<Tag, "id" | "count" | "createdAt"> & { count?: number }): Promise<Tag> {
    if (BASE) return http("/tags", { method: "POST", body: JSON.stringify(input) });
    const tag: Tag = {
      ...input, id: `t-${Math.random().toString(36).slice(2, 8)}`,
      count: input.count ?? 0, createdAt: new Date().toISOString(),
    };
    store.tags.unshift(tag);
    store.activity.unshift({ id: `act-${Date.now()}`, at: new Date().toISOString(), actor: "you", action: "created tag", target: tag.name });
    // auto-apply rule (very loose mock): if rule string appears in raw, attach
    if (tag.rule) {
      const needle = tag.rule.toLowerCase();
      let added = 0;
      for (const log of store.logs) {
        if (log.raw.toLowerCase().includes(needle.split(" ")[0]) && !log.tags.includes(tag.id)) {
          log.tags.push(tag.id); added++;
          if (added > 60) break;
        }
      }
      tag.count = added;
    }
    return delay(tag);
  },
  async updateTag(id: string, patch: Partial<Tag>): Promise<Tag> {
    if (BASE) return http(`/tags/${id}`, { method: "PATCH", body: JSON.stringify(patch) });
    const i = store.tags.findIndex(t => t.id === id);
    if (i < 0) throw new Error("Tag not found");
    store.tags[i] = { ...store.tags[i], ...patch };
    return delay(store.tags[i]);
  },
  async deleteTag(id: string): Promise<void> {
    if (BASE) { await http(`/tags/${id}`, { method: "DELETE" }); return; }
    store.tags = store.tags.filter(t => t.id !== id);
    for (const log of store.logs) log.tags = log.tags.filter(t => t !== id);
    return delay(undefined);
  },
  async tagDrilldown(id: string): Promise<TagDrilldown> {
    if (BASE) return http(`/tags/${id}/drilldown`);
    const tag = store.tags.find(t => t.id === id);
    if (!tag) throw new Error("not found");
    const events = store.logs.filter(l => l.tags.includes(id)).slice(0, 200);
    const hostsMap = new Map<string, number>();
    const usersMap = new Map<string, number>();
    const timelineMap = new Map<string, number>();
    for (const e of events) {
      hostsMap.set(e.host, (hostsMap.get(e.host) || 0) + 1);
      if (e.user) usersMap.set(e.user, (usersMap.get(e.user) || 0) + 1);
      const bucket = new Date(e.timestamp); bucket.setMinutes(0, 0, 0);
      const key = bucket.toISOString();
      timelineMap.set(key, (timelineMap.get(key) || 0) + 1);
    }
    const drill: TagDrilldown = {
      tag,
      events,
      hosts: [...hostsMap.entries()].map(([host, count]) => ({ host, count })).sort((a, b) => b.count - a.count),
      users: [...usersMap.entries()].map(([user, count]) => ({ user, count })).sort((a, b) => b.count - a.count),
      timeline: [...timelineMap.entries()].sort().map(([t, count]) => ({ t, count })),
      spl: tag.rule || `index=* tag::eventtype="${tag.name.toLowerCase().replace(/\s+/g, "_")}"`,
      relatedAlerts: store.kos.filter(k => k.type === "alert" && k.tags.includes(id)).map(a => ({ id: a.id, name: a.name, severity: (a.config as any).severity || "medium" })),
      recommendedDashboards: store.kos.filter(k => k.type === "dashboard").slice(0, 3).map(d => ({ id: d.id, name: d.name })),
      mitre: (tag.mitre || []).map(t => ({ id: t, name: `Technique ${t}`, tactic: "Credential Access" })),
      iocs: events.slice(0, 6).map((e, i) => ({ type: "ip", value: (e.fields?.src_ip as string) || `10.0.0.${i}`, score: 40 + (i * 9) % 60 })),
      threatScore: Math.min(99, 30 + tag.count % 70),
    };
    return delay(drill);
  },

  // ---- Logs ----
  async searchLogs(opts: { q?: string; tag?: string; severity?: Severity; limit?: number } = {}): Promise<LogEvent[]> {
    if (BASE) {
      const p = new URLSearchParams();
      if (opts.q) p.set("q", opts.q);
      if (opts.tag) p.set("tag", opts.tag);
      if (opts.severity) p.set("severity", opts.severity);
      if (opts.limit) p.set("limit", String(opts.limit));
      return http(`/logs/search?${p}`);
    }
    let res = store.logs;
    if (opts.q) {
      const q = opts.q.toLowerCase();
      res = res.filter(l => l.raw.toLowerCase().includes(q) || l.host.toLowerCase().includes(q) || l.message.toLowerCase().includes(q));
    }
    if (opts.tag) res = res.filter(l => l.tags.includes(opts.tag!));
    if (opts.severity) res = res.filter(l => l.severity === opts.severity);
    return delay(res.slice(0, opts.limit ?? 200));
  },

  async ingestLog(input: Partial<LogEvent> & { message: string }): Promise<LogEvent> {
    if (BASE) return http("/logs/ingest", { method: "POST", body: JSON.stringify(input) });
    const id = `log-${Date.now()}`;
    const log: LogEvent = {
      id,
      timestamp: input.timestamp || new Date().toISOString(),
      source: input.source || "manual",
      sourcetype: input.sourcetype || "manual",
      host: input.host || "manual-host",
      user: input.user,
      message: input.message,
      raw: input.raw || input.message,
      severity: input.severity || "info",
      tags: input.tags || [],
      fields: input.fields,
    };
    // auto-tag based on rule keywords
    for (const tag of store.tags) {
      if (!tag.rule) continue;
      const kw = tag.rule.toLowerCase();
      if (log.raw.toLowerCase().includes(kw.split(" ")[0])) {
        if (!log.tags.includes(tag.id)) log.tags.push(tag.id);
        tag.count++;
      }
    }
    store.logs.unshift(log);
    return delay(log);
  },

  // ---- Knowledge Objects ----
  async listKnowledgeObjects(): Promise<KnowledgeObject[]> {
    if (BASE) return http("/knowledge-objects");
    return delay(store.kos);
  },
  async createKnowledgeObject(ko: Omit<KnowledgeObject, "id" | "version" | "createdAt" | "updatedAt" | "history">): Promise<KnowledgeObject> {
    if (BASE) return http("/knowledge-objects", { method: "POST", body: JSON.stringify(ko) });
    const full: KnowledgeObject = { ...ko, id: `ko-${Math.random().toString(36).slice(2, 8)}`, version: 1, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), history: [{ version: 1, at: new Date().toISOString(), note: "created", config: ko.config }] };
    store.kos.unshift(full);
    store.activity.unshift({ id: `act-${Date.now()}`, at: new Date().toISOString(), actor: "you", action: `created ${ko.type}`, target: ko.name });
    return delay(full);
  },
  async updateKnowledgeObject(id: string, patch: Partial<KnowledgeObject>, note = "edited"): Promise<KnowledgeObject> {
    if (BASE) return http(`/knowledge-objects/${id}`, { method: "PATCH", body: JSON.stringify({ ...patch, note }) });
    const i = store.kos.findIndex(k => k.id === id);
    if (i < 0) throw new Error("not found");
    const prev = store.kos[i];
    const next: KnowledgeObject = { ...prev, ...patch, version: prev.version + 1, updatedAt: new Date().toISOString(), history: [...prev.history, { version: prev.version + 1, at: new Date().toISOString(), note, config: { ...prev.config, ...(patch.config || {}) } }] };
    store.kos[i] = next;
    return delay(next);
  },
  async deleteKnowledgeObject(id: string) {
    if (BASE) { await http(`/knowledge-objects/${id}`, { method: "DELETE" }); return; }
    store.kos = store.kos.filter(k => k.id !== id);
    return delay(undefined);
  },
  async rollbackKnowledgeObject(id: string, version: number): Promise<KnowledgeObject> {
    if (BASE) return http(`/knowledge-objects/${id}/rollback`, { method: "POST", body: JSON.stringify({ version }) });
    const i = store.kos.findIndex(k => k.id === id);
    if (i < 0) throw new Error("not found");
    const prev = store.kos[i];
    const target = prev.history.find(h => h.version === version);
    if (!target) throw new Error("version not found");
    const next: KnowledgeObject = { ...prev, config: target.config, version: prev.version + 1, updatedAt: new Date().toISOString(), history: [...prev.history, { version: prev.version + 1, at: new Date().toISOString(), note: `rolled back to v${version}`, config: target.config }] };
    store.kos[i] = next;
    return delay(next);
  },

  // ---- AI / generation ----
  async aiGenerate(opts: { prompt: string; mode: "spl" | "regex" | "alert" | "dashboard" | "explain" | "chat"; tagId?: string }): Promise<{ output: string; explanation?: string }> {
    if (BASE) return http("/ai/generate", { method: "POST", body: JSON.stringify(opts) });
    const tag = opts.tagId ? store.tags.find(t => t.id === opts.tagId) : undefined;
    const tagBit = tag ? ` (context: tag="${tag.name}")` : "";
    let output = "";
    if (opts.mode === "spl") output = `index=* ${tag ? `tag::eventtype="${tag.name.toLowerCase().replace(/\s+/g, "_")}"` : opts.prompt.slice(0, 60)} | stats count by host, user | sort -count`;
    else if (opts.mode === "regex") output = String.raw`(?<src_ip>\d{1,3}(?:\.\d{1,3}){3}).*user[=:\s]+(?<user>\w+)`;
    else if (opts.mode === "alert") output = JSON.stringify({ name: tag ? `Alert: ${tag.name}` : "Generated Alert", spl: `index=* ${tag?.rule ?? opts.prompt.slice(0, 50)} | stats count by host`, schedule: "*/5 * * * *", threshold: 10, severity: tag?.severity || "medium" }, null, 2);
    else if (opts.mode === "dashboard") output = JSON.stringify({ title: tag ? `${tag.name} Dashboard` : "Generated Dashboard", panels: [{ type: "timechart", spl: "... | timechart count" }, { type: "table", spl: "... | top host" }, { type: "single", spl: "... | stats count" }] }, null, 2);
    else if (opts.mode === "explain") output = `This query searches all indexes${tagBit}. It groups results by host and counts occurrences, useful for spotting noisy hosts.`;
    else output = `KnowBot: ${opts.prompt}${tagBit}\n\nI suggest creating a tag-driven detection. Click any tag in Log Explorer to see the auto-generated SPL.`;
    return delay({ output, explanation: opts.mode === "spl" ? "Searches across all indexes, filters by the tag's event type, then aggregates by host and user." : undefined }, 400);
  },

  // ---- Integrations ----
  async listIntegrations(): Promise<Integration[]> {
    if (BASE) return http("/integrations");
    return delay(store.integrations);
  },
  async createIntegration(i: Omit<Integration, "id" | "status" | "lastSeen">): Promise<Integration> {
    if (BASE) return http("/integrations", { method: "POST", body: JSON.stringify(i) });
    const full: Integration = { ...i, id: `int-${Math.random().toString(36).slice(2, 7)}`, status: "unknown" };
    store.integrations.unshift(full);
    return delay(full);
  },
  async testIntegration(id: string): Promise<{ ok: boolean; latencyMs: number; status: number; body: string }> {
    if (BASE) return http(`/integrations/${id}/test`, { method: "POST" });
    const ok = Math.random() > 0.2;
    const integ = store.integrations.find(i => i.id === id);
    if (integ) { integ.status = ok ? "healthy" : "degraded"; integ.lastSeen = new Date().toISOString(); }
    return delay({ ok, latencyMs: 80 + Math.floor(Math.random() * 200), status: ok ? 200 : 503, body: ok ? '{"status":"ok"}' : '{"error":"timeout"}' }, 600);
  },
  async deleteIntegration(id: string) {
    if (BASE) { await http(`/integrations/${id}`, { method: "DELETE" }); return; }
    store.integrations = store.integrations.filter(i => i.id !== id);
    return delay(undefined);
  },

  // ---- Activity ----
  async listActivity(): Promise<ActivityEntry[]> {
    if (BASE) return http("/activity");
    return delay(store.activity);
  },
  async logActivity(action: string, target?: string, actor = "you") {
    const e: ActivityEntry = { id: `act-${Date.now()}-${Math.random().toString(36).slice(2,5)}`, at: new Date().toISOString(), actor, action, target };
    store.activity.unshift(e);
    return delay(e);
  },

  // ---- Correlation Rules ----
  async listCorrelationRules(): Promise<CorrelationRule[]> {
    if (BASE) return http("/correlation-rules");
    return delay(store.rules);
  },
  async createCorrelationRule(r: Omit<CorrelationRule, "id" | "createdAt" | "hits">): Promise<CorrelationRule> {
    if (BASE) return http("/correlation-rules", { method: "POST", body: JSON.stringify(r) });
    const full: CorrelationRule = { ...r, id: `cr-${Math.random().toString(36).slice(2,7)}`, createdAt: new Date().toISOString(), hits: 0 };
    store.rules.unshift(full);
    store.activity.unshift({ id: `act-${Date.now()}`, at: new Date().toISOString(), actor: "you", action: "created correlation rule", target: full.name });
    return delay(full);
  },
  async updateCorrelationRule(id: string, patch: Partial<CorrelationRule>): Promise<CorrelationRule> {
    if (BASE) return http(`/correlation-rules/${id}`, { method: "PATCH", body: JSON.stringify(patch) });
    const i = store.rules.findIndex(r => r.id === id);
    if (i < 0) throw new Error("not found");
    store.rules[i] = { ...store.rules[i], ...patch };
    return delay(store.rules[i]);
  },
  async deleteCorrelationRule(id: string) {
    if (BASE) { await http(`/correlation-rules/${id}`, { method: "DELETE" }); return; }
    store.rules = store.rules.filter(r => r.id !== id);
    return delay(undefined);
  },
  async runCorrelationRule(id: string): Promise<{ matched: number; sample: LogEvent[] }> {
    if (BASE) return http(`/correlation-rules/${id}/run`, { method: "POST" });
    const r = store.rules.find(x => x.id === id);
    if (!r) throw new Error("not found");
    const sample = store.logs.filter(l => r.tagIds.every(t => l.tags.includes(t))).slice(0, 10);
    r.hits += sample.length;
    if (sample.length) {
      const c: IncidentCase = { id: `case-${Date.now()}`, title: `${r.name} matched ${sample.length}`, severity: r.severity, status: "open", tagIds: r.tagIds, eventIds: sample.map(s => s.id), notes: [], playbookRuns: [], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
      store.cases.unshift(c);
    }
    return delay({ matched: sample.length, sample });
  },

  // ---- Playbooks ----
  async listPlaybooks(): Promise<Playbook[]> {
    if (BASE) return http("/playbooks");
    return delay(store.playbooks);
  },
  async createPlaybook(p: Omit<Playbook, "id" | "createdAt" | "runs" | "lastRunAt">): Promise<Playbook> {
    if (BASE) return http("/playbooks", { method: "POST", body: JSON.stringify(p) });
    const full: Playbook = { ...p, id: `pb-${Math.random().toString(36).slice(2,7)}`, createdAt: new Date().toISOString(), runs: 0 };
    store.playbooks.unshift(full);
    store.activity.unshift({ id: `act-${Date.now()}`, at: new Date().toISOString(), actor: "you", action: "created playbook", target: full.name });
    return delay(full);
  },
  async updatePlaybook(id: string, patch: Partial<Playbook>): Promise<Playbook> {
    if (BASE) return http(`/playbooks/${id}`, { method: "PATCH", body: JSON.stringify(patch) });
    const i = store.playbooks.findIndex(p => p.id === id);
    if (i < 0) throw new Error("not found");
    store.playbooks[i] = { ...store.playbooks[i], ...patch };
    return delay(store.playbooks[i]);
  },
  async deletePlaybook(id: string) {
    if (BASE) { await http(`/playbooks/${id}`, { method: "DELETE" }); return; }
    store.playbooks = store.playbooks.filter(p => p.id !== id);
    return delay(undefined);
  },
  async runPlaybook(id: string, caseId?: string): Promise<{ ok: boolean; log: string[] }> {
    if (BASE) return http(`/playbooks/${id}/run`, { method: "POST", body: JSON.stringify({ caseId }) });
    const p = store.playbooks.find(x => x.id === id);
    if (!p) throw new Error("not found");
    const log = p.steps.map(s => `[${new Date().toLocaleTimeString()}] ${s.type} → ${s.label} ✓`);
    p.runs++; p.lastRunAt = new Date().toISOString();
    if (caseId) {
      const c = store.cases.find(x => x.id === caseId);
      if (c) { c.playbookRuns.push({ at: new Date().toISOString(), playbookId: p.id, result: "ok", details: log.join(" | ") }); c.updatedAt = new Date().toISOString(); }
    }
    store.activity.unshift({ id: `act-${Date.now()}`, at: new Date().toISOString(), actor: "you", action: "ran playbook", target: p.name });
    return delay({ ok: true, log }, 800);
  },

  // ---- Cases ----
  async listCases(): Promise<IncidentCase[]> {
    if (BASE) return http("/cases");
    return delay(store.cases);
  },
  async createCase(c: Omit<IncidentCase, "id" | "createdAt" | "updatedAt" | "notes" | "playbookRuns">): Promise<IncidentCase> {
    if (BASE) return http("/cases", { method: "POST", body: JSON.stringify(c) });
    const full: IncidentCase = { ...c, id: `case-${Math.random().toString(36).slice(2,7)}`, notes: [], playbookRuns: [], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    store.cases.unshift(full);
    return delay(full);
  },
  async updateCase(id: string, patch: Partial<IncidentCase>): Promise<IncidentCase> {
    if (BASE) return http(`/cases/${id}`, { method: "PATCH", body: JSON.stringify(patch) });
    const i = store.cases.findIndex(c => c.id === id);
    if (i < 0) throw new Error("not found");
    store.cases[i] = { ...store.cases[i], ...patch, updatedAt: new Date().toISOString() };
    return delay(store.cases[i]);
  },
  async addCaseNote(id: string, text: string, author = "you"): Promise<IncidentCase> {
    const i = store.cases.findIndex(c => c.id === id);
    if (i < 0) throw new Error("not found");
    store.cases[i].notes.push({ at: new Date().toISOString(), author, text });
    store.cases[i].updatedAt = new Date().toISOString();
    return delay(store.cases[i]);
  },

  // ---- Reports ----
  async listReports(): Promise<ScheduledReport[]> {
    if (BASE) return http("/reports");
    return delay(store.reports);
  },
  async createReport(r: Omit<ScheduledReport, "id" | "createdAt" | "lastRunAt">): Promise<ScheduledReport> {
    if (BASE) return http("/reports", { method: "POST", body: JSON.stringify(r) });
    const full: ScheduledReport = { ...r, id: `rep-${Math.random().toString(36).slice(2,7)}`, createdAt: new Date().toISOString() };
    store.reports.unshift(full);
    return delay(full);
  },
  async updateReport(id: string, patch: Partial<ScheduledReport>): Promise<ScheduledReport> {
    if (BASE) return http(`/reports/${id}`, { method: "PATCH", body: JSON.stringify(patch) });
    const i = store.reports.findIndex(r => r.id === id);
    if (i < 0) throw new Error("not found");
    store.reports[i] = { ...store.reports[i], ...patch };
    return delay(store.reports[i]);
  },
  async deleteReport(id: string) {
    if (BASE) { await http(`/reports/${id}`, { method: "DELETE" }); return; }
    store.reports = store.reports.filter(r => r.id !== id);
    return delay(undefined);
  },
  async runReport(id: string): Promise<{ ok: boolean; rows: number; downloadUrl: string }> {
    if (BASE) return http(`/reports/${id}/run`, { method: "POST" });
    const r = store.reports.find(x => x.id === id);
    if (!r) throw new Error("not found");
    r.lastRunAt = new Date().toISOString();
    const rows = 100 + Math.floor(Math.random() * 900);
    const blob = new Blob([`# ${r.name}\nGenerated ${new Date().toISOString()}\nRows: ${rows}\nSPL: ${r.spl}\n`], { type: "text/plain" });
    return delay({ ok: true, rows, downloadUrl: URL.createObjectURL(blob) }, 700);
  },

  // ---- Hunts ----
  async listHunts(): Promise<Hunt[]> {
    if (BASE) return http("/hunts");
    return delay(store.hunts);
  },
  async createHunt(h: Omit<Hunt, "id" | "createdAt" | "findings">): Promise<Hunt> {
    if (BASE) return http("/hunts", { method: "POST", body: JSON.stringify(h) });
    const full: Hunt = { ...h, id: `hunt-${Math.random().toString(36).slice(2,7)}`, createdAt: new Date().toISOString(), findings: [] };
    store.hunts.unshift(full);
    return delay(full);
  },
  async updateHunt(id: string, patch: Partial<Hunt>): Promise<Hunt> {
    if (BASE) return http(`/hunts/${id}`, { method: "PATCH", body: JSON.stringify(patch) });
    const i = store.hunts.findIndex(h => h.id === id);
    if (i < 0) throw new Error("not found");
    store.hunts[i] = { ...store.hunts[i], ...patch };
    return delay(store.hunts[i]);
  },
  async deleteHunt(id: string) {
    if (BASE) { await http(`/hunts/${id}`, { method: "DELETE" }); return; }
    store.hunts = store.hunts.filter(h => h.id !== id);
    return delay(undefined);
  },
  async runHunt(id: string): Promise<{ matched: LogEvent[] }> {
    if (BASE) return http(`/hunts/${id}/run`, { method: "POST" });
    const h = store.hunts.find(x => x.id === id);
    if (!h) throw new Error("not found");
    const matched = store.logs.filter(l => h.tagIds.some(t => l.tags.includes(t))).slice(0, 25);
    h.findings.push({ at: new Date().toISOString(), text: `Hunt run matched ${matched.length} events` });
    return delay({ matched }, 600);
  },

  // ---- Splunk Connectivity ----
  async splunkConnect(req: { host: string; port: number; username: string; password: string; scheme?: string }): Promise<SplunkConnectionState> {
    if (!BASE) return delay({ connected: false, host: req.host, port: req.port, username: req.username, scheme: req.scheme || "https", error: "Backend not configured. Set VITE_API_BASE_URL." });
    return http("/splunk/connect", { method: "POST", body: JSON.stringify(req) });
  },
  async splunkDisconnect(): Promise<SplunkConnectionState> {
    if (!BASE) return delay({ connected: false, host: "", port: 8089, username: "", scheme: "https" });
    return http("/splunk/disconnect", { method: "POST" });
  },
  async splunkStatus(): Promise<SplunkConnectionState> {
    if (!BASE) return delay({ connected: false, host: "", port: 8089, username: "", scheme: "https", error: "Backend not running" });
    return http("/splunk/status");
  },
  async splunkSearch(req: { spl: string; earliest?: string; latest?: string; max_count?: number }): Promise<{ results: Record<string, string>[]; fields: string[]; count: number }> {
    if (!BASE) return delay({ results: [], fields: [], count: 0 });
    return http("/splunk/search", { method: "POST", body: JSON.stringify(req) });
  },
  async splunkIndexes(): Promise<string[]> {
    if (!BASE) return delay([]);
    return http("/splunk/indexes");
  },
  async splunkIngestEvents(req: { spl: string; earliest?: string; latest?: string; max_count?: number }): Promise<{ ingested: number }> {
    if (!BASE) return delay({ ingested: 0 });
    return http("/splunk/ingest-events", { method: "POST", body: JSON.stringify(req) });
  },

  // ---- AI Settings ----
  async getAISettings(): Promise<{ provider?: string; model?: string; hasKey?: boolean; apiKey?: string }> {
    if (!BASE) {
      const stored = localStorage.getItem("ai_settings");
      return stored ? JSON.parse(stored) : {};
    }
    return http("/settings/ai");
  },
  async saveAISettings(cfg: { provider: string; apiKey: string; model?: string }): Promise<{ ok: boolean }> {
    if (!BASE) {
      localStorage.setItem("ai_settings", JSON.stringify({ ...cfg, hasKey: !!cfg.apiKey }));
      return delay({ ok: true });
    }
    return http("/settings/ai", { method: "POST", body: JSON.stringify(cfg) });
  },
};

export interface SplunkConnectionState {
  connected: boolean;
  host: string;
  port: number;
  username: string;
  scheme: string;
  version?: string;
  error?: string;
}
