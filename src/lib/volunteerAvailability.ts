import { supabase } from "@/integrations/supabase/client";
import { withPendingDatabaseTypes } from "@/lib/pending-database-types";

export type VolunteerStatus = "available" | "busy" | "offline";

export async function setOwnVolunteerStatus(status: VolunteerStatus) {
  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError || !auth.user) throw new Error("Sessão expirada. Entre novamente.");

  const { error } = await supabase
    .from("volunteers")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("user_id", auth.user.id);
  if (error) throw error;
  if (status === "available") await touchVolunteerPresence();
}

export async function touchVolunteerPresence() {
  await withPendingDatabaseTypes(supabase).rpc("touch_volunteer_presence");
}
