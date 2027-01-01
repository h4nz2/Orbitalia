<!--
/review-all report template. Fill the slots, delete every comment and unused line.
Report file: every section below except the footer. Terminal: the title through the footer, without `Source:` lines, each low finding on one line, at most five of them, then "+<n> more low findings in the full report", and each applied fix on one line, at most five, then "+<n> more applied fixes in the full report".
- Say each thing once: describe an item where it belongs, then refer to it only by its id.
- Omit what is empty: no section, group, line or segment without content, and never `none` as a placeholder (a status such as a phase's `none` under Commits or `no ledger` is not one). The only empty states printed are `no findings` and `no ticket — reviewed against the diff only`. A phase that was resumed and then completed is not a failure and is not mentioned.
- Tags mark exceptions only: `T<n>`, `T<n> · as the ticket asks`, `pre-existing`, `introduced by standards fix`, `introduced by tests fix`, `introduced by review fix`, `follows <standard>`, `was <previous id>`, `downgraded from <severity>`, `unverified`, `left to you: <why>`, `fixable`. Which lanes found a finding and that the verifier confirmed it is the normal case: it lives on the `Source:` line.
- Assign ids when the last round is done: C1…, H1…, M1…, L1… in sorted order (severity, then path) over the findings that remain; A1… in the order applied; D1… and F1… in the order listed.
- The report is pasted into issue comments and pull request descriptions as is: locations as `path:line` in backticks, never a link; neutral wording, no persona. Nothing follows the footer: no question, offer or recap. A question for the user is a D<n>, which SKILL.md step 10 asks with AskUserQuestion when the session has it.
-->
# Review — <branch>

**Verdict: ready to land**< — no suites run>
**Verdict: not yet** — <blocker ids>< · suite red (<id>)>< · no suites run>
<!-- Print one of the two. ready to land only when no critical or high finding remains, no T<n> is missing or partial, every command in SUITES_RUN is green, and no F<n> exists. Otherwise list every blocker by id: C<n>, H<n>, missing or partial T<n>, F<n>. A red suite names the finding that explains it, else its D<n>. "no suites run" marks an empty SUITES_RUN. -->

`<branch>` at `<HEAD_SHA>` against `<BASE_REF>` · <FILE_COUNT> files · <ticket <id>: <d>/<n> delivered | no ticket> · <N> findings (<c> critical, <h> high, <m> medium, <l> low)< · <r> refuted> · <<<S> standards fixes | standards: nothing to check> · <T> test changes | fix phases skipped>< · <A> review fixes applied>< · skipped: <lane>, …>< · since the last review: <k> resolved>
<!-- HEAD_SHA: the last value commit-phase or preflight printed; scripts read the reviewed commit from this line, so keep its shape. FILE_COUNT and the skipped lanes are round 1's; N counts the findings that remain, never the applied ones. Name only non-zero severities. `standards: nothing to check` when the standards phase found no standard for any changed file: that is not a clean bill. T counts every change line of the tests report: structural fixes, tests added and tests removed. Skipped: only when step 5 skipped a lane. -->

Next steps
1. <step>
<!-- In this order: blockers, the one that unblocks most first ("Fix H1 — turns `<test file>` green"; an F<n> gives its fix) · "Decide D1–D<n>" · "Medium findings M1–M<n>: fix now or open an issue for them" · with no ticket found, "Re-run with --ticket <url> if the branch has one" · "Findings tagged `fixable`: fix them, or re-run without --review-only so the review looks again and applies what still qualifies" · with SECURITY_NOTE set, "Run /security-review: <the paths> changed, and this review has no security lane" · "Run `pnpm test:e2e` for what changed on screen: the review is static" when a `ux` finding or a `ui` requirement exists and no e2e command is in SUITES_RUN · when ready, last: "Read this run's fix commits and the diff, then land the branch", naming the commits that hold A1–A<n>, or "Read the diff, then land the branch" when the run committed no fix. The verdict is a pre-read, never a substitute for that read. -->

## Ticket coverage
<title> · <source>
- T<n> · <requirement> · <partial: <what is missing> | missing | unassessed>

Questions for the ticket owner
- <what the ticket leaves open>< — <what the branch decided>>
<!-- Only what is not covered or not clear: every T<n> that is partial, missing or unassessed, and the ticket's ambiguities as questions. A delivered T<n> is never listed, the summary line counts it, and neither are the ticket's non-goals. With every T<n> delivered and no question, omit the section. Without a ticket, the whole section is the line "no ticket — reviewed against the diff only". Add what the branch decided to a question only when a finding or a delivered requirement shows it. -->

## Needs your decision
D<n> · <what to decide, one line, without the options>
<`path:line` · ><reason>
- <a|b|c> · <option> — <what it settles or costs>< · recommended: <why>>

D<n> · Accept the <k> tests the fix phases removed
1. `<test path>` · <what was removed> — <the phase's reason>< · <finding id>>
- <a|b|c> · <option> — <what it settles or costs>< · recommended: <why>>
<!-- Only what changes the branch and needs a human: each `blocked:` line from the fix reports that step 8 did not apply (one that names a defect a finding already names is left out, unless its options go beyond that finding's fix: the finding says it once; and several sources of one question, such as a `blocked:` line and an `intended:` finding, make one D<n> with the options of all), each unassessed T<n>, each red suite no finding explains, each finding tagged `intended:`, and last one decision for every test or example the fix phases removed, one numbered line per test file so the user can name them. No source prefix. Open test gaps go to Untested.
Options: 1–3 concrete ways to settle it, lettered so the user answers "D2b". A `blocked:` line: its `options:`, else what its reason implies. Removed tests: accept all, restore the numbers a finding bears on, or restore all, from `<MERGE_BASE>`. An unassessed T<n>: check it by hand, or ask the ticket owner to drop it. A red suite: run it and fix the failure, or run it on `<BASE_REF>` and, if red there too, open an issue for it as pre-existing. An `intended:` finding: keep it, as <where> documents, or apply its fix. Name a finding that bears on an option by id.
Recommended: by default none; the user decides. Tag one option, put first, only when confidence is very high: a finding the verifier confirmed makes the other options wrong, or the fix report recommends it for a fact it checked (a library lacks the feature, a test covers the case). A guess, a preference, an `unverified` or downgraded finding, or any source pointing the other way means no recommendation. The reason is that fact or finding id, checkable in one step. -->

<n> standards questions (ambiguous, contradicts, gap) are logged in `<LEDGER>` for `/improve-standards`.
<!-- n = ambiguous + contradicts + gap in SIGNALS; never list them. Printed only with decisions. -->

## Findings
Nothing here has been applied.

### Critical
**C<n> · <kind> · <title>**
`<path:line>`< · also at `<path:line>`, …>< · <tags>>
Why: <what is wrong and what it causes, one or two sentences>
Fix: <the smallest concrete fix; code in backticks>< (verifier: <why the fix falls short>)>
Source: via <lanes, comma-separated> · evidence: <second source> · verifier: <confirmed | downgraded | unverified>< — <a fact the verifier added, in a few words>>
<!-- Groups: Critical, High, Medium, Low. Title: at most eight words, naming the defect, not the file. A complexity tag such as `shrink:` opens Why. In the terminal a low is one line: L<n> · <kind> · <title> · `path:line`< · <tags>>. With no findings, the section is the line "no findings". -->

## Applied
The run changed the branch itself here. Read `git show <sha>`< and `git show <sha>`> before the branch lands; `git revert <sha>` undoes a round, until the landing squashes the branch.
- A<n> · <kind> · <title> · `<path:line>`< · <T<n> | closes T<n>>>< · round <r>>
  Was: <severity> · <what was wrong> → <what the fix changed>
<!-- One A<n> per fix the fixer applied, with the location check-lines last printed for it. A `blocked (other group):` fix reads "A<n> · <standards | tests> · <what was done> · `<path>`", and a test written for an `untested:` line "A<n> · tests · test added: <the case> · `<test path>`". `closes T<n>`: the requirement was partial or missing until this fix, no standing finding cites it any more, and no reviewer assessed it again. `round <r>` only when two fix rounds ran. The `Was:` line is file only. -->

## Untested
- `<path>` · <what is not covered>< · left to you: <why>>
<!-- Only the `untested:` lines the run did not close, with the fixer's reason where it tried. A case a decision or a finding names is not repeated here. `untested (standard):` lines are file only, under Left untested on purpose. -->

## Phase failures
- F<n> · <phase> · <what failed>< · fix: <how>>
<!-- Every F<n> the run recorded, with its error; a failed ticket fetch keeps its install or login fix, a tamper mismatch its output. -->

Commits: <standards, tests, fold, then each fix round, in order, joined by " · ": `<sha> <message>` | <phase>: none | <phase>: not committed (F<n>)>
Checks (the unit suite and the touched e2e specs, never the whole e2e suite): <g>/<n> green< · red: `<command>` (<id>)>
Full report: [<REPORT>](<REPORT>)
Working tree: <n> uncommitted paths, listed in the full report
<!-- Footer: terminal only. Full report: the one link in the report, so the editor opens the file on click. Commits under --review-only: the fold only. Checks: every suite and lint command in SUITES_RUN; no line when it is empty. Working tree: only when `git status --porcelain -- ':/' ':(top,exclude)agent-os/reviews'` prints anything. Everything below is file only. -->

## Since the last review
- <previous id> · <its title> · <fixed | no longer applies: <why>>

## Fixes (counts only)
- Commits: <as in the footer>
- Standards: <<n> fixes · <standard> <n>, … | nothing to check: <the phase's reason>>
- Tests: <n> changes · structure <n> · coverage <n> · native-behaviour <n> · isolation <n> · naming <n> · placement <n> · <a> tests added · <r> removed
- Review fixes: <a> applied in <r> fix rounds · <v> left to you by the verifier · <b> blocked by the fixer · <d> downgraded, never applied · <f> fixable, not applied
- Commands: `<command>` <green | red (<id>)>, …
- Ledger: <`<LEDGER>` · <FOLDED> run files folded · slip <n> · ambiguous <n> · gap <n> · contradicts <n> | no ledger>

## Left untested on purpose
- `<path>` · <the case> — <the standard's rule>
<!-- Every `untested (standard):` line: a standard says the case needs no test, so nobody has to act on it. -->

## What's solid
- <lane>: <its Solid line, as given, without a line number a later fix commit moved>

## Coverage
- <lane>: <skipped — <reason from step 5> | all files | all files except: not in scope `<path|glob>` (<why>), unread `<path|glob>` (<why>) | uncovered (F<n>)>< · <s> suppressed>< · <net: -<N> lines, -<D> dependencies possible, as the lane counted before the verifier | Lean already.>>
- verifier: <k> checked · <c> confirmed, <d> downgraded, <r> refuted, <u> unverified< · <p> unverified candidates confirmed> | skipped — no findings
- rounds: <n> reviews< · round <k> re-read <f> files, via <lanes>>

## Dropped
- `<path:line>` (<lane>) · <merged into `<path:line>` | merged with the <lane> finding on the same line | overruled by `<path:line>` | no path:line | no evidence | unknown severity <x> | unknown kind <x> | stale line | quote not at line | refuted: <reason>>

## Working tree
```
<the final `git status --porcelain -- ':/' ':(top,exclude)agent-os/reviews'`>
```
