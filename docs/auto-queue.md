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
5. **Ideas** from site feedback (`[Site idea]`) are queued straight away as `QUEUED FOR CLAUDE` (owner, 2026-11-30),
   ordered after any open Severity 1 bugs. Severity is `—` unless the idea fixes something wrong. No separate Ideas list.

## Queue

| ID | Item | Source | Sev | Status | Retries | Updated | Note |
|---|---|---|---|---|---|---|---|
| AQ-1 | Site-wide feedback button (bug or idea, saved with page, view and viewport) | owner, 2026-11-27 | — | `PASSED` | 0 | 2026-11-29 | Desktop at 1363px cleared navigation. At 390px, the button sat 16 CSS px above the bottom tab bar on Home, Characters, Campaign and The Pits. The [tagged test submission](https://github.com/colemak1/mythras-character-forge/blob/pits-reports/reports/20261129-093226-e7bdfb1e.json) appeared in the export as `[Site bug]` with page, view and viewport. |
| AQ-2 | Export runs every 6 hours (12 AM, 6 AM, 12 PM, 6 PM Pacific) | owner, 2026-11-27 | — | `PASSED` | 0 | 2026-11-29 | GitHub Actions [run 46192631559](https://github.com/colemak1/mythras-character-forge/actions/runs/46192631559) used the winter cron at the Nov 28 noon Pacific slot. The job started at 1:38 PM PST and both Export and Commit and push completed successfully. |
| AQ-3 | Mobile Combat Companion v1 (Combat + Body tabs, physical & in-app dice, optional Rule Hints) | owner + Gemini, 2026-11-27 | 2 | `READY FOR LIVE TEST` | 0 | 2026-11-28 | Signed in, phone 390px: Play Mode → Companion; the spec's 5 "Done when" checks; then reload and confirm HP, AP and conditions kept; Keep screen on on a real phone (Severity 3 if the browser lacks it). |
| AQ-4 | The Pits finishing-blow choreography & end-of-fight left-elbow bend (reports 20261121-230211-ac7dcee2.json, 20261121-230341-0cd909f6.json) | pits-reports, 2026-11-21 | 2 | `PASSED` | 0 | 2026-11-29 | Desktop, deployed default stage: won two Local PvP bouts with a broadsword against a shortspear and a dagger. Both ended in Victory after an unopposed head strike. The free elbow stayed behind the shoulder in observed lowering and celebration poses. Owner preview in PR #398 remains separate. |
| AQ-5 | Pits/practice-combat parry damage block & missing explanation when damage leaks through a successful parry (reports 20261128-185542-dcd19d4e.json, 20261128-185529-01deb24d.json: "not sure why i took damage if the parry succeeded") | pits-reports, 2026-11-28 | 2 | `PASSED` | 0 | 2026-11-29 | Desktop, deployed Pits → Local PvP: successful Broadsword (Medium) parries vs Greatsword (Huge) and Battleaxe (2H) (Large) showed both weapons and Sizes, “Wounded through a parry”, and the no-block (5 − 0 = 5 HP lost) or half-block (10 − 5 = 5 HP lost) reason in the combat log and Result tray. Broadsword vs Broadsword still showed “Parried” (13 − 13 = 0 HP lost). |
| AQ-6 | The Pits: combine "Choose your fighter" and "Difficulty" into one setup page (20261128-180804-93c08182.json) | site idea, 2026-11-28 | — | `READY FOR LIVE TEST` | 0 | 2026-11-30 | Built (this PR, see CHANGELOG). Signed in, 390px and desktop: The Pits tab goes straight to "Set up your bout"; switch fighter, reload (pick kept), enter a Normal bout; Back leaves The Pits. |
| AQ-7 | Campaign view: replace "Total HP" with a compact hit-location body diagram (20261129-180228-dc38b231.json) | site idea, 2026-11-29 | — | `READY FOR LIVE TEST` | 0 | 2026-11-30 | Built (see CHANGELOG). Signed in, a campaign with a wounded character, 390px and desktop, light and dark: each party card shows the body figure instead of "HP x/y"; the wounded locations are shaded and named worst first; an unhurt character says "Unhurt"; damage in Play Mode shows on the card after a reload. |
| AQ-8 | Printed character sheet: leave in-session fields blank (experience rolls, current MP, current HP…) for pencil (20261128-181619-edbbb09b.json) | site idea, 2026-11-28 | — | `READY FOR LIVE TEST` | 0 | 2026-11-30 | Built (see CHANGELOG). Signed in, a character with experience rolls, a wound, spent MP and Fatigue in Play Mode: Sheet → Preview the printed sheet (and Print sheet to PDF): experience rolls, current HP, Used MP, pool current, Fatigue mark and weapon current HP are blank; Max HP, ringed MP maximum and weapon HP still printed. |
| AQ-9 | Campaign: track the session number and show it on the campaign view (20261128-181347-e04983c9.json) | site idea, 2026-11-28 | — | `READY FOR LIVE TEST` | 0 | 2026-11-30 | Built (see CHANGELOG); no migration (stored with the Home settings). Signed in as GM, 390px and desktop: campaign page → Start at session 1, Next session twice (shows Session 3), − once; reload keeps it; the campaign list, Party Board title and Home kicker show it; a player account sees "Session N" with no buttons; saving the Home page form keeps the number. |
| AQ-10 | Campaign: support co-GMs (20261128-180837-9d93f42d.json) | site idea, 2026-11-28 | — | `READY FOR LIVE TEST` | 0 | 2026-12-01 | Built (see CHANGELOG). **First run `supabase/migrations/20261201120000_campaign_co_gms.sql` in the SQL editor.** Then with an owner and two other accounts, 390px and desktop: owner Make co-GM on one; the co-GM sees GM Tools/Homebrew on the Party Board, edits Table notes and the session number, removes a player, but has no New code, Delete campaign or Make co-GM; owner Make player takes those away after a reload; a player and a co-GM can Leave (their characters stay in their library, unassigned). |
| AQ-11 | Character creation: Homeland dropdown (20 Sit'ota nations) + "Other" custom text box | owner, 2026-12-01 | — | `READY FOR LIVE TEST` | 0 | 2026-12-01 | Built (see CHANGELOG). Signed in, 390px and desktop: Concept step → Homeland lists the 20 nations + Other…; pick Valeshar, reload (kept); pick Other…, type a homeland, reload (Other… with the text kept); an older character with a free-text homeland shows it under Other…; Play Mode and Preview the printed sheet show the homeland. |
| AQ-12 | Secret psionics unlock & dreamlike UI (depends on AQ-11) | owner, 2026-12-01 | — | `READY FOR LIVE TEST` | 0 | 2026-12-01 | Built (see CHANGELOG). **First run `supabase/migrations/20261202120000_secret_psionics.sql`, then the owner (or Work, with the owner's phrase) runs `select private.set_secret_unlock_phrase('psionics','<phrase>');` — never record the phrase in a report.** Then with player B and GM A in one campaign plus player C, 390px and desktop, light and dark: B types a wrong text under Homeland Other… (saved as the homeland); B types the phrase ("Psionics awaken" shows, Homeland box stays empty, reload: not saved as homeland); Career step and Play Mode Spells tab show the Psionics card with the dream background; add a power, reload (kept); A opens B's character: read-only "GM only" card, no dream; C opens B's character: no Psionics anywhere. |
| AQ-13 | Built-in campaign messaging (1:1 DMs + group chats, member-only privacy, Realtime) | owner, 2026-12-01 | — | `READY FOR LIVE TEST` | 0 | 2026-12-02 | Built (see CHANGELOG). **First run `supabase/migrations/20261203120000_campaign_messaging.sql`.** Then owner GM A, co-GM, players B and C, 390px and desktop, light and dark: B → New message → C, both exchange messages live without reloading (C's unread badge shows, clears on opening); B creates a group with C, renames it, adds and removes the co-GM; A and the co-GM never see the B–C 1:1 in their panel; a player who leaves the campaign drops out of its chats; turn Wi-Fi off and on (or background the tab) on a phone, send meanwhile from the other account: the message appears on return. |
