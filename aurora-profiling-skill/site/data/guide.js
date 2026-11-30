/* Guide content. Edit this file, not the layout.
 * Inline formatting in any text: `code`, **bold**, [link](url).
 * Screenshots: put files in assets/screenshots/<step>/ and list them under `shots`
 * (a missing file shows a "screenshot needed" frame). See ../CONTRIBUTING.md.
 * Items marked todo: true render as an amber TODO box and are tracked in docs/gap-analysis.md.
 */
window.GUIDE = {
  /* Block types: h, p, note, callout, tbd (alias todo), table, code (copy button), cmd (one-line command with copy),
     prompt (what to ask Devin, with copy), flow, details (collapsible, nested blocks), kafka, pipeline, verdicts */
  title: "Aurora DB Profiling",
  tagline: "Replay your real production queries on the upgraded **Green** DB, compare every query against the current **Blue** DB, and let an AI agent turn the difference into a GO / NO-GO report.",
  point: {
    title: "The point: Blue vs Green, query by query",
    text: "Before an Aurora 3 minor upgrade, the question is simple: **will any of my queries get slower on the new version?** The tool answers it with your own traffic, not a synthetic benchmark. Every query your app runs on **Blue** (current version) is replayed on **Green** (target version), and the execution-time difference per query is what gets measured, ranked and judged.",
    bullets: [
      "**Real traffic**: the queries your app actually runs, at real volume",
      "**Per query**: each SQL shape (`query_hash`) gets its own Blue vs Green number",
      "**Decision**: slower queries become P0 / P1 / P2, and the report ends in GO, CONDITIONAL GO or NO-GO"
    ]
  },
  flow: [
    { who: "Blue/Green DB + Vault", what: "pre-work: Green on the target version", lane: "pre" },
    { who: "AI skill → code + topic", what: "interceptor PR and Kafka topic", lane: "capture" },
    { who: "Replayer on Green", what: "re-runs each prod query on Green", lane: "capture" },
    { who: "Mimir + Loki", what: "store Blue vs Green time + SQL", lane: "measure" },
    { who: "AI skill → report", what: "scores P0/P1/P2, explains SQL", lane: "measure" },
    { who: "Verdict", what: "GO · CONDITIONAL · NO-GO", lane: "decide" }
  ],
  updated: "2026-11-30",

  phases: [
    { id: "pre", title: "Pre-work", text: "Get a Blue/Green DB pair and its credentials ready. Done by people, once per service." },
    { id: "build", title: "Build with the skill", text: "The AI skill generates the domain code and the Kafka topic; you review, merge and deploy." },
    { id: "measure", title: "Measure & decide", text: "The AI skill collects Blue vs Green data and writes the report; you approve and repeat daily." }
  ],

  steps: [
    {
      id: "prereqs", short: "Tools & access", phase: "pre", n: 1, title: "Check tools and access", time: "15 min", owner: "You",
      summary: "Devin CLI with the db-profiling plugin, Grafana MCP access to Mimir and Loki, and Python 3.10+.",
      why: "The skill generates code through Devin and reads metrics through **Grafana MCP**. Without MCP access to the right datasource, every query comes back empty.",
      blocks: [
        { type: "table", head: ["Item", "Requirement"], rows: [
          ["Devin CLI", "db-profiling plugin installed"],
          ["Grafana MCP", "Access to Mimir `mimir-transportation` (org `transportation`) and Loki"],
          ["Python", "3.10+ (standard library only, no `pip install`)"]
        ]},
        { type: "cmd", label: "Check Python", text: "python3 --version" },
        { type: "tbd", text: "Plugin install command and Grafana MCP setup for Devin (gap A6, C6)." },
        { type: "h", text: "Is my service already being profiled?" },
        { type: "p", text: "If your app shows up here, Blue/Green, Vault and replay are already in place: jump to **Step 6**." },
        { type: "code", lang: "promql", text: "count by (application_id) (\n  query_replayer_execution_time_diff_timer_seconds_count\n)" }
      ],
      verify: ["Devin CLI lists the db-profiling plugin", "The PromQL above runs in Grafana (`mimir-transportation`)"],
      shots: [{ src: "prereqs/01-devin-plugin.webp", caption: "Devin CLI: plugin installed" }],
      tags: ["setup"]
    },
    {
      id: "bluegreen", short: "Blue/Green DB", phase: "pre", n: 2, title: "Set up the Blue/Green DB", time: "devzone: hours · prod: ticket lead time", owner: "Domain owner (devzone) · DBA team (prod)",
      summary: "Create a Green cluster on the target Aurora version next to your current Blue cluster. Devzone is self-serve; prod is requested from the DBA team by ticket.",
      why: "Everything the report measures is the difference between **Blue** (current version) and **Green** (target version). No Green DB, no comparison.",
      blocks: [
        { type: "table", head: ["Environment", "Who", "How"], rows: [
          ["**devzone**", "Domain owner (self-serve)", "Create the Blue/Green pair yourself [TBD: tool / console / IaC repo and steps]"],
          ["**prod**", "DBA team", "Open a ticket to the DBA team [TBD: ticket queue, template, required fields, lead time]"]
        ]},
        { type: "note", text: "Green must run the **target** Aurora 3 minor version (e.g. 3.04 → 3.07). Keep the schema and data in sync with Blue so the timings are comparable." },
        { type: "tbd", text: "Green cluster sizing, data sync method, how long Green must live, and cost owner (gap C5)." }
      ],
      verify: ["devzone: Blue and Green endpoints exist", "prod: DBA ticket done, Green endpoint shared with you"],
      shots: [
        { src: "bluegreen/01-devzone-setup.webp", caption: "devzone Blue/Green setup" },
        { src: "bluegreen/02-dba-ticket.webp", caption: "DBA ticket for prod" }
      ],
      tags: ["db", "dba"]
    },
    {
      id: "vault", short: "Vault credentials", phase: "pre", n: 3, title: "Register Vault credentials", time: "15 min", owner: "L7+ engineer",
      summary: "Put the Green DB credentials at the agreed Vault path so the replayer can connect. Only L7+ can write there.",
      why: "The query replayer reads the Green connection info from Vault. If the path or keys are wrong, the replayer cannot run and nothing is measured.",
      blocks: [
        { type: "callout", text: "**Permission:** writing to this Vault location requires **L7 or above**. If you are below L7, ask an L7+ engineer on your team." },
        { type: "table", head: ["Field", "Value"], rows: [
          ["Vault path", "[TBD: path pattern, e.g. per service / per environment]"],
          ["Keys", "[TBD: host, port, user, password, database …]"],
          ["Environments", "devzone and prod, separately"]
        ]},
        { type: "tbd", text: "Exact Vault path, key names, rotation policy and how to verify the replayer can read it (gap C13)." }
      ],
      verify: ["Credentials saved for devzone (and prod when ready)", "A second person confirmed the path and keys"],
      shots: [{ src: "vault/01-vault-path.webp", caption: "Vault path with Green DB credentials (values hidden)" }],
      tags: ["vault", "security"]
    },
    {
      id: "generate", short: "Generate code & topic", phase: "build", n: 4, title: "Generate domain code and Kafka topic with the skill", time: "< 1 hour + review", owner: "AI skill, you review",
      summary: "Ask Devin to onboard your service. The onboarding skill writes the interceptor code into your domain repo and, where possible, creates the Kafka topic for you.",
      why: "This is the work that used to take days of reading internal docs. The skill fills the templates with your service's values; you only review the pull requests.",
      blocks: [
        { type: "prompt", label: "Ask Devin", text: "Onboard my-service to db profiling" },
        { type: "h", text: "4.1 Domain code (generated)" },
        { type: "table", head: ["Generated from", "What it adds to your repo"], rows: [
          ["`QueryProfilingConfig.java.tmpl`", "Query interceptor setup"],
          ["`ProfilingFeatureFlagImpl.java.tmpl`", "Feature flag to turn capture on/off"],
          ["`application-profiling.yml.tmpl`", "Spring config"],
          ["`build-dependencies.gradle.tmpl`", "Gradle dependencies"]
        ]},
        { type: "tbd", text: "Supported stacks (Spring Boot only? Kotlin?), library version, performance impact and rollback (gap A1, A4, C3, C12)." },
        { type: "h", text: "4.2 Kafka topic (generated where possible)" },
        { type: "p", text: "The skill creates the topic PR from `counect-topic-{dev,prod}.jsonnet.tmpl`. If your team already has its own topic process, or the skill cannot reach your platform's repo, follow the tree below." },
        { type: "kafka" },
        { type: "h", text: "4.3 Review and merge" },
        { type: "p", text: "Review the generated PRs like any other change: feature flag defaults to **off** in prod, dependencies match your build, topic names follow your convention." }
      ],
      verify: ["Domain code PR reviewed and merged", "Kafka topic PR merged (dev and prod) or created by your team's process"],
      shots: [
        { src: "generate/01-skill-onboard.webp", caption: "Devin onboarding skill run" },
        { src: "generate/02-code-pr.webp", caption: "Generated domain code PR" },
        { src: "generate/03-topic-pr.webp", caption: "Generated Kafka topic PR" }
      ],
      tags: ["skill", "kafka", "interceptor"]
    },
    {
      id: "deploy", short: "Deploy & verify", phase: "build", n: 5, title: "Deploy and verify the replay", time: "1 day", owner: "Your team",
      summary: "Deploy the service with the interceptor, deploy the query replayer, turn the feature flag on in devzone first, and confirm queries are being replayed on Green.",
      why: "Measurement starts only when real queries flow: app (Blue) → Kafka → replayer → Green. Check it end to end before you rely on any report.",
      blocks: [
        { type: "flow", items: [
          ["Deploy app", "interceptor code, flag off"],
          ["Deploy replayer", "from `deploy-replayer.sh.tmpl`, reads Vault"],
          ["Flag on (devzone)", "capture starts"],
          ["Verify", "metrics appear in Mimir"],
          ["Flag on (prod)", "after devzone looks healthy"]
        ]},
        { type: "h", text: "Verify the replay is running" },
        { type: "code", lang: "promql", text: "# your app should appear here\ncount by (application_id) (\n  query_replayer_execution_time_diff_timer_seconds_count\n)\n\n# replayer consumer lag (should stay low)\nmax(kafka_consumer_consumer_fetch_manager_metrics_records_lag_max{role=\"{replayer_role}\"})" },
        { type: "tbd", text: "Replayer namespace, deploy permissions, prod rollout order and rollback (gap C4)." }
      ],
      verify: ["Your `application_id` is in the active-apps query", "Consumer lag stays under 1K", "No error spike in the app after enabling the flag"],
      shots: [
        { src: "deploy/01-replayer-running.webp", caption: "Replayer running" },
        { src: "deploy/02-mimir-app-visible.webp", caption: "App visible in Mimir" }
      ],
      tags: ["deploy", "replayer", "kafka"]
    },
    {
      id: "run", short: "Run the report skill", phase: "measure", n: 6, title: "Run the report skill", time: "< 1 hour", owner: "AI skill, you approve",
      summary: "Ask Devin for the report. The skill detects your config, plans the queries, waits for your OK (Gate 1), collects Blue vs Green data, scores it and writes the reports, then waits for your OK again (Gate 2).",
      why: "You never have to type the Python commands: the skill runs them. They are listed so you can follow or re-run any step.",
      blocks: [
        { type: "prompt", label: "Ask Devin", text: "Make a my-service profiling report" },
        { type: "pipeline" },
        { type: "h", text: "6.1 Config (detected automatically)" },
        { type: "p", text: "The skill scans your repo and writes `output/config/{app_id}.json`. Detected: `app_id`, `cmdb_role`, `replayer_role`, `kafka_brk`, `kafka_topic`, `db_role`." },
        { type: "code", lang: "bash", text: "python3 scripts/config_detector.py /path/to/target-repo \\\n  -o output/config/{app_id}.json" },
        { type: "details", summary: "If detection fails: write the config by hand", blocks: [
          { type: "code", lang: "json", text: "{\n  \"app_id\": \"shipment-db\",\n  \"replayer_role\": \"shipment_db\",\n  \"cmdb_role\": \"w_shipment\",\n  \"kafka_brk\": \"kafka_wms_brk\",\n  \"replayer_namespace\": \"shipment-db-db\",\n  \"db_role\": \"shipment_db\",\n  \"kafka_topic\": \"w_shipment.aurora-profiling.1\",\n  \"grafana_dashboard_uid\": \"aeqsilqwtw8hsb\",\n  \"mimir_datasource\": \"mimir-transportation\",\n  \"top_n_queries\": 30\n}" },
          { type: "table", head: ["Optional field", "Adds a link to"], rows: [
            ["`app_dashboard_uid`", "App metrics dashboard"], ["`blue_db_dashboard_uid`", "Blue (current) DB dashboard"], ["`green_db_dashboard_uid`", "Green (target) DB dashboard"]
          ]},
          { type: "tbd", text: "Confirm the 4 minimum fields (runbook table only partly captured, gap A8)." }
        ]},
        { type: "h", text: "6.2 What the skill runs" },
        { type: "code", lang: "bash", text: "# Plan: 9 MCP queries (Gate 1: you approve)\npython3 scripts/run_pipeline.py plan --app {app_id} --date {YYYY-MM-DD}\n\n# Daily report\npython3 scripts/collect_daily.py --app {app_id} --date {YYYY-MM-DD}\n\n# Summary (needs 2+ days)\npython3 scripts/compile_summary.py --app {app_id}\n\n# Full report with SQL deep dive (Gate 2: you approve before sharing)\npython3 scripts/compile_report.py --data-dir output/report/data" },
        { type: "details", summary: "The 9 queries in the plan", blocks: [
          { type: "code", lang: "text", text: "1. [Mimir] Volume: topk(30, sum by (query_hash) ...)\n2. [Mimir] Avg diff: topk(30, ...)\n3. [Mimir] Max diff: topk(30, max_over_time(...))\n4. [Mimir] Kafka consumer lag\n5. [Mimir] Kafka processing time + throughput\n6. [Mimir] Blue (current) avg execution time\n7. [Mimir] Blue (current) max execution time\n8. [Mimir] Green (target) avg execution time\n9. [Mimir] Green (target) max execution time" }
        ]},
        { type: "details", summary: "Optional: SQL text and API traffic from Loki", blocks: [
          { type: "code", lang: "logql", text: "{role=\"{replayer_role}\"} |= \"{query_hash}\"" },
          { type: "code", lang: "logql", text: "{role=\"{cmdb_role}\", application=\"nginx\"} |= \"upstream_response_time\"" },
          { type: "note", text: "Loki keeps logs for about **30 days**. Collect SQL text inside that window." }
        ]},
        { type: "tbd", text: "Exact trigger phrases, MCP tool names, and who approves Gate 1 / Gate 2 (gap A2, C7)." }
      ],
      verify: ["You approved the 9-query plan (Gate 1)", "`daily-report.md` was generated", "You reviewed the report before sharing (Gate 2)"],
      shots: [
        { src: "run/01-skill-call.webp", caption: "Asking Devin for the report" },
        { src: "run/02-plan-gate1.webp", caption: "Plan output, Gate 1" }
      ],
      tags: ["skill", "mcp", "loki", "config"]
    },
    {
      id: "read", short: "Read the report", phase: "measure", n: 7, title: "Read the report", time: "20 min", owner: "You + DBA",
      summary: "Each query gets a Blue vs Green difference, a priority (P0/P1/P2) and a score; the report ends with GO, CONDITIONAL GO or NO-GO.",
      why: "The verdict is a rule, not an opinion: you can always trace it back to the Blue vs Green numbers.",
      blocks: [
        { type: "table", head: ["Report", "File", "When"], rows: [
          ["Daily", "`output/daily/{app_id}/{date}/daily-report.md`", "Every day: verdict, ranked queries, Blue/Green, Kafka health, Go/No-Go"],
          ["Summary", "`output/report/profiling-summary-{app_id}.md`", "2+ days: trend per query, SQL deep dive if Loki data exists"],
          ["Full", "`output/report/profiling-report-{app_id}-{date}.md`", "Most detail: 7 SQL rules, fixes, API → query call chain"]
        ]},
        { type: "h", text: "Priority" },
        { type: "table", head: ["Priority", "Condition", "Meaning"], rows: [
          ["**P0**", "avg ≥ 50ms AND volume ≥ 1K/day", "Act now"],
          ["**P1**", "avg ≥ 10ms AND volume ≥ 1K/day", "Review before the upgrade"],
          ["**P2**", "Everything else that passed the gate", "Monitor"],
          ["Deprioritized", "volume < 1K OR avg < 3ms", "Can ignore (check UNOBSERVED warnings)"]
        ]},
        { type: "tbd", text: "PROJECT-SUMMARY uses different P0/P1 rules and score formula; confirm which the scripts implement (gap B1–B3)." },
        { type: "code", lang: "text", text: "score = (avg_gap_ms + max_gap_ms * 0.01) * volume_factor\nvolume_factor = log10(volume) / 6.0   (capped at 1.0)" },
        { type: "h", text: "Go/No-Go" },
        { type: "table", head: ["Criterion", "PASS", "FAIL"], rows: [
          ["P0 count", "0", "≥ 1"], ["Blue → Green avg degradation", "< 20%", "≥ 20%"],
          ["Kafka consumer lag", "< 10,000", "≥ 10,000"], ["Kafka error rate", "< 5%", "≥ 5%"]
        ]},
        { type: "verdicts" },
        { type: "p", text: "SQL rules in the full report: `SELECT *` · `IN(50+)` · multi-JOIN (4+) · subquery · `LIKE '%prefix'` · `GROUP BY` · N+1 hint, each with a fix template." }
      ],
      verify: ["Every P0 has an owner and a fix plan", "DBA reviewed the report"],
      shots: [
        { src: "read/01-verdict-header.webp", caption: "Report header with verdict" },
        { src: "read/02-blue-green-table.webp", caption: "Blue vs Green comparison" }
      ],
      tags: ["report", "go-no-go"]
    },
    {
      id: "daily", short: "Repeat daily", phase: "measure", n: 8, title: "Repeat daily until the upgrade", time: "5 min/day", owner: "AI skill",
      summary: "Run it every day. The summary turns the days into a trend (IMPROVING, STABLE, WORSENING) so you see whether fixes worked.",
      why: "Profiling runs over several days; the trend is the main value.",
      blocks: [
        { type: "prompt", label: "Ask Devin each day", text: "Update the my-service profiling report for today" },
        { type: "code", lang: "bash", text: "python3 scripts/collect_daily.py --app {app_id} --date {YYYY-MM-DD}\npython3 scripts/compile_summary.py --app {app_id}" },
        { type: "table", head: ["Trend", "Meaning"], rows: [
          ["IMPROVING", "< 0.5× of the previous value"], ["STABLE", "0.5–1.5×"], ["WORSENING", "> 1.5×"], ["RESOLVED / NOT OBSERVED", "Fixed, or not seen that day"]
        ]},
        { type: "tbd", text: "Recommended number of replay days before the upgrade; when to tear down Green (gap C8)." }
      ],
      verify: ["Summary lists every day collected", "Trend moves toward GO"],
      shots: [{ src: "daily/01-trend-table.webp", caption: "Summary trend table" }],
      tags: ["trend"]
    }
  ],

  kafka: {
    q1: "Does your team already have a process for creating Kafka topics?",
    yes: "Use your existing process. Create the profiling topic (e.g. `{cmdb_role}.aurora-profiling.1`) in dev and prod, then continue with the replayer.",
    q2: "Which Kafka platform is your service on?",
    branches: [
      { name: "connect2", repo: "[TODO: repo name / URL]", how: "[TODO: how to tell you are on connect2]", steps: ["Copy `counect-topic-dev.jsonnet.tmpl` → dev topic file", "Copy `counect-topic-prod.jsonnet.tmpl` → prod topic file", "Open a PR in the connect2 repo [TODO: reviewers]"] },
      { name: "connect3", repo: "[TODO: repo name / URL]", how: "[TODO: how to tell you are on connect3]", steps: ["[TODO: file layout differs from connect2?]", "Use `counect-topic-template.libsonnet.tmpl` as the shared template", "Open a PR in the connect3 repo [TODO: reviewers]"] }
    ],
    unsure: "Not sure? Ask in [TODO: support channel] with your service name, or check which repo holds your existing topics."
  },

  troubleshooting: [
    { symptom: "Replayer cannot connect to Green", cause: "Vault path/keys wrong, or Green not ready", fix: "Re-check Step 3 values with an L7+ engineer; confirm the Green endpoint (Step 2)", step: "vault" },
    { symptom: "I cannot write to the Vault path", cause: "Below L7", fix: "Ask an L7+ engineer on your team to register the credentials", step: "vault" },
    { symptom: "MCP query returns empty", cause: "`app_id` typo, or metrics are not being collected", fix: "Check the config; run the query directly in Grafana Explore", step: "run" },
    { symptom: "Every score is 0.0", cause: "Scoring formula error", fix: "Check `scoring.py` (see ANALYSIS-REPORT.md F1)", step: "read" },
    { symptom: "No Loki data", cause: "Past the ~30-day retention", fix: "Generate the report from Mimir data only", step: "run" },
    { symptom: "Kafka lag query fails", cause: "`replayer_role` mismatch", fix: "Check the `role` label directly in Mimir", step: "run" },
    { symptom: "config_detector cannot detect the config", cause: "Kotlin / YAML files not recognized", fix: "Write `config.json` by hand (Step 3.2)", step: "run" },
    { symptom: "Summary generation fails", cause: "Only 1 day of daily data", fix: "Collect 2+ days, then re-run", step: "daily" },
    { symptom: "Report says “Aurora 2/3”", cause: "Old script version", fix: "`git pull` to get the latest scripts", step: "run" },
    { symptom: "My app is not in the active-apps query", cause: "Interceptor/replayer not running, flag off, or wrong datasource", fix: "Use `mimir-transportation` (not `mimir-fc`); check Step 5", step: "deploy" },
    { symptom: "Loki SQL query is cut off / sampled", cause: "MCP returns at most ~2,000 log lines", fix: "Query one `query_hash` at a time", step: "run" }
  ],

  faq: [
    { q: "Who creates the Green DB?", a: "devzone: the domain owner, self-serve. prod: the DBA team, via a ticket.", step: "bluegreen" },
    { q: "Why do I need L7+ for Vault?", a: "The Vault location holding DB credentials is restricted to L7 and above. Ask an L7+ engineer on your team if you do not have access.", step: "vault" },
    { q: "Does the skill write code in my repo?", a: "It generates the interceptor code and the Kafka topic change as pull requests. You review and merge them like any other change.", step: "generate" },
    { q: "What do I get at the end?", a: "Markdown reports: a daily report, a multi-day summary and a full report, each ending with GO, CONDITIONAL GO or NO-GO for your Aurora 3 minor upgrade.", step: "read" },
    { q: "Do I need to know Python, PromQL or Loki?", a: "No. You ask Devin; the skill runs the scripts and MCP queries. The commands are in this guide only so you can follow or re-run a step.", step: "run" },
    { q: "Why is there no EXPLAIN plan comparison?", a: "A 3.x → 3.y minor upgrade keeps the same engine, so plans barely change. Running EXPLAIN on prod adds risk without much value.", step: "read" },
    { q: "What are Blue and Green?", a: "Blue is your current DB version; Green is the upgrade target. The replayer runs your real queries on Green so the report can compare timings.", step: "generate" },
    { q: "How long does it take?", a: "Pre-work depends on the DB setup (devzone: hours, prod: DBA ticket lead time). Code generation and deploy: about a day. After that a report takes under an hour, plus a few minutes a day for the trend.", step: "generate" },
    { q: "Who decides GO?", a: "The rule decides the verdict (P0 count, Blue→Green degradation, Kafka health). Your team and DBA review it at Gate 2 before sharing.", step: "read" },
    { q: "Our team already has a Kafka topic process. Do we need connect2/connect3?", a: "No. Use your existing process and continue with the replayer.", step: "generate" },
    { q: "Why does my P1 count differ from another team's report?", a: "Two documents describe slightly different priority rules. Use the rule shown in Step 5 and check the version of the scripts.", step: "read" },
    { q: "Does it show p95/p99 latency?", a: "Not yet. The metrics are summaries (_sum/_count/_max), so only average and max are available.", step: "read" },
    { q: "Is SQL text sent anywhere?", a: "It is read from Loki through Grafana MCP into local files under `output/`. Raw daily data is git-ignored; only reports are committed.", step: "run" }
  ],

  glossary: [
    ["Aurora 3 minor upgrade", "Moving between 3.x versions (e.g. 3.04 → 3.07); same engine family."],
    ["Blue / Green", "Blue = current DB, Green = upgrade target that receives replayed queries."],
    ["Query interceptor", "Code in your app that captures each SQL query and its timing."],
    ["Query replayer", "Service that consumes captured queries from Kafka and re-runs them on Green."],
    ["query_hash", "Stable ID for one SQL statement shape; reports track queries by it."],
    ["Mimir", "Metrics store (Prometheus-compatible). Datasource: `mimir-transportation`."],
    ["Loki", "Log store. Holds SQL text and Nginx access logs for ~30 days."],
    ["Grafana MCP", "The way the AI agent queries Mimir and Loki."],
    ["replayer_role", "Mimir `role` label of your replayer, e.g. `shipment_db`."],
    ["cmdb_role", "Your service's role in CMDB, e.g. `w_shipment`; used to find Nginx logs."],
    ["P0 / P1 / P2", "Query priority. P0 = act now, P1 = review before upgrade, P2 = monitor."],
    ["Gate 1 / Gate 2", "Human approvals: the query plan before collection, the report before sharing."],
    ["devzone", "Development zone; Blue/Green is self-serve there."],
    ["Vault", "Secret store holding the Green DB credentials; write access L7+."],
    ["Go/No-Go", "Upgrade verdict: GO, CONDITIONAL GO or NO-GO."]
  ],

  reference: {
    scripts: [
      ["`run_pipeline.py`", "Entry point: `plan` + `report`"], ["`config_detector.py`", "Repo scan → config"],
      ["`collect_daily.py`", "Daily scoring + Kafka health + daily report"], ["`compile_summary.py`", "Multi-day trend + SQL deep dive"],
      ["`compile_report.py`", "Full 9-section report"], ["`sql_analyzer.py`", "7 SQL rules + fix templates"],
      ["`scoring.py`", "Gate constants + score formula"], ["`report_config.py`", "Report text (Blue/Green labels)"]
    ],
    promql: "Datasource: mimir-transportation (org: transportation)\nMetric:     query_replayer_{name}_timer_seconds  (_count, _sum, _max)\n\nVolume:   topk(30, sum by (query_hash) (increase(..._count{application_id=\"APP\"}[24h])))\nAvg diff: sum(..._sum) / sum(..._count)\nMax diff: topk(30, max_over_time(max by (query_hash) (..._max{...})[24h:1m]))\n\nKafka lag:   max(kafka_consumer_consumer_fetch_manager_metrics_records_lag_max{role=\"{replayer_role}\"})\nKafka proc:  max(max_over_time(query_replayer_query_event_processing_time_timer_seconds_max{app_id}[24h]))\nKafka count: sum by (result) (increase(query_replayer_query_event_processing_time_timer_seconds_count{app_id}[24h]))\n\nLoki SQL:   {role=\"{replayer_role}\"} |= \"{hash}\" |= \"Publishing\"\nLoki Nginx: {role=\"{cmdb_role}\", application=\"nginx\"}",
    kafkaThresholds: [["Consumer lag", "> 1K WARNING · > 10K CRITICAL"], ["Processing time", "> 1s WARNING"], ["Throughput", "< 1K LOW"], ["Error rate", "> 1% WARNING · > 5% CRITICAL"]],
    tree: "db-profiling-plugin/\n  .devin-plugin/plugin.json\n  skills/db-profiling/\n    SKILL.md  SKILL-onboarding.md\n    scripts/     (8 scripts)\n    reference/   guardrails, evidence-labels, lessons, plan/report templates, checklist, integration-guide\n    templates/   8 onboarding templates\n    output/\n      config/{app_id}.json\n      daily/{app_id}/{date}/   (git-ignored)\n      report/"
  }
};
