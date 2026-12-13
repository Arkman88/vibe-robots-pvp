import gzip
import sys
from datetime import datetime, timedelta
from pathlib import Path
from tempfile import NamedTemporaryFile

from visits import MOSCOW, summarize


def entries(directory):
    for path in sorted(directory.glob('visits*.log*')):
        reader = gzip.open if path.suffix == '.gz' else open

        with reader(path, 'rt', encoding='utf-8') as stream:
            yield from stream


def render(lines, now):
    daily, totals = summarize(lines)
    today = now.date()
    days = [today - timedelta(days=index) for index in range(30)]
    periods = [('Сегодня', 1), ('7 дней', 7), ('30 дней', 30)]
    cards = []
    rows = []
    template = Path(__file__).with_name('admin').joinpath('report.html').read_text(encoding='utf-8')

    for title, length in periods:
        site = sum(daily[day]['site'] for day in days[:length])
        game = sum(daily[day]['game'] for day in days[:length])

        cards.append(f'<article>{title}<div><b>{site}</b><strong>{game}</strong></div></article>')

    peak = max(1, *(daily[day][event] for day in days for event in ('site', 'game')))

    for day in days:
        site = daily[day]['site']
        game = daily[day]['game']

        rows.append(f'<tr><th scope="row">{day:%d.%m.%Y}</th><td>{site}</td><td>{game}</td>'
                    f'<td aria-hidden="true"><i style="width:{site / peak:.2%}"></i>'
                    f'<i style="width:{game / peak:.2%}"></i></td></tr>')

    return template.format(updated=now.strftime('%d.%m.%Y в %H:%M'), cards=''.join(cards),
                           rows=''.join(rows), site=totals['site'], game=totals['game'])


def publish(directory, target):
    html = render(entries(directory), datetime.now(MOSCOW))

    with NamedTemporaryFile('w', dir=target.parent, delete=False, encoding='utf-8') as output:
        output.write(html)

    Path(output.name).replace(target)


if __name__ == '__main__':
    publish(Path(sys.argv[1]), Path(sys.argv[2]))
