import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import db from "../../../lib/db";

const FIELDS =
  "id, firstname, lastname, fullname, username, status, created_at, updated_at";

// ฟังก์ชันช่วยค้นหาผู้ใช้ตาม id (ใช้ซ้ำใน GET และ PUT)
async function findUser(id) {
  const [rows] = await db.query(
    `SELECT ${FIELDS} FROM tbl_users WHERE id = ? LIMIT 1`,
    [id]
  );
  return rows[0];
}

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

    const user = await findUser(userId);

    if (!user) {
      return NextResponse.json(
        { success: false, message: "ไม่พบข้อมูลผู้ใช้" },
        { status: 404 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: `ดึงข้อมูลผู้ใช้ ID: ${userId} สำเร็จ`,
        data: user,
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
    const old = await findUser(userId);

    if (!old) {
      return NextResponse.json(
        { success: false, message: "ไม่พบข้อมูลผู้ใช้ที่ต้องการแก้ไข" },
        { status: 404 }
      );
    }

    // ตรวจสอบรูปแบบ username (ถ้ามีการส่งมา)
    if (body.username !== undefined) {
      const cleanUsername = String(body.username).trim();
      if (!/^[a-zA-Z0-9_]{4,50}$/.test(cleanUsername)) {
        return NextResponse.json(
          {
            success: false,
            message: "username ใช้ได้เฉพาะ a-z, 0-9 และ _ ยาว 4-50 ตัว",
          },
          { status: 400 }
        );
      }

      const [duplicateUser] = await db.query(
        "SELECT id FROM tbl_users WHERE username = ? AND id != ? LIMIT 1",
        [cleanUsername, userId]
      );

      if (duplicateUser.length > 0) {
        return NextResponse.json(
          { success: false, message: "username นี้มีอยู่แล้ว" },
          { status: 409 }
        );
      }
    }

    // ตรวจสอบค่า status (ถ้ามีการส่งมา)
    if (
      body.status !== undefined &&
      !["active", "inactive"].includes(String(body.status).trim())
    ) {
      return NextResponse.json(
        { success: false, message: "status ต้องเป็น active หรือ inactive" },
        { status: 400 }
      );
    }

    // ตรวจสอบความยาว password (ถ้ามีการส่งมาและไม่ว่าง)
    if (body.password !== undefined && String(body.password).trim() !== "") {
      if (String(body.password).length < 8) {
        return NextResponse.json(
          { success: false, message: "password ต้องยาวอย่างน้อย 8 ตัว" },
          { status: 400 }
        );
      }
    }

    // เอา fullname ออกเพราะในตารางใหม่เป็น GENERATED column (DB คำนวณให้อัตโนมัติ)
    const allowedFields = ["firstname", "lastname", "username", "status"];
    const setClauses = [];
    const values = [];

    for (const field of allowedFields) {
      if (body[field] !== undefined) {
        setClauses.push(`${field} = ?`);
        values.push(String(body[field]).trim());
      }
    }

    // อัปเดตข้อมูลหลัก (ถ้ามีฟิลด์ส่งมา)
    if (setClauses.length > 0) {
      await db.query(
        `UPDATE tbl_users
         SET ${setClauses.join(", ")}
         WHERE id = ?`,
        [...values, userId]
      );
    }

    // หากมีการส่ง password ใหม่มาและไม่ว่าง ให้แฮชและอัปเดตแยก (ไม่ส่งมาก็ใช้รหัสเดิม)
    let updatedPassword = false;
    if (body.password !== undefined && String(body.password).trim() !== "") {
      const hash = await bcrypt.hash(String(body.password), 10);
      await db.query("UPDATE tbl_users SET password = ? WHERE id = ?", [
        hash,
        userId,
      ]);
      updatedPassword = true;
    }

    if (setClauses.length === 0 && !updatedPassword) {
      return NextResponse.json(
        { success: false, message: "ไม่มีข้อมูลที่ต้องการแก้ไข" },
        { status: 400 }
      );
    }

    return NextResponse.json(
      {
        success: true,
        message: `แก้ไขข้อมูลผู้ใช้ ID: ${userId} สำเร็จ`,
        data: await findUser(userId),
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("PUT Error:", error);

    if (error?.code === "ER_DUP_ENTRY") {
      return NextResponse.json(
        { success: false, message: "username นี้มีอยู่แล้ว" },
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
export async function DELETE(req, { params }) {
  try {
    const { id } = await params;
    const userId = Number(id);

    if (!Number.isInteger(userId) || userId <= 0) {
      return NextResponse.json(
        { success: false, message: "รหัส id ใน URL ไม่ถูกต้อง" },
        { status: 400 }
      );
    }

    const [result] = await db.query("DELETE FROM tbl_users WHERE id = ?", [
      userId,
    ]);

    if (result.affectedRows === 0) {
      return NextResponse.json(
        { success: false, message: "ไม่พบผู้ใช้" },
        { status: 404 }
      );
    }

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
