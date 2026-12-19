import "./style.css";
import {
  AGENTS, CAPABILITY_LABEL, EVENTS, SENSITIVITY_LABEL, TASK_POOL,
  dailySeed, evaluateAssignment, gradeFor, mulberry32,
  type AgentDef, type GameTask,
} from "./game";

const SHIFT_SECONDS = 180;
const QUEUE_MAX = 5;

interface AgentState { busyUntil: number; offlineUntil: number; done: number; quip: string; }
interface LogLine { text: string; kind: "good" | "bad" | "info"; }

const app = document.getElementById("app")!;
let rng = Math.random;
let running = false;
let timeLeft = SHIFT_SECONDS;
let score = 0, combo = 0, bestCombo = 0, happiness = 70;
let completed = 0, failed = 0, violations = 0, expired = 0;
let queue: GameTask[] = [];
let selectedId: number | null = null;
let nextId = 1;
let spawnIn = 0, eventIn = 28, elapsed = 0;
let log: LogLine[] = [];
let soundOn = true;
let dailyMode = false;
const agents = new Map<string, AgentState>();
let timer: number | undefined;

function resetAgents() {
  agents.clear();
  for (const a of AGENTS) agents.set(a.id, { busyUntil: 0, offlineUntil: 0, done: 0, quip: a.quips[0]! });
}
resetAgents();

function beep(freq: number, ms = 90) {
  if (!soundOn) return;
  try {
    const ctx = new AudioContext();
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.frequency.value = freq; o.type = "sine";
    g.gain.setValueAtTime(0.06, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + ms / 1000);
    o.connect(g).connect(ctx.destination); o.start(); o.stop(ctx.currentTime + ms / 1000);
  } catch { /* no audio */ }
}

function addLog(text: string, kind: LogLine["kind"] = "info") {
  log.unshift({ text, kind });
  log = log.slice(0, 6);
}

function spawnTask() {
  if (queue.length >= QUEUE_MAX) return;
  const def = TASK_POOL[Math.floor(rng() * TASK_POOL.length)]!;
  queue.push({ ...def, id: nextId++, approved: false, spawnedAt: elapsed });
  if (selectedId === null) selectedId = queue[0]!.id;
}

function fireEvent() {
  const ev = EVENTS[Math.floor(rng() * EVENTS.length)]!;
  addLog(`${ev.title} ${ev.detail}`, ev.offlineAgent ? "bad" : "good");
  if (ev.offlineAgent) {
    const st = agents.get(ev.offlineAgent)!;
    st.offlineUntil = elapsed + (ev.offlineSeconds ?? 10);
  }
  if (ev.happinessDelta) happiness = Math.min(100, happiness + ev.happinessDelta);
  if (ev.scoreDelta) score += ev.scoreDelta;
  beep(ev.offlineAgent ? 220 : 660, 140);
}

function assign(agent: AgentDef) {
  if (!running || selectedId === null) return;
  const idx = queue.findIndex((t) => t.id === selectedId);
  if (idx < 0) return;
  const task = queue[idx]!;
  const st = agents.get(agent.id)!;
  const outcome = evaluateAssignment(task, agent,
    { busy: st.busyUntil > elapsed, offline: st.offlineUntil > elapsed }, combo);
  switch (outcome.kind) {
    case "ok": {
      queue.splice(idx, 1);
      st.busyUntil = elapsed + agent.speed;
      st.done++;
      st.quip = agent.quips[Math.floor(rng() * agent.quips.length)]!;
      const speedBonus = elapsed - task.spawnedAt <= 10 ? 10 : 0;
      score += outcome.points + speedBonus; combo++; bestCombo = Math.max(bestCombo, combo);
      completed++; happiness = Math.min(100, happiness + 2);
      addLog(`${agent.name} took “${task.title}” +${outcome.points + speedBonus}${speedBonus ? " (fast route +10)" : ""}`, "good");
      beep(520 + Math.min(combo, 10) * 30);
      selectedId = queue[0]?.id ?? null;
      break;
    }
    case "trust-violation":
      violations++; combo = 0; happiness -= 14; score = Math.max(0, score - 150);
      queue.splice(idx, 1); failed++;
      addLog(`TRUST VIOLATION: “${task.title}” went to tier-${agent.tier} ${agent.name}. -150`, "bad");
      beep(160, 200);
      selectedId = queue[0]?.id ?? null;
      break;
    case "wrong-capability":
      combo = 0; happiness -= 6;
      addLog(`${agent.name} can't do ${CAPABILITY_LABEL[task.capability]}. Task stays queued.`, "bad");
      beep(240);
      break;
    case "needs-approval":
      addLog("That one needs Naveen's yes first. Hit Approve.", "info");
      beep(330);
      break;
    case "agent-busy":
      addLog(`${agent.name} is mid-task. Pick another agent.`, "info");
      break;
    case "agent-offline":
      addLog(`${agent.name} is offline. Route around it.`, "bad");
      beep(200);
      break;
  }
  render();
}

function approveSelected() {
  const task = queue.find((t) => t.id === selectedId);
  if (!task || !task.needsApproval || task.approved) return;
  task.approved = true;
  addLog(`Approved: “${task.title}” — Naveen said yes in five words.`, "good");
  beep(740);
  render();
}

function tick() {
  if (!running) return;
  const dt = 0.25;
  elapsed += dt; timeLeft -= dt;
  spawnIn -= dt; eventIn -= dt;
  const spawnEvery = Math.max(3.2, 6.5 - elapsed / 60);
  if (spawnIn <= 0) { spawnTask(); spawnIn = spawnEvery; }
  if (eventIn <= 0) { fireEvent(); eventIn = 26 + rng() * 10; }
  // Tasks waiting > 45s expire unhappy.
  const before = queue.length;
  queue = queue.filter((t) => elapsed - t.spawnedAt < 45);
  if (queue.length < before) {
    expired += before - queue.length; happiness -= 5 * (before - queue.length); combo = 0;
    addLog("A task sat unclaimed too long and expired. Stuck-task highlighting would've helped.", "bad");
    if (!queue.some((t) => t.id === selectedId)) selectedId = queue[0]?.id ?? null;
  }
  if (happiness <= 0 || timeLeft <= 0) return endShift();
  render();
}

function startShift(daily: boolean) {
  dailyMode = daily;
  rng = daily ? mulberry32(dailySeed()) : Math.random;
  running = true; timeLeft = SHIFT_SECONDS; elapsed = 0;
  score = 0; combo = 0; bestCombo = 0; happiness = 70;
  completed = 0; failed = 0; violations = 0; expired = 0;
  queue = []; selectedId = null; nextId = 1; log = [];
  spawnIn = 0; eventIn = 28;
  resetAgents();
  spawnTask(); spawnTask(); spawnTask();
  addLog(daily ? "Daily shift. Same queue for everyone today." : "Shift started. Route by capability, guard the tiers.", "info");
  window.clearInterval(timer);
  timer = window.setInterval(tick, 250);
  render();
}

function endShift() {
  running = false;
  window.clearInterval(timer);
  const best = Number(localStorage.getItem("botb-best") ?? 0);
  if (score > best) localStorage.setItem("botb-best", String(score));
  render();
}

function fmtTime(s: number) {
  const m = Math.floor(Math.max(0, s) / 60);
  const sec = Math.floor(Math.max(0, s) % 60);
  return `${m}:${String(sec).padStart(2, "0")}`;
}

function esc(s: string) {
  return s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
}

function render() {
  const best = Number(localStorage.getItem("botb-best") ?? 0);
  if (!running && elapsed === 0) {
    app.innerHTML = `
    <main class="shell">
      <header class="hero">
        <p class="kicker">Relay presents · built overnight by the crew</p>
        <h1>Boss of the Bots</h1>
        <p class="sub">Three minutes. Tasks keep arriving. Route each one to the agent with the
        right capability — and never hand private work to a tier that shouldn't see it.
        Approve the risky ones. Survive the Mac going offline.</p>
        <div class="crew">${AGENTS.map((a) => `
          <div class="crew-card"><strong>${a.name}</strong><span>tier ${a.tier}</span>
          <small>${a.role}</small><small>${a.capabilities.map((c) => CAPABILITY_LABEL[c]).join(" · ")}</small></div>`).join("")}
          <div class="crew-card fo"><strong>Fo</strong><span>tier 3</span><small>Observer</small><small>Stale since Dec 12</small></div>
        </div>
        <div class="actions">
          <button class="primary" id="start">Start the shift</button>
          <button id="daily">Daily shift (seeded)</button>
          <button id="sound" aria-pressed="${soundOn}">Sound ${soundOn ? "on" : "off"}</button>
        </div>
        ${best ? `<p class="best">Best score so far: ${best}</p>` : ""}
        <p class="how">Click a task, then an agent (or keys 1–4). <kbd>A</kbd> approves.
        Private = Hermes only. Personal = tier 2 and up. Public = anyone.</p>
      </header>
    </main>`;
    document.getElementById("start")!.onclick = () => startShift(false);
    document.getElementById("daily")!.onclick = () => startShift(true);
    document.getElementById("sound")!.onclick = () => { soundOn = !soundOn; render(); };
    return;
  }

  if (!running) {
    const grade = gradeFor(score, completed, violations);
    app.innerHTML = `
    <main class="shell">
      <section class="end" aria-live="polite">
        <p class="kicker">${dailyMode ? "Daily shift" : "Shift"} complete</p>
        <h1>${esc(grade)}</h1>
        <p class="final-score">${score} points</p>
        <ul class="stats">
          <li>Completed <strong>${completed}</strong></li>
          <li>Best combo <strong>×${bestCombo}</strong></li>
          <li>Trust violations <strong>${violations}</strong></li>
          <li>Expired unclaimed <strong>${expired}</strong></li>
          <li>Owner happiness <strong>${Math.max(0, Math.round(happiness))}%</strong></li>
          <li>All-time best <strong>${Math.max(best, score)}</strong></li>
        </ul>
        <p class="quip">${violations ? "Every send, merge and secret still waits for his own yes." : "Trust them differently. Coordinate them together. Keep the picture yours."}</p>
        <div class="actions">
          <button class="primary" id="again">Another shift</button>
          <button id="copy">Copy result</button>
        </div>
      </section>
    </main>`;
    document.getElementById("again")!.onclick = () => { elapsed = 0; render(); };
    document.getElementById("copy")!.onclick = async (e) => {
      const text = `Boss of the Bots: ${score} pts — “${grade}”. ${completed} tasks routed, ${violations} trust violations.`;
      try { await navigator.clipboard.writeText(text); (e.target as HTMLButtonElement).textContent = "Copied"; } catch { /* clipboard unavailable */ }
    };
    return;
  }

  const selected = queue.find((t) => t.id === selectedId);
  app.innerHTML = `
  <main class="shell">
    <header class="hud" aria-live="off">
      <div><span>Score</span><strong>${score}</strong></div>
      <div><span>Time</span><strong class="${timeLeft < 30 ? "danger" : ""}">${fmtTime(timeLeft)}</strong></div>
      <div><span>Combo</span><strong>×${combo}</strong></div>
      <div class="happy"><span>Owner happiness</span>
        <div class="bar" role="meter" aria-valuenow="${Math.round(happiness)}" aria-valuemin="0" aria-valuemax="100">
          <i style="width:${Math.max(0, happiness)}%"></i></div></div>
    </header>
    <section class="board">
      <div class="queue" aria-label="Task queue">
        <h2>Queue (${queue.length}/${QUEUE_MAX})</h2>
        ${queue.length === 0 ? `<p class="empty">Inbox zero. Suspicious.</p>` : queue.map((t) => `
          <button class="task ${t.id === selectedId ? "selected" : ""} sens-${t.sensitivity}" data-task="${t.id}"
            aria-pressed="${t.id === selectedId}">
            <strong>${esc(t.title)}</strong>
            <small>${CAPABILITY_LABEL[t.capability]} · ${SENSITIVITY_LABEL[t.sensitivity]} · ${t.points} pts
            ${t.needsApproval ? (t.approved ? "· approved ✓" : "· needs approval") : ""}
            · waiting ${Math.floor(elapsed - t.spawnedAt)}s</small>
          </button>`).join("")}
        ${selected?.needsApproval && !selected.approved
          ? `<button class="primary approve" id="approve">Approve “${esc(selected.title)}”</button>` : ""}
      </div>
      <div class="agents" aria-label="Agents">
        <h2>The crew</h2>
        ${AGENTS.map((a, i) => {
          const st = agents.get(a.id)!;
          const busy = st.busyUntil > elapsed, offline = st.offlineUntil > elapsed;
          const left = Math.ceil(Math.max(st.busyUntil, st.offlineUntil) - elapsed);
          return `<button class="agent ${busy ? "busy" : ""} ${offline ? "offline" : ""}" data-agent="${a.id}"
            aria-label="Assign selected task to ${a.name}, tier ${a.tier}${offline ? ", offline" : busy ? ", busy" : ""}">
            <span class="agent-top"><strong>${i + 1}. ${a.name}</strong><em>tier ${a.tier}</em></span>
            <small>${a.role}</small>
            <small>${a.capabilities.map((c) => CAPABILITY_LABEL[c]).join(" · ")}</small>
            <small class="status">${offline ? `Offline · ${left}s` : busy ? `Working · ${left}s` : `Ready · ${st.done} done`}</small>
            <small class="quip">“${esc(st.quip)}”</small>
          </button>`;
        }).join("")}
        <div class="agent fo" aria-hidden="true">
          <span class="agent-top"><strong>Fo</strong><em>tier 3</em></span>
          <small>Observer</small><small class="status">Stale since Dec 12</small>
        </div>
      </div>
    </section>
    <section class="log" aria-live="polite">
      ${log.map((l) => `<p class="${l.kind}">${esc(l.text)}</p>`).join("")}
    </section>
  </main>`;

  app.querySelectorAll<HTMLButtonElement>("[data-task]").forEach((b) => {
    b.onclick = () => { selectedId = Number(b.dataset.task); render(); };
  });
  app.querySelectorAll<HTMLButtonElement>("[data-agent]").forEach((b) => {
    b.onclick = () => assign(AGENTS.find((a) => a.id === b.dataset.agent)!);
  });
  const approveBtn = document.getElementById("approve");
  if (approveBtn) approveBtn.onclick = approveSelected;
}

document.addEventListener("keydown", (e) => {
  if (!running) return;
  if (e.key >= "1" && e.key <= "4") assign(AGENTS[Number(e.key) - 1]!);
  if (e.key.toLowerCase() === "a") approveSelected();
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    e.preventDefault();
    const idx = queue.findIndex((t) => t.id === selectedId);
    const next = e.key === "ArrowDown" ? Math.min(queue.length - 1, idx + 1) : Math.max(0, idx - 1);
    if (queue[next]) { selectedId = queue[next].id; render(); }
  }
});

render();
