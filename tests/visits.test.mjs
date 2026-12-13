import { deepEqual } from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { test } from 'node:test'

test('visit report groups accepted entries by Moscow day across rotated logs', () => {
  const input = [
    { status: 202, ts: 75600 },
    { status: 204, ts: 75599 },
    { status: 403, ts: 75600 },
    { status: 204, ts: 75598 }
  ].map(row => JSON.stringify(row)).join('\n')
  const report = execFileSync('python3', ['scripts/visits.py'], { input, encoding: 'utf8' })
  const rows = report.trim().split('\n').slice(1).map(line => line.split(/\s+/))

  deepEqual(rows, [
    ['1970-01-01', '2', '0'],
    ['1970-01-02', '0', '1'],
    ['Итого', '2', '1']
  ])
})

test('admin imports only valid events and hides empty dates in every tab', () => {
  execFileSync('python3', ['-B', '-c', `
from datetime import datetime
from json import dumps
from sys import path
path.insert(0, 'scripts')
from adminReport import import_rows, render, MOSCOW

now = datetime(2026, 12, 13, 0, 1, tzinfo=MOSCOW)
entry = dumps(dict(status=204, ts=now.timestamp(),resp_headers={'X-Visitor':['a'*32]}))
lines = [entry, entry, dumps(dict(status=403, ts=now.timestamp()))]
rows = list(import_rows(lines))
assert len(rows)==2 and rows[0]!=rows[1] and rows==list(import_rows(lines))
assert 'site,'+'a'*32 in rows[0]
counts = dict(days=7, site=3, game=1, browsers=2, visitors=2, launches=1, active=0,created=0,quick=0,campaign=0)
stats = [dict(counts, bucket=None), dict(counts, bucket=now.isoformat())]
html = render(dict(online=0,total=0,stats=stats),now)
assert '13.12.26' in html and '12.12.26' not in html
assert '50%' in html and '1 из 2' in html
assert html.count('data-tab=')==12 and html.count('<li>')==1
assert 'a'*32 not in html and 'Боев за период нет' in html
`])
})

test('admin session survives reload, rotates on login and expires or ends on logout', () => {
  execFileSync('python3', ['-B', '-c', `
from scripts.admin.sessions import Sessions, TTL_SECONDS
sessions = Sessions()
first = sessions.start('', 1)
assert sessions.active(first, 2)
assert sessions.active(first, 3)
second = sessions.start(first, 4)
assert not sessions.active(first, 5)
assert sessions.active(second, 5)
other = sessions.start('', 6)
sessions.end(second)
assert not sessions.active(second, 7)
assert sessions.active(other, 7)
assert not sessions.active(other, 6 + TTL_SECONDS)
assert not sessions.active('', 8)
`])
})
