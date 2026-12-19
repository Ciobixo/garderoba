"""Long-sleeved tops and jackets modelled directly: a body, two lowered sleeves and a collar, melted together."""
import json
import math

import bpy
from mathutils import Vector, noise

from body import ARM_REST, METERS, SHOULDER, ellipsoid, join, loft, point, smooth_rows

# Sleeves have their own place on the flat pattern, beside the body: see docs/js/landmarks.js.
SLEEVE_CENTER, SLEEVE_HALF, SLEEVE_TOP = 0.3, 0.05, 0.05
PATTERN_HALF = 0.134
# The seam between body and sleeve, then the gap between them: (height, x).
ARMHOLE_TOP, ARMPIT = 0.192, 0.29

# "torso": (height, half width, half depth). "sleeve": (distance from the shoulder, radius).
DESIGNS = {
    "sweater": {
        "torso": [
            (0.1435, 0.030, 0.030), (0.150, 0.0325, 0.033), (0.158, 0.0365, 0.037), (0.1645, 0.045, 0.041),
            (0.171, 0.063, 0.045), (0.178, 0.084, 0.049), (0.187, 0.104, 0.053), (0.205, 0.1145, 0.058),
            (0.25, 0.1125, 0.062), (0.29, 0.106, 0.063), (0.33, 0.1, 0.063), (0.4, 0.099, 0.062), (0.47, 0.104, 0.066),
            (0.51, 0.1075, 0.069), (0.523, 0.107, 0.068), (0.55, 0.1045, 0.066),
        ],
        "sleeve": [
            (-0.012, 0.012), (-0.006, 0.022), (0.004, 0.0255), (0.04, 0.0305), (0.09, 0.0295), (0.15, 0.027),
            (0.2, 0.0255), (0.235, 0.0245), (0.249, 0.0225), (0.256, 0.0185), (0.275, 0.0175),
        ],
        "seam": [(0.17, 0.12), (0.192, 0.119), (0.24, 0.111), (0.29, 0.105), (0.35, 0.105), (0.56, 0.124)],
        "folds": 1.0,
    },
    "jacket": {
        "torso": [
            (0.1405, 0.034, 0.034), (0.148, 0.0385, 0.039), (0.157, 0.0425, 0.044), (0.1635, 0.051, 0.048),
            (0.170, 0.071, 0.053), (0.178, 0.094, 0.058), (0.188, 0.111, 0.062), (0.206, 0.122, 0.067),
            (0.25, 0.12, 0.071), (0.29, 0.1145, 0.073), (0.34, 0.1095, 0.073), (0.4, 0.1095, 0.072), (0.47, 0.113, 0.074),
            (0.55, 0.114, 0.075), (0.66, 0.117, 0.076),
        ],
        "sleeve": [
            (-0.015, 0.014), (-0.008, 0.026), (0.004, 0.03), (0.04, 0.035), (0.09, 0.0345), (0.15, 0.032),
            (0.2, 0.0295), (0.24, 0.0275), (0.276, 0.0255),
        ],
        "seam": [(0.17, 0.122), (0.192, 0.121), (0.24, 0.117), (0.29, 0.1135), (0.35, 0.113), (0.66, 0.135)],
        "folds": 0.75,
    },
}


def lookup(rows, at):
    for low, high in zip(rows, rows[1:]):
        if at <= high[0]:
            break
    t = min(1, max(0, (at - low[0]) / (high[0] - low[0])))
    return low[1] + (high[1] - low[1]) * t


def ease(value, start, end):
    t = min(1, max(0, (value - start) / (end - start)))
    return t * t * (3 - 2 * t)


def round_share(share):
    """Share of the flat fabric between the middle and a point seen on a round body."""
    return math.asin(min(1, max(-1, share))) * 2 / math.pi


def arm_position(x, y):
    """Distance along the arm and, positive outwards, from its middle line."""
    dx, dy = x - SHOULDER[0], y - SHOULDER[1]
    sin, cos = math.sin(ARM_REST), math.cos(ARM_REST)
    return dx * sin + dy * cos, dx * cos - dy * sin


def body_pattern(design, x, y):
    seam = lookup(design["seam"], y) if y < ARMPIT else lookup(design["torso"], y)
    flat = x / seam
    share = flat + (round_share(x / lookup(design["torso"], y)) - flat) * ease(y, 0.22, 0.31)
    return PATTERN_HALF * min(1.05, share), y


def sleeve_pattern(design, x, y):
    along, across = arm_position(x, y)
    flat = min(1.1, max(-1.1, across / lookup(design["sleeve"], along)))
    share = flat + (round_share(flat) - flat) * ease(along, 0.05, 0.12)
    return SLEEVE_CENTER + SLEEVE_HALF * share, SLEEVE_TOP + along


def describe(design):
    """Pattern corners to copy into docs/js/landmarks.js."""
    heights = [ARMHOLE_TOP + (ARMPIT - ARMHOLE_TOP) * i / 3 for i in range(4)]
    seam = [(lookup(design["seam"], y), y) for y in heights]
    show = lambda p: [round(v, 4) for v in p]
    neck = (0.043, 0.163)
    return json.dumps({
        "neck": show(body_pattern(design, *neck)),
        "seam": [[show(body_pattern(design, *p)), show(sleeve_pattern(design, *p))] for p in seam],
    })


def fold(x, y, side, is_sleeve):
    along, across = arm_position(x, y)
    at = lambda a, b, seed: noise.noise(Vector((a, b, seed + side * 5)))
    if is_sleeve:
        elbow = math.exp(-((along - 0.135) / 0.04) ** 2)
        wrist = ease(along, 0.17, 0.235) * (1 - ease(along, 0.244, 0.252))
        crosswise = at(across * 18, along * 62 + across * 30, 3)
        return crosswise * (0.0016 + 0.004 * elbow + 0.0042 * wrist) + 0.0022 * at(across * 40, along * 8, 9)
    # Creases pulled from the armpit towards the waist, long soft waves further down.
    middle = side * x  # The front is one piece, so its waves cross the middle line.
    pulled = at((y - ARMPIT) * 30 - x * 24, (y - ARMPIT) * 6 + x * 5, 13)
    near = math.exp(-(math.hypot(x - 0.09, y - 0.31) / 0.055) ** 2)
    waves = noise.noise(Vector((middle * 30, y * 5, 21))) * ease(y, 0.26, 0.42)
    return 0.005 * pulled * near + 0.005 * waves


def make_upper(name, fabric):
    design = DESIGNS[name]
    torso = [(y, w, d) for y, w, d in design["torso"]]
    parts = [loft("torso", [
        (point(0, y), Vector((w * METERS, 0, 0)), Vector((0, -d * METERS, 0))) for y, w, d in smooth_rows(torso)
    ], sides=96)]
    sin, cos = math.sin(ARM_REST), math.cos(ARM_REST)
    for side in (-1, 1):
        parts.append(ellipsoid("bust", point(side * 0.04, 0.268, 0.008), (0.052, 0.05, 0.056)))
        parts.append(loft("sleeve", [
            (point(side * (SHOULDER[0] + along * sin), SHOULDER[1] + along * cos),
             Vector((side * r * cos * METERS, 0, r * sin * METERS)), Vector((0, -r * 1.12 * METERS, 0)))
            for along, r in smooth_rows(design["sleeve"])
        ], sides=64))
    garment = join(parts, "Garment")
    bpy.context.view_layer.objects.active = garment
    remesh = garment.modifiers.new("remesh", "REMESH")
    remesh.mode, remesh.voxel_size = "VOXEL", 0.0036
    relax = garment.modifiers.new("relax", "SMOOTH")
    relax.factor, relax.iterations = 0.5, 24
    for modifier in ("remesh", "relax"):
        bpy.ops.object.modifier_apply(modifier=modifier)

    mesh = garment.data
    place = lambda co: (co.x / METERS, 1 - co.z / METERS)
    is_sleeve_at = lambda x, y: abs(x) > lookup(design["seam"], y) and y > 0.17
    moved = []
    for vertex in mesh.vertices:
        x, y = place(vertex.co)
        side = -1 if x < 0 else 1
        strength = design["folds"] * METERS * fold(abs(x), y, side, is_sleeve_at(x, y)) if vertex.normal.y < 0.2 else 0
        moved.append(vertex.co + vertex.normal * strength)
    for vertex, co in zip(mesh.vertices, moved):
        vertex.co = co

    mesh.materials.clear()
    mesh.materials.append(fabric)
    mesh.shade_smooth()
    uv, piece = mesh.uv_layers.new(name="Pattern"), mesh.uv_layers.new(name="Piece")
    for polygon in mesh.polygons:
        x, y = place(polygon.center)
        side = -1 if x < 0 else 1
        pattern = sleeve_pattern if is_sleeve_at(x, y) else body_pattern
        for loop in polygon.loop_indices:
            px, py = place(mesh.vertices[mesh.loops[loop].vertex_index].co)
            u, v = pattern(design, side * px, py)
            uv.data[loop].uv = (side * u + 0.5, v)
            piece.data[loop].uv = (0, 0)
    print("PATTERN", name, describe(design))
    return garment
