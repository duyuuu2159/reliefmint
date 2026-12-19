"""Check a binary STL without relying on the generator (Python 3.10+, stdlib)."""
from __future__ import annotations
from collections import Counter, defaultdict
from math import isclose, hypot, isfinite
from pathlib import Path
from struct import Struct, unpack_from
import sys


def subtract(a, b):
    return tuple(x - y for x, y in zip(a, b))


def cross(a, b):
    x, y, z = a
    i, j, k = b
    return y*k - z*j, z*i - x*k, x*j - y*i


def dot(a, b):
    return sum(x*y for x, y in zip(a, b))


def inspect(filename, paired_obj=None):
    raw = Path(filename).read_bytes()
    count = unpack_from("<I", raw, 80)[0]
    triangle = Struct("<12fH")
    assert len(raw) == 84 + count * triangle.size
    indices = {}
    balance = Counter()
    incidence = Counter()
    volume = 0.0
    expected = []
    vertices = []
    if paired_obj:
        for line in Path(paired_obj).read_text(encoding="utf-8").splitlines():
            parts = line.split()
            if line.startswith("v "):
                vertices.append(tuple(map(float, parts[1:])))
            if line.startswith("f "):
                assert len(parts) == 4
                expected.append(tuple(vertices[int(t) - 1] for t in parts[1:]))
        assert len(expected) == count
    for i in range(count):
        values = triangle.unpack_from(raw, 84 + i * triangle.size)
        assert values[-1] == 0 and all(map(isfinite, values))
        n, a, b, c = (values[k:k+3] for k in range(0, 12, 3))
        if expected:
            assert (a, b, c) == expected[i], i
        normal = cross(subtract(b, a), subtract(c, a))
        area = hypot(*normal)
        assert area > 0 and isclose(hypot(*n), 1, rel_tol=1e-6)
        assert isclose(dot(n, normal) / area, 1, rel_tol=1e-6)
        volume += dot(a, cross(b, c)) / 6
        ia, ib, ic = [indices.setdefault(v, len(indices)) for v in (a, b, c)]
        for left, right in [(ia, ib), (ib, ic), (ic, ia)]:
            edge = min(left, right), max(left, right)
            incidence[edge] += 1
            balance[edge] += 1 if left < right else -1
    assert volume > 0
    assert len(indices) - len(incidence) + count == 2
    assert set(incidence.values()) == {2} and set(balance.values()) == {0}
    links = defaultdict(list)
    for a, b in incidence:
        links[a].append(b)
        links[b].append(a)
    seen, pending = {0}, [0]
    while pending:
        for adjacent in links[pending.pop()]:
            if adjacent not in seen:
                pending.append(adjacent)
                seen.add(adjacent)
    assert len(seen) == len(indices)
    xyz = list(zip(*indices))
    assert [min(axis) for axis in xyz] == [0, 0, 0]
    dims = " x ".join(f"{max(axis):.4f}" for axis in xyz)
    print(f"{count} triangles; {len(indices)} vertices; {len(incidence)} paired edges; connected, closed, oriented; {dims} mm; {volume:.4f} mm^3.")
    if expected:
        print("OBJ coincides with STL at every triangle and vertex.")


if __name__ == "__main__":
    inspect(*sys.argv[1:])
