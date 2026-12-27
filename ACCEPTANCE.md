# Release gates

* For every exact number of new target wins in an all-games-played, no-draw table, compute best and worst positions. Both target-favoured and target-adverse ties. Include games outside this table. Show thresholds for a chosen top K, two possible completions and verifiable reasons no completion beats either endpoint. No probabilities or claims about league-specific rules.
* Match historical published first-place elimination and a four-team counterexample. Compare every row against exhaustive enumeration in at least 600 generated small cases. Check at least 8 larger scenarios via independent integer optimisation. Reject manipulated results, schedules and proof gaps. Distinguish malformed data from an impossible finish.
* Compare with independent win ceilings and floors using the same inputs in at least 120 leagues. Retain ties and counterexamples. Full 16-team tables with up to 64 games left per team, all win totals, six single-CPU cases. Each under 5 s with peak process RSS under 320 MiB including one selected proof.
* CLI and browser with local fixtures, editable scenarios, two languages, keyboard, offline input, file downloads, four viewport sizes and project subpath. Verify asset contents, console and clean source recovery. Inspect rights, history and release separately.

Additional product gate. Give a valid outcome at every intermediate rank for the selected win count. Check that no rank is skipped against full enumeration and replay every construction.
