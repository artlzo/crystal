"""Export the crystal for the web viewer:
  src/crystal/crystal.glb          the visible shape (bevels applied, no materials)
  src/crystal/crystal_planes.json  the crystal's flat faces (unbevelled), which the
                                   glass shader uses to trace light bouncing inside

Run from the blender folder: /Applications/Blender.app/Contents/MacOS/Blender -b crystal.blend --python export_web_model.py
"""
import bpy, os, json
here = os.path.dirname(os.path.abspath(__file__))
out = os.path.join(os.path.dirname(here), "src", "crystal")
c = bpy.data.objects["Crystal"]

bpy.ops.object.select_all(action="DESELECT")
c.select_set(True)
bpy.context.view_layer.objects.active = c
bpy.ops.export_scene.gltf(
    filepath=os.path.join(out, "crystal.glb"),
    use_selection=True, export_apply=True, export_materials="NONE",
    export_normals=True, export_texcoords=False, export_yup=True)

# planes n·p = d in the mesh's own space, converted to glTF's Y-up axes (x, z, -y)
planes = []
for poly in c.data.polygons:          # mesh data = sharp hull, before the bevel modifier
    n, d = poly.normal, poly.normal.dot(poly.center)
    planes.append([round(n.x, 6), round(n.z, 6), round(-n.y, 6), round(d, 6)])
json.dump(planes, open(os.path.join(out, "crystal_planes.json"), "w"))
print("PLANES", len(planes))
