import { supabase } from "@/integrations/supabase/client";

export type VolunteerStatus = "available" | "busy" | "offline";

export async function setOwnVolunteerStatus(status: VolunteerStatus) {
  const { data: auth, error: authError } = await supabase.auth.getUser();
  if (authError || !auth.user) throw new Error("Sessão expirada. Entre novamente.");

  const { error } = await supabase
    .from("volunteers")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("user_id", auth.user.id);
  if (error) throw error;
}
