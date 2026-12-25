import bcrypt from 'bcryptjs';
import pool from '@/lib/db';
import { ok, fail } from '@/lib/response';
import { validateUser } from '@/lib/validate';
 
// ห้ามส่ง password กลับไปให้ผู้เรียก จึงเลือกเฉพาะคอลัมน์ที่ปลอดภัย
const FIELDS = 'id, firstname, lastname, fullname, username, status, created_at, updated_at';
 
// GET /api/v1/users?q=som   ดูผู้ใช้ทั้งหมด ค้นหาจากชื่อหรือ username ได้
export async function GET(request) {
  const q = '%' + (request.nextUrl.searchParams.get('q') || '') + '%';
  try {
    const [rows] = await pool.query(
      'SELECT ' + FIELDS + ' FROM tbl_users WHERE fullname LIKE ? OR username LIKE ? ORDER BY id',
      [q, q]);
    return ok(rows);
  } catch (err) {
    console.error(err);
    return fail('เกิดข้อผิดพลาดในระบบ', 500);
  }
}
 
// POST /api/v1/users   เพิ่มผู้ใช้ใหม่
export async function POST(request) {
  const body = await request.json().catch(() => ({}));
  const error = validateUser(body);
  if (error) return fail(error, 400);
  try {
    const hash = await bcrypt.hash(body.password, 10);   // เข้ารหัสก่อนบันทึก
    const [result] = await pool.query(
      'INSERT INTO tbl_users (firstname, lastname, username, password, status) VALUES (?, ?, ?, ?, ?)', 
      [body.firstname, body.lastname, body.username, hash, body.status || 'active']);
    const [rows] = await pool.query('SELECT ' + FIELDS + ' FROM tbl_users WHERE id = ?', [result.insertId]);
    return ok(rows[0], 'เพิ่มผู้ใช้สำเร็จ', 201);
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return fail('username นี้มีอยู่แล้ว', 409);
    console.error(err);
    return fail('เกิดข้อผิดพลาดในระบบ', 500);
  }
}
