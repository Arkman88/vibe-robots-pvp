from collections import defaultdict
from datetime import datetime
from pathlib import Path

PERIODS = [(1, 'Сегодня'), (7, '7 дней'), (30, '30 дней'), (0, 'Всё время')]


def metric(label, value):
    return f'<article><small>{label}</small><b>{value}</b></article>'


def ring(title, part, total, note):
    percent = round(100 * part / total, 1) if total else 0
    value = f'{percent:g}%'.replace('.', ',') if total else '—'
    detail = f'{part} из {total}' if total else 'Пока нет данных'

    return f'''<aside><h2>{title}</h2>
        <div class="ring" style="--share:{percent}%"><b>{value}</b></div>
        <strong>{detail}</strong><p>{note}</p></aside>'''


def chart(rows, days, keys, labels, empty):
    left, right = keys
    active = [row for row in rows if row[left] or row[right]]
    peak = max((max(row[left], row[right]) for row in active), default=1)
    points = []
    hourly = days == 1

    for row in active:
        stamp = datetime.fromisoformat(row['bucket'])
        date = stamp.strftime('%H:00' if hourly else '%d.%m.%y')
        bars = ''.join(f'<div><i style="width:{row[key]/peak*100:.3f}%"></i><b>{row[key]}</b></div>'
                       for key in keys)
        if left == 'site':
            detail = f"Уникальные · сайт {row['visitors'] or ('—' if row['site'] else 0)} · игра {row['launches'] or ('—' if row['game'] else 0)}"
        elif left == 'active':
            detail = f"Вернулись · {row['returned']}"
        else:
            detail = f"Победы {row['wins']} · поражения {row['losses']}"
        points.append(f'<li><time>{date}</time><section>{bars}<small>{detail}</small></section></li>')

    if points:
        return f'''<section class="chart"><h2>По {"часам" if hourly else "дням"}</h2>
          <div class="legend"><span>{labels[0]}</span><span>{labels[1]}</span></div>
          <ol>{"".join(points)}</ol></section>'''
    return f'<section class="empty"><h2>{empty}</h2><p>Выбери другой период или вернись позже.</p></section>'


def panel(tab, days, metrics, graph, summary, note):
    cards = ''.join(metric(label, value) for label, value in metrics)
    hidden = '' if tab == 'overview' and days == 7 else ' hidden'

    return f'''<section data-tab="{tab}" data-days="{days}"{hidden}>
        <div class="metrics">{cards}</div><div class="plots">{graph}{summary}</div>
        <p>{note}</p></section>'''


def panels(data, days):
    stats = [row for row in data['stats'] if row['days'] == days]
    rows = [row for row in stats if row['bucket']]
    s = defaultdict(int, next((row for row in stats if not row['bucket']), {}))
    converted = s['visitors'] + s['launches'] - s['browsers']
    duration = s.get('duration')
    average = f'{duration//60} мин {duration%60:02} с' if duration is not None else '—'
    finished = s['wins'] + s['losses']
    total = s['quick'] + s['campaign']

    yield panel('overview', days, [
        ('Заходы на сайт', s['site']), ('Уникальные браузеры', s['visitors'] or ('—' if s['site'] else 0)),
        ('Запуски игры', s['game']), ('Браузеры в игре', s['launches'] or ('—' if s['game'] else 0))],
        chart(rows, days, ('site', 'game'), ('Сайт', 'Игра'), 'Посещений пока нет'),
        ring('Из сайта в игру', converted, s['visitors'], 'Браузеры, в которых открыли и сайт, и игру за период.'),
        'Повторные заходы входят в общий счёт. Для уникальных и конверсии нужен ID браузера.')

    yield panel('players', days, [
        ('Всего профилей', data['total']), ('Новые за период', s['created']),
        ('Активные игроки', s['active']), ('Время боя за сессию', average)],
        chart(rows, days, ('active', 'created'), ('Активные', 'Новые'), 'Нет активности игроков'),
        ring('Вернулись в игру', s['returned'], s['active'], 'Активные игроки, которые заходили в один из дней после создания профиля.'),
        'Игроки считаются по профилям. Время усреднено по открытиям игры, включая сессии без боя. Паузы и меню не учитываются.')

    yield panel('battles', days, [
        ('Начато боёв', total), ('Победы', s['wins']), ('Поражения', s['losses']),
        ('Без результата', total - finished)],
        chart(rows, days, ('quick', 'campaign'), ('Быстрый бой', 'Кампания'), 'Боев за период нет'),
        ring('Доля побед', s['wins'], finished, 'Только завершённые бои.'),
        f"Кампания · Побед — {s['completed']}, прошли миссию — {s['finishers']} игроков. "
        "Бои отнесены к дате начала. Повтор с контрольной точки считается новой попыткой.")


def render(data, now):
    template = Path(__file__).with_name('report.html').read_text(encoding='utf-8')
    content = ''.join(html for days, _ in PERIODS for html in panels(data, days))
    buttons = ''.join(f'<button data-period="{days}" aria-pressed="{str(days == 7).lower()}">{label}</button>'
                      for days, label in PERIODS)

    return (template.replace('@updated', now.strftime('%d.%m.%Y · %H:%M'))
            .replace('@online', str(data['online'])).replace('@buttons', buttons).replace('@panels', content))
