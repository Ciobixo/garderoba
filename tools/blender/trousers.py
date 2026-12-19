"""Straight trousers modelled directly. Simulated denim crumples around the legs instead of hanging."""
import math

from mathutils import Vector, noise

from body import METERS, add_mesh, point, smooth_rows

ROWS, COLUMNS = 260, 48
# The flat pattern, as used in docs/js/landmarks.js: (height, inner edge, outer edge).
PATTERN = [
    (0.372, 0, 0.088), (0.42, 0, 0.115), (0.48, 0, 0.135), (0.585, 0, 0.148), (0.597, 0, 0.147),
    (0.62, 0.005, 0.1425), (0.72, 0.008, 0.126), (0.75, 0.009, 0.1235), (0.905, 0.014, 0.112),
]
# On the body: (height, half width, depth, backwards offset) down to the crotch ...
HIPS = [
    (0.385, 0.0735, 0.052), (0.41, 0.08, 0.057), (0.45, 0.0925, 0.065), (0.49, 0.099, 0.0695),
    (0.54, 0.1005, 0.0675), (0.6, 0.1, 0.064), (0.66, 0.098, 0.06),
]
# ... and (height, inner edge, outer edge, depth) of a leg.
LEG = [
    (0.5, 0.001, 0.1, 0.066), (0.58, 0.001, 0.1, 0.06), (0.66, 0.0035, 0.0965, 0.055), (0.74, 0.0065, 0.0915, 0.048),
    (0.82, 0.0085, 0.0885, 0.044), (0.918, 0.009, 0.087, 0.042),
]
CROTCH = 0.609
SPLIT = (0.56, 0.645)  # The hips turn into two legs between these heights.
WAIST_DIP = 0.005
HEM_DROP = 0.005


def lookup(rows, y):
    for low, high in zip(rows, rows[1:]):
        if y <= high[0]:
            break
    t = min(1, max(0, (y - low[0]) / (high[0] - low[0])))
    return [a + (b - a) * t for a, b in zip(low[1:], high[1:])]


def ease(value, start, end):
    t = min(1, max(0, (value - start) / (end - start)))
    return t * t * (3 - 2 * t)


def fold(x, y, side):
    """Depth of the creases: pulled from the crotch, soft at the knees, gathered above the shoes."""
    dx, dy = x, y - CROTCH
    reach = math.hypot(dx, dy)
    angle = math.atan2(dy, dx + 1e-6)
    pulled = noise.noise(Vector((angle * 2.6, reach * 9, 17 + side * 5))) * math.exp(-((reach - 0.05) / 0.035) ** 2)
    at = lambda sx, sy, seed: noise.noise(Vector((x * sx + y * 9, y * sy - x * 12, seed + side * 5)))
    knee = at(8, 34, 3) * math.exp(-((y - 0.745) / 0.045) ** 2)
    ankle = at(8, 48, 7) * ease(y, 0.83, 0.9)
    long = at(26, 5, 11) * ease(y, 0.6, 0.7)
    return 0.0045 * pulled + 0.0035 * knee + 0.0035 * ankle + 0.004 * long


def place(t, y, side, face, rows):
    """Point of the surface; t goes from the middle (or the inner seam) to the outer seam."""
    half_width, hip_depth = lookup(rows["hips"], y)
    inner, outer, leg_depth = lookup(rows["leg"], y)
    split = ease(y, *SPLIT)
    hip = (half_width * math.sin(t * math.pi / 2), hip_depth * math.cos(t * math.pi / 2))
    center, radius = (inner + outer) / 2, (outer - inner) / 2
    leg = (center - radius * math.cos(math.pi * t), leg_depth * math.sin(math.pi * t) ** 0.8)
    x, depth = (a + (b - a) * split for a, b in zip(hip, leg))
    crease = fold(x, y, side) * math.sin(math.pi * min(1, t + 0.5 * (1 - split))) if face > 0 else 0
    dip = WAIST_DIP * math.cos(t * math.pi / 2) * (1 - ease(y, 0.385, 0.45)) if face > 0 else 0
    drop = HEM_DROP * face * math.sin(math.pi * t) * ease(y, 0.8, 0.918)
    return point(side * x, y + dip + drop, face * depth + crease)


def make_trousers(fabric):
    rows = {"hips": smooth_rows(HIPS), "leg": smooth_rows(LEG)}
    (first, *_), (last, *_) = PATTERN[0], PATTERN[-1]
    top, bottom = HIPS[0][0], LEG[-1][0]
    vertices, flat, faces, backs = [], [], [], []
    for side in (-1, 1):
        for face in (1, -1):
            start = len(vertices)
            for r in range(ROWS + 1):
                v = first + (last - first) * r / ROWS
                y = top + (bottom - top) * r / ROWS
                inner, outer = lookup(PATTERN, v)
                for c in range(COLUMNS + 1):
                    t = c / COLUMNS
                    vertices.append(place(t, y, side, face, rows))
                    flat.append((side * (inner + (outer - inner) * t), v))
            for r in range(ROWS):
                for c in range(COLUMNS):
                    a = start + r * (COLUMNS + 1) + c
                    quad = (a, a + COLUMNS + 1, a + COLUMNS + 2, a + 1)
                    faces.append(quad if side * face > 0 else tuple(reversed(quad)))
                    backs.append(face < 0)
    garment = add_mesh("Garment", vertices, faces, fabric)
    mesh = garment.data
    uv, piece = mesh.uv_layers.new(name="Pattern"), mesh.uv_layers.new(name="Piece")
    for polygon in mesh.polygons:
        for loop in polygon.loop_indices:
            u, v = flat[mesh.loops[loop].vertex_index]
            uv.data[loop].uv = (u + 0.5, v)
            piece.data[loop].uv = (float(backs[polygon.index]), 0)
    weld = garment.modifiers.new("weld", "WELD")
    weld.merge_threshold = 0.0002 * METERS
    return garment
