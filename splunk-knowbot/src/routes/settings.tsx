import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "@/lib/api";
import { Settings as SettingsIcon, Server, Wifi, WifiOff, Sparkles, Eye, EyeOff, CheckCircle2, XCircle, Database, RefreshCw, Download } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/settings")({
  head: () => ({ meta: [{ title: "Settings — Splunk KnowBot" }] }),
  component: Settings,
});

function Settings() {
  const qc = useQueryClient();
  const [splunkForm, setSplunkForm] = useState({ host: "", port: 8089, username: "", password: "", scheme: "https" as "https" | "http" });
  const [showPw, setShowPw] = useState(false);
  const [aiForm, setAiForm] = useState({ provider: "anthropic", apiKey: "", model: "" });
  const [showKey, setShowKey] = useState(false);
  const [ingestForm, setIngestForm] = useState({ spl: "index=* | head 200", earliest: "-1h", latest: "now", max_count: 100 });

  const splunkStatus = useQuery({ queryKey: ["splunk-status"], queryFn: api.splunkStatus, refetchInterval: 15000 });
  const aiSettings = useQuery({ queryKey: ["ai-settings"], queryFn: api.getAISettings });
  const base = (import.meta as any).env?.VITE_API_BASE_URL as string | undefined;

  const connect = useMutation({
    mutationFn: () => api.splunkConnect(splunkForm),
    onSuccess: (state) => {
      qc.invalidateQueries({ queryKey: ["splunk-status"] });
      if (state.connected) {
        toast.success(`Connected to Splunk ${state.version} at ${state.host}`);
      } else {
        toast.error(state.error || "Connection failed");
      }
    },
  });

  const disconnect = useMutation({
    mutationFn: api.splunkDisconnect,
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["splunk-status"] }); toast.info("Disconnected from Splunk"); },
  });

  const saveAI = useMutation({
    mutationFn: () => api.saveAISettings(aiForm),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["ai-settings"] }); toast.success("AI settings saved"); },
  });

  const ingest = useMutation({
    mutationFn: () => api.splunkIngestEvents(ingestForm),
    onSuccess: (r) => { qc.invalidateQueries({ queryKey: ["logs"] }); toast.success(`Ingested ${r.ingested} events from Splunk`); },
    onError: (e: any) => toast.error(e.message),
  });

  const status = splunkStatus.data;
  const isConnected = status?.connected;

  return (
    <div className="p-6 space-y-6 max-w-3xl">
      <header>
        <div className="text-xs uppercase tracking-widest text-muted-foreground">System</div>
        <h1 className="text-2xl font-semibold flex items-center gap-2"><SettingsIcon className="size-5 text-primary" /> Settings</h1>
      </header>

      <section className="rounded-xl border border-border bg-card p-4 space-y-2">
        <div className="text-sm font-semibold flex items-center gap-2"><Server className="size-4 text-primary" /> Backend</div>
        <div className="flex items-center gap-2 text-xs">
          <span className={`size-2 rounded-full ${base ? "bg-success" : "bg-warning"} animate-pulse`} />
          Mode: <span className={base ? "text-success" : "text-warning"}>{base ? "Live Python backend" : "In-memory mock"}</span>
        </div>
        <div className="text-xs font-mono text-muted-foreground">VITE_API_BASE_URL = {base || "(unset)"}</div>
        {!base && (
          <div className="rounded-lg border border-warning/40 bg-warning/5 p-3 text-xs text-warning space-y-1">
            <div className="font-medium">Backend not configured</div>
            <p>To connect to a real Splunk instance, start the Python backend then set VITE_API_BASE_URL in a .env file.</p>
            <code className="block mt-1 whitespace-pre">cd backend
pip install -r requirements.txt
uvicorn main:app --reload --port 8000

# in project root .env:
VITE_API_BASE_URL=http://localhost:8000</code>
          </div>
        )}
      </section>

      <section className="rounded-xl border border-border bg-card overflow-hidden">
        <div className="px-4 py-3 border-b border-border flex items-center justify-between">
          <div className="text-sm font-semibold flex items-center gap-2">
            {isConnected ? <Wifi className="size-4 text-success" /> : <WifiOff className="size-4 text-muted-foreground" />}
            Splunk Instance Connection
          </div>
          {isConnected && (
            <div className="flex items-center gap-2 text-xs text-success">
              <CheckCircle2 className="size-3.5" />
              Connected · {status.host}:{status.port} · v{status.version}
            </div>
          )}
        </div>
        <div className="p-4 space-y-4">
          <div className="rounded-lg border border-border bg-background p-3 text-xs text-muted-foreground space-y-1">
            <div className="font-medium text-foreground">Connection guide</div>
            <ol className="list-decimal list-inside space-y-0.5">
              <li>Enter your Splunk instance IP or hostname (e.g. 192.168.1.50)</li>
              <li>Port <strong>8089</strong> is the Splunk management REST API (not port 8000)</li>
              <li>Use the same username and password as Splunk Web login</li>
              <li>Use https if Splunk has TLS enabled (default), http otherwise</li>
              <li>Ensure port 8089 is accessible — check your firewall rules</li>
            </ol>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2 flex gap-2">
              <select value={splunkForm.scheme} onChange={e => setSplunkForm(f => ({ ...f, scheme: e.target.value as any }))}
                className="w-24 rounded-md bg-input border border-border px-2 py-2 text-sm">
                <option value="https">https</option>
                <option value="http">http</option>
              </select>
              <input value={splunkForm.host} onChange={e => setSplunkForm(f => ({ ...f, host: e.target.value }))}
                placeholder="IP or hostname (e.g. 192.168.1.50)"
                className="flex-1 rounded-md bg-input border border-border px-3 py-2 text-sm font-mono" />
              <input value={String(splunkForm.port)} onChange={e => setSplunkForm(f => ({ ...f, port: Number(e.target.value) }))}
                placeholder="8089" type="number"
                className="w-24 rounded-md bg-input border border-border px-3 py-2 text-sm font-mono" />
            </div>
            <input value={splunkForm.username} onChange={e => setSplunkForm(f => ({ ...f, username: e.target.value }))}
              placeholder="Splunk username" autoComplete="username"
              className="rounded-md bg-input border border-border px-3 py-2 text-sm" />
            <div className="relative">
              <input value={splunkForm.password} onChange={e => setSplunkForm(f => ({ ...f, password: e.target.value }))}
                type={showPw ? "text" : "password"} placeholder="Splunk password" autoComplete="current-password"
                className="w-full rounded-md bg-input border border-border px-3 py-2 text-sm pr-9"
                onKeyDown={e => { if (e.key === "Enter" && splunkForm.host && splunkForm.username) connect.mutate(); }} />
              <button onClick={() => setShowPw(p => !p)} className="absolute right-2 top-2 text-muted-foreground">
                {showPw ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
          </div>
          {status?.error && (
            <div className="rounded-lg border border-destructive/40 bg-destructive/5 p-3 text-xs text-destructive flex items-start gap-2">
              <XCircle className="size-3.5 shrink-0 mt-0.5" />
              <span>{status.error}</span>
            </div>
          )}
          <div className="flex gap-2">
            <button onClick={() => connect.mutate()}
              disabled={connect.isPending || !splunkForm.host || !splunkForm.username || !splunkForm.password}
              className="inline-flex items-center gap-2 rounded-md bg-primary text-primary-foreground px-4 py-2 text-sm font-medium disabled:opacity-50 hover:opacity-90">
              {connect.isPending ? <RefreshCw className="size-4 animate-spin" /> : <Wifi className="size-4" />}
              {connect.isPending ? "Connecting…" : "Connect to Splunk"}
            </button>
            {isConnected && (
              <button onClick={() => disconnect.mutate()}
                className="inline-flex items-center gap-2 rounded-md border border-border px-4 py-2 text-sm text-muted-foreground hover:text-foreground">
                <WifiOff className="size-4" /> Disconnect
              </button>
            )}
          </div>
        </div>
      </section>

      {isConnected && (
        <section className="rounded-xl border border-border bg-card overflow-hidden">
          <div className="px-4 py-3 border-b border-border text-sm font-semibold flex items-center gap-2">
            <Download className="size-4 text-primary" /> Pull Events from Splunk
          </div>
          <div className="p-4 space-y-3">
            <p className="text-xs text-muted-foreground">Run an SPL search on your Splunk instance and pull results into KnowBot for tagging, dashboard building, and alert creation.</p>
            <textarea value={ingestForm.spl} onChange={e => setIngestForm(f => ({ ...f, spl: e.target.value }))}
              rows={2} placeholder="index=* sourcetype=* | head 200"
              className="w-full rounded-md bg-input border border-border px-3 py-2 text-sm font-mono" />
            <div className="flex gap-2">
              <input value={ingestForm.earliest} onChange={e => setIngestForm(f => ({ ...f, earliest: e.target.value }))}
                placeholder="earliest (-1h)" className="flex-1 rounded-md bg-input border border-border px-3 py-2 text-sm font-mono" />
              <input value={ingestForm.latest} onChange={e => setIngestForm(f => ({ ...f, latest: e.target.value }))}
                placeholder="latest (now)" className="flex-1 rounded-md bg-input border border-border px-3 py-2 text-sm font-mono" />
              <input value={String(ingestForm.max_count)} onChange={e => setIngestForm(f => ({ ...f, max_count: Number(e.target.value) }))}
                type="number" placeholder="100"
                className="w-24 rounded-md bg-input border border-border px-3 py-2 text-sm font-mono" />
            </div>
            <button onClick={() => ingest.mutate()} disabled={ingest.isPending}
              className="inline-flex items-center gap-2 rounded-md bg-primary text-primary-foreground px-4 py-2 text-sm font-medium disabled:opacity-50">
              {ingest.isPending ? <RefreshCw className="size-4 animate-spin" /> : <Database className="size-4" />}
              {ingest.isPending ? "Pulling…" : "Pull Events"}
            </button>
          </div>
        </section>
      )}

      <section className="rounded-xl border border-border bg-card overflow-hidden">
        <div className="px-4 py-3 border-b border-border text-sm font-semibold flex items-center gap-2">
          <Sparkles className="size-4 text-primary" /> AI Assistant
        </div>
        <div className="p-4 space-y-4">
          <p className="text-xs text-muted-foreground">
            Connect any AI provider for real AI responses. Your API key is used only during requests and is not shared externally. Without a key, KnowBot uses smart templates.
          </p>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Provider</label>
              <select value={aiForm.provider} onChange={e => setAiForm(f => ({ ...f, provider: e.target.value }))}
                className="w-full rounded-md bg-input border border-border px-3 py-2 text-sm">
                <option value="anthropic">Anthropic (Claude)</option>
                <option value="openai">OpenAI (ChatGPT)</option>
              </select>
            </div>
            <div>
              <label className="text-xs text-muted-foreground mb-1 block">Model (optional, uses default if blank)</label>
              <input value={aiForm.model} onChange={e => setAiForm(f => ({ ...f, model: e.target.value }))}
                placeholder={aiForm.provider === "anthropic" ? "claude-3-5-haiku-20241022" : "gpt-4o-mini"}
                className="w-full rounded-md bg-input border border-border px-3 py-2 text-sm font-mono" />
            </div>
            <div className="col-span-2 relative">
              <label className="text-xs text-muted-foreground mb-1 block">API Key</label>
              <input value={aiForm.apiKey} onChange={e => setAiForm(f => ({ ...f, apiKey: e.target.value }))}
                type={showKey ? "text" : "password"}
                placeholder={aiForm.provider === "anthropic" ? "sk-ant-api03-..." : "sk-proj-..."}
                className="w-full rounded-md bg-input border border-border px-3 py-2 text-sm font-mono pr-9" />
              <button onClick={() => setShowKey(p => !p)} className="absolute right-2 bottom-2 text-muted-foreground">
                {showKey ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
          </div>
          {aiSettings.data?.hasKey && (
            <div className="text-xs text-success flex items-center gap-1.5">
              <CheckCircle2 className="size-3.5" /> Key saved for {aiSettings.data.provider}. Enter a new one to replace.
            </div>
          )}
          <button onClick={() => saveAI.mutate()} disabled={!aiForm.apiKey || saveAI.isPending}
            className="inline-flex items-center gap-2 rounded-md bg-primary text-primary-foreground px-4 py-2 text-sm font-medium disabled:opacity-50">
            <Sparkles className="size-4" /> {saveAI.isPending ? "Saving…" : "Save AI Settings"}
          </button>
        </div>
      </section>

      <section className="rounded-xl border border-border bg-card p-4">
        <div className="text-sm font-semibold mb-2">Platform</div>
        <ul className="text-xs space-y-1 text-muted-foreground">
          <li>✅ Splunk connectivity via IP address + username/password</li>
          <li>✅ Pull events from Splunk into local store for analysis</li>
          <li>✅ Tag Studio with regex-based auto-tagging on ingest</li>
          <li>✅ Dashboard, Alert, Lookup, KO creation from tags</li>
          <li>✅ AI Assistant — Anthropic / OpenAI passthrough</li>
          <li>✅ SQLite persistent storage with full CRUD + history</li>
          <li>✅ Real-time WebSocket event stream</li>
        </ul>
      </section>
    </div>
  );
}
