"""Build four original, rigged game characters and a studio scene.

Run with blender -b -t 6 --python-exit-code 1 --python tools/build_characters.py.
Set CHARACTER_PREVIEW=1 to render the studio lineup.
"""
import bpy
import bmesh
import math
import os
import random
import struct
import tempfile
import zlib
from mathutils import Vector, Euler

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "public", "models", "characters")
os.makedirs(OUT, exist_ok=True)
os.makedirs(os.path.join(ROOT, "assets", "blender"), exist_ok=True)

VARIANTS = [
    dict(name="Player", palette=["777853", "52583c", "90906a", "656b49"], gear="555b3d", accent="a49b72", style=0),
    dict(name="Ridge", palette=["676a4c", "444c36", "85876a", "565d42"], gear="464d36", accent="a29a70", style=1),
    dict(name="Dune", palette=["a19068", "796b4e", "b3a27c", "91815d"], gear="83734e", accent="c0ab7e", style=2),
    dict(name="Slate", palette=["59646a", "39464b", "717a77", "48555b"], gear="384449", accent="89928a", style=3),
]

def linear(value):
    value = int(value, 16) / 255
    return value / 12.92 if value < .04045 else ((value + .055) / 1.055) ** 2.4

def color(hex_color):
    return tuple(linear(hex_color[i:i+2]) for i in (0, 2, 4)) + (1,)

def material(name, tint, rough=.78, metal=0):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = color(tint)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = color(tint)
    shader.inputs["Roughness"].default_value = rough
    shader.inputs["Metallic"].default_value = metal
    return mat

def camouflage_png(path, palette, seed):
    # Periodic, layered value noise produces a repeatable pixel fabric pattern.
    rng = random.Random(seed)
    size = 128
    grids = [(n, [[rng.random() for _ in range(n)] for _ in range(n)]) for n in (8, 16, 32, 64)]
    def sample(grid, x, y):
        n, values = grid
        x, y = x * n / size, y * n / size
        ix, iy = int(x), int(y)
        fx, fy = x - ix, y - iy
        fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
        a = values[iy % n][ix % n] * (1 - fx) + values[iy % n][(ix+1) % n] * fx
        b = values[(iy+1) % n][ix % n] * (1 - fx) + values[(iy+1) % n][(ix+1) % n] * fx
        return a * (1 - fy) + b * fy
    rgb = [bytes.fromhex(c) for c in palette]
    rows = bytearray()
    for y in range(size):
        rows.append(0)
        for x in range(size):
            value = sum(w * sample(g, x, y) for w, g in zip((.48, .27, .17, .08), grids))
            index = 1 if value < .39 else 3 if value < .49 else 0 if value < .60 else 2
            rows.extend(rgb[index])
    def chunk(tag, data):
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xffffffff)
    with open(path, "wb") as f:
        f.write(b"\x89PNG\r\n\x1a\n")
        f.write(chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 2, 0, 0, 0)))
        f.write(chunk(b"IDAT", zlib.compress(bytes(rows), 9)))
        f.write(chunk(b"IEND", b""))

def fabric(name, palette, seed, folder):
    path = os.path.join(folder, name + ".png")
    camouflage_png(path, palette, seed)
    mat = material(name + " | woven camouflage", palette[0], .9)
    image = bpy.data.images.load(path, check_existing=False)
    image.pack()
    tex = mat.node_tree.nodes.new("ShaderNodeTexImage")
    tex.image = image
    tex.interpolation = "Closest"
    mat.node_tree.links.new(tex.outputs["Color"], mat.node_tree.nodes.get("Principled BSDF").inputs["Base Color"])
    return mat

class Geometry:
    def __init__(self):
        self.parts = {}
        self.materials = []

    def add(self, part, vertices, faces, mat, smooth=False):
        if mat not in self.materials:
            self.materials.append(mat)
        mi = self.materials.index(mat)
        verts, polys, mats, shading = self.parts.setdefault(part, ([], [], [], []))
        offset = len(verts)
        verts.extend(tuple(v) for v in vertices)
        polys.extend(tuple(offset + i for i in face) for face in faces)
        mats.extend([mi] * len(faces))
        shading.extend([smooth] * len(faces))

    def loft(self, part, start, end, rings, mat, sides=12, square=.82, smooth=True):
        a, b = Vector(start), Vector(end)
        axis = (b - a).normalized()
        ref = Vector((1, 0, 0))
        if abs(axis.dot(ref)) > .9:
            ref = Vector((0, 1, 0))
        u = (ref - axis * axis.dot(ref)).normalized()
        v = axis.cross(u).normalized()
        verts = []
        for t, rx, ry in rings:
            center = a.lerp(b, t)
            for j in range(sides):
                angle = j * math.tau / sides
                c, s = math.cos(angle), math.sin(angle)
                c = math.copysign(abs(c) ** square, c)
                s = math.copysign(abs(s) ** square, s)
                verts.append(center + u * rx * c + v * ry * s)
        faces = [tuple(reversed(range(sides)))]
        for i in range(len(rings)-1):
            for j in range(sides):
                k, n = i*sides+j, i*sides+(j+1)%sides
                faces.append((k, n, n+sides, k+sides))
        faces.append(tuple(range((len(rings)-1)*sides, len(rings)*sides)))
        self.add(part, verts, faces, mat, smooth)

    def oval(self, part, center, size, mat, sides=14):
        x, y, z = center
        rx, ry, rz = size
        rings = []
        for i in range(9):
            a = -math.pi/2 + .001 + (math.pi-.002) * i/8
            rings.append(((math.sin(a)+1)/2, rx*math.cos(a), ry*math.cos(a)))
        self.loft(part, (x,y,z-rz), (x,y,z+rz), rings, mat, sides, 1)

    def box(self, part, center, size, mat, bevel=.01, rotation=(0,0,0)):
        # Bevel in local space, then bake the transform into the mesh.
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1)
        for vertex in bm.verts:
            vertex.co.x *= size[0]
            vertex.co.y *= size[1]
            vertex.co.z *= size[2]
        if bevel:
            bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(bevel, min(size)*.45), segments=2, affect="EDGES")
        bm.verts.ensure_lookup_table()
        bm.verts.index_update()
        rot = Euler(rotation).to_matrix()
        verts = [rot @ v.co + Vector(center) for v in bm.verts]
        faces = [tuple(v.index for v in face.verts) for face in bm.faces]
        self.add(part, verts, faces, mat)
        bm.free()

    def cord(self, part, points, radius, mat):
        for a, b in zip(points, points[1:]):
            self.loft(part, a, b, [(0,radius,radius),(1,radius,radius)], mat, 8, 1)

def build_character(spec, cloth, collection):
    g = Geometry()
    gear = material(spec["name"] + " | carrier", spec["gear"])
    accent = material(spec["name"] + " | webbing", spec["accent"])
    dark = material(spec["name"] + " | rubber and gloves", "282d2a")
    edge = material(spec["name"] + " | seam trim", "3c4234")
    metal = material(spec["name"] + " | hardware", "454c49", .48, .55)
    lens = material(spec["name"] + " | tinted lenses", "293d3d", .19, .42)
    style = spec["style"]
    loft, box, oval, cord = g.loft, g.box, g.oval, g.cord

    loft("Pelvis", (0,0,.81), (0,0,1.03), [(0,.15,.105),(.3,.205,.13),(.8,.19,.12),(1,.17,.105)], cloth)
    loft("Pelvis", (0,0,.96), (0,0,1.025), [(0,.19,.124),(1,.185,.12)], dark)
    box("Pelvis", (0,-.127,.994), (.075,.025,.047), metal, .009)
    for side in (-1,1):
        box("Pelvis", (side*.19,.015,.94), (.075,.14,.12), gear, .022)
    loft("Spine", (0,0,1.00), (0,0,1.47), [(0,.17,.11),(.23,.18,.115),(.72,.235,.13),(1,.205,.105)], cloth)
    # Soft collar and the exterior carrier panels.
    loft("Spine", (0,0,1.38), (0,0,1.49), [(0,.15,.10),(.5,.12,.09),(1,.105,.085)], gear)
    box("Spine", (0,-.119,1.24), (.355,.072,.355), gear, .045)
    box("Spine", (0,.12,1.25), (.34,.075,.34), gear, .04)
    for side in (-1,1):
        box("Spine", (side*.147,-.09,1.41), (.065,.065,.16), accent, .018, (0,side*.12,0))
        box("Spine", (side*.147,.095,1.41), (.065,.06,.16), gear, .018, (0,side*.12,0))
        box("Spine", (side*.185,0,1.15), (.052,.22,.105), gear, .02)
    pouch_positions = (-.132,-.044,.044,.132) if style == 1 else (-.092,.092) if style == 2 else (-.12,0,.12)
    pouch_width = .075 if style == 1 else .15 if style == 2 else .103
    for x in pouch_positions:
        box("Spine", (x,-.174,1.17), (pouch_width,.064,.15), gear, .018)
        box("Spine", (x,-.211,1.222), (pouch_width*.89,.014,.045), accent, .008)
        box("Spine", (x,-.22,1.19), (.021,.013,.038), edge, .004)
    for z in (1.30,1.345):
        box("Spine", (0,-.159,z), (.29,.018,.018), accent, .004)
    box("Spine", (0,-.177,1.38), (.085,.018,.045), edge, .008)
    if style == 3:
        box("Spine", (0,-.168,1.32), (.24,.035,.14), gear, .023)
        box("Spine", (0,-.191,1.34), (.13,.012,.035), edge, .006)
    if style == 2:
        for side in (-1,1):
            box("Spine", (side*.205,.04,1.20), (.075,.17,.18), gear, .024)
    # Abstract fabric patches and rear pack vary the silhouettes.
    if style in (1, 2):
        box("Spine", (0,.19,1.25), (.26,.12,.27), gear, .045)
        for z in (1.17,1.25,1.33):
            box("Spine", (0,.253,z), (.22,.015,.023), accent, .005)
    loft("Neck", (0,0,1.43), (0,0,1.57), [(0,.08,.07),(1,.075,.065)], dark)
    if style == 2:
        loft("Neck", (0,0,1.43), (0,0,1.55), [(0,.13,.11),(.5,.12,.10),(1,.09,.085)], gear)
    oval("Head", (0,-.005,1.655), (.108,.095,.145), dark)
    loft("Head", (0,-.015,1.52), (0,-.015,1.64), [(0,.065,.065),(.35,.09,.083),(1,.102,.09)], gear)
    box("Head", (0,-.101,1.605), (.13,.025,.065), edge, .019)
    for z in (1.595,1.610,1.625):
        box("Head", (0,-.116,z), (.083,.009,.006), dark, .002)
    # Helmet shell, brow band, ear covers, and goggles.
    loft("Head", (0,0,1.68), (0,0,1.85), [(0,.125,.113),(.18,.128,.115),(.55,.112,.105),(.86,.072,.073),(1,.012,.014)], gear, 20)
    loft("Head", (0,0,1.68), (0,0,1.704), [(0,.128,.116),(1,.13,.117)], edge, 20)
    for side in (-1,1):
        oval("Head", (side*.114,.008,1.655), (.03,.06,.071), dark)
        box("Head", (side*.128,.012,1.659), (.026,.073,.074), gear, .012)
        box("Head", (side*.115,.012,1.738), (.025,.125,.047), edge, .009)
        box("Head", (side*.128,.012,1.741), (.012,.095,.024), accent, .004)
        box("Head", (side*.052,-.097,1.674), (.095,.036,.057), dark, .014)
        box("Head", (side*.052,-.118,1.676), (.075,.014,.037), lens, .008)
    box("Head", (0,-.12,1.675), (.025,.016,.018), edge, .004)
    if style in (0, 3):
        box("Head", (0,-.112,1.733), (.047,.031,.052), metal, .008)
    if style == 3:
        box("Head", (0,.099,1.714), (.115,.037,.068), gear, .013)
        box("Head", (0,-.113,1.674), (.19,.025,.066), lens, .018)
    if style == 1:
        loft("Head", (0,0,1.702), (0,0,1.73), [(0,.13,.117),(1,.124,.115)], accent, 20)
    if style == 2:
        box("Head", (0,-.097,1.705), (.20,.054,.026), gear, .012)

    for side, suffix in ((1,"L"),(-1,"R")):
        arm, fore, hand = "UpperArm"+suffix, "Forearm"+suffix, "Hand"+suffix
        shoulder = (side*.205,0,1.395)
        elbow = (side*.34,-.015,1.135)
        wrist = (side*.40,-.07,.90)
        loft(arm, shoulder, elbow, [(0,.09,.095),(.22,.099,.096),(.72,.076,.078),(1,.068,.07)], cloth)
        oval(arm, (side*.258,-.002,1.337), (.073,.095,.10), cloth)
        box(arm, (side*.318,-.006,1.30), (.035,.12,.13), gear, .016, (0,side*.20,0))
        box(arm, (side*.337,-.006,1.32), (.012,.082,.046), accent, .005, (0,side*.20,0))
        if style == 3:
            oval(arm, (side*.265,0,1.37), (.085,.105,.09), gear)
        if style == 1 and side == 1:
            box(arm, (side*.344,-.01,1.26), (.042,.11,.10), gear, .012)
        oval(fore, elbow, (.069,.07,.073), cloth)
        loft(fore, elbow, wrist, [(0,.069,.072),(.25,.075,.074),(.75,.057,.06),(1,.053,.054)], cloth)
        loft(fore, Vector(elbow).lerp(Vector(wrist),.83), wrist, [(0,.06,.063),(1,.057,.058)], gear)
        hand_end = (side*.405,-.09,.75)
        loft(hand, wrist, hand_end, [(0,.05,.048),(.30,.058,.045),(.75,.052,.038),(1,.035,.026)], dark)
        oval(hand, (side*.365,-.105,.83), (.027,.035,.063), dark)
        for i in range(4):
            oval(hand, (side*(.372+i*.022),-.104,.789), (.013,.026,.048-i*.003), dark, 10)
        hip = (side*.105,0,.91)
        knee = (side*.13,-.024,.49)
        ankle = (side*.135,.012,.115)
        thigh, shin, foot = "Thigh"+suffix, "Shin"+suffix, "Foot"+suffix
        loft(thigh, hip, knee, [(0,.105,.112),(.23,.112,.116),(.7,.084,.09),(1,.076,.078)], cloth)
        box(thigh, (side*.205,.006,.715), (.095,.155,.20), gear, .025)
        box(thigh, (side*.253,-.002,.777), (.028,.15,.064), accent, .012)
        oval(shin, knee, (.08,.083,.08), cloth)
        box(shin, (side*.13,-.095,.49), (.12,.051,.14), dark, .027)
        box(shin, (side*.13,-.122,.49), (.10,.021,.11), gear, .018)
        loft(shin, knee, ankle, [(0,.075,.076),(.25,.077,.08),(.72,.059,.061),(1,.052,.054)], cloth)
        loft(shin, (side*.135,.01,.075), (side*.135,.01,.29), [(0,.063,.07),(.5,.063,.068),(1,.063,.066)], dark)
        for z in (.15,.19,.23):
            box(shin, (side*.135,-.052,z), (.077,.014,.012), edge, .004)
        box(foot, (side*.135,-.065,.035), (.142,.315,.064), dark, .023)
        box(foot, (side*.135,-.062,.085), (.135,.29,.09), edge, .032)
        oval(foot, (side*.135,-.157,.094), (.064,.085,.043), dark)
        for y in (-.12,-.085,-.05):
            box(foot, (side*.135,y,.133), (.078,.012,.012), gear, .004)

    bones = {
        "Pelvis": ((0,0,.84),(0,0,1.02),None),
        "Spine": ((0,0,1.02),(0,0,1.44),"Pelvis"),
        "Neck": ((0,0,1.44),(0,0,1.54),"Spine"),
        "Head": ((0,0,1.54),(0,0,1.83),"Neck"),
    }
    for side, suffix in ((1,"L"),(-1,"R")):
        bones.update({
            "UpperArm"+suffix: ((side*.205,0,1.395),(side*.34,-.015,1.135),"Spine"),
            "Forearm"+suffix: ((side*.34,-.015,1.135),(side*.40,-.07,.90),"UpperArm"+suffix),
            "Hand"+suffix: ((side*.40,-.07,.90),(side*.405,-.09,.75),"Forearm"+suffix),
            "Thigh"+suffix: ((side*.105,0,.91),(side*.13,-.024,.49),"Pelvis"),
            "Shin"+suffix: ((side*.13,-.024,.49),(side*.135,.012,.115),"Thigh"+suffix),
            "Foot"+suffix: ((side*.135,.012,.115),(side*.135,-.20,.045),"Shin"+suffix),
        })
    bpy.ops.object.select_all(action="DESELECT")
    armature = bpy.data.armatures.new(spec["name"] + " skeleton")
    rig = bpy.data.objects.new(spec["name"] + "Rig", armature)
    collection.objects.link(rig)
    rig.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")
    for name, (head, tail, parent) in bones.items():
        bone = armature.edit_bones.new(name)
        bone.head, bone.tail = head, tail
        if parent:
            bone.parent = armature.edit_bones[parent]
            if (bone.head - bone.parent.tail).length < .0001:
                bone.use_connect = True
    bpy.ops.object.mode_set(mode="OBJECT")
    objects = []
    for part, (verts, faces, indices, shading) in g.parts.items():
        mesh = bpy.data.meshes.new("Part" + part)
        mesh.from_pydata(verts, [], faces)
        mesh.update()
        obj = bpy.data.objects.new("Part" + part, mesh)
        collection.objects.link(obj)
        for mat in g.materials:
            mesh.materials.append(mat)
        uv = mesh.uv_layers.new(name="UVMap")
        for poly, mi, smooth in zip(mesh.polygons, indices, shading):
            poly.material_index = mi
            poly.use_smooth = smooth
            axis = max(range(3), key=lambda i: abs(poly.normal[i]))
            for loop_index in poly.loop_indices:
                co = mesh.vertices[mesh.loops[loop_index].vertex_index].co
                uv.data[loop_index].uv = ((co.y,co.z) if axis == 0 else (co.x,co.z) if axis == 1 else (co.x,co.y))
                uv.data[loop_index].uv /= .62
        group = obj.vertex_groups.new(name=part)
        group.add(list(range(len(verts))), 1, "REPLACE")
        obj.parent = rig
        mod = obj.modifiers.new("Character rig", "ARMATURE")
        mod.object = rig
        objects.append(obj)
    bpy.ops.object.select_all(action="DESELECT")
    rig.select_set(True)
    for obj in objects:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, spec["name"].lower()+".glb"),
                              export_format="GLB", use_selection=True, export_skins=True)
    return rig

bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
for collection in list(bpy.data.collections):
    bpy.data.collections.remove(collection)
scene = bpy.context.scene
with tempfile.TemporaryDirectory() as folder:
    for i, spec in enumerate(VARIANTS):
        collection = bpy.data.collections.new(spec["name"] + " | character")
        scene.collection.children.link(collection)
        cloth = fabric(spec["name"], spec["palette"], 100+i*17, folder)
        rig = build_character(spec, cloth, collection)
        rig.location.x = (i - 1.5) * 1.25

studio = bpy.data.collections.new("Studio")
scene.collection.children.link(studio)
def studio_object(obj):
    for col in list(obj.users_collection):
        col.objects.unlink(obj)
    studio.objects.link(obj)
    return obj
floor_mat = material("Studio | floor", "343b3c")
bpy.ops.mesh.primitive_plane_add(size=200, location=(0,0,-.005))
studio_object(bpy.context.object).data.materials.append(floor_mat)
for name, loc, energy, tint, size in [
    ("Key",(-3,-4,6),1000,(1,.87,.72),5),
    ("Rim",(2,3,4),850,(.70,.82,1),4),
    ("Fill",(4,-2,3),450,(.82,.9,1),4),
]:
    bpy.ops.object.light_add(type="AREA", location=loc)
    light = studio_object(bpy.context.object)
    light.name = name
    light.data.energy, light.data.color, light.data.size = energy, tint, size
    light.rotation_euler = (Vector((0,0,1))-light.location).to_track_quat("-Z","Y").to_euler()
bpy.ops.object.camera_add(location=(2.1,-7,2.5))
camera = studio_object(bpy.context.object)
camera.rotation_euler = (Vector((0,0,.95))-camera.location).to_track_quat("-Z","Y").to_euler()
camera.data.type = "ORTHO"
camera.data.ortho_scale = 5.7
scene.camera = camera
scene.render.engine = "CYCLES"
scene.cycles.samples = 16
scene.cycles.use_denoising = True
scene.world.color = (.23,.23,.23)
scene.render.resolution_x, scene.render.resolution_y = 1600, 850
scene.render.resolution_percentage = 100
scene.view_settings.view_transform = "AgX"
scene.render.filepath = os.path.join(ROOT, "public", "architecture", "character-lineup.png")
bpy.ops.object.select_all(action="DESELECT")
bpy.context.view_layer.objects.active = None
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(ROOT, "assets", "blender", "characters.blend"))
if os.environ.get("CHARACTER_PREVIEW") == "1":
    bpy.ops.render.render(write_still=True)
