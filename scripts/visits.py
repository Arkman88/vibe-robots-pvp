import json
import sys
from collections import Counter, defaultdict
from datetime import datetime
from zoneinfo import ZoneInfo


EVENTS = {204: 'site', 202: 'game'}


MOSCOW = ZoneInfo('Europe/Moscow')


def summarize(lines):
    daily = defaultdict(Counter)
    totals = Counter()

    for line in lines:
        try:
            row = json.loads(line)
            event = EVENTS.get(row['status'])
            if event:
                day = datetime.fromtimestamp(row['ts'], MOSCOW).date()
                daily[day][event] += 1
                totals[event] += 1
        except (ValueError, KeyError, TypeError, OverflowError, OSError):
            print('Пропущена повреждённая запись', file=sys.stderr)

    return daily, totals


def report(lines):
    daily, totals = summarize(lines)

    print('Дата (МСК)       Сайт       Игра')
    for day, counts in sorted(daily.items()):
        print(f"{day} {counts['site']:10} {counts['game']:10}")
    print(f"Итого      {totals['site']:10} {totals['game']:10}")


if __name__ == '__main__':
    report(sys.stdin)
