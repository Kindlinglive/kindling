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
      pod_streaks: {
        Row: {
          current_streak: number
          grace_days_available: number
          last_incremented_at: string | null
          pod_id: string
        }
        ComputedFields: never
        Insert: {
          current_streak?: number
          grace_days_available?: number
          last_incremented_at?: string | null
          pod_id: string
        }
        Update: {
          current_streak?: number
          grace_days_available?: number
          last_incremented_at?: string | null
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
      dissolve_pod: { Args: { p_pod_id: string }; Returns: undefined }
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
      is_pod_member: { Args: { p_pod_id: string }; Returns: boolean }
      pod_max_members: { Args: { p_structure: string }; Returns: number }
      set_pod_public_key: {
        Args: { p_pod_id: string; p_public_key: string }
        Returns: undefined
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
