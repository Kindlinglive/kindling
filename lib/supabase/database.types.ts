export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      app_settings: {
        Row: {
          key: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          value: NonNullable<Json>
        }
        Update: {
          key?: string
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      auth_rate_limits: {
        Row: {
          attempt_count: number
          key: string
          window_started_at: string
        }
        ComputedFields: never
        Insert: {
          attempt_count?: number
          key: string
          window_started_at?: string
        }
        Update: {
          attempt_count?: number
          key?: string
          window_started_at?: string
        }
        Relationships: []
      }
      chat_messages: {
        Row: {
          ciphertext: string | null
          created_at: string
          id: string
          kind: string
          media_bytes: number | null
          media_path: string | null
          pod_id: string
          sender_id: string | null
          session_id: string | null
        }
        ComputedFields: never
        Insert: {
          ciphertext?: string | null
          created_at?: string
          id: string
          kind: string
          media_bytes?: number | null
          media_path?: string | null
          pod_id: string
          sender_id?: string | null
          session_id?: string | null
        }
        Update: {
          ciphertext?: string | null
          created_at?: string
          id?: string
          kind?: string
          media_bytes?: number | null
          media_path?: string | null
          pod_id?: string
          sender_id?: string | null
          session_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "chat_messages_pod_id_fkey"
            columns: ["pod_id"]
            isOneToOne: false
            referencedRelation: "pods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_messages_sender_id_fkey"
            columns: ["sender_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_messages_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "pod_expedition_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_reads: {
        Row: {
          last_read_at: string
          pod_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          last_read_at?: string
          pod_id: string
          user_id: string
        }
        Update: {
          last_read_at?: string
          pod_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_reads_pod_id_fkey"
            columns: ["pod_id"]
            isOneToOne: false
            referencedRelation: "pods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chat_reads_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      micro_expeditions: {
        Row: {
          active: boolean
          content: NonNullable<Json>
          created_at: string
          id: string
          pillar: string
          summary: string
          title: string
          type: string
          version: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          content: NonNullable<Json>
          created_at?: string
          id: string
          pillar: string
          summary: string
          title: string
          type: string
          version?: number
        }
        Update: {
          active?: boolean
          content?: NonNullable<Json>
          created_at?: string
          id?: string
          pillar?: string
          summary?: string
          title?: string
          type?: string
          version?: number
        }
        Relationships: []
      }
      pod_expedition_contributions: {
        Row: {
          ciphertext: string | null
          created_at: string
          id: string
          kind: string
          pod_id: string
          seq: number
          session_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          ciphertext?: string | null
          created_at?: string
          id: string
          kind: string
          pod_id: string
          seq: number
          session_id: string
          user_id: string
        }
        Update: {
          ciphertext?: string | null
          created_at?: string
          id?: string
          kind?: string
          pod_id?: string
          seq?: number
          session_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pod_expedition_contributions_pod_id_fkey"
            columns: ["pod_id"]
            isOneToOne: false
            referencedRelation: "pods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pod_expedition_contributions_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "pod_expedition_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pod_expedition_contributions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      pod_expedition_sessions: {
        Row: {
          assigned_for: string
          completed_at: string | null
          created_at: string
          expedition_id: string
          id: string
          lead_user_id: string | null
          pod_id: string
          reveal_mode: string
          state: string
        }
        ComputedFields: never
        Insert: {
          assigned_for: string
          completed_at?: string | null
          created_at?: string
          expedition_id: string
          id?: string
          lead_user_id?: string | null
          pod_id: string
          reveal_mode: string
          state?: string
        }
        Update: {
          assigned_for?: string
          completed_at?: string | null
          created_at?: string
          expedition_id?: string
          id?: string
          lead_user_id?: string | null
          pod_id?: string
          reveal_mode?: string
          state?: string
        }
        Relationships: [
          {
            foreignKeyName: "pod_expedition_sessions_expedition_id_fkey"
            columns: ["expedition_id"]
            isOneToOne: false
            referencedRelation: "micro_expeditions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pod_expedition_sessions_lead_user_id_fkey"
            columns: ["lead_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pod_expedition_sessions_pod_id_fkey"
            columns: ["pod_id"]
            isOneToOne: false
            referencedRelation: "pods"
            referencedColumns: ["id"]
          },
        ]
      }
      pod_invites: {
        Row: {
          accepted_by: string | null
          created_at: string
          created_by: string
          expires_at: string
          pod_id: string
          token: string
        }
        ComputedFields: never
        Insert: {
          accepted_by?: string | null
          created_at?: string
          created_by: string
          expires_at: string
          pod_id: string
          token?: string
        }
        Update: {
          accepted_by?: string | null
          created_at?: string
          created_by?: string
          expires_at?: string
          pod_id?: string
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "pod_invites_accepted_by_fkey"
            columns: ["accepted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pod_invites_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pod_invites_pod_id_fkey"
            columns: ["pod_id"]
            isOneToOne: false
            referencedRelation: "pods"
            referencedColumns: ["id"]
          },
        ]
      }
      pod_key_requests: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          created_at: string
          device_public_key: string
          id: string
          pod_id: string
          requester_id: string
          sealed_key: string | null
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          device_public_key: string
          id?: string
          pod_id: string
          requester_id: string
          sealed_key?: string | null
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          created_at?: string
          device_public_key?: string
          id?: string
          pod_id?: string
          requester_id?: string
          sealed_key?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pod_key_requests_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pod_key_requests_pod_id_fkey"
            columns: ["pod_id"]
            isOneToOne: false
            referencedRelation: "pods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pod_key_requests_requester_id_fkey"
            columns: ["requester_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      pod_keys: {
        Row: {
          created_at: string
          pod_id: string
          public_key: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          pod_id: string
          public_key: string
        }
        Update: {
          created_at?: string
          pod_id?: string
          public_key?: string
        }
        Relationships: [
          {
            foreignKeyName: "pod_keys_pod_id_fkey"
            columns: ["pod_id"]
            isOneToOne: true
            referencedRelation: "pods"
            referencedColumns: ["id"]
          },
        ]
      }
      pod_members: {
        Row: {
          joined_at: string
          pod_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          joined_at?: string
          pod_id: string
          user_id: string
        }
        Update: {
          joined_at?: string
          pod_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pod_members_pod_id_fkey"
            columns: ["pod_id"]
            isOneToOne: false
            referencedRelation: "pods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pod_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      pod_streak_completions: {
        Row: {
          completed_at: string
          local_date: string
          pod_id: string
          source: string
          source_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string
          local_date: string
          pod_id: string
          source: string
          source_id?: string | null
          user_id: string
        }
        Update: {
          completed_at?: string
          local_date?: string
          pod_id?: string
          source?: string
          source_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pod_streak_completions_pod_id_fkey"
            columns: ["pod_id"]
            isOneToOne: false
            referencedRelation: "pods"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pod_streak_completions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      pod_streaks: {
        Row: {
          current_streak: number
          grace_days_available: number
          grace_granted_month: string | null
          grace_used_on: string | null
          last_incremented_at: string | null
          longest_streak: number
          pod_id: string
        }
        ComputedFields: never
        Insert: {
          current_streak?: number
          grace_days_available?: number
          grace_granted_month?: string | null
          grace_used_on?: string | null
          last_incremented_at?: string | null
          longest_streak?: number
          pod_id: string
        }
        Update: {
          current_streak?: number
          grace_days_available?: number
          grace_granted_month?: string | null
          grace_used_on?: string | null
          last_incremented_at?: string | null
          longest_streak?: number
          pod_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pod_streaks_pod_id_fkey"
            columns: ["pod_id"]
            isOneToOne: true
            referencedRelation: "pods"
            referencedColumns: ["id"]
          },
        ]
      }
      pods: {
        Row: {
          anniversary_date: string | null
          created_at: string
          dissolved_at: string | null
          id: string
          structure: string
        }
        ComputedFields: never
        Insert: {
          anniversary_date?: string | null
          created_at?: string
          dissolved_at?: string | null
          id?: string
          structure: string
        }
        Update: {
          anniversary_date?: string | null
          created_at?: string
          dissolved_at?: string | null
          id?: string
          structure?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          display_name: string
          id: string
          pronouns: string | null
          theme_preference: string
          timezone: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          display_name: string
          id: string
          pronouns?: string | null
          theme_preference?: string
          timezone?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string
          id?: string
          pronouns?: string | null
          theme_preference?: string
          timezone?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      _caller_pod_id: { Args: Record<PropertyKey, never>; Returns: string }
      _can_see_contribution: {
        Args: { p_session_id: string }
        Returns: boolean
      }
      _evaluate_pod_day: {
        Args: { p_day: string; p_pod_id: string }
        Returns: undefined
      }
      _member_local_date: {
        Args: { p_at: string; p_user: string }
        Returns: string
      }
      _pick_expedition: {
        Args: { p_day: string; p_pod_id: string }
        Returns: string
      }
      _pod_media_bytes: { Args: { p_pod_id: string }; Returns: number }
      _pod_streak_status_at: {
        Args: { p_at: string; p_pod_id: string }
        Returns: {
          current_streak: number
          grace_days_available: number
          grace_used_on: string
          is_at_risk: boolean
          last_incremented_at: string
          longest_streak: number
          pod_today: string
        }[]
      }
      _record_completion: {
        Args: {
          p_local_date: string
          p_pod_id: string
          p_source: string
          p_source_id: string
          p_user: string
        }
        Returns: undefined
      }
      _reveal_mode_for: { Args: { p_expedition_id: string }; Returns: string }
      _rotated_members: {
        Args: { p_day: string; p_pod_id: string }
        Returns: string[]
      }
      _safe_timezone: { Args: { p_tz: string }; Returns: string }
      _setting_int: {
        Args: { p_default: number; p_key: string }
        Returns: number
      }
      accept_pod_invite: {
        Args: { p_token: string }
        Returns: {
          anniversary_date: string | null
          created_at: string
          dissolved_at: string | null
          id: string
          structure: string
        }
        SetofOptions: {
          from: "*"
          to: "pods"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      approve_pod_key_request: {
        Args: { p_request_id: string; p_sealed_key: string }
        Returns: undefined
      }
      can_reset_pod_key: { Args: Record<PropertyKey, never>; Returns: boolean }
      check_and_increment_rate_limit: {
        Args: {
          p_key: string
          p_max_attempts: number
          p_window_seconds: number
        }
        Returns: boolean
      }
      create_pod: {
        Args: { p_anniversary_date?: string; p_structure: string }
        Returns: {
          anniversary_date: string | null
          created_at: string
          dissolved_at: string | null
          id: string
          structure: string
        }
        SetofOptions: {
          from: "*"
          to: "pods"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_pod_invite: {
        Args: { p_pod_id: string }
        Returns: {
          accepted_by: string | null
          created_at: string
          created_by: string
          expires_at: string
          pod_id: string
          token: string
        }
        SetofOptions: {
          from: "*"
          to: "pod_invites"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      delete_pod_key_request: {
        Args: { p_request_id: string }
        Returns: undefined
      }
      dissolve_pod: { Args: { p_pod_id: string }; Returns: undefined }
      expedition_session_meta: {
        Args: { p_session_id: string }
        Returns: {
          contributed: string[]
          turn_order: string[]
        }[]
      }
      find_invite_token_by_prefix: {
        Args: { p_prefix: string }
        Returns: string
      }
      get_invite_preview: {
        Args: { p_token: string }
        Returns: {
          expires_at: string
          inviter_display_name: string
          is_accepted: boolean
          is_expired: boolean
          pod_structure: string
        }[]
      }
      get_today_session: {
        Args: Record<PropertyKey, never>
        Returns: {
          assigned_for: string
          completed_at: string | null
          created_at: string
          expedition_id: string
          id: string
          lead_user_id: string | null
          pod_id: string
          reveal_mode: string
          state: string
        }
        SetofOptions: {
          from: "*"
          to: "pod_expedition_sessions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      is_pod_member: { Args: { p_pod_id: string }; Returns: boolean }
      mark_chat_read: { Args: Record<PropertyKey, never>; Returns: undefined }
      pod_has_encrypted_content: {
        Args: { p_pod_id: string }
        Returns: boolean
      }
      pod_max_members: { Args: { p_structure: string }; Returns: number }
      pod_media_upload_allowed: { Args: { p_pod_id: string }; Returns: boolean }
      pod_streak_status: {
        Args: { p_pod_id: string }
        Returns: {
          current_streak: number
          grace_days_available: number
          grace_used_on: string
          is_at_risk: boolean
          last_incremented_at: string
          longest_streak: number
          pod_today: string
        }[]
      }
      pod_today_keys: {
        Args: { p_pod_id: string }
        Returns: {
          completed: boolean
          local_date: string
          user_id: string
        }[]
      }
      request_pod_key: {
        Args: { p_device_public_key: string }
        Returns: {
          approved_at: string | null
          approved_by: string | null
          created_at: string
          device_public_key: string
          id: string
          pod_id: string
          requester_id: string
          sealed_key: string | null
        }
        SetofOptions: {
          from: "*"
          to: "pod_key_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      reset_pod_key: { Args: { p_public_key: string }; Returns: undefined }
      send_chat_message: {
        Args: {
          p_ciphertext: string
          p_id: string
          p_kind: string
          p_media_path?: string
        }
        Returns: {
          ciphertext: string | null
          created_at: string
          id: string
          kind: string
          media_bytes: number | null
          media_path: string | null
          pod_id: string
          sender_id: string | null
          session_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "chat_messages"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_pod_public_key: {
        Args: { p_pod_id: string; p_public_key: string }
        Returns: undefined
      }
      submit_expedition_contribution: {
        Args: {
          p_ciphertext: string
          p_contribution_id: string
          p_session_id: string
        }
        Returns: {
          assigned_for: string
          completed_at: string | null
          created_at: string
          expedition_id: string
          id: string
          lead_user_id: string | null
          pod_id: string
          reveal_mode: string
          state: string
        }
        SetofOptions: {
          from: "*"
          to: "pod_expedition_sessions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      swap_today_expedition: {
        Args: { p_expedition_id: string; p_session_id: string }
        Returns: {
          assigned_for: string
          completed_at: string | null
          created_at: string
          expedition_id: string
          id: string
          lead_user_id: string | null
          pod_id: string
          reveal_mode: string
          state: string
        }
        SetofOptions: {
          from: "*"
          to: "pod_expedition_sessions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      update_pod: {
        Args: { p_anniversary_date: string; p_pod_id: string }
        Returns: {
          anniversary_date: string | null
          created_at: string
          dissolved_at: string | null
          id: string
          structure: string
        }
        SetofOptions: {
          from: "*"
          to: "pods"
          isOneToOne: true
          isSetofReturn: false
        }
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const
