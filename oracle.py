"""Enumerate every winner of every remaining game in small tables.

No flow or subset inequalities here. Compute both tie conventions on the same
individual game outcomes, and replay a concrete pair of endpoint schedules at
every target win total. Counts are coverage statistics, never probabilities.
"""
from collections import Counter
from copy import deepcopy
from itertools import combinations
import json
from pathlib import Path
from random import Random
import subprocess

ROOT = Path(__file__).resolve().parent
SEED = 941527
RULES = ('favor', 'against')


def require(ok, detail):
    if not ok:
        raise AssertionError(detail)


def league(wins, games, other, target, places):
    teams = [dict(name=f'T{i}', wins=w, other=other[i]) for i,w in enumerate(wins)]
    return dict(teams=teams, games=[list(g) for g in games], target=target, places=places)


def edges():
    # Deliberately include decided, disconnected, locked and outside-only races.
    yield league([4,4,4], [[0,1,1],[0,2,1],[1,2,1]], [1,1,0], 0, 1)
    yield league([0,0], [], [0,0], 1, 1)
    yield league([9999]*16, [], [0]*16, 15, 16)
    yield league([2,3,4,5], [], [2,1,7,0], 2, 2)
    yield league([0,14], [[0,1,6]], [3,0], 0, 1)
    yield league([20,0,0], [[1,2,6]], [2,1,1], 0, 1)
    yield league([2,2,2,2], [[0,1,2],[2,3,2]], [0,1,1,0], 1, 2)
    yield league([4,4,3], [[0,2,8],[1,2,2]], [1,0,1], 2, 1)
    yield league([1,1,1,1,1], [[i,j,1] for i,j in combinations(range(5),2)], [0]*5, 0, 3)
    # Four-team published classroom example, one target at a time.
    for target in range(4):
        yield league([83,80,78,77], [[0,1,1],[0,2,6],[0,3,1],[1,3,2]], [0]*4, target, 1)


def generated():
    rng = Random(SEED)
    seen = set()
    while len(seen) < 720:
        n = rng.randint(2,8)
        target = rng.randrange(n)
        wins = [rng.randrange(7) for _ in range(n)]
        games, other = Counter(), [0]*n
        for _ in range(rng.randint(1,11)):
            i = target if rng.randrange(5)==0 else rng.randrange(n)
            if rng.randrange(4)==0:
                other[i] += 1
            else:
                j = (i+rng.randrange(1,n))%n
                games[min(i,j),max(i,j)] += 1
        triples = [(i,j,c) for (i,j),c in sorted(games.items())]
        key = tuple(wins), tuple(other), tuple(triples)
        if key in seen:
            continue
        seen.add(key)
        yield league(wins, triples, other, target, rng.randint(1,n))


def enumerate_games(job, stats):
    teams, t = job['teams'], job['target']
    score = [row['wins'] for row in teams]
    n = len(score)
    pending = [(a,b) for a,b,count in job['games'] for _ in range(count)]
    # None is an outside winner whose standing never enters the table.
    pending.extend((i,None) for i,row in enumerate(teams) for _ in range(row['other']))
    require(len(pending)<=12, 'small exhaustive fixtures only')
    remaining = sum(t in contest for contest in pending)
    ranks = {rule:[Counter() for _ in range(remaining+1)] for rule in RULES}

    low = [[float('inf')]*n for _ in range(remaining+1)]
    high = [[-1]*n for _ in range(remaining+1)]

    def walk(at):
        if at == len(pending):
            w = score[t] - teams[t]['wins']
            for i,value in enumerate(score):
                if value < low[w][i]:
                    low[w][i] = value
                if value > high[w][i]:
                    high[w][i] = value
            r = 1 + sum(v>score[t] for v in score)
            ranks['favor'][w][r] += 1
            ranks['against'][w][r + score.count(score[t])-1] += 1
            return
        for winner in pending[at]:
            if winner is not None:
                score[winner] += 1
            walk(at+1)
            if winner is not None:
                score[winner] -= 1
    walk(0)
    total = 2**len(pending)
    for table in ranks.values():
        require(all(table) and sum(c.total() for c in table)==total, 'incomplete enumeration')
        require(all(1 <= min(c) <= max(c) <= n for c in table), 'invalid reference rank')
        require(all(set(c)==set(range(min(c),max(c)+1)) for c in table),'non-contiguous ranks')
    stats['leagues'] += 1
    stats['outcomes'] += total
    stats['conditional_rows'] += 2*(remaining+1)
    stats['with_outside'] += int(any(row['other'] for row in teams))
    return ranks,low,high


def expected(job, table, low, high, stats):
    k = job['places']
    rows = [dict(wins=w,best=min(c),worst=max(c)) for w,c in enumerate(table)]
    t = job['target']
    def place(scores):
        return 1+sum(v>scores[t] or (v==scores[t] and job['ties']=='against')
                     for i,v in enumerate(scores) if i!=t)
    for row,floors,ceilings in zip(rows,low,high):
        row.update(naiveBest=place(floors), naiveWorst=place(ceilings))
        stats['best_tightened'] += int(row['naiveBest']<row['best'])
        stats['worst_tightened'] += int(row['naiveWorst']>row['worst'])
    possible = next((w for w,c in enumerate(table) if any(r<=k for r in c)),None)
    guaranteed = next((w for w,c in enumerate(table) if all(r<=k for r in c)),None)
    stats['tie_tables'] += 1
    stats['never_possible'] += int(possible is None)
    stats['never_guaranteed'] += int(guaranteed is None)
    stats['already_guaranteed'] += int(guaranteed==0)
    stats['nontrivial_intervals'] += sum(row['best']!=row['worst'] for row in rows)
    return rows,possible,guaranteed


def integer(x, low, high):
    require(type(x) is int and low<=x<=high, ('bad integer',x,low,high))


def replay(spec, w, endpoint, rank):
    t = spec['target']
    teams, games = spec['teams'], spec['games']
    scores = [a['wins'] for a in teams]
    for key,n in [('series',len(games)),('other',len(teams)),('final',len(teams))]:
        require(type(endpoint[key]) is list and len(endpoint[key])==n, ('bad witness length',key))
    for (i,j,count),first in zip(games,endpoint['series']):
        integer(first,0,count)
        scores[i] += first
        scores[j] += count-first
    for i,outside in enumerate(endpoint['other']):
        integer(outside,0,teams[i]['other'])
        scores[i] += outside
    require(all(type(v) is int for v in endpoint['final']) and endpoint['final']==scores,
            'final scores disagree with schedule')
    require(scores[t]-teams[t]['wins']==w, 'unexpected number of target wins')
    ahead = sum(v>scores[t] or (v==scores[t] and spec['ties']=='against')
                for i,v in enumerate(scores) if i!=t)
    integer(endpoint['rank'],1,len(teams))
    require(ahead+1==rank==endpoint['rank'], 'schedule does not reach endpoint')


def validate(request, answer, reference):
    spec,w = request['spec'],request['wins']
    rows,possible,guaranteed = reference
    require(json.dumps(answer['spec'],sort_keys=True)==json.dumps(spec,sort_keys=True), 'changed input')
    integer(answer['wins'],0,len(rows)-1)
    require(answer['wins']==w, 'selected row')
    for key,value in [('possible',possible),('guaranteed',guaranteed)]:
        require(type(answer[key]) is type(value) and answer[key]==value, ('threshold',key,value))
    require(len(answer['rows'])==len(rows), 'row count')
    for row, want in zip(answer['rows'],rows):
        for key,v in want.items():
            require(type(row[key]) is int and row[key]==v, ('conditional rank',want,row))
        integer(row['naiveBest'],1,want['best'])
        integer(row['naiveWorst'],want['worst'],len(spec['teams']))
    for key in ['best','worst']:
        replay(spec,w,answer[key],rows[w][key])


def bridge(requests):
    result = subprocess.run(['node','bridge.mjs'],input=json.dumps(requests),text=True,
                            cwd=ROOT,capture_output=True,check=True,timeout=45)
    answers = json.loads(result.stdout)
    require(len(answers)==len(requests), 'missing response')
    return answers


def damage(request, answer, reference):
    # First edge fixture has distinct reachable ranks at w=1. Swapping full
    # endpoints preserves valid games but no longer certifies the desired rank.
    require(answer['best']['rank']!=answer['worst']['rank'], 'need distinct endpoints')
    changes = [
        lambda a:a['spec'].update(places=2),
        lambda a:a.update(wins=0),
        lambda a:a.update(wins=True),
        lambda a:a.update(possible=-1),
        lambda a:a.update(guaranteed=-1),
        lambda a:a['rows'].pop(),
        lambda a:a['rows'][0].update(best=0),
        lambda a:a['rows'][-1].update(worst=False),
        lambda a:a['rows'][0].update(naiveBest=-1),
        lambda a:a['rows'][0].update(naiveWorst=0),
        lambda a:a['rows'][0].update(wins=1),
        lambda a:a['best']['series'].pop(),
        lambda a:a['worst']['series'].__setitem__(0,2),
        lambda a:a['best']['series'].__setitem__(0,False),
        lambda a:a['best']['other'].__setitem__(2,1),
        lambda a:a['worst']['other'].pop(),
        lambda a:a['best']['final'].__setitem__(1,99),
        lambda a:a['worst']['final'].pop(),
        lambda a:a['worst'].update(rank=1),
        lambda a:a.update(best=a['worst']),
        lambda a:a.update(worst=a['best']),
    ]
    for index,corrupt in enumerate(changes):
        bad = deepcopy(answer)
        corrupt(bad)
        try:
            validate(request,bad,reference)
        except AssertionError:
            continue
        raise AssertionError(('invalid answer accepted',index))
    return len(changes)


def main():
    summary = {'seed':SEED}
    for group, fixtures in [('edge',edges()),('seeded',generated())]:
        stats = Counter()
        todo, truths = [], []
        for league_job in fixtures:
            ranks,low,high = enumerate_games(league_job,stats)
            for rule,table in ranks.items():
                spec = dict(league_job,ties=rule)
                ref = expected(spec,table,low,high,stats)
                for w in range(len(table)):
                    todo.append(dict(spec=spec,wins=w))
                    truths.append(ref)
        for offset in range(0,len(todo),512):
            batch = todo[offset:offset+512]
            for i,answer in enumerate(bridge(batch), offset):
                try:
                    validate(todo[i],answer,truths[i])
                except AssertionError as error:
                    raise AssertionError((group,i,todo[i])) from error
                if group=='edge' and i==1:
                    summary['corruptions_rejected'] = damage(todo[i],answer,truths[i])
                stats['schedules_replayed'] += 2
                ranks = list(range(answer['best']['rank'],answer['worst']['rank']+1))
                require(len(ranks)==len(answer['paths']),'missing rank')
                for rank, path in zip(ranks,answer['paths']):
                    replay(todo[i]['spec'],todo[i]['wins'],path,rank)
                    stats['rank_examples'] += 1
        summary[group] = dict(stats)
    print(json.dumps(summary,sort_keys=True,indent=2))


if __name__=='__main__':
    main()
