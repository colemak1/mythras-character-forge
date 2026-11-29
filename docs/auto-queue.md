# Automation queue

One shared list of work moving between Claude (builds and fixes) and ChatGPT (Work) (live checks), so each knows what
is theirs without a handoff message (owner, 2026-11-27). Items come from site feedback and Pits reports (exported to
the `pits-reports` branch every 6 hours, `docs/pits-reports.md`), Work's live checks and the owner.

This is a work list, not a status report: `docs/session-zero.md` and `docs/subsystem-plan.md` stay the only status
documents, and `docs/pits-report-ledger.md` keeps the per-report diagnosis. Link to those rather than repeating them.

## Statuses

| Status | Meaning | Who acts next |
|---|---|---|
| `QUEUED FOR CLAUDE` | Needs code: a bug, a fix that failed its live test, or an approved idea. | Claude |
| `READY FOR LIVE TEST` | Merged and deployed; needs a signed-in check on the live site. | ChatGPT (Work) |
| `PASSED` | Work's live check passed. Final until code in that area changes (AGENTS.md, Reviews). | nobody |
| `FAILED LIVE TEST` | Work's check failed. Claude moves it back to `QUEUED FOR CLAUDE` and adds 1 to **Retries**. | Claude |
| `NEEDS OWNER` | A decision only the owner can make, or out of retries. | owner |

## Rules

1. **One row per item.** IDs are `AQ-<n>`, never reused. Severity is 1, 2 or 3 as in `AGENTS.md`; Severity 1 goes first.
2. **Retries.** **Retries** counts fixes that failed a live test, starting at 0. A `FAILED LIVE TEST` with Retries
   already at 2 goes to `NEEDS OWNER` instead of back to Claude, with one line on what keeps failing.
3. **Moving an item.** Change its status, update **Updated** (date) and **Note** (one line: PR number, Work's report
   file, or the question for the owner). Done items stay until the next batch, then are deleted: history lives in
   `CHANGELOG.md` and Work's dated reports.
4. **Who edits.** Claude edits rows it builds; Work edits only **Status**, **Retries**, **Updated** and **Note** on
   rows it tests; the owner may edit anything. Keep this file out of docs PRs that touch other shared files.
5. **Ideas** from site feedback (`[Site idea]`) are not queued until the owner picks them: list them under Ideas.

## Queue

| ID | Item | Source | Sev | Status | Retries | Updated | Note |
|---|---|---|---|---|---|---|---|
| AQ-1 | Site-wide feedback button (bug or idea, saved with page, view and viewport) | owner, 2026-11-27 | — | `PASSED` | 0 | 2026-11-29 | Desktop at 1363px cleared navigation. At 390px, the button sat 16 CSS px above the bottom tab bar on Home, Characters, Campaign and The Pits. The [tagged test submission](https://github.com/colemak1/mythras-character-forge/blob/pits-reports/reports/20261129-093226-e7bdfb1e.json) appeared in the export as `[Site bug]` with page, view and viewport. |
| AQ-2 | Export runs every 6 hours (12 AM, 6 AM, 12 PM, 6 PM Pacific) | owner, 2026-11-27 | — | `PASSED` | 0 | 2026-11-29 | GitHub Actions [run 46192631559](https://github.com/colemak1/mythras-character-forge/actions/runs/46192631559) used the winter cron at the Nov 28 noon Pacific slot. The job started at 1:38 PM PST and both Export and Commit and push completed successfully. |
| AQ-3 | Mobile Combat Companion v1 (Combat + Body tabs, physical & in-app dice, optional Rule Hints) | owner + Gemini, 2026-11-27 | 2 | `READY FOR LIVE TEST` | 0 | 2026-11-28 | Signed in, phone 390px: Play Mode → Companion; the spec's 5 "Done when" checks; then reload and confirm HP, AP and conditions kept; Keep screen on on a real phone (Severity 3 if the browser lacks it). |
| AQ-4 | The Pits finishing-blow choreography & end-of-fight left-elbow bend (reports 20261121-230211-ac7dcee2.json, 20261121-230341-0cd909f6.json) | pits-reports, 2026-11-21 | 2 | `PASSED` | 0 | 2026-11-29 | Desktop, deployed default stage: won two Local PvP bouts with a broadsword against a shortspear and a dagger. Both ended in Victory after an unopposed head strike. The free elbow stayed behind the shoulder in observed lowering and celebration poses. Owner preview in PR #398 remains separate. |
| AQ-5 | Pits/practice-combat parry damage block & missing explanation when damage leaks through a successful parry (reports 20261128-185542-dcd19d4e.json, 20261128-185529-01deb24d.json: "not sure why i took damage if the parry succeeded") | pits-reports, 2026-11-28 | 2 | `QUEUED FOR CLAUDE` | 0 | 2026-11-28 | Root cause: (1) In `js/combat-rules.js` (`parryReduction`), a parry 2+ Size steps smaller blocks 0 damage (`SIZE_STEP`: S=1, M=2, L=3, H=4, E=5; `difference >= 2` -> `0`, `difference === 1` -> `Math.ceil(damage/2)`). In 20261128-185529-01deb24d.json, Medium sword (2) vs Huge greatsword (4) gave `0 parry` (verify whether greatsword should be `H`/4 or `L`/3 per Mythras Core pp.94-95, where `L`/3 would block half = 4). (2) Even when 0 or half is intended, the UI hides why: `experiments/practice-combat.html` `hitPx()` omits `attackSize`/`parrySize`/weapon sizes and the main log only prints `"... = 8 total; 0 parry; 2 armour; 6 HP lost."` (`detail` only prints raw `"Size 2 vs 4"`), while `experiments/pits-arena.js` `paBlowLine` skips parry when `px.blocked === 0` and `pitsStageOutcome` labels it `"Wounded"` instead of `"Wounded through a parry"`. Fix plan: verify greatsword size in `WEAPONS` (`H` vs `L`), pass `attackSize`/`parrySize`/tool names in `hitPx()`, and explicitly state the parry & Size-step reason in both the Result tray (`pits-arena.js`) and combat log (`practice-combat.html`) whenever damage leaks through a successful parry. |

## Ideas (waiting for the owner)

| From | Idea | Page |
|---|---|---|
| 2026-11-28 (20261128-181619-edbbb09b.json) | When printing the character sheet, leave in-session changing fields blank (experience rolls, current Magic Points, current HP, etc.) so they can be penciled in at the table | `#/character/.../sheet` |
| 2026-11-28 (20261128-181347-e04983c9.json) | Track campaign session number and make it visible on the campaign view | `#/campaign/...` |
| 2026-11-28 (20261128-180837-9d93f42d.json) | Support co-GMs on a campaign | `#/campaign/...` |
| 2026-11-28 (20261128-180804-93c08182.json) | Combine The Pits "Choose your fighter" and "Difficulty" setup screens into a single page | `#/the-pits` |
