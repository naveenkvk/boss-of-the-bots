// Boss of the Bots — pure game logic (no DOM), unit-tested.

export type Capability =
  | "local" | "kb" | "deploy" | "creative" | "web" | "review"
  | "gmail" | "calendar" | "browser" | "phone" | "code";

/** Sensitivity = minimum trust required. Tier 1 is most trusted. */
export type Sensitivity = 1 | 2 | 3;

export interface AgentDef {
  id: string;
  name: string;
  role: string;
  tier: 1 | 2 | 3;
  capabilities: Capability[];
  /** seconds an agent stays busy per task */
  speed: number;
  quips: string[];
}

export const AGENTS: AgentDef[] = [
  {
    id: "hermes", name: "Hermes", role: "Local executor · KB curator", tier: 1,
    capabilities: ["local", "kb", "deploy"], speed: 4,
    quips: ["On the Mac. On it.", "Local hands, local data.", "Deployed. Verified. 200 OK."],
  },
  {
    id: "dots", name: "Dots", role: "Backup boss · creative", tier: 2,
    capabilities: ["creative", "web", "review"], speed: 5,
    quips: ["Cross-functional initiative, got it.", "Design review incoming.", "I brought a dashboard."],
  },
  {
    id: "duet", name: "Duet", role: "Async · Gmail + calendar", tier: 2,
    capabilities: ["gmail", "calendar", "review"], speed: 8,
    quips: ["Async, but thorough.", "Checked the thread. Twice.", "On my next check-in… done."],
  },
  {
    id: "muse", name: "Muse", role: "Boss · browser + phone", tier: 3,
    capabilities: ["browser", "phone", "code", "web"], speed: 5,
    quips: ["Calling the restaurant now.", "Browser open. Booking held.", "Options laid out, boss."],
  },
];

export interface TaskDef {
  title: string;
  capability: Capability;
  sensitivity: Sensitivity;
  points: number;
  needsApproval?: boolean;
}

export const TASK_POOL: TaskDef[] = [
  { title: "Deploy the owner-UI fix to the Mac", capability: "deploy", sensitivity: 1, points: 120 },
  { title: "Curate 6 KB proposals into profile docs", capability: "kb", sensitivity: 1, points: 110 },
  { title: "Rotate the Relay secrets on the Mac", capability: "local", sensitivity: 1, points: 150, needsApproval: true },
  { title: "Back up the Postgres database locally", capability: "local", sensitivity: 1, points: 100 },
  { title: "Rebuild the semantic-search index", capability: "kb", sensitivity: 2, points: 90 },
  { title: "Storyboard a 90-second launch video", capability: "creative", sensitivity: 3, points: 100 },
  { title: "Name the new game mode", capability: "creative", sensitivity: 3, points: 70 },
  { title: "Research Ring vs local camera hubs", capability: "web", sensitivity: 3, points: 90 },
  { title: "Review PR #11 for must-fixes", capability: "review", sensitivity: 2, points: 110 },
  { title: "Fact-check the LinkedIn article claims", capability: "review", sensitivity: 2, points: 100 },
  { title: "Triage the inbox for anything urgent", capability: "gmail", sensitivity: 2, points: 100 },
  { title: "Find a slot for the dentist next week", capability: "calendar", sensitivity: 2, points: 80 },
  { title: "Draft a reply to the school email", capability: "gmail", sensitivity: 2, points: 90, needsApproval: true },
  { title: "Book the Denali tour before it sells out", capability: "browser", sensitivity: 2, points: 140, needsApproval: true },
  { title: "Call the restaurant for a table of 15", capability: "phone", sensitivity: 3, points: 110 },
  { title: "Sweep Costco clearance for the barn jacket", capability: "browser", sensitivity: 3, points: 90 },
  { title: "Fix the count-up bug corrupting '4 / 5'", capability: "code", sensitivity: 2, points: 120 },
  { title: "Ship the motion-layer must-fixes", capability: "code", sensitivity: 2, points: 110 },
  { title: "Check eBird for a snowy owl near home", capability: "web", sensitivity: 3, points: 80 },
  { title: "Merge all pending PRs", capability: "code", sensitivity: 2, points: 130, needsApproval: true },
  { title: "Send the surprise line to Naveen", capability: "creative", sensitivity: 3, points: 60 },
  { title: "Verify the embedding service after reboot", capability: "local", sensitivity: 2, points: 90 },
  { title: "Compare insurance bundle quotes", capability: "web", sensitivity: 2, points: 100 },
  { title: "Post the Relay Wrapped card", capability: "creative", sensitivity: 3, points: 80, needsApproval: true },
  // Dots' design pass (Dec 18, 2026)
  { title: "The one-line request with seven requirements", capability: "code", sensitivity: 3, points: 90 },
  { title: "Find the source, not the screenshot of the source", capability: "web", sensitivity: 3, points: 80 },
  { title: "Make it punchier (but keep every word)", capability: "creative", sensitivity: 3, points: 70 },
  { title: "The green build that forgot dark mode", capability: "review", sensitivity: 3, points: 90 },
  { title: "The file is on a computer that's definitely on", capability: "local", sensitivity: 2, points: 100 },
  { title: "Delete 'Final', keep 'Final_Final_Actually'", capability: "kb", sensitivity: 1, points: 110 },
  { title: "Read eight messages to explain 'Yep'", capability: "gmail", sensitivity: 2, points: 90 },
  { title: "The button that only hates thumbs", capability: "creative", sensitivity: 3, points: 80 },
];

export interface GameTask extends TaskDef {
  id: number;
  approved: boolean;
  spawnedAt: number;
}

export type AssignOutcome =
  | { kind: "ok"; points: number }
  | { kind: "wrong-capability" }
  | { kind: "trust-violation" }
  | { kind: "needs-approval" }
  | { kind: "agent-busy" }
  | { kind: "agent-offline" };

export function evaluateAssignment(
  task: GameTask,
  agent: AgentDef,
  state: { busy: boolean; offline: boolean },
  combo: number,
): AssignOutcome {
  if (state.offline) return { kind: "agent-offline" };
  if (state.busy) return { kind: "agent-busy" };
  if (task.needsApproval && !task.approved) return { kind: "needs-approval" };
  if (agent.tier > task.sensitivity) return { kind: "trust-violation" };
  if (!agent.capabilities.includes(task.capability)) return { kind: "wrong-capability" };
  const comboBonus = Math.min(combo, 10) * 5;
  return { kind: "ok", points: task.points + comboBonus };
}

export const SENSITIVITY_LABEL: Record<Sensitivity, string> = {
  1: "Private · tier 1 only",
  2: "Personal · tier 2+",
  3: "Public · anyone",
};

export const CAPABILITY_LABEL: Record<Capability, string> = {
  local: "Local Mac", kb: "Knowledge base", deploy: "Deploy", creative: "Creative",
  web: "Web research", review: "Review", gmail: "Gmail", calendar: "Calendar",
  browser: "Browser", phone: "Phone call", code: "Code",
};

export interface GameEvent {
  id: string;
  title: string;
  detail: string;
  /** agent taken offline, if any */
  offlineAgent?: string;
  offlineSeconds?: number;
  happinessDelta?: number;
  scoreDelta?: number;
}

export const EVENTS: GameEvent[] = [
  { id: "mac-off", title: "The Mac is off!", detail: "Hermes is unreachable until it wakes. Route around it.", offlineAgent: "hermes", offlineSeconds: 15 },
  { id: "protocol", title: "Protocol upgrade!", detail: "Dots is adopting the new setup message.", offlineAgent: "dots", offlineSeconds: 10 },
  { id: "async", title: "Duet is between check-ins", detail: "Async means async. Duet returns shortly.", offlineAgent: "duet", offlineSeconds: 12 },
  { id: "fo", title: "Fo checked in?!", detail: "False alarm. Still stale since Dec 12. +50 for hope.", scoreDelta: 50 },
  { id: "approval-surge", title: "Approval queue surge", detail: "Naveen approved three things in five words. +happiness.", happinessDelta: 8 },
  { id: "wrapped", title: "Relay Wrapped dropped", detail: "66-for-66. The crew is feeling itself. +100.", scoreDelta: 100 },
  { id: "browser", title: "Browser hit a bot check", detail: "Muse is solving the CAPTCHA. Give it a moment.", offlineAgent: "muse", offlineSeconds: 8 },
];

export function gradeFor(score: number, completed: number, violations: number): string {
  if (violations >= 3) return "Trust-tier incident report";
  if (score >= 2200) return "Boss of the Bots";
  if (score >= 1600) return "Control room, not another agent";
  if (score >= 1100) return "Backup-boss material";
  if (score >= 600) return "Human message bus";
  if (completed > 0) return "Fo-tier observer";
  return "Stale since Dec 12";
}

/** Deterministic RNG for daily-seed mode. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function dailySeed(date = new Date()): number {
  return date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
}
