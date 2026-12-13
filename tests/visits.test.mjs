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
