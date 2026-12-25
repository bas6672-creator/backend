import { NextResponse } from 'next/server';
 
// รูปแบบการตอบกลับเดียวกันทุก Endpoint: { success, data, message }
export const ok = (data, message = 'ok', status = 200) =>
  NextResponse.json({ success: true, data, message }, { status });
 
export const fail = (message, status) =>
  NextResponse.json({ success: false, data: null, message }, { status });
