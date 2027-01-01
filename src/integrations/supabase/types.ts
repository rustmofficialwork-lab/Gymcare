export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "17.2";
  };
  public: {
    Tables: {
      attendance: {
        Row: {
          attendance_day: string;
          checked_in_at: string;
          gym_id: string;
          id: string;
          member_id: string;
          method: string;
        };
        ComputedFields: never;
        Insert: {
          attendance_day: string;
          checked_in_at?: string;
          gym_id: string;
          id?: string;
          member_id: string;
          method?: string;
        };
        Update: {
          attendance_day?: string;
          checked_in_at?: string;
          gym_id?: string;
          id?: string;
          member_id?: string;
          method?: string;
        };
        Relationships: [
          {
            foreignKeyName: "attendance_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "attendance_gym_id_member_id_fkey";
            columns: ["gym_id", "member_id"];
            isOneToOne: false;
            referencedRelation: "members";
            referencedColumns: ["gym_id", "id"];
          },
        ];
      };
      audit_logs: {
        Row: {
          action: string;
          actor_id: string | null;
          created_at: string;
          entity_id: string | null;
          entity_type: string | null;
          gym_id: string;
          id: string;
          metadata: Json;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_id?: string | null;
          created_at?: string;
          entity_id?: string | null;
          entity_type?: string | null;
          gym_id: string;
          id?: string;
          metadata?: Json;
        };
        Update: never;
        Relationships: [
          {
            foreignKeyName: "audit_logs_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
        ];
      };
      automation_rules: {
        Row: {
          enabled: boolean;
          gym_id: string;
          id: string;
          name: string;
          preview_only: boolean;
          schedule_label: string;
          template: string;
          threshold_days: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          enabled?: boolean;
          gym_id: string;
          id?: string;
          name?: string;
          preview_only?: boolean;
          schedule_label?: string;
          template?: string;
          threshold_days?: number;
          updated_at?: string;
        };
        Update: {
          enabled?: boolean;
          gym_id?: string;
          id?: string;
          name?: string;
          preview_only?: boolean;
          schedule_label?: string;
          template?: string;
          threshold_days?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "automation_rules_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
        ];
      };
      consent_records: {
        Row: {
          channel: string;
          granted: boolean;
          gym_id: string;
          id: string;
          member_id: string;
          recorded_at: string;
        };
        ComputedFields: never;
        Insert: {
          channel: string;
          granted?: boolean;
          gym_id: string;
          id?: string;
          member_id: string;
          recorded_at?: string;
        };
        Update: {
          channel?: string;
          granted?: boolean;
          gym_id?: string;
          id?: string;
          member_id?: string;
          recorded_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "consent_records_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "consent_records_gym_id_member_id_fkey";
            columns: ["gym_id", "member_id"];
            isOneToOne: false;
            referencedRelation: "members";
            referencedColumns: ["gym_id", "id"];
          },
        ];
      };
      demo_workspaces: {
        Row: {
          gym_id: string;
          payload: NonNullable<Json>;
          revision: number;
        };
        ComputedFields: never;
        Insert: {
          gym_id: string;
          payload?: NonNullable<Json>;
          revision?: number;
        };
        Update: {
          gym_id?: string;
          payload?: NonNullable<Json>;
          revision?: number;
        };
        Relationships: [];
      };
      gyms: {
        Row: {
          address: string | null;
          created_at: string;
          id: string;
          name: string;
          owner_user_id: string | null;
          phone: string | null;
          status: string;
          timezone: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          address?: string | null;
          created_at?: string;
          id?: string;
          name: string;
          owner_user_id?: string | null;
          phone?: string | null;
          status?: string;
          timezone?: string;
          updated_at?: string;
        };
        Update: {
          address?: string | null;
          created_at?: string;
          id?: string;
          name?: string;
          owner_user_id?: string | null;
          phone?: string | null;
          status?: string;
          timezone?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      invitations: {
        Row: {
          accepted_at: string | null;
          created_at: string;
          email: string;
          expires_at: string;
          gym_id: string;
          id: string;
          invited_by: string | null;
          role: string;
          token_hash: string;
        };
        ComputedFields: never;
        Insert: {
          accepted_at?: string | null;
          created_at?: string;
          email: string;
          expires_at?: string;
          gym_id: string;
          id?: string;
          invited_by?: string | null;
          role: string;
          token_hash: string;
        };
        Update: {
          accepted_at?: string | null;
          created_at?: string;
          email?: string;
          expires_at?: string;
          gym_id?: string;
          id?: string;
          invited_by?: string | null;
          role?: string;
          token_hash?: string;
        };
        Relationships: [
          {
            foreignKeyName: "invitations_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
        ];
      };
      member_subscriptions: {
        Row: {
          ends_on: string;
          gym_id: string;
          id: string;
          member_id: string;
          payment_status: string;
          plan_id: string;
          starts_on: string;
        };
        ComputedFields: never;
        Insert: {
          ends_on: string;
          gym_id: string;
          id?: string;
          member_id: string;
          payment_status?: string;
          plan_id: string;
          starts_on: string;
        };
        Update: {
          ends_on?: string;
          gym_id?: string;
          id?: string;
          member_id?: string;
          payment_status?: string;
          plan_id?: string;
          starts_on?: string;
        };
        Relationships: [
          {
            foreignKeyName: "member_subscriptions_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "member_subscriptions_gym_id_member_id_fkey";
            columns: ["gym_id", "member_id"];
            isOneToOne: false;
            referencedRelation: "members";
            referencedColumns: ["gym_id", "id"];
          },
          {
            foreignKeyName: "member_subscriptions_gym_id_plan_id_fkey";
            columns: ["gym_id", "plan_id"];
            isOneToOne: false;
            referencedRelation: "membership_plans";
            referencedColumns: ["gym_id", "id"];
          },
        ];
      };
      members: {
        Row: {
          contact_preference: string;
          created_at: string;
          email: string | null;
          gym_id: string;
          id: string;
          is_active: boolean;
          joined_on: string;
          name: string;
          notes: string | null;
          phone: string | null;
          qr_token: string | null;
          updated_at: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          contact_preference?: string;
          created_at?: string;
          email?: string | null;
          gym_id: string;
          id?: string;
          is_active?: boolean;
          joined_on?: string;
          name: string;
          notes?: string | null;
          phone?: string | null;
          qr_token?: string | null;
          updated_at?: string;
          user_id?: string | null;
        };
        Update: {
          contact_preference?: string;
          created_at?: string;
          email?: string | null;
          gym_id?: string;
          id?: string;
          is_active?: boolean;
          joined_on?: string;
          name?: string;
          notes?: string | null;
          phone?: string | null;
          qr_token?: string | null;
          updated_at?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "members_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
        ];
      };
      membership_plans: {
        Row: {
          created_at: string;
          description: string;
          duration_days: number;
          gym_id: string;
          id: string;
          is_active: boolean;
          name: string;
          price_cents: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          description?: string;
          duration_days?: number;
          gym_id: string;
          id?: string;
          is_active?: boolean;
          name: string;
          price_cents?: number;
        };
        Update: {
          created_at?: string;
          description?: string;
          duration_days?: number;
          gym_id?: string;
          id?: string;
          is_active?: boolean;
          name?: string;
          price_cents?: number;
        };
        Relationships: [
          {
            foreignKeyName: "membership_plans_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
        ];
      };
      message_logs: {
        Row: {
          content: string;
          created_at: string;
          gym_id: string;
          id: string;
          member_id: string;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          content: string;
          created_at?: string;
          gym_id: string;
          id?: string;
          member_id: string;
          status?: string;
        };
        Update: {
          content?: string;
          created_at?: string;
          gym_id?: string;
          id?: string;
          member_id?: string;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "message_logs_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "message_logs_gym_id_member_id_fkey";
            columns: ["gym_id", "member_id"];
            isOneToOne: false;
            referencedRelation: "members";
            referencedColumns: ["gym_id", "id"];
          },
        ];
      };
      profiles: {
        Row: {
          avatar_url: string | null;
          created_at: string;
          email: string | null;
          full_name: string;
          id: string;
          phone: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          avatar_url?: string | null;
          created_at?: string;
          email?: string | null;
          full_name?: string;
          id: string;
          phone?: string | null;
          updated_at?: string;
        };
        Update: {
          avatar_url?: string | null;
          created_at?: string;
          email?: string | null;
          full_name?: string;
          id?: string;
          phone?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      staff: {
        Row: {
          created_at: string;
          email: string | null;
          gym_id: string;
          id: string;
          is_active: boolean;
          name: string;
          role: string;
          schedule: string | null;
          specialty: string | null;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          email?: string | null;
          gym_id: string;
          id?: string;
          is_active?: boolean;
          name: string;
          role?: string;
          schedule?: string | null;
          specialty?: string | null;
          user_id?: string | null;
        };
        Update: {
          created_at?: string;
          email?: string | null;
          gym_id?: string;
          id?: string;
          is_active?: boolean;
          name?: string;
          role?: string;
          schedule?: string | null;
          specialty?: string | null;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "staff_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
        ];
      };
      automation_runs: {
        Row: {
          completed_at: string | null;
          error_message: string | null;
          executed_at: string;
          executed_by: string | null;
          gym_id: string;
          id: string;
          retry_count: number;
          rule_id: string | null;
          status: string;
          target_count: number;
          threshold_days: number | null;
          trigger_type: string;
        };
        ComputedFields: never;
        Insert: {
          completed_at?: string | null;
          error_message?: string | null;
          executed_at?: string;
          executed_by?: string | null;
          gym_id: string;
          id?: string;
          retry_count?: number;
          rule_id?: string | null;
          status?: string;
          target_count?: number;
          threshold_days?: number | null;
          trigger_type?: string;
        };
        Update: {
          completed_at?: string | null;
          error_message?: string | null;
          executed_at?: string;
          executed_by?: string | null;
          gym_id?: string;
          id?: string;
          retry_count?: number;
          rule_id?: string | null;
          status?: string;
          target_count?: number;
          threshold_days?: number | null;
          trigger_type?: string;
        };
        Relationships: [];
      };
      notifications: {
        Row: {
          created_at: string;
          gym_id: string;
          id: string;
          member_id: string | null;
          message: string;
          read_at: string | null;
          title: string;
          type: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          gym_id: string;
          id?: string;
          member_id?: string | null;
          message: string;
          read_at?: string | null;
          title: string;
          type: string;
          user_id?: string | null;
        };
        Update: {
          created_at?: string;
          gym_id?: string;
          id?: string;
          member_id?: string | null;
          message?: string;
          read_at?: string | null;
          title?: string;
          type?: string;
          user_id?: string | null;
        };
        Relationships: [];
      };
      payments: {
        Row: {
          amount_cents: number;
          amount_due_cents: number;
          created_at: string;
          currency: string;
          gym_id: string;
          id: string;
          idempotency_key: string;
          member_id: string;
          method: string;
          notes: string | null;
          paid_at: string | null;
          receipt_number: string;
          recorded_by: string | null;
          status: string;
          subscription_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          amount_cents: number;
          amount_due_cents?: number;
          created_at?: string;
          currency?: string;
          gym_id: string;
          id?: string;
          idempotency_key: string;
          member_id: string;
          method?: string;
          notes?: string | null;
          paid_at?: string | null;
          receipt_number: string;
          recorded_by?: string | null;
          status?: string;
          subscription_id?: string | null;
        };
        Update: {
          amount_cents?: number;
          amount_due_cents?: number;
          created_at?: string;
          currency?: string;
          gym_id?: string;
          id?: string;
          idempotency_key?: string;
          member_id?: string;
          method?: string;
          notes?: string | null;
          paid_at?: string | null;
          receipt_number?: string;
          recorded_by?: string | null;
          status?: string;
          subscription_id?: string | null;
        };
        Relationships: [];
      };
      inventory_items: {
        Row: {
          category: string;
          condition: string;
          created_at: string;
          gym_id: string;
          id: string;
          item_type: string;
          last_maintenance_date: string | null;
          min_quantity: number;
          name: string;
          next_maintenance_date: string | null;
          notes: string | null;
          purchase_date: string | null;
          quantity: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          category?: string;
          condition?: string;
          created_at?: string;
          gym_id: string;
          id?: string;
          item_type?: string;
          last_maintenance_date?: string | null;
          min_quantity?: number;
          name: string;
          next_maintenance_date?: string | null;
          notes?: string | null;
          purchase_date?: string | null;
          quantity?: number;
          updated_at?: string;
        };
        Update: {
          category?: string;
          condition?: string;
          created_at?: string;
          gym_id?: string;
          id?: string;
          item_type?: string;
          last_maintenance_date?: string | null;
          min_quantity?: number;
          name?: string;
          next_maintenance_date?: string | null;
          notes?: string | null;
          purchase_date?: string | null;
          quantity?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      inventory_movements: {
        Row: {
          created_at: string;
          gym_id: string;
          id: string;
          item_id: string;
          movement_type: string;
          notes: string | null;
          quantity_delta: number;
          recorded_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          gym_id: string;
          id?: string;
          item_id: string;
          movement_type: string;
          notes?: string | null;
          quantity_delta?: number;
          recorded_by?: string | null;
        };
        Update: never;
        Relationships: [];
      };
      retention_followups: {
        Row: {
          created_at: string;
          gym_id: string;
          id: string;
          member_id: string;
          notes: string | null;
          outcome: string;
          recorded_by: string | null;
          risk_level: string;
          risk_reasons: string[];
          suggested_action: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          gym_id: string;
          id?: string;
          member_id: string;
          notes?: string | null;
          outcome?: string;
          recorded_by?: string | null;
          risk_level: string;
          risk_reasons?: string[];
          suggested_action: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          gym_id?: string;
          id?: string;
          member_id?: string;
          notes?: string | null;
          outcome?: string;
          recorded_by?: string | null;
          risk_level?: string;
          risk_reasons?: string[];
          suggested_action?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      trainer_assignments: {
        Row: {
          assigned_at: string;
          assigned_by: string | null;
          gym_id: string;
          id: string;
          member_id: string;
          notes: string | null;
          staff_id: string;
          unassigned_at: string | null;
        };
        ComputedFields: never;
        Insert: {
          assigned_at?: string;
          assigned_by?: string | null;
          gym_id: string;
          id?: string;
          member_id: string;
          notes?: string | null;
          staff_id: string;
          unassigned_at?: string | null;
        };
        Update: {
          assigned_at?: string;
          assigned_by?: string | null;
          gym_id?: string;
          id?: string;
          member_id?: string;
          notes?: string | null;
          staff_id?: string;
          unassigned_at?: string | null;
        };
        Relationships: [];
      };
      user_roles: {
        Row: {
          gym_id: string | null;
          id: string;
          role: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          gym_id?: string | null;
          id?: string;
          role: string;
          user_id: string;
        };
        Update: {
          gym_id?: string | null;
          id?: string;
          role?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "user_roles_gym_id_fkey";
            columns: ["gym_id"];
            isOneToOne: false;
            referencedRelation: "gyms";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      accept_invitation: {
        Args: { p_token_hash: string };
        Returns: Database["public"]["Tables"]["invitations"]["Row"];
      };
      approve_gym: {
        Args: { p_gym_id: string; p_status: string };
        Returns: Database["public"]["Tables"]["gyms"]["Row"];
      };
      bootstrap_first_super_admin: {
        Args: { p_bootstrap_secret: string };
        Returns: boolean;
      };
      record_inventory_movement_tx: {
        Args: {
          p_active_day?: string;
          p_gym_id: string;
          p_item_id: string;
          p_movement_type: string;
          p_next_maintenance_date?: string | null;
          p_notes?: string | null;
          p_quantity_delta?: number;
        };
        Returns: Database["public"]["Tables"]["inventory_movements"]["Row"];
      };
      record_payment: {
        Args: {
          p_amount_cents?: number;
          p_amount_due_cents?: number;
          p_gym_id: string;
          p_idempotency_key?: string | null;
          p_member_id: string;
          p_method?: string;
          p_notes?: string | null;
          p_status?: string;
          p_subscription_id?: string | null;
        };
        Returns: Database["public"]["Tables"]["payments"]["Row"];
      };
      verify_and_checkin_qr: {
        Args: {
          p_day?: string;
          p_gym_id: string;
          p_qr_token: string;
        };
        Returns: Database["public"]["Tables"]["attendance"]["Row"];
      };
      has_gym_role: {
        Args: { p_gym_id: string; p_roles: string[] };
        Returns: boolean;
      };
      is_gym_approved: {
        Args: { p_gym_id: string };
        Returns: boolean;
      };
      is_platform_admin: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      record_attendance_checkin: {
        Args: {
          p_day?: string;
          p_gym_id: string;
          p_member_id: string;
          p_method?: string;
        };
        Returns: Database["public"]["Tables"]["attendance"]["Row"];
      };
      register_gym: {
        Args: {
          p_address?: string | null;
          p_name: string;
          p_phone?: string | null;
          p_timezone?: string;
        };
        Returns: Database["public"]["Tables"]["gyms"]["Row"];
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;
type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
