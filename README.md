# RankDugout

[Open the explorer](https://loaff123.github.io/rankdugout/) · [简体中文](#简体中文)

Detroit could win all 27 remaining games on 30 August 1996 and still finish anywhere from second to fifth in a table ordered by wins. Even with every tie going its way, it could never take first. The other four teams had 27 games among themselves and room for only 26 more wins before one of them passed Detroit.

RankDugout lets a reporter, coach or competition organiser ask the same question about a different schedule. Pick a team, a top-K cutoff and a tie rule. Each column shows **every reachable rank** at one exact number of extra wins. Hollow orange marks show where treating each rival separately gives an impossible answer. Select a rank to see a full set of results that gets there.

## Try it

Use Node.js 24. No packages, accounts or online data are required.

```sh
node cli.mjs demo
```

Expect Detroit, 27 wins added, best 2, worst 5 and a blocking group with 27 forced wins against capacity 26. A null threshold means the cutoff is unreachable for that question. To verify the published example from the input through to the two bounds, start in the source directory with a fresh output path.

```sh
node cli.mjs export examples/east.json 27 east-run
node cli.mjs check examples/east.json 27 east-run
python3 -I -B checker.py examples/east.json east-run/audit.json 27
```

The first check recreates and compares all five files. The Python checker uses only the standard library. It independently verifies the two endpoint ranks **for the selected win count** against your trusted input. It does not validate other rows, thresholds, CSVs or intermediate schedules. Use `node cli.mjs plan examples/cup.json 2` to print a single audit. The six-team example needs two more wins for a chance at the top two and five to guarantee it. Try making ties adverse.

## Browser

For a local session run `python3 -B release.py --site preview/rankdugout` then `python3 -m http.server 8000 --bind 127.0.0.1 --directory preview`. Open <http://127.0.0.1:8000/rankdugout/>. Use a fresh folder for each build.

1. Pick the historical table and switch to Top 2. Detroit needs 22 wins for a chance with favourable ties, 23 with adverse ties. Move through columns with arrow keys, Home or End.
2. Inspect the best and worst limits. Browse the groups that rule out a better or worse finish. Choose an intermediate rank to replay it. The matchup table scrolls.
3. Assign one game's winner and watch the remaining requirements change. Undo restores that game. Reset returns to the initial league. Applying edits starts a fresh simulation. Download before switching presets or reloading.
4. **Edit league** opens a table. Enter current wins, games left against teams outside the table and each internal matchup once. Compare the calculated totals with the original schedule. Remove teams from the end only. If the selected team is removed the last remaining team takes its place. The cutoff cannot exceed the new league size.

The page processes imports in memory. It has no analytics, external libraries or upload service. The static host receives normal page requests. Any data saved to a file stays in that file.

## Input and output

```json
{
  "teams": [{"name":"North","wins":7,"other":1},{"name":"East","wins":8,"other":0}],
  "games": [[0,1,2]],
  "target": 0,
  "places": 1,
  "ties": "favor"
}
```

Use integer literals and UTF-8 JSON up to 16 KiB. Teams are numbered from zero. List each pair as `[smaller index, larger index, games left]` in ascending pair order, omitting zeros. Each outside game counts once in `other`. Use 2–16 teams with at most 64 remaining games each. Current wins must be nonnegative and current wins plus remaining games at most 10,063. Team names must be unique ignoring case, 1–28 ASCII letters, digits, single spaces or hyphens, starting with a letter and ending without a space.

All games produce one winner. Ties on total wins put the target first (`favor`) or last (`against`) among tied teams. Other ties display in input order. The model excludes draws, cancellations, winning percentages, league-specific tiebreaks and wild cards. It gives **feasible finishes**, with no outcome probabilities. It cannot detect a missing fixture when the supplied counts are consistent.

* `league.json` contains the current schedule. `bounds.csv` includes every win count and the independent estimates.
* `audit.json` gives the table, thresholds, endpoint schedules and blocking subsets. `paths.json` gives one schedule per attainable rank at the selected win count. In both files, `series` counts wins by the first team in each listed pair and `other` counts outside wins by team.
* `results.csv` lists matchup totals for each example finish. Filter on one rank before summing. A completed season has no matchup rows.

See [the technical report](REPORT.md) for the proof, measurements, data sources, reproduction and licence notes. Run `node --test verify.mjs` for the fast checks.

## 简体中文

1996 年 8 月 30 日，底特律还剩 27 场。即使全胜并在同胜场时优先排名，按总胜场也只能排第 2 至第 5。其余四队还要互赛 27 场，合计只能再赢 26 场才不会有球队超过底特律。

选择关注球队、晋级名额和同胜场规则。每一列对应一个确切的新增胜场数，实心点表示可达名次，橙色空心点表示逐队估算产生的误判。用方向键或滑块换列，选择一个名次即可查看整套可行赛果。改选前两名，底特律至少再赢 22 场才有机会，同胜场排后则需 23 场。也可以先指定一场胜负，观察余下赛程的变化，再撤销。

用 Node.js 24 运行 `node cli.mjs demo`，无需联网或安装第三方包。按上方命令导出后，`check` 逐字节复算五个文件，Python 核验器独立检查指定新增胜场下的最好和最差名次。它不验证其余各列、晋级门槛或中间名次。复现实验见[技术报告](REPORT.md)。

在“编辑联赛”中填入当前胜场、剩余对外比赛和每对球队的交手次数，对照原赛程核实剩余总数。支持 2 至 16 队，每队最多剩 64 场，当前胜场加剩余场次不超过 10,063。队名以英文字母开头，限 1 至 28 个英文字母、数字、短横线和单个空格。导入文件使用 UTF-8 JSON，最大 16 KiB，球队从 0 编号。应用编辑会开始新的模拟，刷新或切换样例前请先下载。所有计算在浏览器内完成。

这里只按总胜场排名，每场必须有一方获胜。模型不包含胜率、外卡、平局、取消比赛或真实联赛的同分细则。可达名次不代表发生概率。
