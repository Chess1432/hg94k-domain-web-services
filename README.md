# HG94K Domain & Web Services — GitHub Pages

โปรเจกต์นี้ตั้งค่าให้ build และ deploy เว็บไซต์ส่วน Frontend ไปยัง GitHub Pages อัตโนมัติด้วย GitHub Actions

## วิธีเผยแพร่เว็บไซต์

1. สร้าง Repository ใหม่บน GitHub (แนะนำชื่อ `hg94k-domain-web-services`)
2. แตกไฟล์ ZIP นี้ แล้วอัปโหลด **ไฟล์และโฟลเดอร์ทั้งหมดภายใน** ไปไว้ที่ root ของ Repository
   - ต้องเห็น `package.json`, `vite.config.ts`, `index.html`, `src/` และ `.github/workflows/deploy.yml` อยู่ที่หน้าแรกของ Repository
3. เข้า Repository > **Settings** > **Pages**
4. ในหัวข้อ **Build and deployment** เลือก **Source: GitHub Actions**
5. ไปที่แท็บ **Actions** แล้วรอ workflow ชื่อ “Deploy HG94K to GitHub Pages” ทำงานจนสำเร็จ
6. เปิด Settings > Pages เพื่อดู URL เว็บไซต์

URL จะมีรูปแบบ `https://ชื่อผู้ใช้.github.io/ชื่อ-repository/`

## การอัปเดตเว็บไซต์

แก้ไขไฟล์แล้ว commit/push ไปยัง branch `main` จากนั้น GitHub Actions จะ build และเผยแพร่เวอร์ชันใหม่ให้อัตโนมัติ

## ข้อจำกัดสำคัญ

- GitHub Pages ให้บริการไฟล์ Frontend แบบ static เท่านั้น ไม่สามารถรัน Node.js/Express หรือ SQLite ได้
- โค้ดปัจจุบันมีการเชื่อมต่อ Firebase Authentication และ Firestore จากฝั่งเว็บ ดังนั้นการใช้ระบบล็อกอิน/ข้อมูลจริงต้องตั้งค่า Firebase ให้ถูกต้อง และเพิ่ม URL ของ GitHub Pages ใน Firebase Authentication > Settings > Authorized domains
- ตรวจสอบ Firestore Security Rules และสิทธิ์ของ Firebase ก่อนเปิดให้ผู้ใช้จริงใช้งาน อย่าเปิดสิทธิ์อ่าน/เขียนทั้งหมด
- การตรวจสอบโดเมนในโปรเจกต์เป็น Sandbox ไม่ใช่การตรวจสอบกับ Registrar จริง และยังไม่ใช่การจดทะเบียน/ชำระเงินจริง
- ห้ามนำ Service Account หรือ Firebase Admin private key มาใส่ใน Frontend หรือ GitHub Repository
