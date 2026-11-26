"use server";

import { signInAdmin } from "@/lib/auth";

export async function loginAction(email: string, password: string) {
  return await signInAdmin(email, password);
}
