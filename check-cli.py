"""Black-box replay and damaged output checks. Requires Node and Python only."""
import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory


def run(*args, fail=False):
    process = subprocess.run(args, capture_output=True, timeout=20)
    if process.returncode != (2 if fail else 0):
        raise AssertionError((args, process.returncode, process.stderr[:300]))
    if fail:
        assert not process.stdout and process.stderr
    else:
        return json.loads(process.stdout)


node = ['node', 'cli.mjs']
checker = [sys.executable, '-I', '-B', 'checker.py']
with TemporaryDirectory() as temp:
    root = Path(temp)
    file = Path('examples/east.json')
    out = root/'east'
    audit = out/'audit.json'
    args = [file, '27', out]
    run(*node, 'export', *args)
    run(*node, 'export', *args, fail=True)
    run(*node, 'check', *args)
    assert run(*node, 'plan', file, '27') == json.loads(audit.read_bytes())
    assert run(*checker, file, audit, '27')['best'] == 2
    run(*checker, file, audit, '26', fail=True)
    run(*checker, 'examples/cup.json', audit, '27', fail=True)
    for path in sorted(out.iterdir()):
        original = path.read_bytes()
        path.write_bytes(original + b'!')
        run(*node, 'check', *args, fail=True)
        path.write_bytes(original)
    report = json.loads(audit.read_bytes())
    report['best']['blocks'].clear()
    audit.write_text(json.dumps(report))
    run(*checker, file, audit, '27', fail=True)
    run(*node, 'check', *args, fail=True)
    bad = root/'bad.json'
    for data in (b'\xff'+file.read_bytes(), b' '*16385, b'{}', b'{"target":4,'+file.read_bytes()[1:]):
        bad.write_bytes(data)
        run(*node, 'export', bad, '27', root/'bad', fail=True)
        assert not (root/'bad').exists()
    for arg in ('28', '-1', '00', '', '27.0', '1e1'):
        run(*node, 'plan', file, arg, fail=True)
    run(*node, 'demo', '', fail=True)
    run(*node, 'plan', file, '27', '', fail=True)
print('PASS cli, no overwrite, five damaged files, damaged proof, wrong inputs')
