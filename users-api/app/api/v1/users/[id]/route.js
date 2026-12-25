import bcrypt from 'bcryptjs';
import pool from '@/lib/db';
import { ok, fail } from '@/lib/response';
import { validateUser } from '@/lib/validate';
 
const FIELDS = 'id, firstname, lastname, fullname, username, status, created_at, updated_at';
 
async function findUser(id) {
  const [rows] = await pool.query('SELECT ' + FIELDS + ' FROM tbl_users WHERE id = ?', [id]);
  return rows[0];
}
 
// GET /api/v1/users/1
export async function GET(request, { params }) {
  const { id } = await params;
  const user = await findUser(id);
  if (!user) return fail('ไม่พบผู้ใช้', 404);
  return ok(user);
}
 
// PUT /api/v1/users/1   ไม่ส่ง password ก็ได้ (ใช้รหัสผ่านเดิม)
export async function PUT(request, { params }) {
  const { id } = await params;
  const body = await request.json().catch(() => ({}));
  const error = validateUser(body, false);
  if (error) return fail(error, 400);
  const old = await findUser(id);
  if (!old) return fail('ไม่พบผู้ใช้', 404);
  try {
    await pool.query(
      'UPDATE tbl_users SET firstname = ?, lastname = ?, username = ?, status = ? WHERE id = ?',
      [body.firstname, body.lastname, body.username, body.status || old.status, id]);
    if (body.password) {
      const hash = await bcrypt.hash(body.password, 10);
      await pool.query('UPDATE tbl_users SET password = ? WHERE id = ?', [hash, id]);
    }
    return ok(await findUser(id), 'แก้ไขสำเร็จ');
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') return fail('username นี้มีอยู่แล้ว', 409);
    console.error(err);
    return fail('เกิดข้อผิดพลาดในระบบ', 500);
  }
}
 
// DELETE /api/v1/users/1
export async function DELETE(request, { params }) {
  const { id } = await params;
  const [result] = await pool.query('DELETE FROM tbl_users WHERE id = ?', [id]);
  if (result.affectedRows === 0) return fail('ไม่พบผู้ใช้', 404);
  return ok(null, 'ลบสำเร็จ');
}
