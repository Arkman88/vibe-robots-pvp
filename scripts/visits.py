import json
import re
import sys
from collections import defaultdict
from dataclasses import dataclass, field
from datetime import datetime
from zoneinfo import ZoneInfo


EVENTS = {204: 'site', 202: 'game'}


MOSCOW = ZoneInfo('Europe/Moscow')


@dataclass
class Visits:
    total: int = 0
    visitors: set = field(default_factory=set)

    @property
    def unique(self):
        return len(self.visitors) if self.visitors or self.total == 0 else '—'


def visit_events(lines):
    for line in lines:
        try:
            row = json.loads(line)
            event = EVENTS.get(row['status'])
            if event:
                moment = datetime.fromtimestamp(row['ts'], MOSCOW)
                headers = row.get('resp_headers', {})
                ids = headers.get('X-Visitor') if isinstance(headers, dict) else None
                visitor = ids[0] if isinstance(ids, list) and len(ids) == 1 else None
                valid = isinstance(visitor, str) and re.fullmatch('[a-f0-9]{32}', visitor)

                yield moment, event, visitor if valid else None, row['ts']
        except (ValueError, KeyError, TypeError, OverflowError, OSError):
            print('Пропущена повреждённая запись', file=sys.stderr)


def summarize(lines):
    daily = defaultdict(lambda: defaultdict(Visits))
    totals = defaultdict(Visits)

    for moment, event, visitor, _ in visit_events(lines):
        for counts in (daily[moment.date()][event], totals[event]):
            counts.total += 1
            if visitor:
                counts.visitors.add(visitor)
    return daily, totals


def report(lines):
    daily, totals = summarize(lines)

    print('Дата (МСК)       Сайт       Игра')
    for day, counts in sorted(daily.items()):
        print(f"{day} {counts['site'].total:10} {counts['game'].total:10}")
    print(f"Итого      {totals['site'].total:10} {totals['game'].total:10}")


if __name__ == '__main__':
    report(sys.stdin)
