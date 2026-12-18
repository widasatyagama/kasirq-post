import { NextRequest, NextResponse } from "next/server";
import { createOwnerSession, verifyOwnerPassword } from "@/lib/owner-auth";
export async function GET() {
 const configured = Boolean(process.env.KASIRQ_OWNER_PASSWORD && process.env.KASIRQ_SESSION_SECRET);
 return NextResponse.json({ configured }, { headers: { "Cache-Control": "no-store" } });
}
export async function POST(request: NextRequest) {
 try {
  if(request.headers.get("origin")!==request.nextUrl.origin) return NextResponse.json({success:false,error:"Permintaan login tidak valid."},{status:403});
  const passwordSecret=process.env.KASIRQ_OWNER_PASSWORD, sessionSecret=process.env.KASIRQ_SESSION_SECRET;
  if(!passwordSecret||!sessionSecret) return NextResponse.json({success:false,error:"Password owner belum dikonfigurasi pada environment Preview."},{status:503});
  const body:unknown=await request.json(); if(!body||typeof body!=="object") return NextResponse.json({success:false,error:"ID owner dan password wajib diisi."},{status:400});
  const {ownerId,password}=body as {ownerId?:unknown;password?:unknown};
  if(ownerId!=="owner") return NextResponse.json({success:false,error:"ID pemilik tidak valid."},{status:403});
  if(typeof password!=="string"||!password) return NextResponse.json({success:false,error:"Password wajib diisi."},{status:400});
  if(!await verifyOwnerPassword(password,passwordSecret)) return NextResponse.json({success:false,error:"ID owner atau password tidak valid."},{status:401});
  const token=await createOwnerSession(sessionSecret); const response=NextResponse.json({success:true,user:{id:"owner",role:"owner"}});
  response.cookies.set("kasirq-owner-session",token,{httpOnly:true,secure:request.nextUrl.protocol==="https:",sameSite:"strict",path:"/",maxAge:43200}); return response;
 } catch(error) { console.error("Owner login failed",error); return NextResponse.json({success:false,error:"Login gagal diproses."},{status:500}); }
}