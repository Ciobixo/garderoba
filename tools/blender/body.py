"""The 3D mannequin. Lengths are canvas units: 1 = canvas height, y down from the top."""
import math

import bpy
from mathutils import Vector

METERS = 1.8  # Height of the canvas in meters; cloth simulation needs real sizes.
SHOULDER = (0.097, 0.2)
ARM_SPREAD = math.radians(48)
ARM_REST = math.radians(11)
# Depth of the mannequin when the garment is put on, as a share of its real depth.
THIN = 0.1

# (height, half width, half depth, offset towards the viewer)
TORSO = [
    (0.022, 0.004, 0.005, 0), (0.028, 0.02, 0.025, 0), (0.045, 0.034, 0.042, 0), (0.075, 0.041, 0.05, 0),
    (0.1, 0.036, 0.045, 0.002), (0.12, 0.025, 0.034, 0.003), (0.133, 0.02, 0.024, 0), (0.15, 0.021, 0.023, 0),
    (0.163, 0.027, 0.026, 0), (0.171, 0.052, 0.032, 0), (0.178, 0.08, 0.037, 0), (0.189, 0.095, 0.042, 0),
    (0.22, 0.094, 0.05, 0.002), (0.25, 0.087, 0.055, 0.004), (0.28, 0.082, 0.054, 0.004), (0.33, 0.075, 0.048, 0.002),
    (0.38, 0.067, 0.044, 0), (0.41, 0.073, 0.049, 0), (0.45, 0.086, 0.057, -0.002), (0.49, 0.092, 0.062, -0.004),
    (0.515, 0.089, 0.056, -0.003), (0.535, 0.07, 0.038, -0.002), (0.545, 0.03, 0.015, 0),
]
# (height, center x, half width, half depth)
LEG = [
    (0.49, 0.046, 0.044, 0.05), (0.55, 0.045, 0.043, 0.048), (0.62, 0.042, 0.037, 0.042), (0.69, 0.039, 0.028, 0.032),
    (0.75, 0.04, 0.028, 0.033), (0.8, 0.04, 0.025, 0.03), (0.87, 0.039, 0.017, 0.02), (0.92, 0.039, 0.0145, 0.018),
    (0.95, 0.039, 0.016, 0.02), (0.962, 0.039, 0.016, 0.02),
]


def point(x, y, depth=0.0):
    """Canvas position to Blender; positive depth comes towards the viewer."""
    return Vector((x * METERS, -depth * METERS, (1 - y) * METERS))


def material(name, color, roughness=0.6):
    result = bpy.data.materials.new(name)
    result.use_nodes = True
    shader = result.node_tree.nodes["Principled BSDF"]
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Roughness"].default_value = roughness
    return result


def add_mesh(name, vertices, faces, surface=None):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    mesh.update()
    item = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(item)
    if surface:
        mesh.materials.append(surface)
    mesh.shade_smooth()
    return item


def loft(name, rings, surface=None, sides=40):
    """Skin over rings given as (center, axis a, axis b)."""
    vertices = [
        center + a * math.cos(2 * math.pi * i / sides) + b * math.sin(2 * math.pi * i / sides)
        for center, a, b in rings for i in range(sides)
    ]
    faces = [
        (r * sides + i, r * sides + (i + 1) % sides, (r + 1) * sides + (i + 1) % sides, (r + 1) * sides + i)
        for r in range(len(rings) - 1) for i in range(sides)
    ]
    last = (len(rings) - 1) * sides
    faces += [tuple(reversed(range(sides))), tuple(range(last, last + sides))]
    return add_mesh(name, vertices, faces, surface)


def smooth_rows(rows, steps=6):
    """Catmull-Rom interpolation between the hand-written rows."""
    result = []
    for i in range(len(rows) - 1):
        p0, p1, p2, p3 = rows[max(0, i - 1)], rows[i], rows[i + 1], rows[min(len(rows) - 1, i + 2)]
        for step in range(steps):
            t = step / steps
            result.append(tuple(
                0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)
                for a, b, c, d in zip(p0, p1, p2, p3)
            ))
    return result + [rows[-1]]


def ellipsoid(name, center, radii, surface=None):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=20, location=center)
    item = bpy.context.object
    item.name = name
    item.scale = tuple(radius * METERS for radius in radii)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if surface:
        item.data.materials.append(surface)
    item.data.shade_smooth()
    return item


def join(items, name):
    bpy.ops.object.select_all(action="DESELECT")
    for item in items:
        item.select_set(True)
    bpy.context.view_layer.objects.active = items[0]
    bpy.ops.object.join()
    items[0].name = name
    return items[0]


def make_torso(surface):
    parts = [loft("torso", [
        (point(0, y, offset), Vector((w * METERS, 0, 0)), Vector((0, -d * METERS, 0)))
        for y, w, d, offset in smooth_rows(TORSO)
    ])]
    for side in (-1, 1):
        parts.append(ellipsoid("bust", point(side * 0.037, 0.262, 0.034), (0.036, 0.03, 0.04)))
        parts.append(loft("leg", [
            (point(side * x, y), Vector((w * METERS, 0, 0)), Vector((0, -d * METERS, 0)))
            for y, x, w, d in smooth_rows(LEG)
        ]))
        # Feet turned slightly outwards, so they read as feet from the front.
        parts.append(limb("foot", point(side * 0.039, 0.944, -0.012), point(side * 0.056, 0.957, 0.07),
                          [0.012, 0.0165, 0.0175, 0.017, 0.009], None))
    body = join(parts, "Body")
    remesh = body.modifiers.new("remesh", "REMESH")
    remesh.mode, remesh.voxel_size, remesh.use_smooth_shade = "VOXEL", 0.007, True
    relax = body.modifiers.new("relax", "SMOOTH")
    relax.factor, relax.iterations = 0.5, 12
    bpy.context.view_layer.objects.active = body
    bpy.ops.object.modifier_apply(modifier="remesh")
    bpy.ops.object.modifier_apply(modifier="relax")
    body.data.materials.clear()
    body.data.materials.append(surface)
    return body


def limb(name, start, end, radii, surface):
    """Tapered round piece from start to end; radii in canvas units along its length."""
    direction = (end - start).normalized()
    side = direction.cross(Vector((0, 1, 0))).normalized()
    other = direction.cross(side)
    rows = smooth_rows([(i / (len(radii) - 1), r) for i, r in enumerate(radii)])
    return loft(name, [
        (start.lerp(end, t), side * r * METERS, other * r * METERS) for t, r in rows
    ], surface, 24)


# (distance from the shoulder, radius) of a relaxed arm.
ARM = [
    (-0.014, 0.004), (-0.009, 0.0135), (0.0, 0.0182), (0.03, 0.0195), (0.08, 0.0172), (0.125, 0.0145),
    (0.145, 0.0142), (0.17, 0.0155), (0.2, 0.0142), (0.24, 0.0108), (0.268, 0.0092), (0.285, 0.01),
]


def make_arm(side, surface):
    """Built hanging straight down, then turned around the shoulder."""
    x, y = SHOULDER
    at = lambda dx, dy, depth=0.0: point(side * (x + dx), y + dy, depth)
    parts = [
        loft("arm", [
            (at(0, dy), Vector((r * METERS, 0, 0)), Vector((0, -r * METERS, 0))) for dy, r in smooth_rows(ARM)
        ], surface, 24),
        ellipsoid("palm", at(0, 0.293, 0.002), (0.0135, 0.0085, 0.021), surface),
        limb("thumb", at(-0.01, 0.285, 0.004), at(-0.018, 0.319, 0.01), [0.004, 0.005, 0.0045, 0.002], surface),
    ]
    for i, length in enumerate((0.034, 0.039, 0.036, 0.029)):
        dx = -0.0108 + i * 0.0073
        parts.append(limb("finger", at(dx, 0.304, 0.002), at(dx * 1.25, 0.308 + length, 0.007),
                          [0.003, 0.0034, 0.0031, 0.0018], surface))
    arm = join(parts, "Arm")
    bpy.context.scene.cursor.location = point(side * x, y)
    bpy.ops.object.origin_set(type="ORIGIN_CURSOR")
    return arm


def lower_arm(arm, side, frames):
    start, end = frames
    for frame, angle in ((1, ARM_SPREAD), (start, ARM_SPREAD), (end, ARM_REST)):
        arm.rotation_euler = (0, -side * angle, 0)
        arm.keyframe_insert("rotation_euler", frame=frame)


def inflate(item, end_frame):
    """Starts almost flat, so a closed garment fits around it, then grows to full depth."""
    for frame, depth in ((1, THIN), (end_frame, 1.0)):
        item.scale = (1, depth, 1)
        item.keyframe_insert("scale", frame=frame)


def make_mannequin(inflated_at, arms_down):
    white = material("White", (0.9, 0.895, 0.89), 0.5)
    body = make_torso(white)
    arms = [make_arm(side, white) for side in (-1, 1)]
    for side, arm in zip((-1, 1), arms):
        lower_arm(arm, side, arms_down)
    for item in (body, *arms):
        inflate(item, inflated_at)
    return [body, *arms]


def merge_mannequin(parts):
    """One seamless figure in the final pose, for rendering."""
    for part in parts:
        part.modifiers.clear()
        bpy.ops.object.select_all(action="DESELECT")
        part.select_set(True)
        bpy.context.view_layer.objects.active = part
        matrix = part.matrix_world.copy()
        part.animation_data_clear()
        part.matrix_world = matrix
        bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    whole = join(parts, "Mannequin")
    remesh = whole.modifiers.new("remesh", "REMESH")
    remesh.mode, remesh.voxel_size, remesh.use_smooth_shade = "VOXEL", 0.0025, True
    relax = whole.modifiers.new("relax", "SMOOTH")
    relax.factor, relax.iterations = 0.5, 4
    return whole
