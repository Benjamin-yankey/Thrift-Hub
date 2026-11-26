"use server";

import { query } from "@/lib/db";

export type ContactFormState = {
  status: "idle" | "success" | "error";
  message: string;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function submitMessage(
  _prevState: ContactFormState,
  formData: FormData
): Promise<ContactFormState> {
  const name = String(formData.get("name") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const message = String(formData.get("message") ?? "").trim();

  if (!name || !email || !message) {
    return { status: "error", message: "Please fill in every field." };
  }
  if (!EMAIL_RE.test(email)) {
    return { status: "error", message: "That email address doesn't look right." };
  }

  try {
    await query(
      "INSERT INTO messages (name, email, message) VALUES ($1, $2, $3)",
      [name, email, message]
    );

    return {
      status: "success",
      message: "Thanks! We've got your message and will get back to you soon.",
    };
  } catch (error: any) {
    console.error("Failed to save contact message:", error?.message || error);
    return {
      status: "error",
      message:
        "Something went wrong on our end. Please try again, or message us on WhatsApp instead.",
    };
  }
}
