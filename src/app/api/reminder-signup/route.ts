import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";
import { sendReminderWelcomeEmail } from "@/lib/email";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const email = typeof body?.email === "string" ? body.email.trim() : "";

  if (!email || !email.includes("@")) {
    return NextResponse.json({ error: "Invalid email" }, { status: 400 });
  }

  const supabase = await createServiceClient();
  // ignoreDuplicates: only a brand-new address comes back, so repeat
  // signups don't get the welcome email twice
  const { data: inserted, error } = await supabase
    .from("reminder_signups")
    .upsert({ email }, { onConflict: "email", ignoreDuplicates: true })
    .select("email");

  if (error) {
    return NextResponse.json({ error: "Failed to save" }, { status: 500 });
  }

  if (inserted && inserted.length > 0) {
    try {
      const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
      const { data: night } = await supabase
        .from("service_nights")
        .select("service_date, order_open_at")
        .eq("is_enabled", true)
        .gte("service_date", today)
        .order("service_date", { ascending: true })
        .limit(1)
        .maybeSingle();
      await sendReminderWelcomeEmail({
        to: email,
        nextNight: night
          ? { serviceDate: night.service_date as string, orderOpenAt: night.order_open_at as string }
          : null,
      });
    } catch (e) {
      // The signup is saved either way; a failed welcome email shouldn't show an error
      console.error("Reminder welcome email failed", e);
    }
  }

  return NextResponse.json({ ok: true });
}
