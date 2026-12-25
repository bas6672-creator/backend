// คืนค่าข้อความผิดพลาด หรือ null ถ้าข้อมูลถูกต้อง
export function validateUser(u, requirePassword = true) {
  if (!u.firstname || !u.lastname || !u.username) {
    return 'กรุณากรอก firstname, lastname และ username';
  }
  if (!/^[a-zA-Z0-9_]{4,50}$/.test(u.username)) {
    return 'username ใช้ได้เฉพาะ a-z, 0-9 และ _ ยาว 4-50 ตัว';
  }
  if ((requirePassword || u.password) && String(u.password || '').length < 8) {
    return 'password ต้องยาวอย่างน้อย 8 ตัว';
  }
  if (u.status && !['active', 'inactive'].includes(u.status)) {
    return 'status ต้องเป็น active หรือ inactive';
  }
  return null;
}
