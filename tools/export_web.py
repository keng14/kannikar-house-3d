"""Write public/models/*.glb from kannikar_house.blend: one named mesh per layer shown in the web app.

    blender ../kannikar_house.blend --background --python-exit-code 1 --python tools/export_web.py

Also runs inside a live Blender session; the merged objects it makes are removed again, the .blend is not saved.
"""
import os

import bpy

try:
    HERE = os.path.dirname(os.path.abspath(__file__))
except NameError:  # pasted into a live session
    HERE = os.environ["KANNIKAR_WEB_TOOLS"]
OUT = os.path.join(HERE, "..", "public", "models")
os.makedirs(OUT, exist_ok=True)
DG = bpy.context.evaluated_depsgraph_get()
MADE = []


def merge(layer, objs, keep=lambda z: True):
    """Join evaluated objects (modifiers and curves applied) into one mesh named `layer`.
    keep(z) filters faces by the height of their centre."""
    verts, faces, mats, face_mat = [], [], [], []
    for o in objs:
        ev = o.evaluated_get(DG)
        me = ev.to_mesh()
        base = len(verts)
        verts += [ev.matrix_world @ v.co for v in me.vertices]
        for p in me.polygons:
            if not keep(sum(verts[base + i].z for i in p.vertices) / len(p.vertices)):
                continue
            m = me.materials[p.material_index] if me.materials else None
            if m not in mats:
                mats.append(m)
            faces.append([base + i for i in p.vertices])
            face_mat.append(mats.index(m))
        ev.to_mesh_clear()
    assert faces, f"layer {layer} is empty"
    me = bpy.data.meshes.new(layer)
    me.from_pydata(verts, [], faces)
    for m in mats:
        me.materials.append(m)
    me.polygons.foreach_set("material_index", face_mat)
    ob = bpy.data.objects.new(layer, me)
    assert ob.name == layer, f"name {layer} already taken"
    bpy.context.scene.collection.objects.link(ob)
    MADE.append(ob)
    return ob


def export(file, merged):
    for o in bpy.context.view_layer.objects:  # one by one: select_all skips hidden objects left selected
        o.select_set(False)
    for o in merged:
        o.select_set(True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, file), export_format="GLB", use_selection=True)


def objs(coll_name):
    return [o for o in bpy.data.collections[coll_name].all_objects if o.type in {"MESH", "CURVE"}]


def centre_z(o):
    pts = [o.matrix_world @ __import__("mathutils").Vector(c) for c in o.bound_box]
    return sum(p.z for p in pts) / 8


# glTF cannot carry Blender's procedural textures: while exporting, these materials get a flat base colour
# (the web app draws the roof tiles itself, see src/roofTiles.js); the node links are restored afterwards.
FLAT = {"RoofTile": (0.24, 0.16, 0.13, 1), "Brick": (0.46, 0.21, 0.12, 1)}
unlinked = []
for name, rgba in FLAT.items():
    nt = bpy.data.materials[name].node_tree
    bsdf = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    for socket in ("Base Color", "Normal"):
        for link in list(bsdf.inputs[socket].links):
            unlinked.append((nt, link.from_socket, bsdf.inputs[socket]))
            nt.links.remove(link)
    bsdf.inputs["Base Color"].default_value = rgba

try:
    # ------------------------------------------------------------ house
    roof = objs("Roof_Ceiling")
    site_names = {"Ground", "Carport_Slab", "Laundry_Slab"}
    rest = [o for o in objs("ARCH_สถาปัตยกรรม") if o not in roof]
    site = [o for o in rest if o.name in site_names]
    rest = [o for o in rest if o.name not in site_names]
    export("house.glb", [
        merge("house_site", site),
        merge("house_floor1", [o for o in rest if centre_z(o) < 3.6]),   # the 2nd-floor slab sits at +3.55..+3.70
        merge("house_floor2", [o for o in rest if centre_z(o) >= 3.6]),
        merge("house_roof", roof),
    ])

    # ------------------------------------------------------------ structure
    first, second = (lambda z: z < 3.56), (lambda z: z >= 3.56)   # column split at the 2nd-floor beam top +3.55
    low, high = (lambda z: z < 2.0), (lambda z: z >= 2.0)          # ground slabs / 2nd-floor slabs
    O = bpy.data.objects
    export("structure.glb", [
        merge("s_piles", [O["Piles_0.22x5.33m"]]),
        merge("s_footings", [O["F1_Footings"], O["F1_LeanConcrete"]]),
        merge("s_columns1", [O["Columns_RC"]], first),
        merge("s_columns2", [O["Columns_RC"]], second),
        merge("s_beams1", [O["GF_GradeBeams_GB"]]),
        merge("s_slabs1", [O["Slabs_GF_2F"]], low),
        merge("s_beams2", [O["2F_Beams_B"]]),
        merge("s_slabs2", [O["Slabs_GF_2F"]], high),
        merge("s_roof", [O["RB_RoofBeams_LC150"], O["Ridge_Hips_2LC150"], O["Rafters_LC100@1.00"], O["CN_Posts_2LC150"]]),
        merge("s_purlins", [O["Battens_1x1in@0.32"]]),
    ])
    export("rebar.glb", [
        merge("r_footings", [O["Rebar_F1"]]),
        merge("r_columns1", [O["Rebar_Columns"]], first),
        merge("r_columns2", [O["Rebar_Columns"]], second),
        merge("r_beams1", [O["Rebar_GF_GradeBeams_GB"]]),
        merge("r_slabs1", [O["Rebar_Slab_Mesh_RB6@0.20"]], low),
        merge("r_beams2", [O["Rebar_2F_Beams_B"]]),
        merge("r_slabs2", [O["Rebar_Slab_Mesh_RB6@0.20"]], high),
    ])
finally:
    for nt, src, dst in unlinked:
        nt.links.new(src, dst)
    for o in MADE:
        me = o.data
        bpy.data.objects.remove(o, do_unlink=True)
        bpy.data.meshes.remove(me)
for f in sorted(os.listdir(OUT)):
    print("exported", f, os.path.getsize(os.path.join(OUT, f)))
