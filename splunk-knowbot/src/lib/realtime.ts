// Realtime event bus. In mock mode (no VITE_API_BASE_URL), spins up a synthetic
// stream of log events + metric ticks. With a backend, swap in `new WebSocket(...)`.

import type { LogEvent, RealtimeEvent, Severity } from "./types";
import { api } from "./api";

type Listener = (e: RealtimeEvent) => void;

const listeners = new Set<Listener>();
let started = false;
let timer: ReturnType<typeof setInterval> | null = null;
let eps = 12;

const hosts = ["web-01", "web-02", "auth-svc", "vpn-gw-1", "ad-dc-01", "db-prod-1", "edr-09", "fw-edge-2"];
const users = ["alice", "bob", "carol", "dave", "svc_backup", "admin", "j.doe"];
const sevs: Severity[] = ["info", "low", "medium", "high", "critical"];
const msgs = [
  "Failed password for {u} from 10.0.{a}.{b}",
  "VPN connect user={u} geo={g}",
  "powershell.exe -enc {enc}",
  "outbound bytes={by} dest=185.{a}.{b}.12",
  "GET /admin?id=1' OR '1'='1 -- HTTP/1.1 403",
  "User {u} authentication succeeded",
];

function rnd<T>(a: T[]): T { return a[Math.floor(Math.random() * a.length)]; }

function fabricate(): LogEvent {
  const u = rnd(users);
  const tpl = rnd(msgs);
  const message = tpl
    .replace("{u}", u).replace("{g}", rnd(["US", "RU", "CN", "DE", "BR"]))
    .replace("{a}", String(Math.floor(Math.random() * 250)))
    .replace("{b}", String(Math.floor(Math.random() * 250)))
    .replace("{by}", String(50000 + Math.floor(Math.random() * 900000)))
    .replace("{enc}", btoa("Invoke-Mimikatz" + Math.random()).slice(0, 24));
  const sev = Math.random() < 0.08 ? "critical" : Math.random() < 0.25 ? "high" : rnd(sevs);
  return {
    id: `live-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    source: "live", sourcetype: "live",
    host: rnd(hosts), user: u,
    message, raw: message, severity: sev, tags: [],
    fields: { src_ip: `10.0.${Math.floor(Math.random()*250)}.${Math.floor(Math.random()*250)}` },
  };
}

function emit(e: RealtimeEvent) { listeners.forEach(l => { try { l(e); } catch {} }); }

function tick() {
  const burst = Math.max(1, Math.round(eps / 4 + (Math.random() * 4 - 2)));
  for (let i = 0; i < burst; i++) {
    const log = fabricate();
    api.ingestLog(log).then(saved => emit({ type: "log", data: saved })).catch(() => {});
  }
  // drift eps
  eps = Math.max(4, Math.min(40, eps + (Math.random() * 4 - 2)));
  emit({ type: "metric", data: { eps: Math.round(eps), errorRate: +(Math.random() * 4).toFixed(2), activeHunts: 3 } });
  if (Math.random() < 0.08) {
    emit({ type: "alert", data: { id: `al-${Date.now()}`, name: rnd(["Brute-force burst", "Suspicious PowerShell", "Beacon detected", "Impossible travel"]), severity: rnd(["high", "critical"] as Severity[]), at: new Date().toISOString() } });
  }
}

export const realtime = {
  start() {
    if (started) return;
    started = true;
    timer = setInterval(tick, 4000);
    setTimeout(tick, 600);
  },
  stop() { if (timer) clearInterval(timer); timer = null; started = false; },
  subscribe(l: Listener) { listeners.add(l); this.start(); return () => { listeners.delete(l); }; },
};
