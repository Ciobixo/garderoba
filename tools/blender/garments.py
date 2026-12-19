"""Garments cut as flat front and back pieces, closed at the seams before simulation."""
import math

import bpy
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt

from body import METERS, add_mesh, point

SPACING = 0.0058
# Half distance between front and back before the mannequin grows inside.
PILLOW = 0.011


def divide(start, end, skip_first=True):
    count = max(1, round(math.dist(start, end) / SPACING))
    points = [tuple(a + (b - a) * i / count for a, b in zip(start, end)) for i in range(count + 1)]
    return points[1:] if skip_first else points


def path(points, sewn):
    """Follows the points and marks every step as sewn to the other piece or open."""
    return [(p, sewn) for start, end in zip(points, points[1:]) for p in divide(start, end)]


def close_seams(outline):
    """A corner between a seam and an opening still belongs to the seam."""
    return [
        (p, sewn or (index + 1 < len(outline) and outline[index + 1][1]))
        for index, (p, sewn) in enumerate(outline)
    ]


def arc(corner, depth, steps=10):
    """Curved opening from the middle, at "depth", up to the corner."""
    x, y = corner
    angles = [math.pi / 2 * i / steps for i in range(steps + 1)]
    return [((x * math.sin(a), depth - (depth - y) * (1 - math.cos(a))), False) for a in angles]


def tshirt_outline(is_back):
    """Half outline, from the middle of the collar to the middle of the hem."""
    neck, hem = (0.043, 0.16), (0.134, 0.53)
    sleeve_out, sleeve_in = (0.196, 0.262), (0.14, 0.322)
    return close_seams(
        arc(neck, 0.17 if is_back else 0.195)
        + path([neck, (0.108, 0.183), sleeve_out], True)
        + path([sleeve_out, sleeve_in], False)
        + path([sleeve_in, (0.133, 0.29), hem], True)
        + path([hem, (0, hem[1])], False)
    )


# "lift": starts this much above its place, to settle down.
GARMENTS = {
    "tshirt": {"outline": tshirt_outline, "lift": 0.022,
               "mass": 0.2, "tension": 18, "bending": 0.05, "friction": 12},
}


def is_inside(x, y, polygon):
    inside = False
    for (x0, y0), (x1, y1) in zip(polygon, polygon[1:] + polygon[:1]):
        if (y0 > y) != (y1 > y) and x < (x1 - x0) * (y - y0) / (y1 - y0) + x0:
            inside = not inside
    return inside


def make_panel(half):
    mirrored = [((-x, y), sewn) for (x, y), sewn in reversed(half[1:-1])]
    outline = half + mirrored
    polygon = [p for p, _ in outline]
    inner = []
    row = 0
    y = min(p[1] for p in polygon)
    while y < max(p[1] for p in polygon):
        x = -0.3 + (SPACING / 2 if row % 2 else 0)
        while x < 0.3:
            if is_inside(x, y, polygon) and min(math.dist((x, y), p) for p in polygon) > SPACING * 0.7:
                inner.append((x, y))
            x += SPACING
        y += SPACING * 0.866
        row += 1
    edges = [(i, (i + 1) % len(polygon)) for i in range(len(polygon))]
    vertices, _, faces, *_ = delaunay_2d_cdt([Vector(p) for p in polygon + inner], edges, [], 1, 1e-7)
    assert len(vertices) == len(polygon) + len(inner), "the outline crosses itself"
    sewn = [i for i, (_, is_sewn) in enumerate(outline) if is_sewn]
    return [tuple(v) for v in vertices], faces, [(outline[i][0], i) for i in sewn]


def make_garment(design, fabric):
    front, front_faces, front_seams = make_panel(design["outline"](False))
    back, back_faces, back_seams = make_panel(design["outline"](True))
    seam_points = [p for p, _ in front_seams]

    def lifted(x, y, side):
        distance = min(math.dist((x, y), p) for p in seam_points)
        return point(x, y - design["lift"], side * min(PILLOW, distance))

    # Front and back share their seam vertices; the back gets new numbers for the rest.
    key = lambda p: tuple(round(v, 6) for v in p)
    shared = {key(p): i for p, i in front_seams}
    renumber, extra = {}, []
    for index, position in enumerate(back):
        if key(position) in shared and index in {i for _, i in back_seams}:
            renumber[index] = shared[key(position)]
        else:
            renumber[index] = len(front) + len(extra)
            extra.append(position)
    vertices = [lifted(x, y, 1) for x, y in front] + [lifted(x, y, -1) for x, y in extra]
    faces = [tuple(f) for f in front_faces] + [tuple(renumber[i] for i in reversed(f)) for f in back_faces]
    garment = add_mesh("Garment", vertices, faces, fabric)

    # The flat pattern is the texture: u across, v down, plus a flag for the back piece.
    mesh = garment.data
    flat = front + extra
    uv, piece = mesh.uv_layers.new(name="Pattern"), mesh.uv_layers.new(name="Piece")
    for face in mesh.polygons:
        for loop in face.loop_indices:
            x, y = flat[mesh.loops[loop].vertex_index]
            uv.data[loop].uv = (x + 0.5, y)
            piece.data[loop].uv = (1.0 if face.index >= len(front_faces) else 0.0, 0)
    return garment


def add_cloth(garment, design, frames, gravity_frame):
    cloth = garment.modifiers.new("Cloth", "CLOTH")
    settings = cloth.settings
    settings.quality = 10
    settings.mass = design["mass"]
    settings.air_damping = 1.5
    settings.tension_stiffness = settings.compression_stiffness = design["tension"]
    settings.shear_stiffness = design["tension"] / 2
    settings.bending_stiffness = design["bending"]
    for frame, value in ((1, 0.0), (gravity_frame, 0.0), (gravity_frame + 10, 1.0)):
        settings.effector_weights.gravity = value
        settings.effector_weights.keyframe_insert("gravity", frame=frame)
    contact = cloth.collision_settings
    contact.collision_quality = 5
    contact.distance_min = 0.004
    contact.use_self_collision = True
    contact.self_distance_min = 0.003
    cloth.point_cache.frame_end = frames


def finish_garment(garment):
    """Freezes the simulated shape and returns the height of its top, as a check."""
    mesh = bpy.data.meshes.new_from_object(garment.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    garment.modifiers.clear()
    garment.data = mesh
    thickness = garment.modifiers.new("thickness", "SOLIDIFY")
    thickness.thickness, thickness.offset = 0.002, 1
    subdivision = garment.modifiers.new("smooth", "SUBSURF")
    subdivision.levels = subdivision.render_levels = 2
    return 1 - max(v.co.z for v in mesh.vertices) / METERS
