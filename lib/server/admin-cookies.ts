import "server-only";
import { NextResponse } from "next/server";
import { ADMIN_SESSION_COOKIE } from "./admin-auth";
import { ADMIN_CHALLENGE_COOKIE } from "./admin-second-step";

export function setAdminCookie(response: NextResponse, name: string, value: string, maxAge: number) {
  response.cookies.set({
    name, value, httpOnly: true, secure: process.env.NODE_ENV === "production",
    sameSite: "strict", path: "/api/admin", maxAge,
  });
}

export function clearedAdminSession() {
  const response = NextResponse.json({ authenticated: false });
  setAdminCookie(response, ADMIN_SESSION_COOKIE, "", 0);
  setAdminCookie(response, ADMIN_CHALLENGE_COOKIE, "", 0);
  return response;
}
