# UI fix plan status

Reviewer: agy, model `gemini-4-neon-high`. Three rounds on 2027-01-01. Round 1 findings and fix plan: [round-1.md](round-1.md). Round 2: [round-2.md](round-2.md), with 0 open critical and 0 open high findings.

Round 3: [round-3.md](round-3.md), on the version with the round 2 fixes, with 0 open critical, 0 high, 4 medium (UI-17, UI-25, UI-26, UI-27) and 1 low (UI-24).

These five items were fixed after round 3 and checked on the VM, not by a fourth review.

| ID | Status | Note |
|---|---|---|
| UI-01 | fixed |  |
| UI-02 | fixed |  |
| UI-03 | fixed | Windowed list: at most 100 of 19376 rows mounted; one focus step 27 ms, before 60 to 115 ms |
| UI-04 | fixed |  |
| UI-05 | fixed |  |
| UI-06 | fixed |  |
| UI-07 | fixed | X jumps to the end of long lists |
| UI-08 | fixed |  |
| UI-09 | fixed |  |
| UI-10 | fixed |  |
| UI-11 | fixed | Round 2: progress bar scale corrected |
| UI-12 | fixed |  |
| UI-13 | fixed |  |
| UI-14 | fixed |  |
| UI-15 | fixed |  |
| UI-16 | fixed |  |
| UI-17 | fixed | Round 3: the backend now returns app names, so the updates list shows them before the package list is loaded |
| UI-18 | fixed |  |
| UI-19 | fixed |  |
| UI-20 | fixed |  |
| UI-21 | fixed |  |
| UI-22 | fixed | Found in round 2 |
| UI-23 | fixed | Found in round 2 |
| UI-24 | fixed | Found in round 2. Round 3: focus also stays after a second failed retry |
| UI-25 | fixed | Found in round 3. A progress bar replaces the oversized spinner |
| UI-26 | fixed | Found in round 3. The status stays above the scrolling part of Advanced |
| UI-27 | fixed | Found in round 3. One shared hook returns focus after a job on Settings, Browse and Advanced |
