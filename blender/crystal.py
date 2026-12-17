"""
Iridescent crystal scene for Blender 5.x (Cycles).

Run headless:
    /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python crystal.py
Or open Blender > Scripting tab > open this file > Run Script.

Writes crystal.blend and crystal.png next to this script.
"""
import bpy, bmesh, math, random, os
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__)) if "__file__" in globals() else os.getcwd()
SAMPLES = int(os.environ.get("CRYSTAL_SAMPLES", 256))
RES_SCALE = int(os.environ.get("CRYSTAL_RES", 100))

# ---------------------------------------------------------------- reset
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


# ---------------------------------------------------------------- geometry
def crystal_points(seed=7):
    """Points whose convex hull is an elongated hexagonal crystal."""
    rnd = random.Random(seed)
    j = lambda a: rnd.uniform(-a, a)
    pts = []
    ring = lambda n, r, z, rot, jit: [
        Vector((math.cos(math.radians(rot + 60 * k + j(jit * 20))) * (r + j(jit)),
                math.sin(math.radians(rot + 60 * k + j(jit * 20))) * (r + j(jit)),
                z + j(jit)))
        for k in range(n)]
    # double-terminated: the bottom point mirrors the top point
    pts.append(Vector((j(0.08), j(0.08), 0.00)))  # bottom tip
    pts += ring(6, 0.60, 0.55, 30, 0.05)   # bottom crown facets (rotated 30°)
    pts += ring(6, 1.00, 1.30, 0, 0.03)    # lower shoulder of the prism
    pts += ring(6, 1.00, 2.80, 0, 0.03)    # upper shoulder of the prism
    pts += ring(6, 0.60, 3.55, 30, 0.05)   # top crown facets (rotated 30°)
    pts.append(Vector((j(0.08), j(0.08), 4.10)))  # top tip
    return pts


mesh = bpy.data.meshes.new("Crystal")
bm = bmesh.new()
for p in crystal_points():
    bm.verts.new(p)
bmesh.ops.convex_hull(bm, input=bm.verts)
# merge coplanar triangles into clean n-gon facets
bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(4), verts=bm.verts, edges=bm.edges)
bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
bm.to_mesh(mesh)
bm.free()

crystal = bpy.data.objects.new("Crystal", mesh)
scene.collection.objects.link(crystal)
crystal.location.z = -2.05
crystal.rotation_euler.z = math.radians(8)

# rounded, polished edges
bev = crystal.modifiers.new("Bevel", "BEVEL")
bev.width = 0.012
bev.segments = 2
bev.limit_method = "ANGLE"
bev.angle_limit = math.radians(20)
bev.harden_normals = True
crystal.modifiers.new("WeightedNormal", "WEIGHTED_NORMAL").keep_sharp = True
for poly in mesh.polygons:
    poly.use_smooth = True


# ---------------------------------------------------------------- material
mat = bpy.data.materials.new("IridescentGlass")
mat.use_nodes = True
nt = mat.node_tree
N, L = nt.nodes, nt.links
bsdf = N["Principled BSDF"]
bsdf.inputs["Base Color"].default_value = (1, 1, 1, 1)
bsdf.inputs["Roughness"].default_value = 0.11
bsdf.inputs["IOR"].default_value = 1.55
bsdf.inputs["Transmission Weight"].default_value = 1.0
bsdf.inputs["Transmission Dispersion Scale"].default_value = 1.0
bsdf.inputs["Transmission Dispersion Abbe Number"].default_value = 12.0  # low = strong rainbow split
bsdf.inputs["Thin Film IOR"].default_value = 1.38

# thin-film thickness varies across the surface -> shifting oil-slick colors
tc = N.new("ShaderNodeTexCoord")
noise = N.new("ShaderNodeTexNoise")
noise.inputs["Scale"].default_value = 1.2
noise.inputs["Detail"].default_value = 2.0
film_map = N.new("ShaderNodeMapRange")
film_map.inputs["To Min"].default_value = 250.0
film_map.inputs["To Max"].default_value = 900.0
L.new(tc.outputs["Object"], noise.inputs["Vector"])
L.new(noise.outputs["Fac"], film_map.inputs["Value"])
L.new(film_map.outputs["Result"], bsdf.inputs["Thin Film Thickness"])

# faint surface scuffs / micro-scratches
scratch = N.new("ShaderNodeTexNoise")
scratch.inputs["Scale"].default_value = 60.0
scratch.inputs["Detail"].default_value = 8.0
scratch.inputs["Distortion"].default_value = 3.0
bump = N.new("ShaderNodeBump")
bump.inputs["Strength"].default_value = 0.04
L.new(tc.outputs["Object"], scratch.inputs["Vector"])
L.new(scratch.outputs["Fac"], bump.inputs["Height"])
L.new(bump.outputs["Normal"], bsdf.inputs["Normal"])

crystal.data.materials.append(mat)


# ---------------------------------------------------------------- lighting
def hide_from_camera(obj):
    obj.visible_camera = False


def area(name, loc, size, energy, color=(1, 1, 1)):
    ld = bpy.data.lights.new(name, "AREA")
    ld.size, ld.energy, ld.color = size, energy, color
    ob = bpy.data.objects.new(name, ld)
    scene.collection.objects.link(ob)
    ob.location = loc
    ob.rotation_euler = (Vector((0, 0, 0)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    hide_from_camera(ob)
    return ob


area("Key", (-4, -5, 4), 3.0, 900)
area("Rim_R", (5, 2, 1), 2.0, 700, (1.0, 0.85, 0.9))
area("Rim_L", (-5, 2, -1), 2.0, 500, (0.85, 0.9, 1.0))
area("Top", (0, 1, 6), 2.5, 400)

# Hidden rainbow card behind the crystal: the camera can't see it, but the
# refraction rays can, which is what fills the interior with spectral color.
bpy.ops.mesh.primitive_plane_add(size=1, location=(0, 4, 0), rotation=(math.radians(90), 0, 0))
card = bpy.context.active_object
card.name = "RainbowCard"
card.scale = (7, 7, 1)
hide_from_camera(card)
cm = bpy.data.materials.new("RainbowEmission")
cm.use_nodes = True
cn, cl = cm.node_tree.nodes, cm.node_tree.links
cn.remove(cn["Principled BSDF"])
ctc = cn.new("ShaderNodeTexCoord")
grad = cn.new("ShaderNodeTexWave")          # wavy, distorted spectral bands
grad.wave_type = "BANDS"
grad.bands_direction = "DIAGONAL"
grad.wave_profile = "SAW"
grad.inputs["Scale"].default_value = 1.6
grad.inputs["Distortion"].default_value = 6.0
grad.inputs["Detail"].default_value = 1.5
grad.inputs["Detail Scale"].default_value = 1.2
mapping = cn.new("ShaderNodeMapping")
mapping.inputs["Rotation"].default_value[2] = math.radians(20)
ramp = cn.new("ShaderNodeValToRGB")
cr = ramp.color_ramp
cr.interpolation = "B_SPLINE"
stops = [(0.00, (0.01, 0.01, 0.04)), (0.12, (0.05, 0.08, 0.6)), (0.26, (0.0, 0.7, 1.0)),
         (0.38, (0.1, 1.0, 0.45)), (0.48, (1.0, 0.95, 0.15)), (0.58, (1.0, 0.3, 0.05)),
         (0.68, (0.95, 0.1, 0.45)), (0.80, (0.35, 0.1, 0.9)), (1.00, (0.01, 0.01, 0.04))]
cr.elements[0].position, cr.elements[0].color = stops[0][0], (*stops[0][1], 1)
cr.elements[1].position, cr.elements[1].color = stops[-1][0], (*stops[-1][1], 1)
for pos, col in stops[1:-1]:
    e = cr.elements.new(pos)
    e.color = (*col, 1)
emit = cn.new("ShaderNodeEmission")
emit.inputs["Strength"].default_value = 3.0
out = cn["Material Output"]
cl.new(ctc.outputs["Generated"], mapping.inputs["Vector"])
cl.new(mapping.outputs["Vector"], grad.inputs["Vector"])
cl.new(grad.outputs["Fac"], ramp.inputs["Fac"])
cl.new(ramp.outputs["Color"], emit.inputs["Color"])
cl.new(emit.outputs["Emission"], out.inputs["Surface"])
card.data.materials.append(cm)

# a dimmer copy in front/above, so the facet *reflections* pick up rainbows too
front = card.copy()
front.name = "RainbowCard_Front"
scene.collection.objects.link(front)
front.location = (2.5, -6, 3)
front.rotation_euler = (Vector((0, 0, 0)) - Vector(front.location)).to_track_quat("Z", "Y").to_euler()
front.scale = (4, 4, 1)
fm = cm.copy()
fm.node_tree.nodes["Emission"].inputs["Strength"].default_value = 1.2
front.data = card.data.copy()
front.data.materials[0] = fm
hide_from_camera(front)

# world: black for the camera, soft grey for reflections so facets read
world = bpy.data.worlds.new("World")
scene.world = world
world.use_nodes = True
wn, wl = world.node_tree.nodes, world.node_tree.links
bg_cam = wn["Background"]
bg_cam.inputs["Color"].default_value = (0.004, 0.005, 0.008, 1)
bg_refl = wn.new("ShaderNodeBackground")
bg_refl.inputs["Color"].default_value = (0.25, 0.25, 0.3, 1)
bg_refl.inputs["Strength"].default_value = 0.6
lp = wn.new("ShaderNodeLightPath")
mix = wn.new("ShaderNodeMixShader")
wl.new(lp.outputs["Is Camera Ray"], mix.inputs["Fac"])
wl.new(bg_refl.outputs["Background"], mix.inputs[1])
wl.new(bg_cam.outputs["Background"], mix.inputs[2])
wl.new(mix.outputs["Shader"], wn["World Output"].inputs["Surface"])


# ---------------------------------------------------------------- camera
cam_data = bpy.data.cameras.new("Camera")
cam_data.lens = 85
cam = bpy.data.objects.new("Camera", cam_data)
scene.collection.objects.link(cam)
cam.location = (0, -13.5, 0.2)
cam.rotation_euler = (math.radians(89), 0, 0)
scene.camera = cam


# ---------------------------------------------------------------- render
scene.render.engine = "CYCLES"
prefs = bpy.context.preferences.addons["cycles"].preferences
prefs.compute_device_type = "METAL"
prefs.get_devices()
for d in prefs.devices:
    d.use = True
scene.cycles.device = "GPU"
scene.cycles.samples = SAMPLES
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 32
scene.cycles.transmission_bounces = 32
scene.cycles.glossy_bounces = 16
scene.cycles.caustics_refractive = True
scene.cycles.caustics_reflective = True
scene.render.resolution_x = 1500
scene.render.resolution_y = 2000
scene.render.resolution_percentage = RES_SCALE
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Punchy"


# ---------------------------------------------------------------- compositor: bloom + light rays
comp = bpy.data.node_groups.new("CrystalComp", "CompositorNodeTree")
scene.compositing_node_group = comp
comp.interface.new_socket("Image", in_out="OUTPUT", socket_type="NodeSocketColor")
rl = comp.nodes.new("CompositorNodeRLayers")
gout = comp.nodes.new("NodeGroupOutput")


def glare(kind, **vals):
    g = comp.nodes.new("CompositorNodeGlare")
    g.inputs["Type"].default_value = kind
    for k, v in vals.items():
        g.inputs[k].default_value = v
    return g


bloom = glare("Bloom", Threshold=0.7, Strength=0.22, Size=0.6)
rays = glare("Streaks", Threshold=0.9, Strength=0.12, Streaks=8,
             **{"Streaks Angle": math.radians(22), "Fade": 0.93, "Color Modulation": 0.6})
comp.links.new(rl.outputs["Image"], bloom.inputs["Image"])
comp.links.new(bloom.outputs["Image"], rays.inputs["Image"])
comp.links.new(rays.outputs["Image"], gout.inputs["Image"])


# ---------------------------------------------------------------- save + render
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, "crystal.blend"))
if bpy.app.background:
    scene.render.filepath = os.path.join(HERE, "crystal.png")
    bpy.ops.render.render(write_still=True)
