import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/integrations/supabase/types";

// Contracts from checked-in migrations, not a claim that they are deployed.
type PendingDatabase = Omit<Database, "public"> & {
  public: Omit<Database["public"], "Tables" | "Views" | "Functions"> & {
    Tables: Database["public"]["Tables"] & {
      ai_user_memory: {
        Row: { user_id: string; memory_summary: string; expires_at: string; updated_at: string };
        Insert: {
          user_id: string;
          memory_summary: string;
          expires_at: string;
          updated_at?: string;
        };
        Update: {
          user_id?: string;
          memory_summary?: string;
          expires_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      // Lote 6: nonce do ticket de voz ao vivo (uso único).
      live_voice_tickets: {
        Row: {
          nonce: string;
          user_id: string;
          expires_at: string;
          consumed_at: string | null;
          created_at: string;
        };
        Insert: {
          nonce: string;
          user_id: string;
          expires_at: string;
          consumed_at?: string | null;
          created_at?: string;
        };
        Update: {
          nonce?: string;
          user_id?: string;
          expires_at?: string;
          consumed_at?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      // Lote 5: audit_log.subject_id — usuário afetado pela ação.
      audit_log: {
        Row: {
          id: string;
          actor_id: string | null;
          action: string;
          target_type: string | null;
          target_id: string | null;
          subject_id: string | null;
          metadata: Json | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          actor_id?: string | null;
          action: string;
          target_type?: string | null;
          target_id?: string | null;
          subject_id?: string | null;
          metadata?: Json | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          actor_id?: string | null;
          action?: string;
          target_type?: string | null;
          target_id?: string | null;
          subject_id?: string | null;
          metadata?: Json | null;
          created_at?: string;
        };
        Relationships: [];
      };
    };
    Views: Database["public"]["Views"] & {
      volunteer_public_profiles: {
        Row: {
          user_id: string;
          display_alias: string;
          full_name: string | null;
          specialty: string | null;
          bio: string | null;
          photo_url: string | null;
          status: Database["public"]["Enums"]["volunteer_status"];
          available_slots: Json;
          approval_status: Database["public"]["Enums"]["volunteer_approval"];
        };
        Relationships: [];
      };
      volunteer_training_modules_public: {
        Row: {
          id: string;
          slug: string;
          title: string;
          summary: string;
          content: string;
          quiz: Json;
          min_score: number;
          sort_order: number;
          active: boolean;
          created_at: string;
          updated_at: string;
        };
        Relationships: [];
      };
    };
    Functions: Omit<
      Database["public"]["Functions"],
      "register_push_subscription" | "log_audit_service"
    > & {
      // Lote 6: push só via RPC service_role (allowlist + teto no banco).
      register_push_subscription: {
        Args: {
          _user_id: string;
          _endpoint: string;
          _p256dh: string;
          _auth: string;
          _user_agent?: string | null;
        };
        Returns: undefined;
      };
      // Lote 6: rate limit persistente (usuário + IP hash + global, custo).
      consume_rate_limits: {
        Args: { _checks: Json };
        Returns: { allowed: boolean; retry_after_seconds: number }[];
      };
      // Lote 6: ticket de voz ao vivo de uso único.
      consume_live_voice_ticket: {
        Args: { _nonce: string; _user_id: string };
        Returns: boolean;
      };
      submit_volunteer_training_quiz: {
        Args: { _module_id: string; _answers: number[] };
        Returns: { score: number; passed: boolean; min_score: number }[];
      };
      claim_queue_entry: {
        Args: { _queue_id: string };
        Returns: { user_id: string; appointment_id: string; conversation_id: string }[];
      };
      log_audit_service: {
        Args: {
          _actor_id: string;
          _action: string;
          _target_type?: string | null;
          _target_id?: string | null;
          _subject_id?: string | null;
          _metadata?: Json;
        };
        Returns: undefined;
      };
      touch_my_queue: { Args: { _queue_id: string }; Returns: boolean };
      touch_volunteer_presence: { Args: Record<string, never>; Returns: boolean };
      available_volunteer_ids: { Args: Record<string, never>; Returns: { user_id: string }[] };
    };
  };
};

// Preserve the authenticated client and RLS; unavailable migrations still fail normally.
export function withPendingDatabaseTypes(client: SupabaseClient<Database>) {
  return client as unknown as SupabaseClient<PendingDatabase>;
}
