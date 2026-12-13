
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "ai_keys": {
                  Row: {
                    "ciphertext": string,"iv": string,"key_version": number,"last_four": string,"provider": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ciphertext": string,"iv": string,"key_version": number,"last_four": string,"provider": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "ciphertext"?: string,"iv"?: string,"key_version"?: number,"last_four"?: string,"provider"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"ai_usage": {
                  Row: {
                    "created_at": string,"feature": string,"id": string,"input_tokens": number,"output_tokens": number,"provider": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"feature": string,"id"?: string,"input_tokens"?: number,"output_tokens"?: number,"provider": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"feature"?: string,"id"?: string,"input_tokens"?: number,"output_tokens"?: number,"provider"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"columns": {
                  Row: {
                    "aggregation": string | null,"confidence": number,"date_order": string,"decimal_separator": string,"display_name": string,"id": string,"original_name": string,"position": number,"role": string,"sheet_id": string,"source_column": string,"type": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "aggregation"?: string | null,"confidence": number,"date_order": string,"decimal_separator": string,"display_name": string,"id": string,"original_name": string,"position": number,"role": string,"sheet_id": string,"source_column": string,"type": string,"user_id"?: string
                  }
                  Update: {
                    "aggregation"?: string | null,"confidence"?: number,"date_order"?: string,"decimal_separator"?: string,"display_name"?: string,"id"?: string,"original_name"?: string,"position"?: number,"role"?: string,"sheet_id"?: string,"source_column"?: string,"type"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "columns_sheet_id_user_id_fkey"
      columns: ["sheet_id","user_id"]
isOneToOne: false
      referencedRelation: "sheets"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"dashboards": {
                  Row: {
                    "created_at": string,"id": string,"import_id": string,"title": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"import_id": string,"title": string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"import_id"?: string,"title"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "dashboards_import_id_user_id_fkey"
      columns: ["import_id","user_id"]
isOneToOne: false
      referencedRelation: "imports"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"imports": {
                  Row: {
                    "created_at": string,"file_name": string,"id": string,"size_bytes": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"file_name": string,"id"?: string,"size_bytes": number,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"file_name"?: string,"id"?: string,"size_bytes"?: number,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"pages": {
                  Row: {
                    "dashboard_id": string,"id": string,"position": number,"sheet_id": string,"title": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "dashboard_id": string,"id"?: string,"position"?: number,"sheet_id": string,"title": string,"user_id"?: string
                  }
                  Update: {
                    "dashboard_id"?: string,"id"?: string,"position"?: number,"sheet_id"?: string,"title"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "pages_dashboard_id_user_id_fkey"
      columns: ["dashboard_id","user_id"]
isOneToOne: false
      referencedRelation: "dashboards"
      referencedColumns: ["id","user_id"]
    },{
      foreignKeyName: "pages_sheet_id_user_id_fkey"
      columns: ["sheet_id","user_id"]
isOneToOne: false
      referencedRelation: "sheets"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"id": string,"monthly_ai_limit": number | null,"name": string | null,"quota_mb": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id": string,"monthly_ai_limit"?: number | null,"name"?: string | null,"quota_mb"?: number
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"monthly_ai_limit"?: number | null,"name"?: string | null,"quota_mb"?: number
                  }
                  Relationships: [
                    
                  ]
                },"row_edits": {
                  Row: {
                    "action": string,"created_at": string,"data": NonNullable<Json>,"id": string,"row_key": string,"sheet_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"created_at"?: string,"data": NonNullable<Json>,"id"?: string,"row_key": string,"sheet_id": string,"user_id"?: string
                  }
                  Update: {
                    "action"?: string,"created_at"?: string,"data"?: NonNullable<Json>,"id"?: string,"row_key"?: string,"sheet_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "row_edits_sheet_id_user_id_fkey"
      columns: ["sheet_id","user_id"]
isOneToOne: false
      referencedRelation: "sheets"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"sheets": {
                  Row: {
                    "data_version": number,"header_row": number,"id": string,"import_id": string,"name": string,"position": number,"row_count": number,"size_bytes": number,"storage_path": string,"table_area": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "data_version"?: number,"header_row": number,"id"?: string,"import_id": string,"name": string,"position"?: number,"row_count": number,"size_bytes"?: number,"storage_path"?: never,"table_area": string,"user_id"?: string
                  }
                  Update: {
                    "data_version"?: number,"header_row"?: number,"id"?: string,"import_id"?: string,"name"?: string,"position"?: number,"row_count"?: number,"size_bytes"?: number,"storage_path"?: never,"table_area"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sheets_import_id_user_id_fkey"
      columns: ["import_id","user_id"]
isOneToOne: false
      referencedRelation: "imports"
      referencedColumns: ["id","user_id"]
    }
                  ]
                },"synonyms": {
                  Row: {
                    "alias": string,"id": string,"template_key": string,"user_id": string,"weight": number
                  }
                  ComputedFields: never
                  Insert: {
                    "alias": string,"id"?: string,"template_key": string,"user_id"?: string,"weight"?: number
                  }
                  Update: {
                    "alias"?: string,"id"?: string,"template_key"?: string,"user_id"?: string,"weight"?: number
                  }
                  Relationships: [
                    
                  ]
                },"templates": {
                  Row: {
                    "created_at": string,"fingerprint": string,"id": string,"spec": NonNullable<Json>,"user_id": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"fingerprint": string,"id"?: string,"spec": NonNullable<Json>,"user_id"?: string,"version"?: number
                  }
                  Update: {
                    "created_at"?: string,"fingerprint"?: string,"id"?: string,"spec"?: NonNullable<Json>,"user_id"?: string,"version"?: number
                  }
                  Relationships: [
                    
                  ]
                },"widgets": {
                  Row: {
                    "id": string,"page_id": string,"position": number,"spec": NonNullable<Json>,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"page_id": string,"position"?: number,"spec": NonNullable<Json>,"user_id"?: string
                  }
                  Update: {
                    "id"?: string,"page_id"?: string,"position"?: number,"spec"?: NonNullable<Json>,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "widgets_page_id_user_id_fkey"
      columns: ["page_id","user_id"]
isOneToOne: false
      referencedRelation: "pages"
      referencedColumns: ["id","user_id"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "compact_sheet":
{ Args: { "p_edit_ids": (string)[],"p_row_count": number,"p_sheet_id": string,"p_size_bytes": number,"p_version": number }; Returns: number
                           },
"create_dashboard":
{ Args: { "p_import_id": string,"p_pages": Json,"p_title": string }; Returns: string
                           },
"storage_usage":
{ Args: Record<PropertyKey, never>; Returns: {
              "quota_bytes": number,"used_bytes": number
            }[]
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

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            
          }
        }
} as const
