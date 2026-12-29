"""Build an original, static AK-inspired game-art prop and its studio scene.

Run with Blender: blender -b -t 6 --python-exit-code 1 --python tools/build_fps_prop.py
Set PROP_RENDER=1 to also render the studio preview.
All dimensions are artistic scene units. The asset contains exterior meshes only.
"""
import bpy
import bmesh
import math
import os
import sys
from mathutils import Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from export_prop_parts import join_export_parts
BLEND = os.path.join(ROOT, "assets", "blender", "vesper-72.blend")
GLB = os.path.join(ROOT, "public", "models", "vesper-72.glb")
PREVIEW = os.path.join(ROOT, "public", "architecture", "vesper-72-studio.png")
for path in (BLEND, GLB, PREVIEW):
    os.makedirs(os.path.dirname(path), exist_ok=True)

bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
for collection in list(bpy.data.collections):
    if collection.name != "Collection":
        bpy.data.collections.remove(collection)
asset = bpy.data.collections.new("VESPER 72 | exterior art")
bpy.context.scene.collection.children.link(asset)
studio = bpy.data.collections.new("Studio | presentation only")
bpy.context.scene.collection.children.link(studio)

def material(name, color, metal=0.0, rough=0.45):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Metallic"].default_value = metal
    shader.inputs["Roughness"].default_value = rough
    return mat

steel = material("01 | Graphite steel", (0.055, 0.068, 0.080), .78, .32)
edge = material("02 | Worn steel edges", (0.20, 0.23, 0.25), .75, .31)
black = material("03 | Recess charcoal", (0.016, 0.020, 0.024), .38, .48)
poly = material("04 | Dark composite", (0.035, 0.040, 0.042), .15, .56)
wood = material("05 | Burnished amber laminate", (0.32, 0.092, 0.031), .08, .34)
grain = material("06 | Dark laminate grain", (0.15, 0.037, 0.014), .06, .43)
lightwood = material("07 | Honey laminate grain", (0.47, 0.17, 0.056), .06, .38)
ink = material("08 | Faded ivory markings", (0.64, 0.59, 0.46), .20, .46)
sight_accent = material("09 | Green sight accent", (.18, .72, .28), .05, .38)
sight_shader = sight_accent.node_tree.nodes.get("Principled BSDF")
sight_shader.inputs["Emission Color"].default_value = (.12, .65, .20, 1)
sight_shader.inputs["Emission Strength"].default_value = .45

def place(obj, name, mat, bevel=0):
    obj.name = name
    for col in list(obj.users_collection):
        col.objects.unlink(obj)
    asset.objects.link(obj)
    obj.data.materials.append(mat)
    if bevel:
        mod = obj.modifiers.new("Machined edge highlights", "BEVEL")
        mod.width = bevel
        mod.segments = 3
        mod.limit_method = "ANGLE"
        mod.harden_normals = True
        normal = obj.modifiers.new("Weighted corner normals", "WEIGHTED_NORMAL")
        normal.keep_sharp = True
        normal.weight = 40
    return obj

def profile(name, points, width, mat, y=0, bevel=.015):
    # Extrude a hand-drawn side silhouette across the art asset's width.
    n = len(points)
    verts = [(x, y + side * width / 2, z) for side in (-1, 1) for x, z in points]
    faces = [tuple(range(n - 1, -1, -1)), tuple(range(n, 2*n))]
    faces += [(i, (i+1)%n, (i+1)%n+n, i+n) for i in range(n)]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    return place(obj, name, mat, bevel)

def box(name, loc, dims, mat, bevel=.012):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    obj = bpy.context.object
    obj.scale = dims
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return place(obj, name, mat, bevel)

def rod(name, a, b, radius, mat, vertices=24, bevel=.006):
    a, b = Vector(a), Vector(b)
    delta = b-a
    bpy.ops.mesh.primitive_cylinder_add(vertices=vertices, radius=radius, depth=delta.length, location=(a+b)/2)
    obj = bpy.context.object
    obj.rotation_euler = delta.to_track_quat("Z", "Y").to_euler()
    for face in obj.data.polygons:
        face.use_smooth = len(face.vertices) == 4
    return place(obj, name, mat, bevel)

def stroke(name, points, radius, mat):
    # Small round decorative strokes, converted to meshes for export.
    curve = bpy.data.curves.new(name, "CURVE")
    curve.dimensions = "3D"
    curve.resolution_u = 12
    curve.bevel_depth = radius
    curve.resolution_u = 12
    curve.bevel_resolution = 3
    curve.use_fill_caps = True
    spline = curve.splines.new("POLY")
    spline.points.add(len(points)-1)
    for point, co in zip(spline.points, points):
        point.co = (*co, 1)
    obj = bpy.data.objects.new(name, curve)
    asset.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.convert(target="MESH")
    obj = bpy.context.object
    obj.select_set(False)
    obj.data.materials.append(mat)
    return obj

# Broad forms
profile("Receiver | lower shell", [(-.70,.12),(-.65,.34),(.40,.34),(.52,.22),(.48,.04),(.28,-.01),(-.46,-.02)], .29, steel, bevel=.035)
profile("Receiver | upper cover", [(-.69,.30),(-.63,.43),(-.52,.49),(.27,.49),(.43,.42),(.49,.30)], .27, steel, bevel=.045)
profile("Cover crown", [(-.57,.447),(-.49,.51),(.22,.51),(.35,.45)], .15, steel, bevel=.025)
profile("Front composite collar", [(-1.27,.04),(-1.27,.31),(-1.14,.36),(-.69,.34),(-.64,.06),(-.75,.015)], .28, poly, bevel=.025)
profile("Handguard | lower laminate", [(-1.22,.08),(-1.20,.24),(-1.09,.29),(-.74,.29),(-.69,.17),(-.73,.055),(-.87,.025),(-1.15,.03)], .32, wood, bevel=.028)
profile("Handguard | upper laminate", [(-1.18,.32),(-1.14,.43),(-1.05,.46),(-.76,.44),(-.71,.34)], .245, wood, bevel=.026)
for x in (-1.22,-.72):
    box("Handguard | metal band", (x,0,.22), (.06,.335,.32), steel, .018)
rod("Forward silhouette | outer tube", (-1.61,0,.25),(-1.20,0,.25),.049,steel)
rod("Forward silhouette | tip", (-1.68,0,.25),(-1.56,0,.25),.070,steel)
rod("Forward silhouette | dark end face", (-1.686,0,.25),(-1.678,0,.25),.039,black,24,.001)
rod("Upper silhouette tube", (-1.36,0,.39),(-1.16,0,.39),.047,steel)
profile("Front sight | base", [(-1.46,.25),(-1.44,.44),(-1.42,.48),(-1.35,.48),(-1.33,.43),(-1.28,.30)], .075, steel, bevel=.009)
box("Front sight | center post", (-1.385,0,.525), (.024,.019,.09), steel, .004)
box("Front sight | color mark", (-1.371,0,.555), (.005,.011,.015), sight_accent, .002)
# Compact rear silhouette just behind the handguard, with an open notch.
profile("Rear sight | base", [(-.73,.33),(-.70,.48),(-.58,.525),(-.54,.44)], .12, steel, bevel=.006)
rear = profile("Rear sight | open notch", [
    (-.06,.51),(-.06,.55),(-.043,.57),(-.011,.57),(-.011,.525),
    (.011,.525),(.011,.57),(.043,.57),(.06,.55),(.06,.51)
], .11, steel, bevel=.004)
rear.rotation_euler.z = math.pi / 2
rear.location.x = -.615

profile("Stock | outer shape", [(.43,.26),(.65,.28),(.83,.21),(1.39,.23),(1.49,.18),(1.47,-.35),(1.33,-.39),(.79,-.12),(.49,.02)], .245, wood, bevel=.035)
profile("Stock | rear pad", [(1.37,.24),(1.49,.21),(1.52,.13),(1.50,-.35),(1.43,-.40),(1.34,-.36)], .28, poly, bevel=.026)
profile("Stock | neck collar", [(.42,.27),(.55,.28),(.61,.22),(.59,.02),(.48,-.015)], .27, steel, bevel=.018)
profile("Grip | composite silhouette", [(.19,.035),(.43,.045),(.47,-.12),(.63,-.53),(.61,-.62),(.40,-.66),(.35,-.59),(.23,-.22)], .22, poly, bevel=.03)
profile("Grip | heel", [(.38,-.58),(.62,-.55),(.64,-.62),(.42,-.68)], .235, steel, bevel=.015)
profile("Magazine | curved shell", [(-.49,.035),(-.10,.035),(-.09,-.21),(-.16,-.45),(-.31,-.71),(-.50,-.92),(-.77,-.78),(-.62,-.55),(-.52,-.28)], .225, steel, bevel=.025)
profile("Magazine | base plate", [(-.77,-.76),(-.49,-.90),(-.49,-.95),(-.80,-.80)], .255, poly, bevel=.012)

# Side panels and graphic detailing, mirrored for a finished 360-degree prop.
for side in (-1, 1):
    profile("Stock | inset laminate panel", [(.66,.20),(.83,.15),(1.31,.17),(1.35,-.27),(.83,-.07),(.63,.045)], .012, wood, side*.126, .008)
    for j in range(4):
        z = .15 - j*.061
        stroke("Stock | laminate grain", [(x,side*.135,zz) for x,zz in [
            (.75+j*.025,z-.008),(.91,z-.015),(1.08,z-.028),(1.30,z-.045)]], .004 if j%2 else .006, grain if j%2==0 else lightwood)
    for j in range(3):
        z = .105+j*.052
        stroke("Handguard | laminate grain", [(x,side*.164,zz) for x,zz in [
            (-1.15,z),(-1.05,z+.008),(-.91,z+.003),(-.77,z+.014)]], .004, grain if j!=1 else lightwood)
    for j in range(3):
        x = -1.10 + j*.13
        profile("Upper guard | inset vent accent", [(x,.365),(x+.065,.365),(x+.076,.392),(x+.01,.392)], .008, black, side*.125, .005)
    profile("Receiver | side inset", [(-.57,.13),(-.56,.28),(.29,.28),(.40,.22),(.36,.11),(-.42,.07)], .012, steel, side*.147, .008)
    profile("Receiver | upper accent strip", [(-.57,.32),(-.52,.35),(.30,.35),(.36,.32)], .012, edge, side*.14, .005)
    profile("Receiver | dark graphic recess", [(-.37,.205),(-.37,.275),(.06,.275),(.10,.23),(.06,.205)], .012, black, side*.157, .006)
    for x,z in [(-.59,.19),(-.44,.115),(.29,.16),(.39,.24)]:
        rod("Receiver | flush visual fastener", (x,side*.151,z),(x,side*.167,z),.022,edge,16,.003)
        rod("Receiver | fastener center", (x,side*.168,z),(x,side*.171,z),.008,black,12,.001)
    for j in range(3):
        shift = j*.081
        stroke("Magazine | raised curved rib", [
            (-.435+shift,side*.116,-.12),(-.46+shift,side*.116,-.31),
            (-.53+shift,side*.116,-.51),(-.65+shift,side*.116,-.73)], .012, edge if j==0 else poly)
    profile("Grip | inset panel", [(.29,-.13),(.41,-.12),(.55,-.52),(.44,-.55)], .012, black, side*.11, .012)
    for j in range(5):
        z = -.21-j*.061
        x = .32+j*.022
        stroke("Grip | texture line", [(x,side*.12,z),(x+.10,side*.12,z+.023)], .007, poly)
    for j in range(5):
        z = .13-j*.092
        stroke("Stock pad | texture line", [(1.43,side*.144,z),(1.49,side*.144,z+.012)], .005, black)

# Guard is a single stylized exterior outline.
stroke("Guard | silhouette", [(-.06,0,.02),(-.04,0,-.15),(.01,0,-.23),(.19,0,-.25),(.27,0,-.19),(.29,0,.015)], .025, steel)
stroke("Guard | interior accent", [(.13,0,.015),(.10,0,-.06),(.12,0,-.13)], .018, black)

# Fictional graphic mark, laid flat against the visible side.
def marking(body, x, z, size):
    curve = bpy.data.curves.new("Graphic lettering", "FONT")
    curve.body = body
    curve.size = size
    curve.extrude = .0002
    obj = bpy.data.objects.new("Graphic | " + body, curve)
    asset.objects.link(obj)
    obj.location = (x,-.159,z)
    obj.rotation_euler = (math.pi/2,0,0)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.convert(target="MESH")
    bpy.context.object.data.materials.append(ink)
marking("V-72", .105, .235, .046)

# Presentation studio
def studio_object(obj):
    for col in list(obj.users_collection):
        col.objects.unlink(obj)
    studio.objects.link(obj)
    return obj

floor_mat = material("Studio | slate", (.037,.052,.064), .12, .7)
bpy.ops.mesh.primitive_plane_add(size=200, location=(0,0,-1.04))
floor = studio_object(bpy.context.object)
floor.name = "Studio floor"
floor.data.materials.append(floor_mat)

def area(name, loc, target, energy, color, size):
    bpy.ops.object.light_add(type="AREA", location=loc)
    obj = studio_object(bpy.context.object)
    obj.name = name
    obj.data.energy = energy
    obj.data.color = color
    obj.data.shape = "DISK"
    obj.data.size = size
    obj.rotation_euler = (Vector(target)-obj.location).to_track_quat("-Z","Y").to_euler()
area("Key | softbox", (-2.0,-3.8,5.2), (0,0,0), 650, (1,.84,.68), 4)
area("Rim | cool strip", (1.1,2.0,3.4), (0,0,0), 850, (.63,.78,1), 3)
area("Fill | frontal", (3.0,-3,1.5), (0,0,0), 260, (.75,.85,1), 3)
bpy.ops.object.camera_add(location=(2.05,-7.0,2.05))
camera = studio_object(bpy.context.object)
camera.name = "Studio camera"
camera.rotation_euler = (Vector((-.05,0,-.17))-camera.location).to_track_quat("-Z","Y").to_euler()
camera.data.type = "ORTHO"
camera.data.ortho_scale = 4.15
scene = bpy.context.scene
scene.camera = camera
scene.render.engine = "CYCLES"
scene.cycles.samples = 32
scene.cycles.use_denoising = True
scene.world.color = (.22,.22,.22)
scene.render.resolution_x = 1440
scene.render.resolution_y = 900
scene.render.resolution_percentage = 100
scene.view_settings.view_transform = "AgX"
scene.render.image_settings.file_format = "PNG"
scene.render.filepath = PREVIEW

# Give the editable meshes UV coordinates before baking the export.
bpy.ops.object.select_all(action="DESELECT")
for obj in asset.objects:
    obj.select_set(True)
bpy.context.view_layer.objects.active = next(iter(asset.objects))
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=.012)
bpy.ops.object.mode_set(mode="OBJECT")

# Bake the exterior and animated magazine separately for the runtime.
export_collection = bpy.data.collections.new("Temporary export")
scene.collection.children.link(export_collection)
depsgraph = bpy.context.evaluated_depsgraph_get()
copies = []
magazine_copies = []
for original in asset.objects:
    evaluated = original.evaluated_get(depsgraph)
    mesh = bpy.data.meshes.new_from_object(evaluated, preserve_all_data_layers=True, depsgraph=depsgraph)
    copy = bpy.data.objects.new(original.name, mesh)
    export_collection.objects.link(copy)
    copy.matrix_world = original.matrix_world.copy()
    copies.append(copy)
    if original.name.startswith("Magazine |"):
        magazine_copies.append(copy)
join_export_parts(copies, magazine_copies, "Receiver | lower shell", "RifleExterior", GLB)
bpy.data.collections.remove(export_collection)
bpy.data.orphans_purge(do_recursive=True)
bpy.ops.object.select_all(action="DESELECT")
bpy.context.view_layer.objects.active = None
# Save with a useful camera view for immediate inspection.
for screen in bpy.data.screens:
    for area_ui in screen.areas:
        if area_ui.type == "VIEW_3D":
            area_ui.spaces.active.region_3d.view_perspective = "CAMERA"
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=BLEND)
if os.environ.get("PROP_RENDER") == "1":
    bpy.ops.render.render(write_still=True)
