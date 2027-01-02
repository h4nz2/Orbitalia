<!--
/review-all report template. Fill the slots, delete every comment and unused line.
Report file: every section below except the footer. Terminal: the title through the footer, without `Source:` lines, each low finding on one line, at most five of them, then "+<n> more low findings in the full report", each applied fix on one line, at most five, then "+<n> more applied fixes in the full report", and each settled decision on its two lines, at most ten, then "+<n> more decisions in the full report".
- Say each thing once: describe an item where it belongs, then refer to it only by its id.
- Omit what is empty: no section, group, line or segment without content, and never `none` as a placeholder (a status such as a phase's `none` under Commits or `no ledger` is not one). The only empty states printed are `no findings` and `no ticket — reviewed against the diff only`. A phase that was resumed and then completed is not a failure and is not mentioned.
- Tags mark exceptions only: `T<n>`, `T<n> · as the ticket asks`, `pre-existing`, `introduced by standards fix`, `introduced by tests fix`, `introduced by review fix`, `follows <standard>`, `was <previous id>`, `downgraded from <severity>`, `unverified`, `left to you: <why>`, `left to you: D<n>`, `fixable`. Which lanes found a finding and that the verifier confirmed it is the normal case: it lives on the `Source:` line.
- Assign ids when the last round is done: C1…, H1…, M1…, L1… in sorted order (severity, then path) over the findings that remain; A1… in the order applied; S1… in the order settled; D1… and F1… in the order listed.
- The report is pasted into issue comments and pull request descriptions as is: locations as `path:line` in backticks, never a link; neutral wording, no persona. Nothing follows the footer: no question, offer or recap. A question for the user is a D<n>, which SKILL.md step 11 asks with AskUserQuestion when the session has it; everything else the run decided itself, and says so as an S<n>.
-->
# Review — <branch>

**Verdict: ready to land**< — no suites run>
**Verdict: not yet** — <blocker ids>< · suite red (<id>)>< · no suites run>
<!-- Print one of the two. ready to land only when no critical or high finding remains other than `pre-existing` ones, no T<n> is missing or partial, every command in SUITES_RUN is green, and no F<n> exists. Otherwise list every blocker by id: C<n>, H<n>, missing or partial T<n>, F<n>. A red suite names the finding that explains it; one that no finding explains is an F<n> with its failure. An open D<n> blocks only through the finding or the T<n> it is about. "no suites run" marks an empty SUITES_RUN. -->

`<branch>` at `<HEAD_SHA>` against `<BASE_REF>` · <FILE_COUNT> files · <ticket <id>: <d>/<n> delivered | no ticket> · <N> findings (<c> critical, <h> high, <m> medium, <l> low)< · <r> refuted> · <<<S> standards fixes | standards: nothing to check> · <T> test changes | fix phases skipped>< · <A> review fixes applied>< · <s> decided for you>< · <q> to decide>< · skipped: <lane>, …>< · since the last review: <k> resolved>
<!-- HEAD_SHA: the last value commit-phase or preflight printed; scripts read the reviewed commit from this line, so keep its shape. FILE_COUNT and the skipped lanes are round 1's; N counts the findings that remain, never the applied ones. Name only non-zero severities. `standards: nothing to check` when the standards phase found no standard for any changed file: that is not a clean bill. T counts every change line of the tests report: structural fixes, tests added and tests removed. Skipped: only when step 5 skipped a lane. -->

Next steps
1. <step>
<!-- In this order: blockers, the one that unblocks most first ("Fix H1 — turns `<test file>` green"; an F<n> gives its fix) · "Decide D1–D<n>", naming the findings each one settles; a finding tagged `left to you: D<n>` appears in no other step · "Open an issue for the pre-existing <ids>: not this branch's" · "Medium findings M1–M<n>: fix now or open an issue for them" · with no ticket found, "Re-run with --ticket <url> if the branch has one" · "Findings tagged `fixable`: fix them, or re-run without --review-only so the review looks again and applies what still qualifies" · with SECURITY_NOTE set, "Run /security-review: <the paths> changed, and this review has no security lane" · when the ux or the screen lane reported a finding or a `ui` requirement exists, and no e2e command is in SUITES_RUN, "Run `pnpm test:e2e` for what changed on screen: the review is static", and where the screen lane ran, in its place, "Run `pnpm test:e2e` for the flows that changed: the screen lane looked at <n> states and does not click through flows" · when ready, last: "Land the branch", with "the run's own commits: <every commit the run made, in order>" when it made any. -->

## Ticket coverage
<title> · <source>
- T<n> · <requirement> · <partial: <what is missing> | missing | unassessed>

Questions for the ticket owner
- <what the ticket leaves open>< — <what the branch decided>>
<!-- Only what is not covered or not clear: every T<n> that is partial, missing or unassessed, and the ticket's ambiguities as questions. A delivered T<n> is never listed, the summary line counts it, and neither are the ticket's non-goals. With every T<n> delivered and no question, omit the section. Without a ticket, the whole section is the line "no ticket — reviewed against the diff only". Add what the branch decided to a question only when a finding or a delivered requirement shows it. -->

## Needs your decision
D<n> · <what to decide, one line, without the options>
<`path:line` · ><what no source settles>
- <a|b|c> · <option> — <what it settles or costs>
<!-- Only what nothing settled: each `ask` of the decider, each unassessed T<n>, and each finding tagged `as the ticket asks`. Several sources of one question make one D<n> with the options of all. No source prefix.
Options: 1–3 concrete ways to settle it, lettered so the user answers "D2b". An `ask`: its `options:`. An unassessed T<n>: check it by hand, or drop it from the issue. A finding `as the ticket asks`: keep what the issue asks for, or apply the finding's fix and correct the issue. Name a finding that bears on an option by id.
No option is recommended: had a source preferred one, the run would have decided. -->

## Decided for you
The run settled these itself. Overrule one by its id: `S2: <what you want instead>`.

S<n> · <what was open, one line> → <what the run decided>
<`path:line` · >because: <the source, checkable in one step> · alternative: <the option set aside> — <why not>< · <applied: A<n> | not applied: <why>>>
<!-- Every choice the run made where another was possible, in this order: its own steps (uncommitted work put away as a `wip:` commit, dependencies installed, and any choice of yours the owner might overrule), each `decided:` line of the fix phases, the tests the fix phases removed, then the decider's `apply` and `keep` decisions. One S<n> each; decisions that are halves of one question share one. No source prefix. A line that records no choice the owner could want to overrule — a routine of craft, or "left as it was" where nobody proposed a change — is not an S<n>: it stays in the file tier, under Fixes.
Removed tests are one S<n>, "Accepted the <k> tests the tests phase removed", because: the rule of the testing standard each fell under, alternative: "restore them from `<MERGE_BASE>`"; the file tier adds one numbered line per test file: `<test path>` · <what was removed> — <the rule>.
A `keep` has no outcome segment: nothing changed. `not applied`: --review-only, no fix round left, or the fixer's `blocked:` reason.
The decision line says what the run did, in the past tense; the alternative is the one real other option, never a strawman. -->

<n> standards questions (ambiguous, contradicts, gap) are logged in `<LEDGER>` for `/improve-standards`.
<!-- n = ambiguous + contradicts + gap in SIGNALS; never list them. Printed only when n is above 0. -->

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
The run changed the branch itself here: `git show <sha>`< and `git show <sha>`> shows it, and `git revert <sha>` undoes a round, until the landing squashes the branch.
- A<n> · <kind> · <title> · `<path:line>`< · <T<n> | closes T<n>>>< · S<n>>< · round <r>>
  Was: <severity> · <what was wrong> → <what the fix changed>
<!-- One A<n> per fix the fixer applied, at whatever severity, with the location check-lines last printed for it. `S<n>` names the decision that shaped the fix, when the decider did. A test written for a fix's `test:` is part of that A<n>: its `Was:` line ends "· test added: <the case>". A `blocked (other group):` fix reads "A<n> · <standards | tests> · <what was done> · `<path>`", and a test written for an `untested:` line "A<n> · tests · test added: <the case> · `<test path>`". `closes T<n>`: the requirement was partial or missing until this fix, no standing finding cites it any more, and no reviewer assessed it again. `round <r>` only when two fix rounds ran. The `Was:` line is file only. -->

## Left to the author
- `<path:line>` · <the change not made> — <why it is work, not a choice>
<!-- Each `blocked:` or `decider change:` line that the decider left or the fixer could not apply. A finding left to the author stays under Findings, tagged. -->

## Untested
- `<path>` · <what is not covered>< · left to you: <why>>
<!-- Only the `untested:` lines the run did not close, with the fixer's reason where it tried. A case a decision or a finding names is not repeated here. `untested (standard):` lines are file only, under Left untested on purpose. -->

## Phase failures
- F<n> · <phase> · <what failed>< · fix: <how>>
<!-- Every F<n> the run recorded, with its error; a failed ticket fetch keeps its install or login fix, a tamper mismatch its output, and as its fix to undo or commit the stray edits. -->

Commits: <the wip commit if the run made one, standards, tests, fold, then each fix round, in order, joined by " · ": `<sha> <message>` | <phase>: none | <phase>: not committed (F<n>)>
Checks (the unit suite and the touched e2e specs, never the whole e2e suite): <g>/<n> green< · red: `<command>` (<id>)>
Full report: [<REPORT>](<REPORT>)
Pictures: <SCREENS_DIR>
Working tree: <n> uncommitted paths, listed in the full report
<!-- Footer: terminal only. Full report: the one link in the report, so the editor opens the file on click. Commits under --review-only: the fold only. Checks: every suite and lint command in SUITES_RUN; no line when it is empty. Pictures: only when the screen lane ran. Working tree: only when `git status --porcelain -- ':/' ':(top,exclude)agent-os/reviews'` prints anything. Everything below is file only. -->

## Since the last review
- <previous id> · <its title> · <fixed | no longer applies: <why>>

## Fixes (counts only)
- Commits: <as in the footer>
- Standards: <<n> fixes · <standard> <n>, … | nothing to check: <the phase's reason>>
- Tests: <n> changes · structure <n> · coverage <n> · native-behaviour <n> · isolation <n> · naming <n> · placement <n> · <a> tests added · <r> removed
- Review fixes: <a> applied in <r> fix rounds (<c> critical, <h> high, <m> medium, <l> low) · <b> blocked by the fixer · <f> fixable, not applied
- Decisions: <s> made by the run · <sa> applied, <sk> kept, <sn> not applied · <q> asked · <v> left to the author
- Commands: `<command>` <green | red (<id>)>, …
- Ledger: <`<LEDGER>` · <FOLDED> run files folded · slip <n> · ambiguous <n> · gap <n> · contradicts <n> | no ledger>

## Left untested on purpose
- `<path>` · <the case> — <the standard's rule>
<!-- Every `untested (standard):` line: a standard says the case needs no test, so nobody has to act on it. -->

## What's solid
- <lane | combined>: <its Solid line, as given, without a line number a later fix commit moved>

## Coverage
- <lane>: <skipped — <reason from step 5> | all files | all files except: not in scope `<path|glob>` (<why>), unread `<path|glob>` (<why>) | uncovered (F<n>)>< · <s> suppressed>< · <net: -<N> lines, -<D> dependencies possible, as the lane counted before the verifier | Lean already.>>
- screen: <n> states, <m> shots · before: <<k> | missing (<BEFORE_MISSING>)>< · failed: `<shot>` (<why>), …>< · unread: `<shot>` (<why>), …>< · not pictured: <plan line> (<why>), …>< · round <r>: <m> shots again>
- decider: <<k> points · <a> apply, <kp> keep, <lv> leave, <q> ask | skipped — nothing open>
- verifier: <k> checked · <c> confirmed, <d> downgraded, <r> refuted, <u> unverified< · <p> unverified candidates confirmed> | skipped — no findings
- rounds: <n> reviews< · round <k> re-read <f> files, via <lanes>>
<!-- One line per lane, after a combined review too: it repeats what the one reviewer gave. screen: this line takes the place of the lane's line when the lane ran. n, m and k: SCREENS and the succeeded shots of SHOTS_AFTER and SHOTS_BEFORE; failed: the after shots of the FAILED lines; not pictured: the WARN lines. -->

## Dropped
- `<path:line>` (<lane>) · <merged into `<path:line>` | merged with the <lane> finding on the same line | overruled by `<path:line>` | no path:line | no evidence | unknown severity <x> | unknown kind <x> | stale line | quote not at line | refuted: <reason>>

## Working tree
```
<the final `git status --porcelain -- ':/' ':(top,exclude)agent-os/reviews'`>
```
