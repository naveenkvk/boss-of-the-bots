import { describe, expect, it } from "vitest";
import { AGENTS, evaluateAssignment, gradeFor, mulberry32, type GameTask } from "../src/game";

const agent = (id: string) => AGENTS.find((a) => a.id === id)!;
const task = (over: Partial<GameTask>): GameTask => ({
  id: 1, title: "t", capability: "local", sensitivity: 3, points: 100,
  approved: false, spawnedAt: 0, ...over,
});
const free = { busy: false, offline: false };

describe("evaluateAssignment", () => {
  it("ok when capability and trust match, with combo bonus", () => {
    expect(evaluateAssignment(task({}), agent("hermes"), free, 2)).toEqual({ kind: "ok", points: 110 });
  });
  it("trust violation: private task to tier-3 Muse", () => {
    expect(evaluateAssignment(task({ sensitivity: 1, capability: "code" }), agent("muse"), free, 0))
      .toEqual({ kind: "trust-violation" });
  });
  it("wrong capability", () => {
    expect(evaluateAssignment(task({ capability: "gmail" }), agent("hermes"), free, 0))
      .toEqual({ kind: "wrong-capability" });
  });
  it("approval gate blocks before anything else", () => {
    expect(evaluateAssignment(task({ needsApproval: true }), agent("hermes"), free, 0))
      .toEqual({ kind: "needs-approval" });
    expect(evaluateAssignment(task({ needsApproval: true, approved: true }), agent("hermes"), free, 0).kind)
      .toBe("ok");
  });
  it("busy and offline agents refuse", () => {
    expect(evaluateAssignment(task({}), agent("hermes"), { busy: true, offline: false }, 0).kind).toBe("agent-busy");
    expect(evaluateAssignment(task({}), agent("hermes"), { busy: false, offline: true }, 0).kind).toBe("agent-offline");
  });
});

describe("gradeFor / rng", () => {
  it("grades by score, violations override", () => {
    expect(gradeFor(2500, 20, 0)).toBe("Boss of the Bots");
    expect(gradeFor(2500, 20, 3)).toBe("Trust-tier incident report");
    expect(gradeFor(0, 0, 0)).toBe("Stale since Dec 12");
  });
  it("mulberry32 is deterministic", () => {
    const a = mulberry32(20261219); const b = mulberry32(20261219);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });
});
