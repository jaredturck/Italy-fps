"""Build a decorative, nonfunctional smoke-themed game prop in Blender.

Run with blender -b -t 4 --python-exit-code 1 --python tools/build_smoke_prop.py.
Set SMOKE_PROP_PREVIEW=1 to also render the studio image.
"""
import math
import os

import bpy
from mathutils import Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)

def material(name, color, metallic=0, roughness=.65):
    def linear(v):
        v = int(v, 16) / 255
        return v / 12.92 if v < .04045 else ((v + .055) / 1.055) ** 2.4
    rgba = tuple(linear(color[i:i+2]) for i in (0, 2, 4)) + (1,)
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = rgba
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = rgba
    shader.inputs["Metallic"].default_value = metallic
    shader.inputs["Roughness"].default_value = roughness
    return mat

body = material("Sage enamel", "657761", .18)
trim = material("Dark trim", "303d39", .32)
band = material("Amber graphics", "e6a044", .08)
ink = material("Ivory lettering", "f1e7d2")
parts = bpy.data.collections.new("Smoke prop | exterior art")
bpy.context.scene.collection.children.link(parts)

def finish(obj, name, mat, bevel=0):
    obj.name = name
    for collection in list(obj.users_collection):
        collection.objects.unlink(obj)
    parts.objects.link(obj)
    obj.data.materials.append(mat)
    if bevel:
        mod = obj.modifiers.new("Soft edges", "BEVEL")
        mod.width = bevel
        mod.segments = 3
        mod = obj.modifiers.new("Weighted normals", "WEIGHTED_NORMAL")
    return obj

def cylinder(name, radius, depth, z, mat, bevel=0):
    bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=radius, depth=depth, location=(0, 0, z))
    return finish(bpy.context.object, name, mat, bevel)

# A deliberately stylized solid exterior with painted graphic bands.
cylinder("Enamel body", .047, .15, 0, body, .009)
cylinder("Lower rim", .048, .012, -.073, trim, .003)
cylinder("Top cap", .042, .018, .076, trim, .004)
cylinder("Paint band", .0475, .018, .043, band, .001)
cylinder("Paint stripe", .0475, .004, -.054, band, .001)

bpy.ops.object.text_add(location=(0, -.0478, -.009), rotation=(math.pi / 2, 0, 0))
label = bpy.context.object
label.data.body = "SMOKE"
label.data.align_x = "CENTER"
label.data.align_y = "CENTER"
label.data.size = .016
label.data.extrude = .00005
bpy.ops.object.convert(target="MESH")
label = bpy.context.object
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
for vertex in label.data.vertices:
    x, y, z = vertex.co
    vertex.co.y = -math.sqrt(max(0, .047 ** 2 - x ** 2)) - .0005 + (y + .0478)
finish(label, "Painted label", ink)

out = os.path.join(ROOT, "public", "models", "smoke-prop.glb")
os.makedirs(os.path.dirname(out), exist_ok=True)
bpy.ops.object.select_all(action="DESELECT")
for obj in parts.objects:
    obj.select_set(True)
bpy.context.view_layer.objects.active = next(iter(parts.objects))
bpy.ops.export_scene.gltf(filepath=out, export_format="GLB", use_selection=True, export_apply=True)

studio = bpy.data.collections.new("Studio")
bpy.context.scene.collection.children.link(studio)

def studio_object(obj):
    for collection in list(obj.users_collection):
        collection.objects.unlink(obj)
    studio.objects.link(obj)
    return obj

def point_at(obj, point):
    obj.rotation_euler = (Vector(point) - obj.location).to_track_quat("-Z", "Y").to_euler()

bpy.ops.object.camera_add(location=(.29, -.43, .24))
camera = studio_object(bpy.context.object)
point_at(camera, (0, 0, 0))
camera.data.type = "ORTHO"
camera.data.ortho_scale = .29
scene = bpy.context.scene
scene.camera = camera
for location, power, size in [((.2, -.3, .4), 14, .25), ((-.25, -.1, .2), 9, .2), ((.05, .2, .3), 16, .18)]:
    bpy.ops.object.light_add(type="AREA", location=location)
    light = studio_object(bpy.context.object)
    light.data.energy = power
    light.data.shape = "DISK"
    light.data.size = size
    point_at(light, (0, 0, 0))

scene.render.engine = "CYCLES"
scene.cycles.samples = 24
scene.cycles.use_denoising = True
scene.render.resolution_x = 768
scene.render.resolution_y = 768
scene.render.resolution_percentage = 100
scene.world.color = (.16, .16, .16)
scene.render.image_settings.file_format = "PNG"
blend_dir = os.path.join(ROOT, "assets", "blender")
os.makedirs(blend_dir, exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(blend_dir, "smoke-prop.blend"))
if os.environ.get("SMOKE_PROP_PREVIEW") == "1":
    scene.render.filepath = os.path.join(ROOT, "public", "architecture", "smoke-prop-studio.png")
    bpy.ops.render.render(write_still=True)
