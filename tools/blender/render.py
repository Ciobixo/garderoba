"""Renders the layers the app needs: mannequin, fabric light and pattern position."""
import math

import bpy
from mathutils import Vector

from body import METERS, point

SIZE = (1080, 1440)


def add_light(name, location, power, size):
    data = bpy.data.lights.new(name, "AREA")
    data.energy, data.size = power, size
    light = bpy.data.objects.new(name, data)
    light.location = location
    light.rotation_euler = (point(0, 0.45) - Vector(location)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.collection.objects.link(light)


def set_up_scene():
    scene = bpy.context.scene
    camera_data = bpy.data.cameras.new("Camera")
    camera_data.type, camera_data.ortho_scale = "ORTHO", METERS
    camera = bpy.data.objects.new("Camera", camera_data)
    camera.location = (0, -5, METERS / 2)
    camera.rotation_euler = (math.pi / 2, 0, 0)
    bpy.context.collection.objects.link(camera)
    scene.camera = camera
    add_light("Key", (-2.8, -2.0, 3.0), 105, 0.8)
    add_light("Fill", (2.5, -3.0, 1.4), 14, 2.5)
    add_light("Rim", (1.5, 2.0, 2.6), 45, 1.2)
    world = bpy.data.worlds.new("World")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (1, 1, 1, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 0.3
    scene.world = world
    scene.render.engine = "CYCLES"
    scene.render.film_transparent = True
    scene.render.resolution_x, scene.render.resolution_y = SIZE
    scene.view_settings.view_transform = "Standard"
    return scene


def render(scene, path, file_format, depth):
    scene.render.image_settings.file_format = file_format
    scene.render.image_settings.color_mode = "RGBA"
    scene.render.image_settings.color_depth = depth
    scene.render.filepath = str(path)
    bpy.ops.render.render(write_still=True)


def pattern_material():
    """Shows the pattern position as color: red = u, green = v, blue = back piece."""
    result = bpy.data.materials.new("Pattern")
    result.use_nodes = True
    nodes, links = result.node_tree.nodes, result.node_tree.links
    nodes.clear()
    pattern, piece = nodes.new("ShaderNodeUVMap"), nodes.new("ShaderNodeUVMap")
    pattern.uv_map, piece.uv_map = "Pattern", "Piece"
    split, split_piece = nodes.new("ShaderNodeSeparateXYZ"), nodes.new("ShaderNodeSeparateXYZ")
    color, glow = nodes.new("ShaderNodeCombineXYZ"), nodes.new("ShaderNodeEmission")
    output = nodes.new("ShaderNodeOutputMaterial")
    links.new(pattern.outputs[0], split.inputs[0])
    links.new(piece.outputs[0], split_piece.inputs[0])
    links.new(split.outputs[0], color.inputs[0])
    links.new(split.outputs[1], color.inputs[1])
    links.new(split_piece.outputs[0], color.inputs[2])
    links.new(color.outputs[0], glow.inputs[0])
    links.new(glow.outputs[0], output.inputs[0])
    return result


def render_all(mannequin, garment, prefix, is_body_hidden=False):
    """Writes PREFIX-mannequin.png, PREFIX-light.exr and PREFIX-pattern.exr."""
    scene = set_up_scene()
    scene.cycles.samples, scene.cycles.use_denoising = 96, True
    garment.hide_render = True
    render(scene, f"{prefix}-mannequin.png", "PNG", "8")
    garment.hide_render = False
    mannequin.is_holdout = True
    mannequin.hide_render = is_body_hidden
    render(scene, f"{prefix}-light.exr", "OPEN_EXR", "32")
    garment.data.materials[0] = pattern_material()
    scene.cycles.samples, scene.cycles.use_denoising = 1, False
    scene.cycles.pixel_filter_type, scene.cycles.filter_width = "BOX", 0.01
    render(scene, f"{prefix}-pattern.exr", "OPEN_EXR", "32")
