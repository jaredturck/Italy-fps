"""Export exterior art and its animated magazine as two game meshes."""
import bpy


def join_export_parts(copies, magazine_copies, exterior_prefix, exterior_name, filepath):
    def join_group(objects, name, preferred=None):
        bpy.ops.object.select_all(action="DESELECT")
        for obj in objects:
            obj.select_set(True)
        active = next((obj for obj in objects if preferred and obj.name.startswith(preferred)), objects[0])
        bpy.context.view_layer.objects.active = active
        if len(objects) > 1:
            bpy.ops.object.join()
        active.name = name
        return active

    magazine_set = set(magazine_copies)
    exterior = join_group([obj for obj in copies if obj not in magazine_set], exterior_name, exterior_prefix)
    magazine = join_group(magazine_copies, "MagazineVisual")
    bpy.ops.object.select_all(action="DESELECT")
    exterior.select_set(True)
    magazine.select_set(True)
    bpy.context.view_layer.objects.active = exterior
    bpy.ops.export_scene.gltf(filepath=filepath, export_format="GLB", use_selection=True, export_apply=False)
    bpy.data.objects.remove(exterior, do_unlink=True)
    bpy.data.objects.remove(magazine, do_unlink=True)
