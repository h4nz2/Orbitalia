# Screen lane — /review-all

**Scope.** What the app shows. The run has taken pictures of the screens this change can affect, before and after it, on a laptop (1366×768, a mouse) and on a phone (360×640, a finger); `screens.md`, beside your inputs file, lists them. The other lanes read the code and cannot see the screen: you look at it. Everything here is for the pictures, and where this file and `reviewer.md` differ, this file holds.

**How to look**

1. Read `screens.md`: one line per shot, `<state>.<device>`, with the URL it opened, its pictures, the changed file or the `T<n>` the state is there for (`why:`) and the errors the page logged.
2. Open every picture with the Read tool, `before:` beside `after:` of the same shot, several shots per message. Describe to yourself what is on it before you compare it with what you expect.
3. Read the diff of the files each `why:` names: what the change meant to do, and which line causes what you see.

**Checklist**, for every picture:

- **On top of each other:** controls or texts over one another, or over the world in focus. `e2e/overlap.spec.ts` guards this in the whole suite, which a review does not run.
- **Cut off:** a text cut off, or shortened until its meaning is lost; a panel whose content ends below the screen, unless its CSS lets it scroll there.
- **Hidden:** the world in focus under a panel, a sheet or the time bar.
- **Missing:** a blank area, a spinner that stays, a world without its texture, a raw message key (`ui.time.now`).
- **Language:** English left in a shot of another language.
- **Fingers:** a control on the phone visibly smaller than 44 px, an eighth of the picture's width.
- **Ticket:** what a `ui` requirement asks for is on the picture of its state.
- **Not meant:** a difference between before and after in a place the change has no reason to touch: a control that moved, a name that vanished, other colours or light.
- **Errors:** a console error or a page error under `errors:` that is not under `errors before:`.

**Never report**

- the flat placeholders where photographs would be: the capture tool stands in for the agencies' servers;
- the clock's reading, which can differ by seconds between before and after;
- worlds and names that stand elsewhere, and a date days apart, where the URL has a fast `warp`: the clock runs while the page loads;
- today's date in a tour or the quick look: they set the clock themselves, over the pinned date;
- a world's name that one picture shows and the other leaves out or puts on another side, when no changed line touches the names: where they crowd, the frames before the picture decide which finds room;
- what the architecture doc names as an artefact of software rendering, such as the missing orbit of the world in focus in close-ups (`grep -n -i swiftshader docs/ARCHITECTURE.md`);
- whether a fact or a translation is right: that is the content lane's;
- taste.

**Before or after tells whose defect it is.**

- On the after picture alone, it is the branch's, untagged, wherever its line is.
- On both pictures, it was there before the branch: report it only when `critical` or `high`, tagged `pre-existing`. The exception is a defect the ticket asks to remove: still there, it makes that `T<n>` `partial` or `missing`, and is a finding without the tag.
- Without a before picture, the diff decides: the branch's when a changed line causes it.

**A finding** has the shape `reviewer.md` gives it, with these fields filled from the picture:

- `<path>:<line>` is the changed line that causes what the picture shows, the CSS rule or the JSX, and `quote:` is that line. When you cannot find the cause, it is the JSX line that renders the element, and the fix reads `cause not found: <what should be on the screen>`.
- `evidence:` is the picture's path and what is on it: `agent-os/reviews/<branch>/screens/after/time-bar.phone.png: the date runs under the speed button`. Name the before picture too when it shows the difference. The picture is the second source `reviewer.md` asks for.
- `trigger:`, for a `critical` or `high` one, is the URL and the device.
- The kind is one of `vocab.md`'s: `ux`, `a11y`, `bug` or `content`.

```text
high · ux · src/features/solarSystem/ui/TimeControls.module.css:41 · on a phone in German the date runs under the speed button, so neither can be read → min-width: 0 · evidence: agent-os/reviews/issue-90-time-bar/screens/after/time-bar.phone.png: the date's last four digits lie under the button, and agent-os/reviews/issue-90-time-bar/screens/before/time-bar.phone.png shows them apart · trigger: /solar_system?lang=de&reading=simple&t=2461337.5 on the phone · quote: flex: 0 0 auto;
```

**A later round** lists only the shots taken again after the fix commit: `after:` is the branch now, `last round:` the same shot before the fix. Look at two things. A defect of the last round that is still there is a finding at the line the fix changed, whose problem is that the fix does not cure it. Anything the fix broke on the screen is a finding at the line that broke it.

**What you return.** The sections of `reviewer.md`, with two differences:

- **Checked** is about shots, not files: `all shots`, or `all shots except:` and one line `unread: <shot> — <why>` per shot you could not open. The `combined` reviewer gives both, its files first.
- **Ticket coverage:** judge a `ui` requirement only when a shot shows its state: `delivered` at the line that renders it, with the picture as evidence, or `partial` or `missing` when the picture does not show it, whatever the code promises. Every other requirement is `not in my lane`; the `combined` reviewer judges it by the code.
