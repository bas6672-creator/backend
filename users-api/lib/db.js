import mysql from 'mysql2/promise';
 
// ใช้ pool เดียวทั้งโปรเจกต์ ทั้งตอน npm run dev และบน Vercel
const pool = globalThis.dbPool ?? mysql.createPool({
  host: process.env.DB_HOST,
port: Number(process.env.DB_PORT),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  connectionLimit: 5,      // เซิร์ฟเวอร์ใช้ร่วมกันทั้งห้อง ไม่ควรเปิดการเชื่อมต่อมากเกินไป
  dateStrings: true,       // ส่งวันเวลาเป็นข้อความ เช่น "2026-12-24 08:51:00"
});
if (process.env.NODE_ENV !== 'production') globalThis.dbPool = pool;
 
export default pool;
