"""Convert WAV effects to Ogg Vorbis for the game."""

from argparse import ArgumentParser
from pathlib import Path
from sys import path
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]
path.insert(0, str(ROOT / '.tmp/ogg-tools'))

try:
    import numpy as np
    import soundfile as sf
except ImportError:
    raise SystemExit('Установите зависимости: python3 -m pip install --target .tmp/ogg-tools soundfile==0.13.1')


def convert(source: Path, target: Path, compression: float) -> int:
    samples, rate = sf.read(source, dtype='float32', always_2d=True)

    target.parent.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(dir=target.parent) as directory:
        output = Path(directory) / target.name
        sf.write(output, samples, rate, format='OGG', subtype='VORBIS', compression_level=compression)
        decoded, frequency = sf.read(output, dtype='float32', always_2d=True)

        if frequency != rate or decoded.shape != samples.shape or not np.isfinite(decoded).all():
            raise ValueError(f'{source}: некорректный результат декодирования')

        # Ogg stream serial numbers can change even when the decoded samples match.
        if target.exists():
            previous, previous_rate = sf.read(target, dtype='float32', always_2d=True)
            if previous_rate == rate and np.array_equal(previous, decoded):
                return target.stat().st_size

        output.replace(target)
        return target.stat().st_size


def main() -> None:
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('directory', nargs='?', type=Path, default=ROOT / 'art/audio')
    parser.add_argument('--output', type=Path, default=ROOT / 'public/assets')
    parser.add_argument('--compression', type=float, default=.6, help='0 – лучшее качество, 1 – максимальное сжатие')
    args = parser.parse_args()
    sources = sorted(args.directory.rglob('*.wav'))

    if sources and 0 <= args.compression <= 1:
        report(sources, args.directory, args.output, args.compression)
    else:
        parser.error('Укажите каталог с WAV и степень сжатия от 0 до 1')


def report(sources: list[Path], directory: Path, output: Path, compression: float) -> None:
    original = 0
    encoded = 0

    for source in sources:
        before = source.stat().st_size
        target = output / source.relative_to(directory).with_suffix('.ogg')
        after = convert(source, target, compression)

        original += before
        encoded += after
        print(f'{source.name}: {before} → {after} Б')

    print(f'Итого: {original} → {encoded} Б, экономия {1 - encoded / original:.1%}')


if __name__ == '__main__':
    main()
