# บ้านกรรณิการ์ 3D · Kannikar House 3D

เว็บแอปดูโมเดล 3D บ้านพักอาศัย 2 ชั้น "กรรณิการ์" ทั้งตัวบ้าน โครงสร้าง เหล็กเสริม และบัญชีปริมาณงาน (BOQ) สร้างด้วย Blender, three.js และ Vite

A web viewer for "Kannikar", a 2-storey Thai house: architecture, structure, reinforcement and a bill of quantities. Built with Blender, three.js and Vite.

## ความสามารถ

- **บ้าน:** ทั้งหลัง ชั้น 1 ชั้น 2 หลังคา ชื่อห้อง และเปลี่ยนสีหลังคา ผนัง บัว
- **โครงสร้าง:** เสาเข็ม ฐานราก เสา คาน พื้น โครงหลังคาเหล็ก เปิดดูเหล็กเสริมได้
- **แบบ:** แปลน 2 ชั้น รูปด้าน 4 ด้าน รูปตัด A-A และ B-B แบบเลื่อนแนวตัดได้
- **แอนิเมชันการก่อสร้าง:** 14 ขั้น ตั้งแต่เสาเข็มจนบ้านเสร็จ (เหล็กเสริมขึ้นก่อนเทคอนกรีต) เล่น หยุด และเลื่อนดูได้ ลำดับขั้นแก้ที่ `src/construction.js`
- **BOQ:** 52 รายการ แก้ราคาและเผื่อ % ได้ ส่งออก CSV และพิมพ์
- ภาษาไทย / English ธีมสว่างและมืด ใช้ได้ทั้งคอมพิวเตอร์และมือถือ

## ใช้งาน

ต้องมี [Node.js](https://nodejs.org) (ทดสอบกับรุ่น 26, GitHub Actions ใช้รุ่น 24)

```powershell
npm install
npm run dev       # http://localhost:5173
npm test          # ตรวจเลเยอร์ในไฟล์ .glb ปริมาณ BOQ และคำแปลอังกฤษ
npm run build     # ได้โฟลเดอร์ dist/
```

เปิด `dist/index.html` ตรง ๆ จากเครื่องไม่ได้ ต้องเปิดผ่านเว็บเซิร์ฟเวอร์ (`npm run preview`)

## เปิดเป็นเว็บด้วย GitHub Pages

1. อัปไฟล์ทั้งหมดขึ้น repository (ต้องมี `.github/workflows/deploy.yml`)
2. **Settings > Pages > Source** เลือก **GitHub Actions**
3. แท็บ **Actions** เลือก *Deploy to GitHub Pages* แล้วกด **Run workflow** (ครั้งต่อไปรันเองเมื่อ push เข้า `main`)

## โครงสร้างโปรเจกต์

| ที่ | หน้าที่ |
|---|---|
| `index.html`, `src/main.js` | หน้าดูโมเดล 3D และแผงควบคุม |
| `src/layers.js` | เลเยอร์ มุมมองสำเร็จรูป ชื่อห้อง แปลน รูปด้าน รูปตัด |
| `src/sectionCut.js` | รูปตัด |
| `src/roofTiles.js`, `src/car.js` | ลายกระเบื้องหลังคา รถในที่จอด |
| `src/i18n.js`, `src/en.js` | ภาษา (ข้อความไทยเป็นต้นฉบับ) |
| `boq.html`, `src/boq.js`, `src/boqMath.js` | หน้า BOQ |
| `public/models/` | `house.glb`, `structure.glb`, `rebar.glb` |
| `public/boq.json` | รายการและปริมาณ BOQ |
| `model/kannikar_house.blend` | โมเดลต้นฉบับ (คอลเล็คชัน `ARCH_สถาปัตยกรรม` และ `STR_โครงสร้าง`) |
| `tools/` | ส่งออกโมเดล คำนวณ BOQ ตรวจสอบ และสร้างเวอร์ชันสำหรับ claude.ai (`artifact.mjs`) |

## แก้โมเดล

ใช้ Blender 5.3 แก้ `model/kannikar_house.blend` แล้วส่งออกใหม่

```powershell
& "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" model\kannikar_house.blend --background --python-exit-code 1 --python tools/export_web.py
```

```powershell
& "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" model\kannikar_house.blend --background --python-exit-code 1 --python tools/boq.py
```

`tools/boq.py` อ้างชื่อวัตถุในโมเดล ถ้าเปลี่ยนชื่อหรือเพิ่มชิ้นส่วนต้องแก้สคริปต์ด้วย พื้นที่พื้น ฝ้า และผนังห้องน้ำคิดจากขนาดห้องที่เขียนไว้ในสคริปต์

## ข้อจำกัด

- โมเดลมีไว้เพื่อการแสดงผล **ไม่ใช้แทนแบบก่อสร้าง** ขนาดบางส่วน (ตำแหน่งช่องเปิด บันได) ประมาณจากแบบ 1:75
- เสาเข็มวาดยาว 5.33 ม. (ตามแบบ 16 ม. และ BOQ คิด 16 ม.)
- ที่จอดรถต่อยาวจากแบบเดิมถึง 3.0 ม. หน้าแนวเสา D โดยไม่มีคานหรือเสาเพิ่ม
- เหล็กเสริมในโมเดลไม่ได้แสดงระยะทาบและของอตามจริง
- ราคาใน BOQ เป็นราคาประเมินเบื้องต้น ไม่รวม VAT และ Factor F

## ลิขสิทธิ์และข้อจำกัดความรับผิดชอบ

แบบบ้านกรรณิการ์มาจากโครงการ "แบบบ้านยิ้ม...เพื่อประชาชน" โดยสำนักการโยธา กรุงเทพมหานคร (ได้รับความอนุเคราะห์แบบจาก บมจ. พร็อพเพอร์ตี้ เพอร์เฟค) ลิขสิทธิ์เป็นของเจ้าของแบบ โปรเจกต์นี้จัดทำเพื่อการศึกษาและไม่ใช่เชิงพาณิชย์ ไม่ใช่ผลงานหรือเว็บไซต์ทางการของเจ้าของแบบ ผู้ที่จะก่อสร้างจริงต้องใช้แบบต้นฉบับและปรึกษาวิศวกร

The house design belongs to its owners (Bangkok Metropolitan Administration "Baan Yim for People" project, design courtesy of Property Perfect PCL). This unofficial model is for education and non-commercial use only. Do not build from it.
