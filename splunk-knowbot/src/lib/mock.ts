// Rich seed data so the platform is fully demoable without the Python backend.
// When VITE_API_BASE_URL is configured, the API client hits the real backend instead.

import type { LogEvent, Tag, KnowledgeObject, Integration, ActivityEntry, CorrelationRule, Playbook, IncidentCase, ScheduledReport, Hunt } from "./types";

const now = Date.now();
const ago = (m: number) => new Date(now - m * 60_000).toISOString();

export const seedTags: Tag[] = [
  { id: "t-auth-error", name: "Authentication Error", category: "Identity", color: "#ef4444", description: "Failed authentication events across systems", custom: false, severity: "high", count: 1284, mitre: ["T1110"], createdAt: ago(60 * 24 * 7), rule: 'sourcetype=auth* (status="failed" OR action="failure")' },
  { id: "t-failed-login", name: "Failed Login", category: "Identity", color: "#f97316", description: "Single failed login attempts", custom: false, severity: "medium", count: 932, mitre: ["T1110.001"], createdAt: ago(60 * 24 * 7) },
  { id: "t-bruteforce", name: "Brute Force Attempt", category: "Identity", color: "#dc2626", description: ">10 failed logins from same source in 5min", custom: false, severity: "critical", count: 47, mitre: ["T1110.001", "T1110.003"], createdAt: ago(60 * 24 * 5) },
  { id: "t-invalid-creds", name: "Invalid Credentials", category: "Identity", color: "#fb7185", description: "Bad password or unknown user", custom: false, severity: "medium", count: 612, createdAt: ago(60 * 24 * 5) },
  { id: "t-vpn-suspicious", name: "VPN Suspicious Activity", category: "Network", color: "#a855f7", description: "VPN connections from rare geos / impossible travel", custom: true, severity: "high", count: 88, mitre: ["T1133"], createdAt: ago(60 * 24 * 2) },
  { id: "t-priv-esc", name: "Privilege Escalation", category: "Endpoint", color: "#eab308", description: "User gained admin/root unexpectedly", custom: false, severity: "critical", count: 19, mitre: ["T1068"], createdAt: ago(60 * 24 * 4) },
  { id: "t-suspicious-ps", name: "Suspicious PowerShell", category: "Endpoint", color: "#22d3ee", description: "Encoded / obfuscated PowerShell execution", custom: false, severity: "high", count: 73, mitre: ["T1059.001"], createdAt: ago(60 * 24 * 6) },
  { id: "t-malware-beacon", name: "Malware Beaconing", category: "Network", color: "#f43f5e", description: "Periodic outbound C2-style traffic", custom: false, severity: "critical", count: 12, mitre: ["T1071"], createdAt: ago(60 * 24 * 3) },
  { id: "t-data-exfil", name: "Data Exfiltration", category: "Network", color: "#e11d48", description: "Large outbound transfers to external hosts", custom: false, severity: "critical", count: 8, mitre: ["T1041"], createdAt: ago(60 * 24 * 2) },
  { id: "t-web-attack", name: "Web Attack", category: "Web", color: "#06b6d4", description: "SQLi / XSS / path traversal patterns", custom: false, severity: "high", count: 156, mitre: ["T1190"], createdAt: ago(60 * 24 * 8) },
];

const hosts = ["web-01", "web-02", "auth-svc", "vpn-gw-1", "ad-dc-01", "db-prod-1", "edr-09", "fw-edge-2"];
const users = ["alice", "bob", "carol", "dave", "svc_backup", "admin", "j.doe", "m.smith"];
const sources = ["windows:security", "linux:auth", "vpn:cisco", "fw:palo", "edr:crowdstrike", "web:nginx"];

function pick<T>(a: T[], i: number) { return a[i % a.length]; }

export const seedLogs: LogEvent[] = Array.from({ length: 220 }).map((_, i) => {
  const tagPool = seedTags.map(t => t.id);
  const tags = [pick(tagPool, i * 3), ...(i % 5 === 0 ? [pick(tagPool, i * 7 + 2)] : [])];
  const sev = (["info", "low", "medium", "high", "critical"] as const)[i % 5];
  const host = pick(hosts, i);
  const user = i % 3 === 0 ? pick(users, i + 1) : undefined;
  const src = pick(sources, i);
  const msgs = [
    `Failed password for ${user ?? "unknown"} from 10.0.${i % 250}.${(i * 3) % 250} port ${20000 + i}`,
    `User ${user ?? "n/a"} authentication succeeded`,
    `VPN connect user=${user ?? "anon"} geo=${["US","RU","CN","DE","BR"][i % 5]}`,
    `powershell.exe -enc ${btoa("Invoke-Mimikatz" + i).slice(0, 24)}...`,
    `outbound bytes=${100000 + i * 37} dest=185.${i % 250}.${(i * 5) % 250}.12`,
    `GET /admin?id=1' OR '1'='1 -- HTTP/1.1 403`,
  ];
  const message = pick(msgs, i);
  return {
    id: `log-${i}`,
    timestamp: ago(i * 2 + Math.floor(Math.random() * 3)),
    source: src,
    sourcetype: src,
    host,
    user,
    message,
    raw: `[${ago(i * 2)}] ${host} ${src}: ${message}`,
    severity: sev,
    tags,
    fields: { src_ip: `10.0.${i % 250}.${(i * 3) % 250}`, dest_port: 20000 + i },
  };
});

export const seedKnowledgeObjects: KnowledgeObject[] = [
  { id: "ko-1", type: "alert", name: "Brute Force — 10+ failures / 5min", description: "Detect repeated auth failures from a single src", spl: 'index=auth action=failure | bin _time span=5m | stats count by src_ip _time | where count>=10', config: { schedule: "*/5 * * * *", severity: "high" }, tags: ["t-bruteforce", "t-auth-error"], version: 3, createdAt: ago(60*24*10), updatedAt: ago(60), favorite: true, draft: false, history: [] },
  { id: "ko-2", type: "dashboard", name: "Identity Threat Overview", description: "Auth failures, brute force, MFA bypasses", config: { panels: 6 }, tags: ["t-auth-error", "t-failed-login"], version: 2, createdAt: ago(60*24*8), updatedAt: ago(60*4), favorite: false, draft: false, history: [] },
  { id: "ko-3", type: "correlation", name: "Suspicious PowerShell + New Admin", description: "Chains PS exec with privilege escalation", spl: 'index=edr process=powershell.exe encoded=true | join user [search index=ad event=admin_added]', config: {}, tags: ["t-suspicious-ps", "t-priv-esc"], version: 1, createdAt: ago(60*24*3), updatedAt: ago(60*24*3), favorite: true, draft: false, history: [] },
  { id: "ko-4", type: "regex", name: "Extract src_ip from auth logs", description: "", config: { pattern: "from\\s+(?<src_ip>\\d+\\.\\d+\\.\\d+\\.\\d+)" }, tags: ["t-auth-error"], version: 1, createdAt: ago(60*24*9), updatedAt: ago(60*24*9), favorite: false, draft: false, history: [] },
];

export const seedIntegrations: Integration[] = [
  { id: "int-1", name: "Splunk HEC — Prod", type: "splunk", url: "https://splunk.prod.internal:8088", status: "healthy", lastSeen: ago(1) },
  { id: "int-2", name: "CrowdStrike Falcon", type: "rest", url: "https://api.crowdstrike.com", status: "healthy", lastSeen: ago(2) },
  { id: "int-3", name: "Palo Alto Webhook", type: "webhook", url: "https://hooks.knowbot.io/palo", status: "degraded", lastSeen: ago(15) },
  { id: "int-4", name: "Realtime Stream", type: "websocket", url: "wss://ingest.knowbot.io/stream", status: "down", lastSeen: ago(120) },
];

export const seedActivity: ActivityEntry[] = Array.from({ length: 30 }).map((_, i) => ({
  id: `act-${i}`,
  at: ago(i * 7),
  actor: pick(users, i),
  action: pick(["created tag", "ran query", "deployed alert", "edited dashboard", "ingested batch", "rolled back KO"], i),
  target: pick(["Authentication Error", "Brute Force Attempt", "Identity Threat Overview", "VPN Suspicious Activity"], i),
}));

export const seedCorrelationRules: CorrelationRule[] = [
  { id: "cr-1", name: "Brute force → successful login", description: "10+ failures then a success from same src", windowMinutes: 10, threshold: 1, tagIds: ["t-bruteforce", "t-failed-login"], groupBy: "src_ip", severity: "critical", enabled: true, createdAt: ago(60*24*4), hits: 7 },
  { id: "cr-2", name: "PowerShell + Privilege escalation", description: "Encoded PS followed by admin grant on same host", windowMinutes: 30, threshold: 1, tagIds: ["t-suspicious-ps", "t-priv-esc"], groupBy: "host", severity: "critical", enabled: true, createdAt: ago(60*24*3), hits: 2 },
  { id: "cr-3", name: "VPN anomaly + data exfil", description: "Rare-geo VPN session preceding large outbound", windowMinutes: 60, threshold: 1, tagIds: ["t-vpn-suspicious", "t-data-exfil"], groupBy: "user", severity: "high", enabled: false, createdAt: ago(60*24*2), hits: 0 },
];

export const seedPlaybooks: Playbook[] = [
  { id: "pb-1", name: "Auto-contain brute force", description: "On critical brute-force, block IP and open case", triggerTagIds: ["t-bruteforce"], triggerSeverity: "critical", enabled: true, runs: 14, lastRunAt: ago(45), createdAt: ago(60*24*6), steps: [
    { id: "s1", type: "block_ip", label: "Block source IP at edge FW", config: { duration: "24h" } },
    { id: "s2", type: "create_case", label: "Open incident case", config: { severity: "critical" } },
    { id: "s3", type: "notify_slack", label: "Notify #soc-alerts", config: { channel: "#soc-alerts" } },
  ]},
  { id: "pb-2", name: "Suspicious PS triage", description: "Snapshot host + isolate", triggerTagIds: ["t-suspicious-ps"], enabled: true, runs: 5, lastRunAt: ago(180), createdAt: ago(60*24*4), steps: [
    { id: "s1", type: "isolate_host", label: "Isolate endpoint via EDR", config: {} },
    { id: "s2", type: "run_spl", label: "Pull last 24h of process events", config: { spl: "index=edr host=$host | head 1000" } },
    { id: "s3", type: "create_case", label: "Open case for analyst", config: { severity: "high" } },
  ]},
  { id: "pb-3", name: "Data exfil response", description: "Disable user + alert legal", triggerTagIds: ["t-data-exfil"], enabled: false, runs: 0, createdAt: ago(60*24*2), steps: [
    { id: "s1", type: "disable_user", label: "Disable AD account", config: {} },
    { id: "s2", type: "email", label: "Email legal@company", config: { to: "legal@company.com" } },
  ]},
];

export const seedCases: IncidentCase[] = [
  { id: "case-1", title: "Brute force burst against auth-svc", severity: "critical", status: "investigating", assignee: "alice", tagIds: ["t-bruteforce", "t-auth-error"], eventIds: ["log-3", "log-8", "log-13"], notes: [
    { at: ago(50), author: "alice", text: "Confirmed 14 failures from 185.22.10.12, blocked at edge." },
    { at: ago(20), author: "bob", text: "Pivoting on user 'svc_backup' — credentials may be compromised." },
  ], playbookRuns: [{ at: ago(48), playbookId: "pb-1", result: "ok", details: "IP blocked + case opened" }], createdAt: ago(60), updatedAt: ago(20) },
  { id: "case-2", title: "Encoded PowerShell on web-02", severity: "high", status: "open", tagIds: ["t-suspicious-ps"], eventIds: ["log-21"], notes: [], playbookRuns: [], createdAt: ago(120), updatedAt: ago(120) },
  { id: "case-3", title: "Possible exfil to 185.x", severity: "high", status: "contained", assignee: "carol", tagIds: ["t-data-exfil"], eventIds: ["log-44"], notes: [{ at: ago(300), author: "carol", text: "Egress capped, host quarantined." }], playbookRuns: [], createdAt: ago(360), updatedAt: ago(280) },
];

export const seedReports: ScheduledReport[] = [
  { id: "rep-1", name: "Daily SOC Summary", description: "Rolled-up alert + case stats for the previous 24h", cron: "0 8 * * *", format: "pdf", recipients: ["soc-leads@company.com"], spl: 'index=cases earliest=-24h | stats count by severity status', enabled: true, lastRunAt: ago(60*8), createdAt: ago(60*24*30) },
  { id: "rep-2", name: "Weekly Identity Report", description: "Brute-force, MFA, lockouts", cron: "0 9 * * MON", format: "pdf", recipients: ["ciso@company.com"], spl: 'index=auth | stats count by tag, host', enabled: true, lastRunAt: ago(60*24*2), createdAt: ago(60*24*60) },
  { id: "rep-3", name: "Compliance Export — PCI", description: "Raw events for cardholder hosts", cron: "0 0 1 * *", format: "csv", recipients: ["compliance@company.com"], spl: 'index=pci | table _time host user action', enabled: false, createdAt: ago(60*24*90) },
];

export const seedHunts: Hunt[] = [
  { id: "hunt-1", name: "Living-off-the-land binaries", hypothesis: "Adversary is abusing certutil/bitsadmin for staging", spl: 'index=edr (process=certutil.exe OR process=bitsadmin.exe) | stats count by host, user, command', tagIds: ["t-suspicious-ps"], mitre: ["T1105", "T1218"], status: "active", findings: [{ at: ago(40), text: "certutil download from web-02 to attacker-staging[.]xyz", eventId: "log-12" }], createdAt: ago(60*24) },
  { id: "hunt-2", name: "Impossible travel via VPN", hypothesis: "Same user authenticating from 2 geos within 1h", spl: 'index=vpn | stats values(geo) as geos by user | where mvcount(geos)>1', tagIds: ["t-vpn-suspicious"], mitre: ["T1133"], status: "draft", findings: [], createdAt: ago(60*5) },
];
