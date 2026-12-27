# Which finishes does the schedule allow?

On the [published AL East table for 30 August 1996](https://www.cs.princeton.edu/courses/archive/fall11/cos226/assignments/baseball.html), a Detroit sweep leaves the club on 76 wins. New York, Baltimore, Boston and Toronto can take at most 1, 5, 7 and 13 additional wins respectively if Detroit is to finish first with favourable ties. Their mutual games assign 27 wins. Those four allowances sum to 26. One team must pass Detroit. A witness puts Detroit second, so the bound is tight.

The same source gives Philadelphia's four-team elimination example. Atlanta and New York play six times and can absorb only five wins between them. Both examples concern the win table alone. The standings and schedules are factual inputs. Outside counts for the historical table are games remaining less the internal row sums, respectively 7, 12, 17, 13 and 20. The six-team and completed-season examples are constructed.

A sports desk can check a proposed qualification claim before publishing it. This use case is motivated by published elimination problems. No newsroom adoption or user study is claimed. [Prior work on baseball elimination and clinching](https://hochbaum.ieor.berkeley.edu/html/pub/baseball.pdf) and the Princeton assignment motivate the comparison. A first-place elimination test settles one question. Here the output is a whole conditional table, an attainable result for every rank in a selected column, and two independently checkable bounds. No novelty claim about the underlying matching theorem.

## Model and proof

Let the target have B wins, R games remaining and exactly w more wins. A rival needs H = B + w + 1 wins to pass the target on favourable ties, or H = B + w on adverse ties. Its current wins and remaining games are b and r.

* To minimise rank, maximise the number of rivals staying below H. Each such rival can take at most H − 1 − b further **wins**. The target takes c = w wins.
* To maximise rank, maximise the number reaching H. Each can take at most b + r − H further **losses**. The target takes c = R − w losses.

Fix a proposed group. For each nonempty subset U of that group write I for games within U and g for games against the target. Whichever unit is used, U must receive at least

    I + max(0, g − c)

units. This must be at most the sum of its capacities. A negative individual capacity already fails the singleton test.

**Sufficiency.** Assign each game between constrained teams to one of its endpoints, the recipient of the unit. Give each endpoint as many slots as its capacity. Hall's condition on any collection of games follows by considering all games within the union of their endpoints. Without the target these require I slots. Including the target they require I + g slots and have c more slots available. These are exactly the two inequalities above. An unconstrained opponent can take the unit in every crossing game, including outside games. If the target is short, transfer more incident results to it until c is reached. This can only release other slots. Thus the bounds are sufficient with an exact target total. Integral augmenting paths in engine.mjs construct the two endpoint schedules.

**One pass for all w.** For a k-member subset let S sum the win capacities at w = 0 and A sum the loss capacities at w = 0. Rearrangement yields

    safe when w >= max(ceil((I-S)/k), ceil((I+g-S)/(k+1)))
    ahead when w <= min(floor((A-I)/k), floor((A+R-I-g)/(k+1)))

Propagate the maximum lower bound and minimum upper bound from each mask's immediate subsets. For each k keep a group with the smallest lower bound and one with the largest upper bound. Feasibility is hereditary, so the largest feasible sizes give best rank n − k and worst rank 1 + k, respectively. Both ranks are nonincreasing in w. Thresholds are the first columns that can or must make the cutoff. The mask pass uses O(n 2^(n−1)) work and O(2^(n−1) + n²) memory. It is exponential in team count. The 16-team cap limits that cost. The table takes O(n(R+1)) additional work. A requested proof adds two flows and another mask scan.

**Why every position between the endpoints is possible.** Change one game at a time from the best schedule towards the worst. For games involving the target, pair each extra target win with a change in the opposite direction. The counts match because w is fixed. Every step moves at most one rival up by one win and one down by one win. The number above the target therefore changes by at most one. Record the first visit to each rank, retaining the endpoint witnesses. This path need not be monotone. The examples are neither unique nor weighted by likelihood.

**How to challenge a result.** Give checker.py the trusted input, proof and selected w. It replays both schedules, recomputes every supplied obstruction and checks that all groups one larger than the attained size contain an obstruction. An improvement would require such a group. This check uses no planner code and requires no solver. It certifies only those two endpoint positions. It cannot certify whether the input is complete or historically correct. A whole-table byte comparison via the CLI detects changed exports but shares the planner implementation.

## Evidence and limitations

| Test | Workload | Observed result |
|---|---|---|
| Independent enumeration | Seed 941527, 720 distinct generated schedules with 2–8 teams, 13 edge inputs including four choices of target for one schedule, both tie policies | 282,596 individual outcome assignments, 6,366 conditional rows matched including the baseline and thresholds, 12,732 endpoint replays and 9,894 rank examples passed |
| Integer optimisation | 9 scenarios under both rules, including eight 12–16 team scenarios and the historical sweep | 36 endpoints matched. HiGHS used a 10 s limit per endpoint and zero relative gap target. Rounded variables, scores and dual bounds checked |
| Negative controls | Change a rank, allocate too many games, change totals, break proof coverage | Enumeration rejected 21 changes, integer comparison rejected 72 and checker tests rejected 28 across 320 certificates, including omission of one of 6,435 required blocks |
| Comparison | Seed 934672, 180 generated and four example inputs, 1,777 columns | Best improved in precision in 407 columns, worst in 328, neither changed in 1,062. Independent estimates wrongly left qualification open 76 times and missed a guarantee 54 times |
| Stress | Six 16-team cases, 64 games left per team, all 65 columns plus one audit and all its rank examples per case | 5.269–50.613 ms per case, process high-water RSS 48,036 KiB. Each passed the 5 s and 320 MiB limits |

The baseline allows each rival to attain its own lowest or highest possible score given w. For g meetings against the target those scores are b + max(0,g−w) and b + r − max(0,g−(R−w)). This is the singleton-only ablation. Both methods see the same fixtures and conditional columns with no search cutoff. Small enumerations recompute the independent extrema from actual outcomes. Comparison records store [best, worst, independent best, independent worst] in column order for every case. These constructed rows are correlated. Their disagreement counts do not estimate frequencies in professional sport. The simple baseline costs less work. There is no speedup claim.

Measurements in evidence/stress.json used one pinned logical CPU on Linux x86-64, AMD EPYC 9V74, Node.js 24.22.3 and a 192 MiB old-space limit. The timer starts after generating each case and stops after constructing rank schedules. It excludes startup, export, verification and rendering. RSS includes earlier cases in the same process. This is a single run with variable warm-up. Times and memory will vary.

Review exposed a boundary where a simulated win after 9,999 wins could invalidate a legal job, a caller mutation affecting later reports, visually ambiguous names and the rank axis scrolling out of view on phones. Regression tests exercise the revised total-win limit, copied data, name rules and a 65-column mobile chart. For each example matchup with games left, tests also compare each parent row with the union of the two possible winner branches.

## Reproduce

Run from a fresh checkout using runtime.lock versions. The CLI, checker and enumeration have no third-party runtime dependencies. The optional solver and browser tests require the pinned Python packages and Chromium on PATH. The original tests used a project virtual environment with matching installed packages. For a fresh one, install requirements before offline tests. CPU 0 must be available for the affinity commands. Substitute a permitted CPU if necessary.

```sh
set -eu
python3 -m venv ../verify-env
. ../verify-env/bin/activate
python -m pip install -r requirements.txt
out=$(mktemp -d)
node --test verify.mjs
node cli.mjs demo > "$out/demo.json"
cmp "$out/demo.json" evidence/demo.json
python -I -B check-cli.py
for name in oracle milp checker
do
  if [ "$name" = checker ]; then
    python -I -B checker.py --test > "$out/checker.json"
  else
    python -I -B "$name.py" > "$out/$name.json"
  fi
  cmp "$out/$name.json" "evidence/$name.json"
done
taskset -c 0 node --max-old-space-size=192 benchmark.mjs > "$out/comparison.json"
cmp "$out/comparison.json" evidence/comparison.json
taskset -c 0 node --max-old-space-size=192 benchmark.mjs --stress > "$out/stress.json"
python -B browser.py "$out/shots"
python -I -B release.py "$out/RankDugout.zip"
```

The browser test stages only the static allowlist at /rankdugout/ and checks four Chromium viewports from 320 to 1366 pixels wide. It checks reload, focus, language switching, labelled controls, slider and chart keys, rank replay, schedule changes, validation, offline imports and five downloads compared byte for byte with CLI output. It also checks resource digests, request destinations and console errors. Append `--live` with a fresh output folder for the published site. These are viewport simulations, with no physical device, screen reader or full accessibility conformance study.

## Rights and dependencies

Original project code and interface. All rights reserved. No separate open-source licence is granted. Factual inputs are identified above. No league marks, external imagery, third-party scripts, fonts, solver binaries or dependency trees are bundled. The static release uses system fonts and browser APIs. The command line uses Node standard modules. Optional verification tools remain subject to their own licences, including NumPy and SciPy (BSD-3-Clause and bundled component notices), HiGHS (MIT), Playwright (Apache-2.0), pyee (MIT), greenlet (MIT and PSF-2.0), typing_extensions (PSF-2.0) and Chromium's separate notices.
