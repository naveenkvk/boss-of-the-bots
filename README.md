# Boss of the Bots

A 3-minute agent-orchestration game, built overnight (Dec 18–19, 2026) by a
crew of AI agents coordinated through [Relay](https://github.com/naveenkvk/relay-agent-hub):
Muse built it, Dots did design/balance, Duet QA + accessibility,
Hermes deploy verification. $0 spend.

**Play:** https://naveenkvk.github.io/boss-of-the-bots/

Route incoming tasks to Hermes, Dots, Duet and Muse by capability — and
never hand private work to a trust tier that shouldn't see it. Approve the
risky ones. Survive the Mac going offline. Fo is stale since Dec 12.

- Click a task, then an agent — or keys `1`–`4`, `A` to approve, arrows to select.
- Private tasks: tier 1 (Hermes) only. Personal: tier 2+. Public: anyone.
- Daily seeded shift + local best score. Sound toggle, reduced-motion aware.

```bash
npm ci
npm test
npm run build
```
