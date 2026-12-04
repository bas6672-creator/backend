// นำเข้า NextResponse จาก next/server เพื่อใช้จัดการและส่งค่า HTTP Response กลับไปยังไคลเอนต์
import { NextResponse } from "next/server";
// นำเข้าโมดูลเชื่อมต่อฐานข้อมูลจาก ../../lib/db
import db from "../../lib/db";
// นำเข้า bcryptjs สำหรับแฮชรหัสผ่าน (ติดตั้งด้วยคำสั่ง: npm install bcryptjs)
import bcrypt from "bcryptjs";

//================================================================================
// GET Function (/src/app/api/users/route.js)
//================================================================================
/**
 * Route Handler สำหรับ HTTP Method: GET
 * ทำหน้าที่ดึงข้อมูลผู้ใช้ทั้งหมดจากตาราง tbl_users ในฐานข้อมูล (รวม password)
 */
export async function GET() {
  try {
    console.log({
      success: true,
      message: "กำลังดึงข้อมูลผู้ใช้จากฐานข้อมูล...",
      status: 200,
    });

    const [rows] = await db.query(
      `SELECT id, firstname, fullname, lastname, username, password, status, created_at, updated_at
       FROM tbl_users`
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
      fullname,
      lastname,
      username,
      password,
      status = "active",
    } = body;

    // ตรวจสอบความครบถ้วนของข้อมูลบังคับ
    if (!firstname || !fullname || !lastname || !username || !password) {
      return NextResponse.json(
        {
          success: false,
          error:
            "กรุณากรอกข้อมูลให้ครบถ้วน (firstname, fullname, lastname, username, password)",
        },
        { status: 400 }
      );
    }

    const cleanFirstname = String(firstname).trim();
    const cleanFullname = String(fullname).trim();
    const cleanLastname = String(lastname).trim();
    const cleanUsername = String(username).trim();
    const cleanStatus = String(status).trim() || "active";

    if (
      !cleanFirstname ||
      !cleanFullname ||
      !cleanLastname ||
      !cleanUsername ||
      !String(password).trim()
    ) {
      return NextResponse.json(
        {
          success: false,
          error: "ห้ามเว้นว่างข้อมูลบังคับ",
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
    const hashedPassword = await bcrypt.hash(String(password), 10);

    // บันทึกข้อมูลผู้ใช้ใหม่ลงตาราง tbl_users
    const [result] = await db.query(
      `INSERT INTO tbl_users (firstname, fullname, lastname, username, password, status)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        cleanFirstname,
        cleanFullname,
        cleanLastname,
        cleanUsername,
        hashedPassword,
        cleanStatus,
      ]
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
        data: {
          id: result.insertId,
          firstname: cleanFirstname,
          fullname: cleanFullname,
          lastname: cleanLastname,
          username: cleanUsername,
          status: cleanStatus,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Database insert error:", err);

    if (err?.code === "ER_DUP_ENTRY") {
      return NextResponse.json(
        {
          success: false,
          error: "ข้อมูลซ้ำในระบบ",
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