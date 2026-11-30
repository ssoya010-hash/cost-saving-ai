# Automation analysis — Aurora DB profiling end-to-end

> Written 2026-11-30 as a high-level brief for the session that will build the automation
> (Claude Opus 4.6 in Devin / Claude Code). Read with: [runbook.md](runbook.md),
> [gap-analysis.md](gap-analysis.md), guide site `../site/data/guide.js`.

## 0. How to use this document (for the implementing agent)
1. Read §1–2 to understand the process and what each step touches.
2. Pick work from §4 (ordered backlog). Do one item per PR.
3. Before automating any step, resolve its **TBD** items in [gap-analysis.md](gap-analysis.md) §C+ with a human.
   Do not guess Vault paths, ticket queues, repo names or Kafka platforms.
4. Respect §3 (guardrails) on every item. When a guardrail and speed conflict, keep the guardrail.
5. Update the guide (`site/data/guide.js`) and remove the matching `tbd` block when an item is done.

## 1. The process today (target state of automation)

```
PHASE 1  PRE-WORK (people, once per service)
  1 Tools & access        Devin plugin, Grafana MCP, Python
  2 Blue/Green DB         devzone: domain owner self-serve · prod: DBA ticket
  3 Vault credentials     Green DB creds at a fixed Vault path · L7+ only
PHASE 2  BUILD WITH THE SKILL
  4 Generate              domain code (interceptor) + Kafka topic PRs
  5 Deploy & verify       app (flag off) → replayer → flag on devzone → verify → prod
PHASE 3  MEASURE & DECIDE
  6 Run report skill      config detect → plan → Gate 1 → MCP collect → score → report → Gate 2
  7 Read                  P0/P1/P2, Blue vs Green, Go/No-Go
  8 Repeat daily          trend until the upgrade
```

Already automated (per PROJECT-SUMMARY / STRATEGY): step 6 end to end (agent runs MCP + scripts),
config detection, scoring, trend, SQL analysis, report assembly. Partly automated: step 4 (onboarding
skill + 8 templates). Manual: steps 1–3, 5, the Gates, DBA feedback.

## 2. Automation potential per step

Levels: **A** fully automatable · **S** semi (AI prepares, human approves/executes) · **H** keep human.

| Step | What can be automated | Level | Why not more | Main risk | Effort |
|---|---|---|---|---|---|
| 1 Tools & access | Preflight check script/skill: plugin present, MCP reachable, datasource query returns, Python version | **A** | — | False "ready" if checks are shallow | S |
| 2 Blue/Green (devzone) | Create the Green cluster via the self-serve tool/IaC; verify version and endpoint | **S** | Cost, sizing and data-sync choices need an owner | Orphaned clusters, cost, wrong version | M |
| 2 Blue/Green (prod) | Draft the DBA ticket with all fields pre-filled (app, cluster, target version, size, window) | **S** (draft only) | DBA owns prod; ticket must be filed/approved by people | Wrong prod change | S |
| 3 Vault credentials | Validate path/keys exist and the replayer identity can read them; generate the exact `vault` command for an L7+ to run | **S** (verify + prepare) | Writing secrets is L7+ by policy; an agent must not hold that permission | Secret leakage, privilege escalation | S |
| 4 Domain code | Generate interceptor, flag, config, dependencies as a PR; run build/tests | **A → S** (PR needs human merge) | Code review is required | Wrong stack/version, perf impact | M |
| 4 Kafka topic | Generate topic PR in the right repo (connect2/connect3) or hand off to team process | **A → S** | Platform detection + repo access unknown | Topic in wrong cluster/env, naming drift | M |
| 5 Deploy & verify | Verify only: replayer up, lag < 1K, app in Mimir, error rate unchanged; produce a go/hold note | **S** (agent verifies, humans deploy/flip flags) | Prod deploys and flag flips follow team change process | Prod impact from capture overhead | M |
| 6 Report | Already automated; add scheduler + idempotency + failure alerts | **A** | Gates stay human | Silent partial data | S |
| 7 Read | AI summary of changes vs yesterday, P0 owners suggestion, draft DBA questions | **S** | Decision is human (team + DBA) | Over-trusting the verdict | S |
| 8 Daily | Scheduled run (cron/cloud agent), post summary to channel, stop after upgrade/teardown | **A** | — | Runs forever / noisy | S |
| Cross | Status tracker per service (which step, blockers, owner) | **A** | — | Stale state | M |
| Cross | Teardown: flag off, replayer down, topic and Green removed after the upgrade | **S** | Destructive; needs explicit approval | Deleting the wrong cluster/topic | M |

Effort: S ≈ days, M ≈ 1–2 weeks.

## 3. What we must consider (guardrails and design constraints)

### 3.1 Safety and permissions
- **Least privilege for the agent.** It reads Mimir/Loki, opens PRs and drafts tickets. It does **not** write
  Vault, create prod resources, merge PRs, deploy to prod or flip prod flags.
- **L7+ Vault policy is a hard boundary.** Automate validation and command preparation, never the write.
  Never print secret values in logs, PRs, tickets or reports.
- **Prod is DBA-owned.** Prod Blue/Green is requested by ticket; automation only drafts it.
- **Human gates stay.** Gate 1 (query plan) and Gate 2 (report) remain explicit approvals; add new
  gates for: generated-code PR merge, prod flag on, teardown.
- **Destructive actions** (teardown, topic deletion, flag off) require a named approver and a dry-run diff.

### 3.2 Production impact
- The interceptor runs inside the production app: measure CPU/latency overhead in devzone first,
  ship **flag off by default**, document rollback (flag off → redeploy not needed).
- Kafka volume: estimate messages/day from query volume before enabling prod; set retention and
  partitions in the topic template.
- Replayer load on Green: Green receives prod-like load; sizing must match Blue or results are skewed.

### 3.3 Data and privacy
- Captured SQL may contain literal values (PII). Confirm the interceptor sends normalized SQL or
  parameter-stripped text; Loki retention (~30 days) applies.
- Reports are committed to git: they must not include raw parameter values or credentials.
- Raw daily data stays git-ignored (already decided).

### 3.4 Correctness of the measurement
- **Fair comparison:** Green must have the same schema, comparable data and instance class as Blue;
  record both versions and instance classes in every report header.
- **Warm-up:** ignore the first hours after Green starts (cold cache), or mark them.
- **Enough days:** define the minimum replay window (e.g. covering weekly peaks) before a verdict counts.
- **One definition of the rules:** resolve the P0/P1/score/Go-No-Go inconsistencies (gap B1–B4) in
  `scoring.py` and make docs/guide read from it.
- **Partial data is not "healthy":** if any MCP query returns empty or errors, the report must say
  INCOMPLETE, not GO.

### 3.5 Reliability of the automation
- **Idempotent steps:** re-running "generate" must not open duplicate PRs; re-running a day must
  overwrite, not duplicate, snapshots.
- **State file per service** (`output/state/{app_id}.json`): current step, PR links, ticket ids,
  timestamps, blockers. Every skill reads it first and writes it last.
- **Pre-flight before each phase** (tools, permissions, inputs present). Fail early with a clear message.
- **Timeouts and retries** for MCP calls; Loki line limits (~2,000) handled by per-hash queries.
- **Version pinning:** record plugin/script version in each report (troubleshooting already shows
  old-script issues).

### 3.6 Organisation and scale
- Many teams with zero background: every automated step must explain what it did and what the human
  does next (one message, links to PRs/tickets/guide step).
- Platform differences (connect2 vs connect3, existing team processes) belong in a **config/registry**,
  not in prompt text.
- Ownership: name an owning team for the plugin, a support channel, and an on-call path for broken runs.
- Cost: Green clusters and replay are not free; show cost/day and a teardown reminder.

### 3.7 Agent/model specifics (Opus 4.6 session)
- Keep **deterministic work in scripts** (scoring, file layout, PR/ticket templates); use the model for
  orchestration, explanation and code adaptation. This keeps runs reproducible and cheap.
- Give the agent **structured inputs** (config JSON, state JSON) and **structured outputs** (JSON +
  markdown); avoid free-form parsing of its own previous messages.
- Keep `SKILL.md` short and procedural; move long reference material to `reference/` and load it only
  when needed (smaller context, fewer cache rebuilds).
- Add evals: a few fixture apps (one GO, one NO-GO, one INCOMPLETE) whose expected verdict the skill
  must reproduce after any change.

## 4. Recommended backlog (in order)

| # | Item | Level | Depends on | Done when |
|---|---|---|---|---|
| 1 | **Unify rules** in `scoring.py` (P0/P1, score, Go/No-Go, INCOMPLETE) + update docs | A | gap B1–B4 decided | Docs, guide and reports quote one source |
| 2 | **Service state file + status command** ("where is my-service?") | A | — | Any skill run reads/writes state; status prints step + blockers |
| 3 | **Preflight skill** (step 1 + inputs for each phase) | A | 2 | One command reports ready/missing with fixes |
| 4 | **Vault validator + L7 command generator** | S | gap C15 | Agent confirms path/keys readable by replayer, never writes |
| 5 | **DBA ticket drafter** for prod Blue/Green; devzone create helper | S | gap C13–C14 | Ticket body generated from config; devzone helper behind approval |
| 6 | **Kafka platform registry** (connect2/connect3/team process) + topic PR generator | A→S | gap C1, C17 | Correct repo chosen from registry; PR opened, not merged |
| 7 | **Domain code generator hardening**: stack detection, build+test in PR, perf note | A→S | gap C3, C16 | PR passes CI; flag default off; overhead documented |
| 8 | **Deploy verifier** (replayer up, lag, Mimir presence, app error delta) | S | 7 | Produces "ready for prod flag" note with evidence |
| 9 | **Scheduled daily run** + channel summary + stop condition | A | 2 | Runs daily, idempotent, stops after upgrade date |
| 10 | **Teardown workflow** (dry-run diff, approval, execute) | S | 2, 5 | Leaves no Green/topic/replayer after upgrade |
| 11 | **Regression evals** for the report skill | A | 1 | Fixture verdicts reproduced on every change |
| 12 | Product gaps: p95/p99, writer/reader, Jira tickets, per-query status | A/S | — | See gap-analysis §D |

## 5. Target architecture (high level)

```
               ┌──────────── human gates ────────────┐
               │ G0 prod ticket  G1 plan  G2 report   │
               │ PR merge  prod flag  teardown        │
               └──────────────────────────────────────┘
 user ──► Devin skill (orchestrator, Opus) ──► state/{app}.json
              │ reads registry (kafka platform, vault pattern, owners)
              ├─ preflight.py        (checks)
              ├─ onboarding: templates → PRs (code, topic)   [repo write via PR only]
              ├─ verifiers: vault-read, replayer, mimir     [read-only]
              ├─ drafts: DBA ticket, L7 vault command        [no execution]
              ├─ report: plan → MCP → scoring.py → reports  [existing]
              └─ scheduler: daily run + summary              [cron / cloud agent]
```

## 6. Open decisions for humans (block automation until answered)
1. Which P0/P1/score/Go-No-Go rules are canonical? (gap B1–B4)
2. connect2 vs connect3: repos, how to detect, can the agent open PRs there? (C1, C17)
3. Vault path pattern and how to verify read access without L7 write rights. (C15)
4. devzone self-serve tool and prod DBA ticket queue/template. (C13, C14)
5. Who approves each gate, and the minimum replay window before a verdict counts. (C7, C8)
6. PII policy for captured SQL. (C12)
7. Owning team, support channel, cost owner for Green clusters. (C11)
