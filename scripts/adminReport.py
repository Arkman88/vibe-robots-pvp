import gzip
import sys
from datetime import datetime, timedelta
from pathlib import Path
from tempfile import NamedTemporaryFile

from visits import MOSCOW, Visits, summarize


def entries(directory):
    for path in sorted(directory.glob('visits*.log*')):
        reader = gzip.open if path.suffix == '.gz' else open

        with reader(path, 'rt', encoding='utf-8') as stream:
            yield from stream


def card(title, summary):
    site = summary['site']
    game = summary['game']

    return (f'<article>{title}<div><span>Все</span><b>{site.total}</b><strong>{game.total}</strong></div>'
            f'<div><span>Уникальные</span><b>{site.unique}</b><strong>{game.unique}</strong></div></article>')


def render(lines, now):
    daily, totals = summarize(lines)
    today = now.date()
    days = [today - timedelta(days=index) for index in range(30)]
    periods = [('Сегодня', 1), ('7 дней', 7), ('30 дней', 30)]
    cards = []
    rows = []
    template = Path(__file__).with_name('admin').joinpath('report.html').read_text(encoding='utf-8')

    for title, length in periods:
        summary = {'site': Visits(), 'game': Visits()}

        for day in days[:length]:
            for event, combined in summary.items():
                counts = daily[day][event]

                combined.total += counts.total
                combined.visitors.update(counts.visitors)

        cards.append(card(title, summary))

    cards.append(card('Весь журнал', totals))
    peak = max(1, *(daily[day][event].total for day in days for event in ('site', 'game')))

    for day in days:
        site = daily[day]['site']
        game = daily[day]['game']

        rows.append(f'<tr><th scope="row">{day:%d.%m.%y}</th>'
                    f'<td>{site.total}</td><td>{site.unique}</td>'
                    f'<td>{game.total}</td><td>{game.unique}</td>'
                    f'<td aria-hidden="true"><i style="width:{site.total / peak:.2%}"></i>'
                    f'<i style="width:{game.total / peak:.2%}"></i></td></tr>')

    return template.format(updated=now.strftime('%d.%m.%Y в %H:%M'), cards=''.join(cards),
                           rows=''.join(rows))


def publish(directory, target):
    html = render(entries(directory), datetime.now(MOSCOW))

    with NamedTemporaryFile('w', dir=target.parent, delete=False, encoding='utf-8') as output:
        output.write(html)

    Path(output.name).replace(target)


if __name__ == '__main__':
    publish(Path(sys.argv[1]), Path(sys.argv[2]))
