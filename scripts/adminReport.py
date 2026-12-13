import gzip
import json
import subprocess
import sys
from collections import Counter
from datetime import datetime
from hashlib import sha256
from pathlib import Path
from tempfile import NamedTemporaryFile

from visits import MOSCOW, visit_events
from admin.dashboard import render


def entries(directory):
    for path in sorted(directory.glob('visits*.log*')):
        reader = gzip.open if path.suffix == '.gz' else open

        with reader(path, 'rt', encoding='utf-8') as stream:
            yield from stream


def import_rows(lines):
    counts = Counter()

    for moment, event, visitor, timestamp in visit_events(lines):
        key = f'{timestamp}|{event}|{visitor}'
        counts[key] += 1
        digest = sha256(f'{key}|{counts[key]}'.encode()).hexdigest()
        yield f"{digest},{moment.isoformat()},{event},{visitor or ''}\n"


def publish(directory, target):
    query = Path(__file__).with_name('admin').joinpath('report.sql').read_text(encoding='utf-8')
    script = """BEGIN;
CREATE TEMP TABLE incoming (LIKE visits) ON COMMIT DROP;
COPY incoming FROM STDIN WITH (FORMAT csv);
""" + ''.join(import_rows(entries(directory))) + """\\.
INSERT INTO visits SELECT * FROM incoming ON CONFLICT DO NOTHING;
COMMIT;
""" + query
    data = subprocess.check_output(['psql', '-XqAt', '-v', 'ON_ERROR_STOP=1', '-d', 'vibe_profiles'],
                                   input=script, encoding='utf-8', timeout=45)
    html = render(json.loads(data), datetime.now(MOSCOW))

    with NamedTemporaryFile('w', dir=target.parent, delete=False, encoding='utf-8') as output:
        output.write(html)

    Path(output.name).replace(target)


if __name__ == '__main__':
    publish(Path(sys.argv[1]), Path(sys.argv[2]))
