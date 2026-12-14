"""Render transparent catalogue thumbnails from the in-game modules in Blender."""
from pathlib import Path

import bpy
from mathutils import Vector

MODULES = Path(__file__).resolve().parents[1] / 'public/assets/pvp-modules'
OUTPUT = MODULES / 'previews'

def render_module(source):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(source))
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 12
    scene.render.resolution_x = 480
    scene.render.resolution_y = 256
    scene.render.resolution_percentage = 100
    scene.render.film_transparent = True
    scene.render.image_settings.file_format = 'WEBP'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.render.image_settings.quality = 92
    scene.world = bpy.data.worlds.new('Studio')
    scene.world.color = (.22, .26, .32)
    scene.frame_set(1)
    corners = [obj.matrix_world @ Vector(point) for obj in scene.objects
               if obj.type == 'MESH' for point in obj.bound_box]
    for location, power in [((-3, -5, 6), 620), ((2, 4, 5), 870), ((4, -3, 2), 210)]:
        bpy.ops.object.light_add(type='AREA', location=location)
        light = bpy.context.object
        light.data.energy = power
        light.data.size = 4
        light.rotation_euler = (-light.location).to_track_quat('-Z', 'Y').to_euler()

    bpy.ops.object.camera_add()
    camera = bpy.context.object
    view = Vector((-6, -8, 4))
    orientation = (-view).to_track_quat('-Z', 'Y')
    points = [orientation.inverted() @ point for point in corners]
    left, bottom, near = map(min, zip(*points))
    right, top, far = map(max, zip(*points))
    center = Vector((left + right, bottom + top, near + far)) / 2
    camera.location = view + orientation @ center
    camera.rotation_euler = orientation.to_euler()
    camera.data.type = 'ORTHO'
    camera.data.ortho_scale = 1.08 * max(right - left, (top - bottom) * 480 / 256)
    scene.camera = camera
    scene.render.filepath = str(OUTPUT / (source.stem + '.webp'))
    bpy.ops.render.render(write_still=True)

OUTPUT.mkdir(exist_ok=True)
for path in sorted(MODULES.glob('*.glb')):
    render_module(path)
