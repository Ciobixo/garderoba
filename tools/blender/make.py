"""Shapes one garment on the mannequin and renders it.

Run: blender --background --python make.py -- GARMENT OUTPUT_DIR
GARMENT is jeans or a name from garments.py or uppers.py.
"""
import sys
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).resolve().parent))
import body
import garments
from render import render_all
from trousers import make_trousers
from uppers import DESIGNS, make_upper

FRAMES = 150
INFLATED_AT = 40
GRAVITY_FRAME = 40
ARMS_DOWN = (58, 103)


def add_collision(item, friction):
    item.modifiers.new("Collision", "COLLISION")
    item.collision.thickness_outer = 0.004
    item.collision.cloth_friction = friction


def simulate(name, mannequin, fabric):
    design = garments.GARMENTS[name]
    for item in mannequin:
        add_collision(item, design["friction"])
    garment = garments.make_garment(design, fabric)
    garments.add_cloth(garment, design, FRAMES, GRAVITY_FRAME)
    for frame in range(1, FRAMES + 1):
        bpy.context.scene.frame_set(frame)
    top = garments.finish_garment(garment)
    print(f"RESULT {name} top={top:.3f}")
    return garment


name, folder = sys.argv[sys.argv.index("--") + 1:]
out = Path(folder)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.context.scene.frame_end = FRAMES
mannequin = body.make_mannequin(INFLATED_AT, ARMS_DOWN)
fabric = body.material("Fabric", (0.8, 0.8, 0.8), 0.9)
if name == "jeans":
    bpy.context.scene.frame_set(FRAMES)
    garment = make_trousers(fabric)
elif name in DESIGNS:
    bpy.context.scene.frame_set(FRAMES)
    garment = make_upper(name, fabric)
else:
    garment = simulate(name, mannequin, fabric)
whole = body.merge_mannequin(mannequin)
bpy.ops.wm.save_as_mainfile(filepath=str(out / f"{name}.blend"))
# Uppers cover the body completely; the app cuts their neckline.
render_all(whole, garment, out / name, is_body_hidden=name in DESIGNS)
