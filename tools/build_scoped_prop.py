"""Generate an original, static scoped game prop in artistic scene units.

Run with blender -b -t 6 --python-exit-code 1 --python tools/build_scoped_prop.py.
Set PROP_RENDER=1 to render a studio preview as well.
"""
import bpy
import bmesh
import math
import os
import sys
from mathutils import Vector

root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from export_prop_parts import join_export_parts
blend_path = os.path.join(root, "assets/blender/alpine-90.blend")
glb_path = os.path.join(root, "public/models/alpine-90.glb")
preview_path = os.path.join(root, "public/architecture/alpine-90-studio.png")
for path in (blend_path, glb_path, preview_path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
art = bpy.data.collections.new("Alpine 90 | exterior art")
bpy.context.scene.collection.children.link(art)

def material(name, color, metal, rough):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color, 1)
    shader.inputs["Metallic"].default_value = metal
    shader.inputs["Roughness"].default_value = rough
    return mat

olive = material("01 | Olive composite", (.095,.135,.073), .12, .48)
panel = material("02 | Olive panel", (.14,.18,.096), .10, .44)
steel = material("03 | Graphite", (.043,.053,.061), .72, .32)
edge = material("04 | Satin edges", (.16,.18,.19), .70, .32)
rubber = material("05 | Rubber", (.025,.029,.027), .08, .65)
glass = material("06 | Blue glass", (.016,.075,.087), .60, .18)
mark = material("07 | Warm markings", (.52,.48,.34), .12, .48)

def place(obj, name, mat, bevel=0):
    obj.name = name
    for col in list(obj.users_collection):
        col.objects.unlink(obj)
    art.objects.link(obj)
    obj.data.materials.append(mat)
    if bevel:
        mod = obj.modifiers.new("Edge highlights", "BEVEL")
        mod.width = bevel
        mod.segments = 3
        mod.harden_normals = True
        obj.modifiers.new("Corner normals", "WEIGHTED_NORMAL")
    return obj

def profile(name, points, width, mat, y=0, bevel=.015):
    n = len(points)
    verts = [(x,y+s*width/2,z) for s in (-1,1) for x,z in points]
    faces = [tuple(range(n-1,-1,-1)),tuple(range(n,2*n))]
    faces += [(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.update()
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(mesh)
    bm.free()
    return place(bpy.data.objects.new(name, mesh), name, mat, bevel)

def box(name, loc, dims, mat, bevel=.012):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    obj = bpy.context.object
    obj.scale = dims
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return place(obj, name, mat, bevel)

def axial(name, x1, x2, z, r1, r2, mat, bevel=.006):
    # A visual tapered surface along the art scene's horizontal axis.
    bpy.ops.mesh.primitive_cone_add(vertices=40, radius1=r1, radius2=r2,
        depth=x2-x1, location=((x1+x2)/2,0,z), rotation=(0,math.pi/2,0))
    obj = bpy.context.object
    for face in obj.data.polygons:
        face.use_smooth = len(face.vertices) == 4
    return place(obj, name, mat, bevel)

# Exterior silhouette and olive shell.
stock = profile("Chassis | shell", [(-.92,.04),(-.90,.26),(-.71,.30),(.42,.30),
    (.61,.22),(.79,.16),(1.43,.16),(1.51,.09),(1.50,-.38),(1.38,-.44),
    (.98,-.43),(.79,-.57),(.61,-.56),(.48,-.22),(.34,-.06),(-.68,-.08)], .27, olive, bevel=0)
# Cut a stylized opening through the exterior silhouette.
bpy.ops.mesh.primitive_uv_sphere_add(segments=32, ring_count=16, location=(.91,0,-.22))
cut = bpy.context.object
cut.scale = (.15,.40,.135)
bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
boolean = stock.modifiers.new("Silhouette opening", "BOOLEAN")
boolean.operation = "DIFFERENCE"
boolean.object = cut
bpy.context.view_layer.objects.active = stock
bpy.ops.object.modifier_apply(modifier=boolean.name)
bpy.data.objects.remove(cut, do_unlink=True)
bevel = stock.modifiers.new("Soft shell edges", "BEVEL")
bevel.width = .025
bevel.segments = 3
stock.modifiers.new("Corner normals", "WEIGHTED_NORMAL")
profile("Chassis | front rail", [(-.93,.06),(-.92,.25),(-.74,.29),(-.72,.04)], .29, steel)
profile("Rear pad", [(1.41,.17),(1.54,.13),(1.55,-.38),(1.47,-.45),(1.39,-.42)], .30, rubber, bevel=.024)
profile("Grip | lower accent", [(.48,-.17),(.63,-.22),(.75,-.52),(.62,-.57)], .25, rubber, bevel=.02)
profile("Magazine | visual block", [(-.12,-.04),(.24,-.04),(.23,-.24),(-.11,-.24)], .18, steel)
axial("Forward silhouette", -2.02,-.76,.205,.042,.060,steel)
axial("Forward cap", -2.09,-1.98,.205,.058,.058,steel)
axial("Forward dark face", -2.096,-2.09,.205,.031,.031,rubber,.001)
axial("Upper shell", -.77,.48,.29,.080,.080,steel)
box("Top accent strip", (-.11,0,.365), (1.12,.18,.045), steel)
for x in (-.52,.24):
    box("Scope | support", (x,0,.435), (.12,.17,.13), steel)
    axial("Scope | band", x-.065,x+.065,.59,.112,.112,edge)
# The optic is a stylized exterior surface with colored lens faces.
axial("Scope | tube", -.67,.42,.59,.075,.075,steel)
axial("Scope | front bell", -1.03,-.67,.59,.145,.075,steel)
axial("Scope | front rim", -1.08,-1.01,.59,.15,.15,rubber)
axial("Scope | front lens", -1.085,-1.08,.59,.115,.115,glass,.001)
axial("Scope | rear eyepiece", .37,.61,.59,.09,.105,steel)
axial("Scope | rear rim", .59,.67,.59,.11,.11,rubber)
axial("Scope | rear lens", .671,.675,.59,.085,.085,glass,.001)
box("Scope | top accent", (-.18,0,.687), (.13,.12,.065), steel, .018)
box("Scope | side accent", (-.18,-.09,.59), (.12,.065,.10), steel, .018)

for side in (-1,1):
    profile("Chassis | inset panel", [(-.68,.08),(-.67,.22),(.29,.22),(.42,.14),(.34,.04),(-.54,.01)], .012, panel, side*.139, .01)
    for x in (-.63,-.42,.11,.33):
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16, ring_count=8, location=(x,side*.152,.13))
        obj = bpy.context.object
        obj.scale = (.022,.009,.022)
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        place(obj, "Panel | visual fastener", edge)
    for x in (-.57,-.40,-.23):
        box("Panel | inset accent", (x,side*.15,.065), (.09,.008,.018), rubber, .004)
    for z in (-.34,-.27,-.20):
        box("Grip | texture", (.61,side*.13,z), (.09,.008,.012), steel, .003)
    for z in (-.32,-.22,-.12):
        box("Pad | texture", (1.49,side*.15,z), (.035,.008,.013), steel, .003)

# Bake the runtime exterior and animated magazine while retaining editable pieces.
bpy.ops.object.select_all(action="DESELECT")
for obj in art.objects:
    obj.select_set(True)
bpy.context.view_layer.objects.active = next(iter(art.objects))
bpy.ops.object.mode_set(mode="EDIT")
bpy.ops.mesh.select_all(action="SELECT")
bpy.ops.uv.smart_project(angle_limit=math.radians(66), island_margin=.012)
bpy.ops.object.mode_set(mode="OBJECT")
temp = bpy.data.collections.new("Temporary export")
bpy.context.scene.collection.children.link(temp)
depsgraph = bpy.context.evaluated_depsgraph_get()
copies = []
magazine_copies = []
for obj in art.objects:
    mesh = bpy.data.meshes.new_from_object(obj.evaluated_get(depsgraph), preserve_all_data_layers=True, depsgraph=depsgraph)
    copy = bpy.data.objects.new(obj.name, mesh)
    temp.objects.link(copy)
    copy.matrix_world = obj.matrix_world.copy()
    copies.append(copy)
    if obj.name.startswith("Magazine |"):
        magazine_copies.append(copy)
join_export_parts(copies, magazine_copies, "Chassis | shell", "AwpExterior", glb_path)
bpy.data.collections.remove(temp)
bpy.data.orphans_purge(do_recursive=True)

# A studio camera for inspection in the editable scene.
studio = bpy.data.collections.new("Studio | presentation only")
bpy.context.scene.collection.children.link(studio)
def studio_object(obj):
    for col in list(obj.users_collection):
        col.objects.unlink(obj)
    studio.objects.link(obj)
    return obj
floor_mat = material("Studio | slate", (.037,.052,.064), .1, .7)
bpy.ops.mesh.primitive_plane_add(size=100, location=(0,0,-.65))
floor = studio_object(bpy.context.object)
floor.data.materials.append(floor_mat)
for name,loc,energy,color,size in [
    ("Key",(-2,-4,5),750,(1,.85,.72),4),("Rim",(1,2,4),900,(.65,.8,1),3),
    ("Fill",(3,-3,2),300,(.8,.9,1),3)]:
    bpy.ops.object.light_add(type="AREA", location=loc)
    obj = studio_object(bpy.context.object)
    obj.name = name
    obj.data.energy = energy
    obj.data.color = color
    obj.data.size = size
    obj.rotation_euler = (Vector((0,0,0))-obj.location).to_track_quat("-Z","Y").to_euler()
bpy.ops.object.camera_add(location=(2,-7,2.4))
cam = studio_object(bpy.context.object)
cam.rotation_euler = (Vector((-.2,0,.03))-cam.location).to_track_quat("-Z","Y").to_euler()
cam.data.type = "ORTHO"
cam.data.ortho_scale = 4.8
scene = bpy.context.scene
scene.camera = cam
scene.render.engine = "CYCLES"
scene.cycles.samples = 32
scene.cycles.use_denoising = True
scene.world.color = (.22,.22,.22)
scene.render.resolution_x = 1440
scene.render.resolution_y = 900
scene.render.resolution_percentage = 100
scene.render.filepath = preview_path
bpy.ops.object.select_all(action="DESELECT")
bpy.context.view_layer.objects.active = None
for screen in bpy.data.screens:
    for area in screen.areas:
        if area.type == "VIEW_3D":
            area.spaces.active.region_3d.view_perspective = "CAMERA"
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=blend_path)
if os.environ.get("PROP_RENDER") == "1":
    bpy.ops.render.render(write_still=True)
