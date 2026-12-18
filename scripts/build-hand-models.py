"""Convert the CC BY 4.0 Russian Handwritings Tracked samples into browser models.

Run from the project root: python scripts/build-hand-models.py DATASET_CHECKOUT 11=8 13=6 22=4
Git's archive preserves case-sensitive Cyrillic filenames even on Windows.
"""

import csv
import io
import json
import math
import statistics
import subprocess
import sys
import tarfile
from pathlib import Path

REVISION = 'c662902'
ALPHABET = 'абвгдеёжзийклмнопрстуфхцчшщъыьэюя'
DIGITS = '0123456789'
LOOPS = 'дзруфцщ'
ASCENDERS = 'бврф'
DIACRITICS = 'ёй'
WORD_TRACKS = ('да', 'ещё', 'чаю', 'булок', 'этих')


def stroke_points(coordinates, times):
    values = list(map(int, next(csv.reader([coordinates]), [])))
    delays = list(map(int, next(csv.reader([times]), [])))
    points = list(zip(values[::2], values[1::2], strict=True))
    strokes = []
    for (x, y), delay in zip(points, delays, strict=True):
        if not strokes or delay >= 90 or math.dist((x, -y), strokes[-1][-1]) > 58:
            strokes.append([])
        point = (x, -y)
        if not strokes[-1] or point != strokes[-1][-1]:
            strokes[-1].append(point)
    return strokes


def distance_to_segment(point, start, end):
    dx, dy = end[0] - start[0], end[1] - start[1]
    if dx == dy == 0:
        return math.dist(point, start)
    fraction = ((point[0] - start[0]) * dx + (point[1] - start[1]) * dy) / (dx * dx + dy * dy)
    t = min(1, max(0, fraction))
    return math.dist(point, (start[0] + t * dx, start[1] + t * dy))


def simplify(points, tolerance):
    if len(points) < 3:
        return points
    distance, i = max((distance_to_segment(p, points[0], points[-1]), i) for i, p in enumerate(points[1:-1], 1))
    if distance <= tolerance:
        return [points[0], points[-1]]
    return simplify(points[:i + 1], tolerance)[:-1] + simplify(points[i:], tolerance)


def height(strokes):
    y = [p[1] for stroke in strokes for p in stroke]
    return max(y) - min(y) if y else 0


def normalize(strokes, x_height, baseline, target_width=0):
    points = [p for stroke in strokes for p in stroke]
    left, right = min(p[0] for p in points), max(p[0] for p in points)
    scale = 30 / x_height
    stretch = min(1.35, max(0.8, target_width / max(1, (right - left) * scale))) if target_width else 1
    advance = max(10, round((right - left) * scale * stretch + 5))
    paths = []
    for stroke in strokes:
        normalized = [(round(2 + (x - left) * scale * stretch), round((y - baseline) * scale)) for x, y in stroke]
        paths.append([value for point in simplify(normalized, 0.75) for value in point])
    return [advance, paths]


def build_model(files, sessions):
    glyphs = {}
    words = {}
    for session in sessions:
        def load(char):
            key = f'{session}/{char}'
            if key not in files:
                return []
            return stroke_points(files[key], files[key + '_times'])

        tracks = {char: load(char) for char in ALPHABET + ALPHABET.upper() + DIGITS}
        x_height = statistics.median(height(tracks[c]) for c in 'аеиномстш' if tracks[c])
        for char, strokes in tracks.items():
            if height(strokes) < x_height * 0.35 or height(strokes) > x_height * 2.9:
                continue
            # Dots and breves fit above the line; loops on descenders hang below it.
            main = max(strokes, key=lambda stroke: height([stroke])) if char.lower() in DIACRITICS else [p for stroke in strokes for p in stroke]
            bottom = max(y for _, y in main)
            if char in LOOPS:
                top = min(y for _, y in main)
                bottom = min(bottom, top + x_height * (1.55 if char in ASCENDERS else 1.02))
            glyphs.setdefault(char, []).append(normalize(strokes, x_height, bottom))
        for word in WORD_TRACKS:
            strokes = load(f'extra/{word}')
            if height(strokes) < x_height * 0.55 or height(strokes) > x_height * 3:
                continue
            points = [p for stroke in strokes for p in stroke]
            baseline = statistics.quantiles([y for _, y in points], n=10, method='inclusive')[8]
            desired_width = sum(glyphs[c][-1][0] for c in word if c in glyphs) - 3 * (len(word) - 1)
            words.setdefault(word, []).append(normalize(strokes, x_height, baseline, desired_width))
    missing = set(ALPHABET + ALPHABET.upper() + DIGITS) - glyphs.keys()
    if missing:
        raise ValueError(f'Missing {sorted(missing)} in {sessions}')
    return { 'glyphs': glyphs, 'words': words }


def main():
    dataset = sys.argv[1]
    profiles = dict(pair.split('=') for pair in sys.argv[2:])
    if not profiles:
        raise SystemExit('Specify model=writer pairs, e.g. 11=8')
    archive = subprocess.check_output(['git', '-C', dataset, 'archive', REVISION])
    allowed = set(ALPHABET + ALPHABET.upper() + DIGITS) | {f'extra/{word}' for word in WORD_TRACKS}
    allowed |= {name + '_times' for name in allowed}
    with tarfile.open(fileobj=io.BytesIO(archive)) as tar:
        files = {
            entry.name: tar.extractfile(entry).read().decode('utf-8').strip()
            for entry in tar if entry.isfile() and entry.name.split('/', 1)[-1] in allowed
        }
    target = Path('src/handwriting/models')
    target.mkdir(parents=True, exist_ok=True)
    for model, writer in profiles.items():
        sessions = sorted({name.split('/')[0] for name in files if name.startswith(f'w_{writer}_')})
        data = build_model(files, sessions)
        path = target / f'hand-{int(model)}.json'
        path.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8', newline='\n')
        print(path, len(sessions), sum(map(len, data['glyphs'].values())), path.stat().st_size)


if __name__ == '__main__':
    main()
