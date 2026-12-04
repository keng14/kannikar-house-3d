"""Bill of quantities for Kannikar House, measured from kannikar_house.blend; writes public/boq.json.

    blender ../kannikar_house.blend --background --python-exit-code 1 --python tools/boq.py

Net quantities from the modelled geometry: no waste, laps or hooks. Concrete is counted once where beams
meet columns or other beams. Room floor, ceiling and bath-tile areas follow plans A-02/A-03 and the
finishes table A-23 (they are not separate objects in the model). Prices are estimates; see PRICES.
"""
import json
import math
import os
from collections import Counter, defaultdict

import bmesh
import bpy

try:
    HERE = os.path.dirname(os.path.abspath(__file__))
except NameError:  # pasted into a live session
    HERE = os.environ["KANNIKAR_WEB_TOOLS"]
OUT = os.path.join(HERE, "..", "public", "boq.json")
O = bpy.data.objects

# kg per metre: lipped channels and the square tube purlin (steel section tables)
KG = {"LC150": 5.50, "2LC150": 11.00, "LC100": 4.06}
PITCH = math.radians(28)

# Unit prices in baht, excluding VAT: (material, labour, note). Concrete, rebar and pile prices follow the
# yotathai Bangkok list (Aug 2569) as used by the Saengdao BOQ; masonry and plaster labour from Comptroller
# General circular 480. Everything else is an estimate. Replace with supplier and contractor quotes.
YT = "yotathai กทม. ส.ค. 2569"
PRICES = {
    "pile": (206 * 16, 900, f"วัสดุ {YT} 206 บาท/ม. x 16 ม.; ค่าตอกประมาณการ"),
    "footing-concrete": (2990, 350, f"คอนกรีต 240 ksc {YT}; ค่าแรงเทประมาณการ"),
    "footing-form": (110, 150, "ประมาณการ (ไม้แบบใช้ซ้ำ)"),
    "lean": (1500, 300, "ประมาณการ (ผสมหน้างาน 1:3:5)"),
    "sand": (400, 100, "ประมาณการ"),
    "column-concrete": (2990, 400, f"คอนกรีต 240 ksc {YT}; ค่าแรงประมาณการ"),
    "column-form": (110, 150, "ประมาณการ (ไม้แบบใช้ซ้ำ)"),
    "beam-concrete": (2990, 350, f"คอนกรีต 240 ksc {YT}; ค่าแรงประมาณการ"),
    "beam-form": (110, 150, "ประมาณการ (ไม้แบบใช้ซ้ำ)"),
    "plank": (550, 120, "ประมาณการ (แผ่นพื้นสำเร็จรูปท้องเรียบ)"),
    "topping": (2990, 350, f"คอนกรีต 240 ksc {YT}; ค่าแรงประมาณการ"),
    "gs": (2870, 350, f"คอนกรีต 180 ksc {YT}; ค่าแรงประมาณการ"),
    "canopy": (2990, 400, f"คอนกรีต 240 ksc {YT}; ค่าแรงประมาณการ"),
    "canopy-form": (110, 150, "ประมาณการ (ไม้แบบใช้ซ้ำ)"),
    "rebar-RB6": (19.95, 8, f"เหล็ก SR24 {YT} ต่อกก.; ค่าตัดดัดผูกประมาณการ"),
    "rebar-DB12": (19.30, 8, f"เหล็ก SD40 {YT} ต่อกก.; ค่าตัดดัดผูกประมาณการ"),
    "rebar-DB16": (19.10, 8, f"เหล็ก SD40 {YT} ต่อกก.; ค่าตัดดัดผูกประมาณการ"),
    "steel-2LC150": (30, 12, "ประมาณการ (เหล็กตัวซีต่อกก.)"),
    "steel-LC150": (30, 12, "ประมาณการ (เหล็กตัวซีต่อกก.)"),
    "steel-LC100": (30, 12, "ประมาณการ (เหล็กตัวซีต่อกก.)"),
    "plate": (150, 80, "ประมาณการ"),
    "batten": (75, 25, "ประมาณการ"),
    "roof-tile": (210, 150, "กระเบื้อง CPAC ราว 16 บาท/แผ่น x 10.5 แผ่น/ตร.ม.; ค่าแรงประมาณการ"),
    "ridge": (150, 60, "ประมาณการ"),
    "fascia": (130, 40, "ประมาณการ (ไม้เนื้อแข็ง)"),
    "soffit": (250, 120, "ประมาณการ"),
    "wall-ext": (270, 104, "วัสดุประมาณการ; ค่าแรงก่ออิฐมอญครึ่งแผ่น กรมบัญชีกลาง ว.480"),
    "wall-int": (270, 104, "วัสดุประมาณการ; ค่าแรงก่ออิฐมอญครึ่งแผ่น กรมบัญชีกลาง ว.480"),
    "plaster": (35, 96, "วัสดุประมาณการ; ค่าแรงฉาบผนัง กรมบัญชีกลาง ว.480"),
    "paint": (40, 35, "ประมาณการ (สีน้ำ 2 เที่ยว)"),
    "bath-wall-tile": (450, 180, "ประมาณการ"),
    "floor-W1": (450, 80, "ประมาณการ"),
    "floor-W2": (350, 130, "ประมาณการ (กระเบื้องเซรามิกระดับกลาง)"),
    "floor-W3": (450, 150, "ประมาณการ (กระเบื้องกันลื่น)"),
    "floor-W4": (120, 100, "ประมาณการ"),
    "ceiling-C1": (260, 90, "ประมาณการ"),
    "ceiling-C2": (320, 90, "ประมาณการ"),
    "stair": (45000, 15000, "ประมาณการ (ไม้เนื้อแข็งทั้งชุด)"),
    "open-D1": (18000, 1500, "ประมาณการ รวมวงกบ บาน กระจก และค่าติดตั้ง"),
    "open-D3": (6500, 800, "ประมาณการ รวมวงกบ บาน และค่าติดตั้ง"),
    "open-D4": (5500, 800, "ประมาณการ รวมวงกบ บาน และค่าติดตั้ง"),
    "open-D5": (6500, 800, "ประมาณการ รวมวงกบ บาน และค่าติดตั้ง"),
    "open-D6": (6500, 800, "ประมาณการ รวมวงกบ บาน และค่าติดตั้ง"),
    "open-W1": (6500, 1000, "ประมาณการ รวมวงกบ กระจก และค่าติดตั้ง"),
    "open-W2": (9000, 1200, "ประมาณการ รวมวงกบ กระจก และค่าติดตั้ง"),
    "open-W2A": (12000, 1500, "ประมาณการ รวมวงกบ กระจกโค้ง และค่าติดตั้ง"),
    "open-W7": (3500, 600, "ประมาณการ รวมวงกบ และค่าติดตั้ง"),
    "open-W8": (1800, 400, "ประมาณการ รวมวงกบ และค่าติดตั้ง"),
    "open-W9": (3000, 600, "ประมาณการ รวมวงกบ กระจก และค่าติดตั้ง"),
    "toilet": (4500, 800, "ประมาณการ"),
    "basin": (3000, 600, "ประมาณการ รวมก๊อกและกระจกเงา"),
    "shower": (3500, 500, "ประมาณการ รวมฝักบัวและท่อระบาย"),
}


def item(group, key, name, unit, qty, basis=""):
    assert qty > 0, key
    material, labour, note = PRICES[key]
    return {"group": group, "id": key, "name": name, "unit": unit, "qty": round(qty, 3), "basis": basis,
            "material": material, "labour": labour, "priceNote": note}


# ---------------------------------------------------------------- geometry helpers
def islands(obj):
    """Loose parts of a mesh in world space: list of (min corner, max corner, longest edge, material index)."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.transform(obj.matrix_world)
    seen, out = set(), []
    for v in bm.verts:
        if v.index in seen:
            continue
        stack, part = [v], []
        seen.add(v.index)
        while stack:
            u = stack.pop()
            part.append(u)
            for e in u.link_edges:
                w = e.other_vert(u)
                if w.index not in seen:
                    seen.add(w.index)
                    stack.append(w)
        lo = [min(p.co[i] for p in part) for i in range(3)]
        hi = [max(p.co[i] for p in part) for i in range(3)]
        longest = max(e.calc_length() for p in part for e in p.link_edges)
        faces = {f for p in part for f in p.link_faces}
        out.append((lo, hi, longest, next(iter(faces)).material_index if faces else 0))
    bm.free()
    return out


def vol(box):
    lo, hi = box[0], box[1]
    return (hi[0] - lo[0]) * (hi[1] - lo[1]) * (hi[2] - lo[2])


def overlap(a, b):
    d = [min(a[1][i], b[1][i]) - max(a[0][i], b[0][i]) for i in range(3)]
    return d[0] * d[1] * d[2] if min(d) > 0 else 0.0


def mesh_volume(obj):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.transform(obj.matrix_world)
    v = abs(bm.calc_volume())
    bm.free()
    return v


# ---------------------------------------------------------------- structure
rows = []
cols = islands(O["Columns_RC"])
footings = islands(O["F1_Footings"])
n_piles = len(islands(O["Piles_0.22x5.33m"]))
lean = islands(O["F1_LeanConcrete"])

g = "1. ฐานรากและเสาเข็ม"
rows += [
    item(g, "pile", "เสาเข็มคอนกรีตอัดแรง I 0.22x0.22 ยาว 16 ม.", "ต้น", n_piles, "ผังฐานราก S-01 (โมเดลย่อเหลือ 5.33 ม.)"),
    item(g, "footing-concrete", "คอนกรีตฐานราก F1", "ลบ.ม.", sum(vol(f) for f in footings), "0.45x0.45x0.40"),
    item(g, "footing-form", "ไม้แบบฐานราก", "ตร.ม.", len(footings) * 4 * 0.45 * 0.40, "ด้านข้าง"),
    item(g, "lean", "คอนกรีตหยาบรองพื้นฐานราก", "ลบ.ม.", sum(vol(f) for f in lean), "0.50x0.50"),
    item(g, "sand", "ทรายหยาบอัดแน่น หนา 0.05 (ใต้ฐานรากและพื้นวางบนดิน)", "ลบ.ม.",
         len(footings) * 0.5 * 0.5 * 0.05 + (4.8 * 6.5 + 3.0 * 1.2) * 0.05),
]

# beams: their volume less the parts inside columns; a beam-beam crossing is shared half and half
beams = islands(O["GF_GradeBeams_GB"]) + islands(O["2F_Beams_B"])
beam_volume = 0.0
beam_form = 0.0
for i, b in enumerate(beams):
    v = vol(b) - sum(overlap(b, c) for c in cols)
    v -= 0.5 * sum(overlap(b, o) for j, o in enumerate(beams) if j != i)
    beam_volume += v
    dims = sorted(b[1][k] - b[0][k] for k in range(3))
    width, depth, length = dims[0], dims[1], dims[2]
    beam_form += v / (width * depth) * (2 * depth + width)
col_form = sum(2 * ((c[1][0] - c[0][0]) + (c[1][1] - c[0][1])) * (c[1][2] - c[0][2]) for c in cols)

slabs = islands(O["Slabs_GF_2F"])
plank = [s for s in slabs if abs(s[1][2] - 0.65) < 0.01 or abs(s[1][2] - 3.65) < 0.01]   # floors on beams
gs = [s for s in slabs if abs(s[1][2] - 0.20) < 0.01 or abs(s[1][2] - 0.30) < 0.01]       # carport, laundry
cast = [s for s in slabs if s not in plank and s not in gs]                               # porch S2, canopies
area = lambda s: (s[1][0] - s[0][0]) * (s[1][1] - s[0][1])
g = "2. งานคอนกรีตโครงสร้าง"
rows += [
    item(g, "column-concrete", "คอนกรีตเสา C1, C2, CX", "ลบ.ม.", sum(vol(c) for c in cols), "0.20 ใต้ดิน, 0.15 ชั้น 1-2"),
    item(g, "column-form", "ไม้แบบเสา", "ตร.ม.", col_form),
    item(g, "beam-concrete", "คอนกรีตคาน GB และ B", "ลบ.ม.", beam_volume, "หักส่วนที่อยู่ในเสาและจุดตัดคาน"),
    item(g, "beam-form", "ไม้แบบคาน", "ตร.ม.", beam_form, "ข้างและท้องคาน"),
    item(g, "plank", "แผ่นพื้นสำเร็จรูปท้องเรียบ หนา 0.05", "ตร.ม.", sum(area(s) for s in plank), "ชั้น 1 และชั้น 2"),
    item(g, "topping", "คอนกรีตทับหน้า หนา 0.05", "ลบ.ม.", sum(area(s) for s in plank) * 0.05),
    item(g, "gs", "คอนกรีตพื้นวางบนดิน GS หนา 0.10", "ลบ.ม.", sum(vol(s) for s in gs), "ที่จอดรถ ลานซักล้าง"),
    item(g, "canopy", "คอนกรีตพื้นหล่อในที่ S2, S3 (เฉลียง กันสาด)", "ลบ.ม.", sum(vol(s) for s in cast)),
    item(g, "canopy-form", "ไม้แบบท้องพื้น S2, S3", "ตร.ม.", sum(area(s) for s in cast)),
]

# rebar: bar length x d^2/162.2 (kg/m); material 0 = deformed DB, 1 = round RB
metres = Counter()
for name in ("Rebar_F1", "Rebar_Columns", "Rebar_GF_GradeBeams_GB", "Rebar_2F_Beams_B", "Rebar_Slab_Mesh_RB6@0.20"):
    obj = O[name]
    db = [i for i, m in enumerate(obj.data.materials) if m.name == "STR_Rebar_DB"]
    for lo, hi, _, mi in islands(obj):
        dims = sorted(hi[k] - lo[k] for k in range(3))
        if mi in db:
            metres[16 if dims[0] > 0.0125 else 12] += dims[2]
        else:
            metres[6] += dims[2]
g = "3. เหล็กเสริมคอนกรีต (ไม่รวมระยะทาบและของอ)"
for dia, grade in ((6, "RB6"), (12, "DB12"), (16, "DB16")):
    rows.append(item(g, f"rebar-{grade}", f"เหล็กเส้น {grade}", "กก.", metres[dia] * dia ** 2 / 162.2,
                     f"ความยาว {metres[dia]:.0f} ม."))

# roof steel: member lengths from the model (longest edge of each part)
length = defaultdict(float)
plates = 0
for lo, hi, longest, _ in islands(O["RB_RoofBeams_LC150"]):
    dims = sorted(hi[k] - lo[k] for k in range(3))
    if dims[0] < 0.01:
        plates += 1
    else:
        length["2LC150" if dims[0] > 0.07 else "LC150"] += dims[2]
for name in ("Ridge_Hips_2LC150", "CN_Posts_2LC150"):
    length["2LC150"] += sum(p[2] for p in islands(O[name]))
length["LC100"] = sum(p[2] for p in islands(O["Rafters_LC100@1.00"]))
batten = sum(p[2] for p in islands(O["Battens_1x1in@0.32"]))
ridge_hips = sum(p[2] for p in islands(O["Ridge_Hips_2LC150"]))
g = "4. โครงหลังคาเหล็ก"
for key, name in (("2LC150", "เหล็ก 2LC-150x50x20x2.3 (อะเส RB-2 อกไก่ ตะเฆ่สัน เสาตุ๊กตา)"),
                  ("LC150", "เหล็ก LC-150x50x20x2.3 (อะเส RB-1)"),
                  ("LC100", "จันทันเหล็ก LC-100x50x20x2.3 @1.00")):
    rows.append(item(g, f"steel-{key}", name, "กก.", length[key] * KG[key], f"ความยาว {length[key]:.1f} ม."))
rows += [
    item(g, "plate", "เหล็กแผ่นหัวเสา 0.15x0.15 หนา 6 มม.", "แผ่น", plates),
    item(g, "batten", "แปเหล็กกล่อง 1\"x1\"x1.6 มม. @0.32", "ม.", batten),
]

# ---------------------------------------------------------------- roof finishes: the two hip roofs' union
main, wing = (0.8, 8.8, -1.0, 9.7), (-1.0, 5.8, -1.0, 4.5)
plan = lambda r: (r[1] - r[0]) * (r[3] - r[2])
shared = (min(main[1], wing[1]) - max(main[0], wing[0])) * (min(main[3], wing[3]) - max(main[2], wing[2]))
roof_plan = plan(main) + plan(wing) - shared
footprint = 6.0 * 8.7 + 1.8 * 3.5                       # upper floor between grid lines
g = "5. หลังคาและชายคา"
rows += [
    item(g, "roof-tile", "กระเบื้องหลังคาคอนกรีต CPAC Monier (พื้นที่ตามแนวลาด)", "ตร.ม.", roof_plan / math.cos(PITCH),
         "ลาด 28 องศา"),
    item(g, "ridge", "ครอบสันหลังคาและตะเฆ่", "ม.", ridge_hips),
    item(g, "fascia", "ไม้เชิงชาย 1\"x8\"", "ม.", 2 * (8.0 + 10.7) + 2 * (6.8 + 5.5) - 2 * 5.5 - 2 * 5.0,
         "รอบนอกหลังคา"),
    item(g, "soffit", "ฝ้าชายคากระเบื้องแผ่นเรียบ C3", "ตร.ม.", roof_plan - footprint),
]

# ---------------------------------------------------------------- walls: model volume / thickness
shell = bpy.data.collections["Shell_Walls_Slabs"]
ext = [o for o in shell.objects if o.name.startswith(("GF_Wall", "UF_Wall"))]
ext_area = 0.0
for o in ext:
    upper = o.name.startswith("UF")
    gross = mesh_volume(o) / 0.15
    ext_area += gross * ((6.45 - 3.65) / 2.9 if upper else (3.25 - 0.65) / 3.0)   # floor to beam soffit
part = [o for c in ("GF_Interior", "UF_Interior") for o in bpy.data.collections[c].objects
        if o.type == "MESH" and not o.name.startswith("D") and "Jamb" not in o.name and "Head" not in o.name]
int_area = sum(mesh_volume(o) / 0.10 for o in part)
# bathrooms (A-02/A-03): perimeter x tile height, less one door each
baths = {"ห้องน้ำ 3": (2.17, 1.46, 2.4), "ห้องน้ำใหญ่": (2.8, 1.81, 2.45), "ห้องน้ำ 2": (1.42, 2.2, 2.45)}
bath_tile = sum(2 * (a + b) * h - 0.7 * 2.0 for a, b, h in baths.values())
g = "6. งานผนัง (โดยประมาณ)"
rows += [
    item(g, "wall-ext", "ผนังก่ออิฐมอญครึ่งแผ่น ภายนอก", "ตร.ม.", ext_area, "หักช่องเปิด ระดับพื้นถึงท้องคาน ไม่หักเสา"),
    item(g, "wall-int", "ผนังก่ออิฐมอญครึ่งแผ่น ภายใน", "ตร.ม.", int_area, "หักช่องประตู"),
    item(g, "plaster", "ฉาบปูนผนัง 2 ด้าน", "ตร.ม.", 2 * (ext_area + int_area)),
    item(g, "paint", "ทาสีผนัง 2 ด้าน", "ตร.ม.", 2 * (ext_area + int_area) - bath_tile),
    item(g, "bath-wall-tile", "กระเบื้องบุผนังห้องน้ำ ผ2 8\"x8\"", "ตร.ม.", bath_tile, "สูงถึงฝ้า หักประตู"),
]

# ---------------------------------------------------------------- floors and ceilings (A-23 finishes table)
W2 = {"ห้องรับแขก": 3.0 * 3.5 + 0.5 * 2.9, "พักผ่อน": 3.0 * 2.2, "ทานอาหาร": 3.0 * 3.0, "ครัว": 3.0 * 1.54,
      "บันได": 3.0 * 2.2, "เฉลียง": 3.0 * 1.5}
W1 = {"ห้องนอน 2": 9.0, "ห้องนอน 3": 9.0, "ห้องนอนใหญ่": 7.8 * 3.5 - 2.8 * 1.81, "โถงชั้น 2": 1.58 * 2.2}
W3 = {"ห้องน้ำ 3": 2.17 * 1.46, "ห้องน้ำใหญ่": 2.8 * 1.81, "ห้องน้ำ 2": 1.42 * 2.2}
W4 = {"ที่จอดรถ": 4.8 * 6.5, "ลานซักล้าง": 3.0 * 1.2}
c1 = sum(W2.values()) - W2["เฉลียง"] + sum(W1.values())
c2 = sum(W3.values()) + W2["เฉลียง"] + W4["ที่จอดรถ"]
g = "7. พื้นและฝ้าเพดาน (ตามแปลน)"
rows += [
    item(g, "floor-W1", "ปูพรม W1 (ห้องนอน โถงชั้น 2)", "ตร.ม.", sum(W1.values())),
    item(g, "floor-W2", "กระเบื้องเคลือบ 12\"x12\" W2", "ตร.ม.", sum(W2.values()), "ห้องรับแขก พักผ่อน ทานอาหาร ครัว เฉลียง"),
    item(g, "floor-W3", "กระเบื้องพื้นห้องน้ำ 8\"x8\" W3", "ตร.ม.", sum(W3.values())),
    item(g, "floor-W4", "พื้นขัดมัน / ล้างกรวด W4", "ตร.ม.", sum(W4.values()), "ที่จอดรถ ลานซักล้าง"),
    item(g, "ceiling-C1", "ฝ้ายิปซัมบอร์ด 9 มม. C1", "ตร.ม.", c1),
    item(g, "ceiling-C2", "ฝ้ายิปซัมบอร์ดกันชื้น C2", "ตร.ม.", c2, "ห้องน้ำ เฉลียง ที่จอดรถ"),
    item(g, "stair", "บันไดไม้ (ลูกนอน ลูกตั้ง ราวกันตก)", "ชุด", 1),
]

# ---------------------------------------------------------------- openings and sanitary ware: counted in the model
codes = Counter()
for o in O:
    head = o.name.split("_")[0]
    if head in {"D1", "D3", "D4", "D5", "D6", "W1", "W2", "W2A", "W7", "W8", "W9"} and o.type == "MESH" \
            and "_Bay_" not in o.name and o.users_collection[0].name in {"ARCH_Exterior_Openings_Trim", "GF_Interior", "UF_Interior"}:
        codes[head] += 1
names = {"D1": "ประตู D1 บานคู่กระจก 1.45x2.05", "D3": "ประตู D3 บานทึบ 0.75x2.00",
         "D4": "ประตู D4 ห้องน้ำ 0.65x2.00", "D5": "ประตู D5 0.80x2.00", "D6": "ประตู D6 หลังบ้าน 0.77x2.40",
         "W1": "หน้าต่าง W1 บานเปิดคู่ 1.30x1.10", "W2": "หน้าต่าง W2 4 ช่อง 2.00x1.05",
         "W2A": "หน้าต่าง W2A ยื่นโค้ง 1.70x0.95", "W7": "หน้าต่าง W7 บานเกล็ด 1.30x1.15",
         "W8": "หน้าต่าง W8 บานเกล็ดระบายอากาศ", "W9": "หน้าต่าง W9 ช่องแสงบันได 0.55x1.80"}
assert set(codes) == set(names), codes
g = "8. ประตูและหน้าต่าง"
rows += [item(g, f"open-{c}", names[c], "ชุด", codes[c], "รวมวงกบและกระจก") for c in names]
fix = Counter(o.name.split("_")[0] for o in bpy.data.collections["Bathroom_Fixtures"].objects)
g = "9. สุขภัณฑ์"
rows += [
    item(g, "toilet", "โถส้วมชักโครก", "ชุด", fix["WC"]),
    item(g, "basin", "อ่างล้างหน้าแบบมีขา", "ชุด", fix["Basin"]),
    item(g, "shower", "ชุดฝักบัวและท่อระบายพื้น", "ชุด", fix["Shower"]),
]

with open(OUT, "w", encoding="utf-8") as f:
    json.dump(rows, f, ensure_ascii=False, indent=1)
for r in rows:
    print(r["id"], r["qty"], r["unit"])
