"""Build the site machines for the construction animation: public/models/rigs.glb (pile driver + tower crane).

    pip install bpy   # headless Blender as a module
    python tools/make_rigs.py

Metres, Z up in Blender (exported Y up). Animated parts are empties placed on their pivots:
piler > hammer; crane > slew > (cable, block). The web app moves those by name (src/rigs.js).
"""
import math
import os

import bpy
from mathutils import Vector

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "models", "rigs.glb")
bpy.ops.wm.read_factory_settings(use_empty=True)


def material(name, color, metal=0.3, rough=0.55, alpha=1.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Metallic"].default_value = metal
    b.inputs["Roughness"].default_value = rough
    return m


YEL = material("Yellow", (0.91, 0.62, 0.07), 0.2, 0.5)
STEEL = material("Steel", (0.36, 0.40, 0.44), 0.7, 0.45)
DARK = material("Dark", (0.10, 0.11, 0.12), 0.3, 0.8)
GLASS = material("Glass", (0.45, 0.65, 0.8), 0.0, 0.1)
CONC = material("Concrete", (0.55, 0.55, 0.53), 0.0, 0.9)
RED = material("Red", (0.75, 0.12, 0.08), 0.2, 0.6)


def empty(name, parent=None, loc=(0, 0, 0)):
    o = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(o)
    o.parent, o.location = parent, loc
    return o


def put(o, name, mat, parent, loc, rot=(0, 0, 0)):
    o.name, o.parent, o.location, o.rotation_euler = name, parent, loc, rot
    o.data.materials.append(mat)
    for p in o.data.polygons:
        p.use_smooth = False
    return o


def box(name, size, mat, parent, loc, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add()
    o = bpy.context.object
    o.scale = [s / 2 for s in size]
    bpy.ops.object.transform_apply(scale=True)
    return put(o, name, mat, parent, loc, rot)


def cyl(name, radius, depth, mat, parent, loc, rot=(0, 0, 0), verts=16):
    bpy.ops.mesh.primitive_cylinder_add(radius=radius, depth=depth, vertices=verts)
    return put(bpy.context.object, name, mat, parent, loc, rot)


def bar(name, a, b, t, mat, parent):
    """A square bar of section t from point a to point b (lattice member)."""
    d = Vector(b) - Vector(a)
    bpy.ops.mesh.primitive_cube_add()
    o = bpy.context.object
    o.scale = (t / 2, t / 2, d.length / 2)
    bpy.ops.object.transform_apply(scale=True)
    o.rotation_mode = "QUATERNION"
    o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d)
    o.name, o.parent, o.location = name, parent, (Vector(a) + Vector(b)) / 2
    o.data.materials.append(mat)
    return o


# ------------------------------------------------------------------ pile driver
# Mast on the -X side (x = -1.6) so it stands next to the piles; tracks along Y.
piler = empty("piler")
for side in (-1, 1):
    y = side * 1.15
    box(f"track{side}", (3.4, 0.7, 0.8), DARK, piler, (0, y, 0.45))
    for x in (-1.3, 1.3):
        cyl(f"wheel{side}{x}", 0.45, 0.85, STEEL, piler, (x, y, 0.5), (math.pi / 2, 0, 0))
    for x in (-1.0, 0, 1.0):
        cyl(f"roller{side}{x}", 0.2, 0.85, STEEL, piler, (x, y, 0.25), (math.pi / 2, 0, 0), 10)
box("carbody", (3.0, 2.2, 0.7), YEL, piler, (0, 0, 1.15))
box("engine", (1.3, 1.6, 0.9), YEL, piler, (1.0, 0, 1.85))
box("cab", (1.1, 1.4, 1.3), YEL, piler, (-0.3, 0.2, 2.15))
box("cabglass", (1.12, 1.2, 0.6), GLASS, piler, (-0.3, 0.2, 2.3))
box("cabroof", (1.3, 1.6, 0.08), DARK, piler, (-0.3, 0.2, 2.85))
cyl("exhaust", 0.07, 1.0, DARK, piler, (1.5, -0.5, 2.8), verts=8)
# leader (mast): two rails with cross bracing, 10 m tall
MX, MZ0, MH = -1.9, 1.0, 10.0
for y in (-0.3, 0.3):
    box(f"rail{y}", (0.16, 0.16, MH), STEEL, piler, (MX, y, MZ0 + MH / 2))
for i in range(0, 21):
    z = MZ0 + i * MH / 20
    box(f"rung{i}", (0.1, 0.6, 0.08), STEEL, piler, (MX, 0, z))
for i in range(0, 20, 2):
    z0, z1 = MZ0 + i * MH / 20, MZ0 + (i + 1) * MH / 20
    bar(f"brace{i}", (MX, -0.3, z0), (MX, 0.3, z1), 0.06, STEEL, piler)
box("mastfoot", (0.7, 1.3, 0.35), DARK, piler, (MX, 0, 1.0))
box("mastcap", (0.5, 0.9, 0.35), YEL, piler, (MX, 0, MZ0 + MH + 0.1))
cyl("sheave", 0.25, 0.25, DARK, piler, (MX, 0, MZ0 + MH + 0.45), (math.pi / 2, 0, 0))
bar("backstay", (MX, 0, MZ0 + MH), (0.2, 0, 2.2), 0.12, STEEL, piler)
bar("boomarm", (MX, -0.3, 1.2), (-0.3, -0.8, 1.5), 0.2, YEL, piler)
bar("boomarm2", (MX, 0.3, 1.2), (-0.3, 0.8, 1.5), 0.2, YEL, piler)
# hammer, pivot on its own centre, 8.4 m up the leader (the app sets its height)
hammer = empty("hammer", piler, (MX, 0, 8.5))
box("hammerbody", (0.7, 0.7, 1.4), DARK, hammer, (0, 0, 0))
box("hammerhead", (0.5, 0.5, 0.3), RED, hammer, (0, 0, -0.85))
for y in (-0.3, 0.3):
    box(f"guide{y}", (0.2, 0.12, 1.0), STEEL, hammer, (0, y, 0.1))
# a pile segment hanging in the leader
box("pile", (0.3, 0.3, 6.0), CONC, piler, (MX + 0.35, 0, MZ0 + 3.2))

# ------------------------------------------------------------------ tower crane
crane = empty("crane")
box("base", (2.6, 2.6, 0.5), CONC, crane, (0, 0, 0.25))
for dx in (-1, 1):
    for dy in (-1, 1):
        box(f"ballast{dx}{dy}", (0.8, 0.8, 0.5), CONC, crane, (dx * 0.9, dy * 0.9, 0.75))
TH, TW = 15.0, 1.1  # tower height and width (centre-to-centre of the chords)
corners = [(sx * TW / 2, sy * TW / 2) for sx in (-1, 1) for sy in (-1, 1)]
for i, (x, y) in enumerate(corners):
    box(f"chord{i}", (0.14, 0.14, TH), YEL, crane, (x, y, 1.0 + TH / 2))
SEG = 1.1
for k in range(int(TH / SEG)):
    z0, z1 = 1.0 + k * SEG, 1.0 + (k + 1) * SEG
    for j in range(4):
        (xa, ya), (xb, yb) = corners[j], corners[[1, 3, 0, 2][j]]
        if (xa == xb) or (ya == yb):  # each face once
            flip = k % 2
            bar(f"d{k}_{j}", (xa, ya, z1 if flip else z0), (xb, yb, z0 if flip else z1), 0.07, YEL, crane)
    for (xa, ya), (xb, yb) in [(corners[0], corners[1]), (corners[2], corners[3]), (corners[0], corners[2]), (corners[1], corners[3])]:
        bar(f"h{k}", (xa, ya, z1), (xb, yb, z1), 0.07, YEL, crane)
TOP = 1.0 + TH
# slewing top: pivot at the tower head so the jib turns about the tower axis
slew = empty("slew", crane, (0, 0, TOP + 0.4))
cyl("slewring", 0.75, 0.4, DARK, slew, (0, 0, -0.2))
box("opcab", (1.2, 1.2, 1.3), YEL, slew, (-0.1, 1.0, 0.45))
box("opglass", (0.9, 0.05, 0.6), GLASS, slew, (-0.1, 1.62, 0.6))
box("cathead", (0.5, 0.5, 2.6), YEL, slew, (0, 0, 1.3))
# jib: triangular lattice, 14 m forward (+X) from the tower
JL, JH, JW = 14.0, 0.9, 0.9
top = (0, 0, JH)
bots = [(-JW / 2, 0), (JW / 2, 0)]
bar("jibtop", (0, 0, JH), (JL, 0, JH), 0.12, YEL, slew)
for side, y in enumerate((-JW / 2, JW / 2)):
    bar(f"jibbot{side}", (0, y, 0), (JL, y, 0), 0.12, YEL, slew)
n = 14
for i in range(n):
    x0, x1 = JL * i / n, JL * (i + 1) / n
    ya, yb = (-JW / 2, JW / 2) if i % 2 else (JW / 2, -JW / 2)
    bar(f"jd{i}", (x0, ya, 0), (x1, 0, JH), 0.05, YEL, slew)
    bar(f"jd2{i}", (x0, yb, 0), (x1, yb * -1, 0), 0.05, YEL, slew)
    bar(f"jx{i}", (x1, -JW / 2, 0), (x1, JW / 2, 0), 0.05, YEL, slew)
bar("tie1", (0, 0, 2.6), (JL * 0.85, 0, JH), 0.04, STEEL, slew)
bar("tie2", (0, 0, 2.6), (-5.0, 0, 0.6), 0.04, STEEL, slew)
# counter-jib and counterweights
bar("cjtop", (0, 0, 0.6), (-5.5, 0, 0.6), 0.12, YEL, slew)
for y in (-JW / 2, JW / 2):
    bar(f"cjbot{y}", (0, y, 0), (-5.5, y, 0), 0.12, YEL, slew)
for i in range(4):
    box(f"cw{i}", (0.7, 1.3, 1.2), CONC, slew, (-4.2 + i * 0.75, 0, 0.1))
box("trolley", (0.8, 0.7, 0.3), DARK, slew, (9.0, 0, -0.2))
# hook: cable has its origin at the top and is 1 m long (the app stretches it); block hangs from its end
cable = empty("cable", slew, (9.0, 0, -0.35))
cyl("rope", 0.025, 1.0, DARK, cable, (0, 0, -0.5), verts=6)
block = empty("block", slew, (9.0, 0, -3))
box("hookblock", (0.5, 0.5, 0.5), RED, block, (0, 0, 0))
box("hook", (0.12, 0.12, 0.5), STEEL, block, (0, 0, -0.45))

bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", export_yup=True, use_selection=False,
                          export_apply=True)
print("wrote", os.path.abspath(OUT))
