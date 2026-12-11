import { supabase } from "@/integrations/supabase/client";
import type { User } from "@supabase/supabase-js";

export type VolunteerApplication = {
  full_name: string;
  email: string;
  specialty: string;
  bio: string;
  credentials: string;
  motivation: string;
};

function readApplication(user: User): VolunteerApplication | null {
  const raw = user.user_metadata?.volunteer_application;
  if (!raw || typeof raw !== "object") return null;
  const a = raw as Record<string, unknown>;
  const fields = ["full_name", "email", "specialty", "bio", "credentials", "motivation"] as const;
  if (!fields.every((f) => typeof a[f] === "string" && (a[f] as string).trim())) return null;
  return Object.fromEntries(fields.map((f) => [f, a[f]])) as VolunteerApplication;
}

/** Completes a volunteer application saved in auth metadata when e-mail
 * confirmation prevented the original insert (no session at signup). */
export async function completePendingVolunteerApplication(user: User) {
  const application = readApplication(user);
  if (!application || user.is_anonymous) return false;
  const { data: existing, error: readError } = await supabase
    .from("volunteers")
    .select("user_id")
    .eq("user_id", user.id)
    .maybeSingle();
  if (readError || existing) return false;
  const { error } = await supabase.from("volunteers").insert({
    user_id: user.id,
    display_alias: application.full_name,
    full_name: application.full_name,
    email: application.email,
    specialty: application.specialty,
    bio: application.bio,
    credentials: application.credentials,
    motivation: application.motivation,
    approval_status: "pending",
  });
  return !error;
}
