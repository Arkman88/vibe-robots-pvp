import json
import sys
from collections import Counter, defaultdict
from datetime import datetime
from zoneinfo import ZoneInfo


EVENTS = {204: 'site', 202: 'game'}


def report(lines):
    timezone = ZoneInfo('Europe/Moscow')
    daily = defaultdict(Counter)
    totals = Counter()

    for line in lines:
        try:
            row = json.loads(line)
            event = EVENTS.get(row['status'])
            if event:
                day = datetime.fromtimestamp(row['ts'], timezone).date()
                daily[day][event] += 1
                totals[event] += 1
        except (ValueError, KeyError, TypeError, OverflowError, OSError):
            print('Пропущена повреждённая запись', file=sys.stderr)

    print('Дата (МСК)       Сайт       Игра')
    for day, counts in sorted(daily.items()):
        print(f"{day} {counts['site']:10} {counts['game']:10}")
    print(f"Итого      {totals['site']:10} {totals['game']:10}")


if __name__ == '__main__':
    report(sys.stdin)
