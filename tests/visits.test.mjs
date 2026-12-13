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

test('admin report includes today and the six preceding Moscow dates in the week', () => {
  const result = execFileSync('python3', ['-B', '-c', `
from datetime import datetime, timedelta
from json import dumps
from sys import path
path.insert(0, 'scripts')
from adminReport import render, MOSCOW

now = datetime(2026, 12, 13, 0, 1, tzinfo=MOSCOW)
lines = [dumps(dict(status=status, ts=(now - timedelta(days=age)).timestamp()))
         for age, status in [(0, 204), (6, 202), (7, 204), (29, 202), (30, 204)]]
html = render(lines, now)
assert 'Сегодня<div><span>Все</span><b>1</b><strong>0</strong>' in html
assert '7 дней<div><span>Все</span><b>1</b><strong>1</strong>' in html
assert '30 дней<div><span>Все</span><b>2</b><strong>2</strong>' in html
assert '13.12.26' in html and '13.11.26' not in html
assert 'Уникальные</span><b>—</b><strong>—</strong>' in html
events = [(0, 204, 'a'), (0, 204, 'a'), (1, 204, 'a'), (1, 202, 'a'),
          (1, 202, 'b'), (7, 204, 'b'), (7, 202, 'b'), (1, 204, 'x')]
identified = [dumps(dict(status=status, ts=(now - timedelta(days=age)).timestamp(),
                         resp_headers={'X-Visitor': [letter * 32]})) for age, status, letter in events]
cards = render(identified, now).split('<article>')
assert 'Уникальные</span><b>1</b><strong>0</strong>' in cards[1]
assert 'Уникальные</span><b>1</b><strong>2</strong>' in cards[2]
assert 'Уникальные</span><b>2</b><strong>2</strong>' in cards[3]
assert 'a' * 32 not in ''.join(cards)
print('ok')
`], { encoding: 'utf8' })

  deepEqual(result.trim(), 'ok')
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
