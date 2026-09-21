/**
 * Hand-authored Supabase database types, kept in sync with supabase/migrations/*.sql.
 *
 * Normally these are generated with `supabase gen types typescript`, which
 * requires a running Supabase instance (`supabase start`, Docker). This repo
 * doesn't have one wired up in CI yet, so these are maintained by hand -- see
 * /docs/decisions.md. Regenerate and replace this file once a project ref or
 * local stack is available; the two should never silently drift.
 */

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          display_name: string;
          avatar_url: string | null;
          pronouns: string | null;
          timezone: string;
          theme_preference: "light" | "dark" | "system";
          created_at: string;
        };
        Insert: {
          id: string;
          display_name: string;
          avatar_url?: string | null;
          pronouns?: string | null;
          timezone?: string;
          theme_preference?: "light" | "dark" | "system";
          created_at?: string;
        };
        Update: {
          id?: string;
          display_name?: string;
          avatar_url?: string | null;
          pronouns?: string | null;
          timezone?: string;
          theme_preference?: "light" | "dark" | "system";
          created_at?: string;
        };
        Relationships: [];
      };
      pods: {
        Row: {
          id: string;
          structure: "couple" | "trio" | "custom";
          anniversary_date: string | null;
          created_at: string;
          dissolved_at: string | null;
        };
        Insert: {
          id?: string;
          structure: "couple" | "trio" | "custom";
          anniversary_date?: string | null;
          created_at?: string;
          dissolved_at?: string | null;
        };
        Update: {
          id?: string;
          structure?: "couple" | "trio" | "custom";
          anniversary_date?: string | null;
          created_at?: string;
          dissolved_at?: string | null;
        };
        Relationships: [];
      };
      pod_members: {
        Row: {
          pod_id: string;
          user_id: string;
          joined_at: string;
        };
        Insert: {
          pod_id: string;
          user_id: string;
          joined_at?: string;
        };
        Update: {
          pod_id?: string;
          user_id?: string;
          joined_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "pod_members_pod_id_fkey";
            columns: ["pod_id"];
            isOneToOne: false;
            referencedRelation: "pods";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pod_members_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      pod_invites: {
        Row: {
          token: string;
          pod_id: string;
          created_by: string;
          expires_at: string;
          accepted_by: string | null;
          created_at: string;
        };
        Insert: {
          token?: string;
          pod_id: string;
          created_by: string;
          expires_at: string;
          accepted_by?: string | null;
          created_at?: string;
        };
        Update: {
          token?: string;
          pod_id?: string;
          created_by?: string;
          expires_at?: string;
          accepted_by?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      pod_streaks: {
        Row: {
          pod_id: string;
          current_streak: number;
          grace_days_available: number;
          last_incremented_at: string | null;
        };
        Insert: {
          pod_id: string;
          current_streak?: number;
          grace_days_available?: number;
          last_incremented_at?: string | null;
        };
        Update: {
          pod_id?: string;
          current_streak?: number;
          grace_days_available?: number;
          last_incremented_at?: string | null;
        };
        Relationships: [];
      };
      pod_keys: {
        Row: {
          pod_id: string;
          public_key: string;
          created_at: string;
        };
        Insert: {
          pod_id: string;
          public_key: string;
          created_at?: string;
        };
        Update: {
          pod_id?: string;
          public_key?: string;
          created_at?: string;
        };
        Relationships: [];
      };
      auth_rate_limits: {
        Row: {
          key: string;
          attempt_count: number;
          window_started_at: string;
        };
        Insert: {
          key: string;
          attempt_count?: number;
          window_started_at?: string;
        };
        Update: {
          key?: string;
          attempt_count?: number;
          window_started_at?: string;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      pod_max_members: {
        Args: { p_structure: string };
        Returns: number;
      };
      create_pod: {
        Args: { p_structure: string; p_anniversary_date?: string | null };
        Returns: Database["public"]["Tables"]["pods"]["Row"];
      };
      create_pod_invite: {
        Args: { p_pod_id: string };
        Returns: Database["public"]["Tables"]["pod_invites"]["Row"];
      };
      get_invite_preview: {
        Args: { p_token: string };
        Returns: {
          pod_structure: "couple" | "trio" | "custom";
          inviter_display_name: string;
          expires_at: string;
          is_expired: boolean;
          is_accepted: boolean;
        }[];
      };
      accept_pod_invite: {
        Args: { p_token: string };
        Returns: Database["public"]["Tables"]["pods"]["Row"];
      };
      set_pod_public_key: {
        Args: { p_pod_id: string; p_public_key: string };
        Returns: void;
      };
      update_pod: {
        Args: { p_pod_id: string; p_anniversary_date: string | null };
        Returns: Database["public"]["Tables"]["pods"]["Row"];
      };
      dissolve_pod: {
        Args: { p_pod_id: string };
        Returns: void;
      };
      check_and_increment_rate_limit: {
        Args: { p_key: string; p_max_attempts: number; p_window_seconds: number };
        Returns: boolean;
      };
      find_invite_token_by_prefix: {
        Args: { p_prefix: string };
        Returns: string | null;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
