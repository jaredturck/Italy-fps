"""Render individual objects from the saved Blender map for the web gallery.

Run from the project root:
  blender -b assets/blender/italian-quarter.blend -t 6 --python tools/render_assets.py
The source .blend is left unchanged.
"""
import bpy
from pathlib import Path
from mathutils import Vector

ROOT=Path(__file__).resolve().parents[1]
scene=bpy.context.scene
camera=bpy.data.objects["Aerial view"]
scene.camera=camera
original_meshes=[o for o in scene.objects if o.type=='MESH']
ground_mat=bpy.data.materials.new("Presentation backdrop")
ground_mat.diffuse_color=(.58,.52,.42,1)
ground_mat.use_nodes=True
p=ground_mat.node_tree.nodes.get("Principled BSDF")
p.inputs["Base Color"].default_value=(.58,.52,.42,1)
p.inputs["Roughness"].default_value=.92
bpy.ops.mesh.primitive_plane_add(size=200,location=(0,0,-.42))
floor=bpy.context.object
floor.name="Presentation floor"
floor.data.materials.append(ground_mat)
scene.render.resolution_x=1200
scene.render.resolution_y=900
scene.render.resolution_percentage=100
scene.cycles.samples=20
scene.render.image_settings.file_format='PNG'

subjects=[
    ("north-palazzo",lambda o:o.name.startswith("North palazzo |")),
    ("courtyard-fountain",lambda o:o.name=="Octagonal stone fountain"),
    ("courtyard-tree",lambda o:o.name=="Courtyard tree 01"),
]
for name,match in subjects:
    selected=[o for o in original_meshes if match(o)]
    if not selected: raise RuntimeError("Missing subject: "+name)
    for o in original_meshes: o.hide_render=o not in selected
    coords=[o.matrix_world @ Vector(c) for o in selected for c in o.bound_box]
    low=Vector(tuple(min(v[i] for v in coords) for i in range(3)))
    high=Vector(tuple(max(v[i] for v in coords) for i in range(3)))
    center=(low+high)/2
    dims=high-low
    scale=max(dims.x,dims.y,dims.z)*1.8
    direction=Vector((1.1,-1.5,1.25)).normalized()
    camera.location=center+direction*scale*2
    camera.rotation_euler=(center-camera.location).to_track_quat('-Z','Y').to_euler()
    camera.data.ortho_scale=scale
    scene.render.filepath=str(ROOT/"public/architecture"/(name+".png"))
    print("Rendering",name,flush=True)
    bpy.ops.render.render(write_still=True)
print("Asset renders complete",flush=True)
