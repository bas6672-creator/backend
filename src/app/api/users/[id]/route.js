import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import db from "../../../lib/db";

//==================================================
// GET By ID (/src/app/api/users/[id]/route.js)
//==================================================
export async function GET(request, { params }) {
  try {
    const { id } = await params;
    const userId = Number(id);

    if (!Number.isInteger(userId) || userId <= 0) {
      return NextResponse.json(
        { success: false, message: "รหัส ID ไม่ถูกต้อง" },
        { status: 400 }
      );
    }

    const [rows] = await db.query(
      `SELECT 
        id,
        firstname,
        fullname,
        lastname,
        username,
        status,
        created_at,
        updated_at
      FROM tbl_users
      WHERE id = ?
      LIMIT 1`,
      [userId]
    );

    if (rows.length === 0) {
      return NextResponse.json(
        { success: false, message: "ไม่พบข้อมูลผู้ใช้" },
        { status: 404 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: `ดึงข้อมูลผู้ใช้ ID: ${userId} สำเร็จ`,
        data: rows[0],
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("GET Error:", error);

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

//==================================================
// PUT By ID (/src/app/api/users/[id]/route.js)
//==================================================
export async function PUT(request, { params }) {
  try {
    const { id } = await params;
    const userId = Number(id);

    if (!Number.isInteger(userId) || userId <= 0) {
      return NextResponse.json(
        { success: false, message: "รหัส ID ไม่ถูกต้อง" },
        { status: 400 }
      );
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { success: false, message: "กรุณาส่งข้อมูลในรูปแบบ JSON ที่ถูกต้อง" },
        { status: 400 }
      );
    }

    // ตรวจสอบว่ามีผู้ใช้นี้อยู่หรือไม่
    const [rows] = await db.query(
      "SELECT id FROM tbl_users WHERE id = ? LIMIT 1",
      [userId]
    );

    if (rows.length === 0) {
      return NextResponse.json(
        { success: false, message: "ไม่พบข้อมูลผู้ใช้ที่ต้องการแก้ไข" },
        { status: 404 }
      );
    }

    // ตรวจสอบ username ซ้ำกับคนอื่น (ถ้ามีการส่ง username มา)
    if (body.username !== undefined) {
      const cleanUsername = String(body.username).trim();
      if (!cleanUsername) {
        return NextResponse.json(
          { success: false, message: "username ห้ามเป็นค่าว่าง" },
          { status: 400 }
        );
      }

      const [duplicateUser] = await db.query(
        "SELECT id FROM tbl_users WHERE username = ? AND id != ? LIMIT 1",
        [cleanUsername, userId]
      );

      if (duplicateUser.length > 0) {
        return NextResponse.json(
          { success: false, message: "Username นี้ถูกใช้งานโดยผู้ใช้อื่นแล้ว" },
          { status: 409 }
        );
      }
    }

    const allowedFields = ["firstname", "fullname", "lastname", "username", "status"];
    const setClauses = [];
    const values = [];

    for (const field of allowedFields) {
      if (body[field] !== undefined) {
        setClauses.push(`${field} = ?`);
        values.push(String(body[field]).trim());
      }
    }

    // หากมีการส่ง password ใหม่มาและไม่ว่าง ให้แฮชก่อนอัปเดต
    if (body.password !== undefined && String(body.password).trim() !== "") {
      const hashedPassword = await bcrypt.hash(String(body.password), 10);
      setClauses.push("password = ?");
      values.push(hashedPassword);
    }

    if (setClauses.length === 0) {
      return NextResponse.json(
        { success: false, message: "ไม่มีข้อมูลที่ต้องการแก้ไข" },
        { status: 400 }
      );
    }

    setClauses.push("updated_at = NOW()");

    await db.query(
      `UPDATE tbl_users
       SET ${setClauses.join(", ")}
       WHERE id = ?`,
      [...values, userId]
    );

    const [updatedRows] = await db.query(
      `SELECT
        id,
        firstname,
        fullname,
        lastname,
        username,
        status,
        created_at,
        updated_at
      FROM tbl_users
      WHERE id = ?`,
      [userId]
    );

    return NextResponse.json(
      {
        success: true,
        message: `แก้ไขข้อมูลผู้ใช้ ID: ${userId} สำเร็จ`,
        data: updatedRows[0],
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("PUT Error:", error);

    if (error?.code === "ER_DUP_ENTRY") {
      return NextResponse.json(
        { success: false, message: "ข้อมูลซ้ำในระบบ" },
        { status: 409 }
      );
    }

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
// DELETE By ID Function (/src/app/api/users/[id]/route.js)
//================================================================================
// Handler สำหรับรับคำขอแบบ DELETE เพื่อลบข้อมูลผู้ใช้ตาม id เช่น DELETE /api/users/5
export async function DELETE(req, { params }) {
  try {
    // 1. ดึงค่า id จาก URL parameter (Next.js 15+ ต้อง await params ก่อนเสมอ)
    const { id } = await params;
    const userId = Number(id);

    // ตรวจสอบว่า id ที่ส่งมาใน URL เป็นจำนวนเต็มบวกที่ถูกต้องหรือไม่
    if (!Number.isInteger(userId) || userId <= 0) {
      return NextResponse.json(
        { success: false, message: "รหัส id ใน URL ไม่ถูกต้อง" },
        { status: 400 }
      );
    }

    // 2. ตรวจสอบว่ามีผู้ใช้งาน id นี้อยู่จริงในฐานข้อมูลหรือไม่
    const [targetUser] = await db.query(
      "SELECT id FROM tbl_users WHERE id = ? LIMIT 1",
      [userId]
    );

    if (targetUser.length === 0) {
      return NextResponse.json(
        { success: false, message: "ไม่พบข้อมูลผู้ใช้ที่ต้องการลบ" },
        { status: 404 }
      );
    }

    // 3. สั่งลบข้อมูลออกจากตาราง tbl_users โดยใช้ parameterized query (?)
    await db.query("DELETE FROM tbl_users WHERE id = ?", [userId]);

    // 4. ส่งผลลัพธ์กลับเมื่อลบข้อมูลสำเร็จ
    return NextResponse.json(
      {
        success: true,
        status: "ok",
        message: `ลบข้อมูลผู้ใช้ ID: ${userId} สำเร็จ`,
        deletedId: userId,
      },
      { status: 200 }
    );
  } catch (err) {
    console.error("Database delete error:", err);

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