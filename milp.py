"""Cross-check selected ranks with a direct integer programme over match outcomes.

Neither construction of the constraints nor scoring uses the planner's rank or
certificate algorithms. SciPy/HiGHS is needed only for verification.
"""
from copy import deepcopy
from itertools import combinations
import json
from pathlib import Path
import subprocess

import numpy as np
from scipy.optimize import Bounds, LinearConstraint, milp


ROOT = Path(__file__).resolve().parent


def require(ok, detail):
    if not ok:
        raise AssertionError(detail)


def league(scores, outside, matches, target, places):
    teams = [dict(name='T' + str(i), wins=w, other=outside[i]) for i, w in enumerate(scores)]
    games = [[i, j, k] for i, j in combinations(range(len(scores)), 2)
             if (k := matches(i, j))]
    return dict(teams=teams, games=games, target=target, places=places)


def examples():
    # The published division is the only historical fixture. The other tables
    # test different sources of dependence between rival scores.
    east = json.loads((ROOT / 'examples/east.json').read_text(encoding='utf8'))
    detroit = next(i for i, t in enumerate(east['teams']) if t['wins'] == 49)
    east.update(target=detroit, places=1)
    yield 'detroit-sweep', east, 27

    # Maximum number of pairs and maximum games left for each team.
    dense = league([80 + (i * 7 % 19) for i in range(16)], [4]*16,
                   lambda i, j: 4, 4, 4)
    yield 'dense-low', dense, 25
    yield 'dense-high', dense, 39

    # All 64 decisions for the central club allocate their complements to leaves.
    star = league([68] + [96 + i % 5 for i in range(15)], [0]*16,
                  lambda i, j: (4 + int(j <= 4)) if i == 0 else 0, 0, 6)
    yield 'shared-hub', star, 32

    # Five isolated triangles, and a target playing only outside opponents.
    pools = league([70 + i % 3 for i in range(15)] + [44], [0]*15 + [64],
                   lambda i, j: 6 if i//3 == j//3 else 0, 15, 8)
    yield 'independent-pools', pools, 33

    # One 64-game series per pair. Final totals can reach the maximum allowed score.
    pairs = league([9999 - i % 4 for i in range(16)], [0]*16,
                   lambda i, j: 64 if i//2 == j//2 else 0, 9, 8)
    yield 'high-totals', pairs, 32

    # The target has completed its season. The rival cycle is still live.
    cycle = league([54]*12 + [64], [0]*13,
                   lambda i, j: 10 if j < 12 and j-i in (1, 11) else 0, 12, 3)
    yield 'idle-target', cycle, 0

    # A depleted schedule with some opponents already ahead or unable to catch up.
    depleted = league([i*6 for i in range(12)], [i % 3 for i in range(12)],
                      lambda i, j: 3 if (i+j) % 4 == 1 else 0, 5, 5)
    yield 'no-new-wins', depleted, 0
    yield 'all-new-wins', depleted, sum(c for i,j,c in depleted['games'] if 5 in (i,j)) + 2


def score(spec, wins, series, outside):
    teams = spec['teams']
    target = spec['target']
    require(len(series) == len(spec['games']) and len(outside) == len(teams), 'length')
    totals = []
    for t, n in zip(teams, outside):
        require(type(n) is int and 0 <= n <= t['other'], 'outside bounds')
        totals.append(t['wins'] + n)
    for (i, j, count), n in zip(spec['games'], series):
        require(type(n) is int and 0 <= n <= count, 'series bounds')
        totals[i] += n
        totals[j] += count - n
    require(totals[target] == teams[target]['wins'] + wins, 'incorrect target wins')
    outrank = []
    for i, total in enumerate(totals):
        if i != target:
            outrank.append(int(total > totals[target] or
                               (total == totals[target] and spec['ties'] == 'against')))
    return totals, outrank


def solve(spec, wins, sign):
    teams, games, t = spec['teams'], spec['games'], spec['target']
    n, m = len(teams), len(games)
    rivals = [i for i in range(n) if i != t]
    # Variable order: first-listed side's wins per series, outside wins by
    # team, then binary indicators z_j for the rivals finishing ahead.
    upper = np.array([k for _, _, k in games] + [p['other'] for p in teams] + [1]*(n-1))
    floor = np.array([p['wins'] for p in teams])
    ceiling = floor + upper[m:m+n]
    offset = floor.copy()
    delta = np.zeros((n, len(upper)), dtype=int)
    for col, (i, j, count) in enumerate(games):
        delta[i, col], delta[j, col] = 1, -1
        offset[j] += count
        ceiling[i] += count
        ceiling[j] += count
    for i in range(n):
        delta[i, m+i] = 1
    require(np.max(ceiling - floor) <= 64, 'invalid fixture')
    final = floor[t] + wins
    cutoff = final + int(spec['ties'] == 'favor')
    cons = [LinearConstraint(delta[t], final-offset[t], final-offset[t])]
    for k, j in enumerate(rivals):
        # z=0 restricts score to [floor, cutoff-1]. z=1 requires [cutoff, ceiling].
        # The constraints remain valid if one of these intervals is empty.
        lo, hi = delta[j].copy(), delta[j].copy()
        lo[m+n+k] = floor[j] - cutoff
        hi[m+n+k] = cutoff-1 - ceiling[j]
        cons.append(LinearConstraint(lo, floor[j]-offset[j], np.inf))
        cons.append(LinearConstraint(hi, -np.inf, cutoff-1-offset[j]))
    obj = np.zeros(len(upper), dtype=int)
    obj[m+n:] = sign
    sol = milp(obj, integrality=np.ones(len(upper)), bounds=Bounds(0, upper),
               constraints=cons, options={'mip_rel_gap': 0., 'time_limit': 10.})
    require(sol.status == 0 and sol.success, sol.message)
    x = np.rint(sol.x).astype(int)
    require(np.max(abs(sol.x-x)) < 1e-5, 'noninteger solution')
    require(np.all((x >= 0) & (x <= upper)), 'invalid solution bounds')
    totals, ahead = score(spec, wins, x[:m].tolist(), x[m:m+n].tolist())
    require(ahead == x[m+n:].tolist(), 'rank indicators')
    require(totals == (offset + delta@x).tolist(), 'team scores')
    value = sign*sum(ahead)
    require(abs(sol.fun-value) < 1e-6 and abs(sol.mip_dual_bound-value) < 1e-6,
            'nonzero primal-dual gap')
    return 1 + sum(ahead)


def compare(query, answer, ranks):
    spec, wins = query['spec'], query['wins']
    require(answer['spec'] == spec and answer['wins'] == wins, 'request changed')
    row = answer['rows'][wins]
    require(row['wins'] == wins, 'wrong row')
    for side, rank in ranks.items():
        endpoint = answer[side]
        totals, ahead = score(spec, wins, endpoint['series'], endpoint['other'])
        require(all(type(z) is int for z in endpoint['final']) and endpoint['final'] == totals,
                'witness scores')
        require(all(type(z) is int and z == rank
                    for z in (row[side], endpoint['rank'], 1 + sum(ahead))), 'rank mismatch')


def negative(query, answer, ranks):
    def bad_series(a):
        a['best']['series'][0] = query['spec']['games'][0][2]+1

    def wrong_total(a):
        a['worst']['final'][0] += 1

    def wrong_rank(a):
        a['rows'][query['wins']]['best'] += 1

    def fake_outside(a):
        a['worst']['other'][0] = False

    mutations = [bad_series, wrong_total, wrong_rank, fake_outside]
    for mutate in mutations:
        broken = deepcopy(answer)
        mutate(broken)
        try:
            compare(query, broken, ranks)
        except AssertionError:
            continue
        raise AssertionError('missed corruption ' + mutate.__name__)
    return len(mutations)


def main():
    inputs = [(tag, dict(spec=dict(spec, ties=policy), wins=wins))
              for tag, spec, wins in examples() for policy in ('favor', 'against')]
    result = subprocess.run(['node', 'bridge.mjs'], cwd=ROOT, check=True,
                            input=json.dumps([q for _,q in inputs]), capture_output=True,
                            text=True, timeout=60)
    answers = json.loads(result.stdout)
    require(len(answers) == len(inputs), 'answer count')
    records = []
    caught = 0
    for (name, query), answer in zip(inputs, answers):
        s, w = query['spec'], query['wins']
        ranks = dict(best=solve(s, w, 1), worst=solve(s, w, -1))
        compare(query, answer, ranks)
        caught += negative(query, answer, ranks)
        records.append(dict(case=name, teams=len(s['teams']), ties=s['ties'], wins=w, **ranks))
    print(json.dumps(dict(cases=records, certified_endpoints=2*len(records),
                          corruptions_rejected=caught), indent=2))


if __name__ == '__main__':
    main()
