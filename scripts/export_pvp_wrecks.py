"""Run in background Blender from the repo root, then run bake_destruction.py."""
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

ASSETS = Path(__file__).resolve().parents[1] / 'public/assets'


def detach(mesh, name):
    low = Vector([min(v.co[i] for v in mesh.vertices) for i in range(3)])
    high = Vector([max(v.co[i] for v in mesh.vertices) for i in range(3)])
    center = (low + high) * .5
    part = bpy.data.objects.new('Debris_' + name, mesh)

    for vertex in mesh.vertices:
        vertex.co -= center
    part.location = center
    bpy.context.scene.collection.objects.link(part)
    part.select_set(True)


def split_armor(armor):
    # Argus is a rigid skin. Each disconnected plate follows a single joint.
    for group in armor.vertex_groups:
        mesh = armor.data.copy()
        geometry = bmesh.new()
        geometry.from_mesh(mesh)
        weights = geometry.verts.layers.deform.active
        other = [v for v in geometry.verts if v[weights].get(group.index, 0) < .5]

        bmesh.ops.delete(geometry, geom=other, context='VERTS')
        geometry.to_mesh(mesh)
        geometry.free()
        mesh.transform(armor.matrix_world)
        detach(mesh, group.name)


def export(folder, model):
    if model.suffix == '.blend':
        bpy.ops.wm.open_mainfile(filepath=str(model))
    else:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=str(model))
    bpy.context.scene.frame_set(0)
    bpy.ops.object.select_all(action='DESELECT')
    for obj in list(bpy.context.scene.objects):
        if obj.type == 'MESH' and obj.users_collection and obj.visible_get():
            if obj.vertex_groups:
                split_armor(obj)
            elif model.suffix == '.blend':
                mesh = obj.data.copy()
                mesh.transform(obj.matrix_world)
                detach(mesh, obj.name)
    bpy.ops.export_scene.gltf(filepath=str(folder / 'wreck.glb'), use_selection=True, export_animations=False)


for robot in ['Spectre', 'Titan']:
    export(ASSETS / robot.lower(), ASSETS.parents[1] / 'art/blender' / (robot + '.blend'))
export(ASSETS / 'nvidra-argus', ASSETS / 'nvidra-argus/argus.glb')
