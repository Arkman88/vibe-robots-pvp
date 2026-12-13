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
assert 'Сегодня<div><b>1</b><strong>0</strong>' in html
assert '7 дней<div><b>1</b><strong>1</strong>' in html
assert '30 дней<div><b>2</b><strong>2</strong>' in html
assert '13.12.2026' in html and '13.11.2026' not in html
print('ok')
`], { encoding: 'utf8' })

  deepEqual(result.trim(), 'ok')
})
