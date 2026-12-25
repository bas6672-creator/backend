// นำเข้า NextResponse จาก next/server เพื่อใช้จัดการและส่งค่า HTTP Response กลับไปยังไคลเอนต์
import { NextResponse } from "next/server";
// นำเข้าโมดูลเชื่อมต่อฐานข้อมูลจาก ../../lib/db
import db from "../../lib/db";
// นำเข้า bcryptjs สำหรับแฮชรหัสผ่าน (ติดตั้งด้วยคำสั่ง: npm install bcryptjs)
import bcrypt from "bcryptjs";

// ห้ามส่ง password กลับไปให้ผู้เรียก จึงเลือกเฉพาะคอลัมน์ที่ปลอดภัย
const FIELDS =
  "id, firstname, lastname, fullname, username, status, created_at, updated_at";

//================================================================================
// GET Function (/src/app/api/users/route.js)
//================================================================================
/**
 * Route Handler สำหรับ HTTP Method: GET
 * ทำหน้าที่ดึงข้อมูลผู้ใช้ทั้งหมด หรือค้นหาจาก ?q= (fullname / username)
 */
export async function GET(request) {
  try {
    // รับค่าพารามิเตอร์ q จาก URL เช่น /api/users?q=som
    const q = "%" + (request.nextUrl.searchParams.get("q") || "").trim() + "%";

    console.log({
      success: true,
      message: "กำลังดึงข้อมูลผู้ใช้จากฐานข้อมูล...",
      search: q,
      status: 200,
    });

    const [rows] = await db.query(
      `SELECT ${FIELDS}
       FROM tbl_users
       WHERE fullname LIKE ? OR username LIKE ?
       ORDER BY id`,
      [q, q]
    );

    return NextResponse.json(
      {
        success: true,
        message: "ดึงข้อมูลผู้ใช้สำเร็จ",
        total: rows.length,
        data: rows,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Database query error:", error);

    return NextResponse.json(
      {
        success: false,
        message: "เกิดข้อผิดพลาดภายในเซิร์ฟเวอร์",
        error: error instanceof Error ? error.message : "Internal Server Error",
      },
      { status: 500 }
    );
  }
}

//================================================================================
// POST Function (/src/app/api/users/route.js)
//================================================================================
/**
 * Route Handler สำหรับ HTTP Method: POST
 * ทำหน้าที่รองรับ Request แบบ POST สำหรับเพิ่มข้อมูลผู้ใช้ใหม่ลงตาราง tbl_users
 */
export async function POST(request) {
  let body;

  // แยกการ parse JSON ออกมาเพื่อดักกรณีไม่ส่ง Body หรือ JSON ผิดรูปแบบให้ได้ 400 แทน 500
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      {
        success: false,
        error: "กรุณาส่งข้อมูล Request Body ในรูปแบบ JSON ที่ถูกต้อง",
      },
      { status: 400 }
    );
  }

  try {
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json(
        {
          success: false,
          error: "รูปแบบข้อมูลไม่ถูกต้อง (ต้องเป็น JSON object)",
        },
        { status: 400 }
      );
    }

    const {
      firstname,
      lastname,
      username,
      password,
      status = "active",
    } = body;

    // ตรวจสอบความครบถ้วนของข้อมูลบังคับ (ไม่ต้องรับ fullname เพราะ DB สร้างให้อัตโนมัติ)
    if (!firstname || !lastname || !username || !password) {
      return NextResponse.json(
        {
          success: false,
          error:
            "กรุณากรอกข้อมูลให้ครบถ้วน (firstname, lastname, username, password)",
        },
        { status: 400 }
      );
    }

    const cleanFirstname = String(firstname).trim();
    const cleanLastname = String(lastname).trim();
    const cleanUsername = String(username).trim();
    const cleanPassword = String(password);
    const cleanStatus = String(status).trim() || "active";

    if (!cleanFirstname || !cleanLastname || !cleanUsername) {
      return NextResponse.json(
        {
          success: false,
          error: "ห้ามเว้นว่างข้อมูลบังคับ",
        },
        { status: 400 }
      );
    }

    // ตรวจสอบรูปแบบ username ตามเงื่อนไขใบงาน
    if (!/^[a-zA-Z0-9_]{4,50}$/.test(cleanUsername)) {
      return NextResponse.json(
        {
          success: false,
          error: "username ใช้ได้เฉพาะ a-z, 0-9 และ _ ยาว 4-50 ตัว",
        },
        { status: 400 }
      );
    }

    // ตรวจสอบความยาว password ตามเงื่อนไขใบงาน
    if (cleanPassword.length < 8) {
      return NextResponse.json(
        {
          success: false,
          error: "password ต้องยาวอย่างน้อย 8 ตัว",
        },
        { status: 400 }
      );
    }

    // ตรวจสอบค่า status
    if (!["active", "inactive"].includes(cleanStatus)) {
      return NextResponse.json(
        {
          success: false,
          error: "status ต้องเป็น active หรือ inactive",
        },
        { status: 400 }
      );
    }

    // ตรวจสอบว่า username ซ้ำหรือไม่
    const [existing] = await db.query(
      "SELECT id FROM tbl_users WHERE username = ? LIMIT 1",
      [cleanUsername]
    );

    if (existing.length > 0) {
      return NextResponse.json(
        {
          success: false,
          error: "Username นี้ถูกใช้งานแล้ว",
        },
        { status: 409 }
      );
    }

    // แฮชรหัสผ่านด้วย bcrypt (salt rounds = 10)
    const hash = await bcrypt.hash(cleanPassword, 10);

    // บันทึกข้อมูลผู้ใช้ใหม่ลงตาราง tbl_users (ไม่ใส่ fullname เพราะเป็น GENERATED column)
    const [result] = await db.query(
      `INSERT INTO tbl_users (firstname, lastname, username, password, status)
       VALUES (?, ?, ?, ?, ?)`,
      [cleanFirstname, cleanLastname, cleanUsername, hash, cleanStatus]
    );

    // ดึงข้อมูลแถวที่เพิ่งบันทึกกลับมา (จะได้ fullname, created_at, updated_at โดยไม่มี password)
    const [rows] = await db.query(
      `SELECT ${FIELDS} FROM tbl_users WHERE id = ?`,
      [result.insertId]
    );

    console.log({
      success: true,
      message: "เพิ่มข้อมูลผู้ใช้สำเร็จ",
      id: result.insertId,
      status: 201,
    });

    return NextResponse.json(
      {
        success: true,
        status: "ok",
        message: "เพิ่มข้อมูลผู้ใช้สำเร็จ",
        id: result.insertId,
        data: rows[0],
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Database insert error:", err);

    if (err?.code === "ER_DUP_ENTRY") {
      return NextResponse.json(
        {
          success: false,
          error: "Username นี้มีอยู่แล้วในระบบ",
        },
        { status: 409 }
      );
    }

    return NextResponse.json(
      {
        success: false,
        message: "เกิดข้อผิดพลาดภายในเซิร์ฟเวอร์",
        error: err instanceof Error ? err.message : "Internal Server Error",
      },
      { status: 500 }
    );
  }
}
