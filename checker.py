"""Independent checker for one exact-win row. Verification uses only Python.

The trusted inputs are the job and requested number of additional wins.
No claims are checked about other rows, thresholds or naive benchmarks.
Only the --test integration suite invokes the JavaScript planner.
"""
import json
from pathlib import Path
import re
import subprocess
import sys


def require(condition, message):
    if not condition:
        raise ValueError(message)


def unique(items):
    row = dict(items)
    require(len(items) == len(row), "duplicate JSON key")
    return row


def noninteger(_):
    raise ValueError("expected integer literals")


def decode(raw):
    return json.loads(raw.decode('utf-8-sig'), object_pairs_hook=unique,
                      parse_float=noninteger, parse_constant=noninteger)


def load(path, limit):
    with Path(path).open('rb') as f:
        raw = f.read(limit + 1)
    require(len(raw) <= limit, "input too large")
    return decode(raw)


def integer(x, low, high):
    require(type(x) is int and low <= x <= high, "integer out of range")
    return x


def vector(v, length):
    require(type(v) is list and len(v) == length, "wrong vector shape")
    return v


def remaining(job):
    require(set(job) == {'target', 'places', 'ties', 'teams', 'games'}, "job keys")
    teams = job['teams']
    n = len(teams)
    require(isinstance(teams, list) and 2 <= n <= 16, "team count")
    integer(job['target'], 0, n-1)
    integer(job['places'], 1, n)
    require(job['ties'] in ('favor', 'against'), "tie rule")
    names, counts = set(), []
    for team in teams:
        require(set(team) == {'name', 'wins', 'other'}, "team keys")
        name = team['name']
        require(re.fullmatch(r'[A-Za-z][A-Za-z0-9 -]{0,27}', name)
                and '  ' not in name and not name.endswith(' ') and name.lower() not in names, "team name")
        names.add(name.lower())
        integer(team['wins'], 0, 10063)
        counts.append(integer(team['other'], 0, 64))
    previous = (-1, -1)
    require(isinstance(job['games'], list), "series list")
    for pair in job['games']:
        i, j, amount = vector(pair, 3)
        integer(i, 0, n-2)
        integer(j, i+1, n-1)
        integer(amount, 1, 64)
        require(previous < (i, j), "series ordering")
        previous = i, j
        counts[i] += amount
        counts[j] += amount
    require(max(counts) <= 64, "too many remaining games")
    require(all(t["wins"] + c <= 10063 for t, c in zip(teams, counts)), "too many possible wins")
    return counts


def attainable(job, wins, result, rank):
    """Replay a complete league outcome without trusting reported scores."""
    n, t = len(job['teams']), job['target']
    final = [v['wins'] for v in job['teams']]
    for i, value in enumerate(vector(result['other'], n)):
        final[i] += integer(value, 0, job['teams'][i]['other'])
    series = vector(result['series'], len(job['games']))
    for (i, j, count), first in zip(job['games'], series):
        final[i] += integer(first, 0, count)
        final[j] += count - first
    reported = vector(result['final'], n)
    require(all(type(v) is int for v in reported) and reported == final, "final scores")
    require(final[t] == job['teams'][t]['wins'] + wins, "selected win count")
    threshold = final[t] + int(job['ties'] == 'favor')
    actual = 1 + sum(v >= threshold for i, v in enumerate(final) if i != t)
    require(actual == rank, "schedule does not attain the endpoint")


def optimal(job, counts, wins, blocks, rank, side):
    """Rule out every strictly better endpoint with a subset cover."""
    n, t = len(job['teams']), job['target']
    rivals = [i for i in range(n) if i != t]
    m = 1 << len(rivals)
    bits = {i: 1 << k for k, i in enumerate(rivals)}
    threshold = job['teams'][t]['wins'] + wins + int(job['ties'] == 'favor')
    if side == 'best':
        # A better rank needs at least n-rank+1 rivals below threshold.
        size = n - rank + 1
        caps = [threshold - 1 - v['wins'] for v in job['teams']]
        target_cap = wins
    else:
        # A worse rank needs at least rank rivals reaching threshold.
        # Every internal game also gives exactly one loss.
        size = rank
        caps = [v['wins'] + counts[i] - threshold for i, v in enumerate(job['teams'])]
        target_cap = counts[t] - wins

    require(type(blocks) is list and len(blocks) < m, "block count")
    blocked = bytearray(m)
    for block in blocks:
        group = block['teams']
        require(type(group) is list and 0 < len(group) < n
                and all(type(i) is int and i in bits for i in group)
                and group == sorted(set(group)), "invalid rival subset")
        mask = sum(bits[i] for i in group)
        require(not blocked[mask], "duplicate block")
        members = set(group)
        internal, versus = 0, 0
        for i, j, games in job['games']:
            if i in members and j in members:
                internal += games
            if (i == t and j in members) or (j == t and i in members):
                versus += games
        forced = internal + max(0, versus - target_cap)
        capacity = sum(caps[i] for i in group)
        require(type(block['forced']) is int and type(block['capacity']) is int
                and (block['forced'], block['capacity']) == (forced, capacity),
                "false block arithmetic")
        require(forced > capacity, "block does not exclude a group")
        blocked[mask] = 1

    # Supersets cannot meet a constraint that already fails on a subset.
    # Every proper subset has a smaller integer mask, so one pass suffices.
    if size < n:
        for mask in range(1, m):
            if mask.bit_count() == size:
                require(blocked[mask], "uncovered rival group")
            elif blocked[mask] and mask.bit_count() < size:
                rest = (m - 1) ^ mask
                while rest:
                    blocked[mask | (rest & -rest)] = 1
                    rest &= rest - 1


def verify(job, report, wins):
    counts = remaining(job)
    n = len(counts)
    integer(wins, 0, counts[job['target']])
    require(json.dumps(report['spec'], sort_keys=True) == json.dumps(job, sort_keys=True),
            "embedded job differs")
    require(type(report['wins']) is int and report['wins'] == wins, "wrong selected row")
    row = vector(report['rows'], counts[job['target']] + 1)[wins]
    require(type(row['wins']) is int and row['wins'] == wins, "wrong row index")
    for side in ('best', 'worst'):
        result = report[side]
        rank = integer(row[side], 1, n)
        require(type(result['rank']) is int and result['rank'] == rank, "rank mismatch")
        attainable(job, wins, result, rank)
        optimal(job, counts, wins, result['blocks'], rank, side)
    require(row['best'] <= row['worst'], "reversed endpoints")
    return dict(verified='selected endpoints only', wins=wins, best=row['best'], worst=row['worst'])


def tests():
    # The target must split two games, so exactly one rival passes it.
    split = dict(teams=[dict(name='A', wins=5, other=0), dict(name='B', wins=6, other=0),
                        dict(name='C', wins=6, other=0)], games=[[0, 1, 1], [0, 2, 1]],
                 target=0, places=2, ties='favor')
    fixed = dict(teams=[dict(name='Team '+str(i), wins=10-(i > 7)+(i < 7), other=0)
                        for i in range(16)], games=[], target=7, places=8, ties='favor')
    mixed = dict(teams=[dict(name='Group '+str(i), wins=8-i%3, other=2) for i in range(6)],
                 games=[[i, j, 2] for i in range(6) for j in range(i+1, 6)], places=3)
    jobs = [dict(spec=split, wins=1), dict(spec=fixed, wins=0)]
    jobs += [dict(spec=dict(mixed, target=t, ties=rule), wins=w)
             for t in range(6) for rule in ('favor', 'against') for w in range(13)]
    # A complete 16-team round robin exercises thousands of minimal blocks
    # in both orientations. Removing a single binding block must be detected.
    dense = dict(teams=[dict(name='Team '+str(i), wins=4, other=0) for i in range(16)],
                 target=1, ties='favor', places=6,
                 games=[[i,j,1] for i in range(16) for j in range(i+1,16)])
    jobs.extend(dict(spec=dense, wins=w) for w in (3, 11))
    raw = subprocess.run(['node', 'bridge.mjs'], cwd=Path(__file__).resolve().parent,
                         input=json.dumps(jobs).encode(), capture_output=True,
                         timeout=30, check=True).stdout
    reports = vector(decode(raw), len(jobs))
    for case, report in zip(jobs, reports):
        verify(case['spec'], report, case['wins'])
    require(all(reports[0][s]['rank'] == 2 for s in ('best', 'worst')), "split case")

    def reject(i, path, value):
        altered = json.loads(json.dumps(reports[i]))
        cursor = altered
        for field in path[:-1]:
            cursor = cursor[field]
        cursor[path[-1]] = value
        try:
            verify(jobs[i]['spec'], altered, jobs[i]['wins'])
        except ValueError:
            return 1
        raise AssertionError(f'accepted damaged field {path}')

    failures = reject(0, ['wins'], True) + reject(0, ['spec', 'target'], 1)
    for side in ('best', 'worst'):
        for fields, value in [(['rank'], 3), (['other', 0], 1), (['series', 0], 2),
                              (['series'], [0, 0]), (['final', 0], 7),
                              (['blocks'], []), (['blocks', 0, 'teams'], [1, 1]),
                              (['blocks', 0, 'forced'], True), (['blocks', 0, 'forced'], 2),
                              (['blocks', 0, 'capacity'], -1)]:
            failures += reject(0, [side] + fields, value)
        failures += reject(0, ['rows', 1, side], 3)
        failures += reject(1, [side, 'blocks'], reports[1][side]['blocks'][1:])
    for i, side in [(-2, 'best'), (-1, 'worst')]:
        proof = reports[i][side]['blocks']
        require(len(proof) == 6435, "round robin obstruction count")
        failures += reject(i, [side, 'blocks'], proof[:-1])
    return dict(certificates=2*len(jobs), damaged_rejected=failures,
                largest_block_family=6435)


def main(args):
    if args == ['--test']:
        return tests()
    require(len(args) == 3 and re.fullmatch(r'0|[1-9][0-9]?', args[2]),
            'usage: checker.py JOB.json AUDIT.json WINS or checker.py --test')
    return verify(load(args[0], 16384), load(args[1], 16*1024*1024), int(args[2]))


if __name__ == '__main__':
    try:
        print(json.dumps(main(sys.argv[1:]), sort_keys=True))
    except (ValueError, KeyError, IndexError, TypeError, OSError, RecursionError,
            subprocess.SubprocessError) as exc:
        print('Verification failed:', exc, file=sys.stderr)
        sys.exit(2)
