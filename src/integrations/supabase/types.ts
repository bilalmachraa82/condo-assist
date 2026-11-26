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
    PostgrestVersion: "12.2.12"
  }
  public: {
    Tables: {
      _audit_excel_truth: {
        Row: {
          building_code: string
          col_header: string | null
          dd_mm_yyyy: string
          id: number
          sheet: string
        }
        Insert: {
          building_code: string
          col_header?: string | null
          dd_mm_yyyy: string
          id?: number
          sheet: string
        }
        Update: {
          building_code?: string
          col_header?: string | null
          dd_mm_yyyy?: string
          id?: number
          sheet?: string
        }
        Relationships: []
      }
      _backup_dates_20260420: {
        Row: {
          backed_up_at: string | null
          content: string | null
          id: string | null
          updated_at: string | null
        }
        Insert: {
          backed_up_at?: string | null
          content?: string | null
          id?: string | null
          updated_at?: string | null
        }
        Update: {
          backed_up_at?: string | null
          content?: string | null
          id?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      _backup_dates_20260420_v2: {
        Row: {
          backed_up_at: string | null
          content: string | null
          id: string | null
          updated_at: string | null
        }
        Insert: {
          backed_up_at?: string | null
          content?: string | null
          id?: string | null
          updated_at?: string | null
        }
        Update: {
          backed_up_at?: string | null
          content?: string | null
          id?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      _backup_dates_20260420_v3: {
        Row: {
          backed_up_at: string | null
          content: string | null
          id: string | null
          updated_at: string | null
        }
        Insert: {
          backed_up_at?: string | null
          content?: string | null
          id?: string | null
          updated_at?: string | null
        }
        Update: {
          backed_up_at?: string | null
          content?: string | null
          id?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      activity_log: {
        Row: {
          action: string
          assistance_id: string | null
          created_at: string
          details: string | null
          id: string
          metadata: Json | null
          supplier_id: string | null
          user_id: string | null
        }
        Insert: {
          action: string
          assistance_id?: string | null
          created_at?: string
          details?: string | null
          id?: string
          metadata?: Json | null
          supplier_id?: string | null
          user_id?: string | null
        }
        Update: {
          action?: string
          assistance_id?: string | null
          created_at?: string
          details?: string | null
          id?: string
          metadata?: Json | null
          supplier_id?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "activity_log_assistance_id_fkey"
            columns: ["assistance_id"]
            isOneToOne: false
            referencedRelation: "assistances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "activity_log_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      agent_api_rate_limit: {
        Row: {
          api_key_hash: string
          request_at: string
        }
        Insert: {
          api_key_hash: string
          request_at?: string
        }
        Update: {
          api_key_hash?: string
          request_at?: string
        }
        Relationships: []
      }
      app_settings: {
        Row: {
          category: string
          created_at: string
          description: string | null
          id: string
          key: string
          updated_at: string
          value: Json
        }
        Insert: {
          category?: string
          created_at?: string
          description?: string | null
          id?: string
          key: string
          updated_at?: string
          value: Json
        }
        Update: {
          category?: string
          created_at?: string
          description?: string | null
          id?: string
          key?: string
          updated_at?: string
          value?: Json
        }
        Relationships: []
      }
      assemblies: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          assembly_type: Database["public"]["Enums"]["assembly_type_enum"]
          building_id: string
          call_type:
            | Database["public"]["Enums"]["assembly_call_type_enum"]
            | null
          chairperson_name: string | null
          created_at: string
          created_by: string
          end_time: string | null
          id: string
          location: string | null
          meeting_date: string
          secretary_name: string | null
          start_time: string | null
          status: Database["public"]["Enums"]["assembly_status_enum"]
          updated_at: string
        }
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          assembly_type: Database["public"]["Enums"]["assembly_type_enum"]
          building_id: string
          call_type?:
            | Database["public"]["Enums"]["assembly_call_type_enum"]
            | null
          chairperson_name?: string | null
          created_at?: string
          created_by: string
          end_time?: string | null
          id?: string
          location?: string | null
          meeting_date: string
          secretary_name?: string | null
          start_time?: string | null
          status?: Database["public"]["Enums"]["assembly_status_enum"]
          updated_at?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          assembly_type?: Database["public"]["Enums"]["assembly_type_enum"]
          building_id?: string
          call_type?:
            | Database["public"]["Enums"]["assembly_call_type_enum"]
            | null
          chairperson_name?: string | null
          created_at?: string
          created_by?: string
          end_time?: string | null
          id?: string
          location?: string | null
          meeting_date?: string
          secretary_name?: string | null
          start_time?: string | null
          status?: Database["public"]["Enums"]["assembly_status_enum"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "assemblies_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "building_inspection_status"
            referencedColumns: ["building_id"]
          },
          {
            foreignKeyName: "assemblies_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "building_insurance_status"
            referencedColumns: ["building_id"]
          },
          {
            foreignKeyName: "assemblies_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "buildings"
            referencedColumns: ["id"]
          },
        ]
      }
      assembly_action_items: {
        Row: {
          assembly_id: string
          assigned_to: string | null
          building_id: string
          created_at: string
          description: string | null
          due_date: string | null
          id: string
          priority: string | null
          resolution_id: string | null
          source: string
          status: string | null
          title: string
        }
        Insert: {
          assembly_id: string
          assigned_to?: string | null
          building_id: string
          created_at?: string
          description?: string | null
          due_date?: string | null
          id?: string
          priority?: string | null
          resolution_id?: string | null
          source?: string
          status?: string | null
          title: string
        }
        Update: {
          assembly_id?: string
          assigned_to?: string | null
          building_id?: string
          created_at?: string
          description?: string | null
          due_date?: string | null
          id?: string
          priority?: string | null
          resolution_id?: string | null
          source?: string
          status?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "assembly_action_items_assembly_id_fkey"
            columns: ["assembly_id"]
            isOneToOne: false
            referencedRelation: "assemblies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assembly_action_items_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "building_inspection_status"
            referencedColumns: ["building_id"]
          },
          {
            foreignKeyName: "assembly_action_items_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "building_insurance_status"
            referencedColumns: ["building_id"]
          },
          {
            foreignKeyName: "assembly_action_items_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "buildings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assembly_action_items_resolution_id_fkey"
            columns: ["resolution_id"]
            isOneToOne: false
            referencedRelation: "assembly_resolutions"
            referencedColumns: ["id"]
          },
        ]
      }
      assembly_agenda_items: {
        Row: {
          assembly_id: string
          created_at: string
          description: string | null
          id: string
          item_number: number
          source: string
          title: string
        }
        Insert: {
          assembly_id: string
          created_at?: string
          description?: string | null
          id?: string
          item_number: number
          source?: string
          title: string
        }
        Update: {
          assembly_id?: string
          created_at?: string
          description?: string | null
          id?: string
          item_number?: number
          source?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "assembly_agenda_items_assembly_id_fkey"
            columns: ["assembly_id"]
            isOneToOne: false
            referencedRelation: "assemblies"
            referencedColumns: ["id"]
          },
        ]
      }
      assembly_attendees: {
        Row: {
          assembly_id: string
          attendance_type: Database["public"]["Enums"]["attendee_type_enum"]
          created_at: string
          fraction_label: string | null
          id: string
          notes: string | null
          owner_name: string
          permillage: number | null
          representative_name: string | null
          validated_manually: boolean
        }
        Insert: {
          assembly_id: string
          attendance_type: Database["public"]["Enums"]["attendee_type_enum"]
          created_at?: string
          fraction_label?: string | null
          id?: string
          notes?: string | null
          owner_name: string
          permillage?: number | null
          representative_name?: string | null
          validated_manually?: boolean
        }
        Update: {
          assembly_id?: string
          attendance_type?: Database["public"]["Enums"]["attendee_type_enum"]
          created_at?: string
          fraction_label?: string | null
          id?: string
          notes?: string | null
          owner_name?: string
          permillage?: number | null
          representative_name?: string | null
          validated_manually?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "assembly_attendees_assembly_id_fkey"
            columns: ["assembly_id"]
            isOneToOne: false
            referencedRelation: "assemblies"
            referencedColumns: ["id"]
          },
        ]
      }
      assembly_audio_jobs: {
        Row: {
          assembly_id: string
          audio_duration_seconds: number | null
          audio_size_bytes: number | null
          audio_storage_path: string
          cost_cents_actual: number | null
          cost_cents_estimated: number | null
          created_at: string
          error_code: string | null
          error_message: string | null
          id: string
          mime_type: string | null
          provider: string
          provider_job_id: string | null
          raw_provider_payload: Json | null
          status: Database["public"]["Enums"]["audio_job_status_enum"]
          updated_at: string
          webhook_received_at: string | null
        }
        Insert: {
          assembly_id: string
          audio_duration_seconds?: number | null
          audio_size_bytes?: number | null
          audio_storage_path: string
          cost_cents_actual?: number | null
          cost_cents_estimated?: number | null
          created_at?: string
          error_code?: string | null
          error_message?: string | null
          id?: string
          mime_type?: string | null
          provider?: string
          provider_job_id?: string | null
          raw_provider_payload?: Json | null
          status?: Database["public"]["Enums"]["audio_job_status_enum"]
          updated_at?: string
          webhook_received_at?: string | null
        }
        Update: {
          assembly_id?: string
          audio_duration_seconds?: number | null
          audio_size_bytes?: number | null
          audio_storage_path?: string
          cost_cents_actual?: number | null
          cost_cents_estimated?: number | null
          created_at?: string
          error_code?: string | null
          error_message?: string | null
          id?: string
          mime_type?: string | null
          provider?: string
          provider_job_id?: string | null
          raw_provider_payload?: Json | null
          status?: Database["public"]["Enums"]["audio_job_status_enum"]
          updated_at?: string
          webhook_received_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "assembly_audio_jobs_assembly_id_fkey"
            columns: ["assembly_id"]
            isOneToOne: false
            referencedRelation: "assemblies"
            referencedColumns: ["id"]
          },
        ]
      }
      assembly_dispatches: {
        Row: {
          assembly_id: string
          created_at: string
          dispatch_type: Database["public"]["Enums"]["dispatch_type_enum"]
          id: string
          metadata_json: Json | null
          recipient_count: number | null
          sent_at: string | null
          sent_by: string | null
          status: string | null
        }
        Insert: {
          assembly_id: string
          created_at?: string
          dispatch_type: Database["public"]["Enums"]["dispatch_type_enum"]
          id?: string
          metadata_json?: Json | null
          recipient_count?: number | null
          sent_at?: string | null
          sent_by?: string | null
          status?: string | null
        }
        Update: {
          assembly_id?: string
          created_at?: string
          dispatch_type?: Database["public"]["Enums"]["dispatch_type_enum"]
          id?: string
          metadata_json?: Json | null
          recipient_count?: number | null
          sent_at?: string | null
          sent_by?: string | null
          status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "assembly_dispatches_assembly_id_fkey"
            columns: ["assembly_id"]
            isOneToOne: false
            referencedRelation: "assemblies"
            referencedColumns: ["id"]
          },
        ]
      }
      assembly_items: {
        Row: {
          assigned_to: string | null
          building_address: string | null
          building_code: number
          building_id: string | null
          category: string | null
          created_at: string
          description: string
          estimated_cost: number | null
          id: string
          knowledge_article_id: string | null
          priority: string | null
          resolution_date: string | null
          source_sheet: string | null
          status: string
          status_notes: string | null
          updated_at: string
          year: number
        }
        Insert: {
          assigned_to?: string | null
          building_address?: string | null
          building_code: number
          building_id?: string | null
          category?: string | null
          created_at?: string
          description: string
          estimated_cost?: number | null
          id?: string
          knowledge_article_id?: string | null
          priority?: string | null
          resolution_date?: string | null
          source_sheet?: string | null
          status?: string
          status_notes?: string | null
          updated_at?: string
          year?: number
        }
        Update: {
          assigned_to?: string | null
          building_address?: string | null
          building_code?: number
          building_id?: string | null
          category?: string | null
          created_at?: string
          description?: string
          estimated_cost?: number | null
          id?: string
          knowledge_article_id?: string | null
          priority?: string | null
          resolution_date?: string | null
          source_sheet?: string | null
          status?: string
          status_notes?: string | null
          updated_at?: string
          year?: number
        }
        Relationships: [
          {
            foreignKeyName: "assembly_items_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "building_inspection_status"
            referencedColumns: ["building_id"]
          },
          {
            foreignKeyName: "assembly_items_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "building_insurance_status"
            referencedColumns: ["building_id"]
          },
          {
            foreignKeyName: "assembly_items_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "buildings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assembly_items_knowledge_article_id_fkey"
            columns: ["knowledge_article_id"]
            isOneToOne: false
            referencedRelation: "knowledge_articles"
            referencedColumns: ["id"]
          },
        ]
      }
      assembly_minutes_versions: {
        Row: {
          assembly_id: string
          change_summary: string | null
          created_at: string
          created_by: string | null
          html_content: string | null
          id: string
          markdown_content: string | null
          missing_fields: Json | null
          status: Database["public"]["Enums"]["minutes_version_status_enum"]
          structured_json: Json | null
          validation_warnings: Json | null
          version_number: number
        }
        Insert: {
          assembly_id: string
          change_summary?: string | null
          created_at?: string
          created_by?: string | null
          html_content?: string | null
          id?: string
          markdown_content?: string | null
          missing_fields?: Json | null
          status: Database["public"]["Enums"]["minutes_version_status_enum"]
          structured_json?: Json | null
          validation_warnings?: Json | null
          version_number: number
        }
        Update: {
          assembly_id?: string
          change_summary?: string | null
          created_at?: string
          created_by?: string | null
          html_content?: string | null
          id?: string
          markdown_content?: string | null
          missing_fields?: Json | null
          status?: Database["public"]["Enums"]["minutes_version_status_enum"]
          structured_json?: Json | null
          validation_warnings?: Json | null
          version_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "assembly_minutes_versions_assembly_id_fkey"
            columns: ["assembly_id"]
            isOneToOne: false
            referencedRelation: "assemblies"
            referencedColumns: ["id"]
          },
        ]
      }
      assembly_processing_queue: {
        Row: {
          assembly_id: string
          attempt_count: number
          created_at: string
          id: string
          job_type: Database["public"]["Enums"]["processing_job_type_enum"]
          last_error: string | null
          locked_at: string | null
          max_attempts: number
          next_retry_at: string | null
          payload_json: Json | null
          status: Database["public"]["Enums"]["processing_status_enum"]
          updated_at: string
        }
        Insert: {
          assembly_id: string
          attempt_count?: number
          created_at?: string
          id?: string
          job_type: Database["public"]["Enums"]["processing_job_type_enum"]
          last_error?: string | null
          locked_at?: string | null
          max_attempts?: number
          next_retry_at?: string | null
          payload_json?: Json | null
          status?: Database["public"]["Enums"]["processing_status_enum"]
          updated_at?: string
        }
        Update: {
          assembly_id?: string
          attempt_count?: number
          created_at?: string
          id?: string
          job_type?: Database["public"]["Enums"]["processing_job_type_enum"]
          last_error?: string | null
          locked_at?: string | null
          max_attempts?: number
          next_retry_at?: string | null
          payload_json?: Json | null
          status?: Database["public"]["Enums"]["processing_status_enum"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "assembly_processing_queue_assembly_id_fkey"
            columns: ["assembly_id"]
            isOneToOne: false
            referencedRelation: "assemblies"
            referencedColumns: ["id"]
          },
        ]
      }
      assembly_resolutions: {
        Row: {
          agenda_item_id: string | null
          approved: boolean
          assembly_id: string
          created_at: string
          due_date: string | null
          financial_amount: number | null
          id: string
          raw_extraction_json: Json | null
          requires_followup: boolean
          resolution_text: string
          resolution_title: string
          vendor_name: string | null
          vote_abstention_permillage: number | null
          vote_against_permillage: number | null
          vote_for_permillage: number | null
        }
        Insert: {
          agenda_item_id?: string | null
          approved?: boolean
          assembly_id: string
          created_at?: string
          due_date?: string | null
          financial_amount?: number | null
          id?: string
          raw_extraction_json?: Json | null
          requires_followup?: boolean
          resolution_text: string
          resolution_title: string
          vendor_name?: string | null
          vote_abstention_permillage?: number | null
          vote_against_permillage?: number | null
          vote_for_permillage?: number | null
        }
        Update: {
          agenda_item_id?: string | null
          approved?: boolean
          assembly_id?: string
          created_at?: string
          due_date?: string | null
          financial_amount?: number | null
          id?: string
          raw_extraction_json?: Json | null
          requires_followup?: boolean
          resolution_text?: string
          resolution_title?: string
          vendor_name?: string | null
          vote_abstention_permillage?: number | null
          vote_against_permillage?: number | null
          vote_for_permillage?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "assembly_resolutions_agenda_item_id_fkey"
            columns: ["agenda_item_id"]
            isOneToOne: false
            referencedRelation: "assembly_agenda_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assembly_resolutions_assembly_id_fkey"
            columns: ["assembly_id"]
            isOneToOne: false
            referencedRelation: "assemblies"
            referencedColumns: ["id"]
          },
        ]
      }
      assembly_transcript_segments: {
        Row: {
          assembly_id: string
          audio_job_id: string
          confidence: number | null
          created_at: string
          end_ms: number
          id: string
          raw_json: Json | null
          speaker_label: string | null
          speaker_name: string | null
          speaker_role: string | null
          start_ms: number
          text: string
        }
        Insert: {
          assembly_id: string
          audio_job_id: string
          confidence?: number | null
          created_at?: string
          end_ms: number
          id?: string
          raw_json?: Json | null
          speaker_label?: string | null
          speaker_name?: string | null
          speaker_role?: string | null
          start_ms: number
          text: string
        }
        Update: {
          assembly_id?: string
          audio_job_id?: string
          confidence?: number | null
          created_at?: string
          end_ms?: number
          id?: string
          raw_json?: Json | null
          speaker_label?: string | null
          speaker_name?: string | null
          speaker_role?: string | null
          start_ms?: number
          text?: string
        }
        Relationships: [
          {
            foreignKeyName: "assembly_transcript_segments_assembly_id_fkey"
            columns: ["assembly_id"]
            isOneToOne: false
            referencedRelation: "assemblies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assembly_transcript_segments_audio_job_id_fkey"
            columns: ["audio_job_id"]
            isOneToOne: false
            referencedRelation: "assembly_audio_jobs"
            referencedColumns: ["id"]
          },
        ]
      }
      assistance_photos: {
        Row: {
          assistance_id: string
          caption: string | null
          created_at: string
          file_url: string
          id: string
          photo_type: string
          uploaded_by: string | null
          uploaded_by_supplier: string | null
        }
        Insert: {
          assistance_id: string
          caption?: string | null
          created_at?: string
          file_url: string
          id?: string
          photo_type: string
          uploaded_by?: string | null
          uploaded_by_supplier?: string | null
        }
        Update: {
          assistance_id?: string
          caption?: string | null
          created_at?: string
          file_url?: string
          id?: string
          photo_type?: string
          uploaded_by?: string | null
          uploaded_by_supplier?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "assistance_photos_assistance_id_fkey"
            columns: ["assistance_id"]
            isOneToOne: false
            referencedRelation: "assistances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assistance_photos_uploaded_by_supplier_fkey"
            columns: ["uploaded_by_supplier"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      assistance_progress: {
        Row: {
          assistance_id: string
          created_at: string
          description: string | null
          id: string
          metadata: Json | null
          photo_urls: string[] | null
          progress_type: string
          supplier_id: string | null
          title: string | null
          updated_at: string
        }
        Insert: {
          assistance_id: string
          created_at?: string
          description?: string | null
          id?: string
          metadata?: Json | null
          photo_urls?: string[] | null
          progress_type: string
          supplier_id?: string | null
          title?: string | null
          updated_at?: string
        }
        Update: {
          assistance_id?: string
          created_at?: string
          description?: string | null
          id?: string
          metadata?: Json | null
          photo_urls?: string[] | null
          progress_type?: string
          supplier_id?: string | null
          title?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "assistance_progress_assistance_id_fkey"
            columns: ["assistance_id"]
            isOneToOne: false
            referencedRelation: "assistances"
            referencedColumns: ["id"]
          },
        ]
      }
      assistances: {
        Row: {
          actual_end_date: string | null
          actual_start_date: string | null
          admin_notes: string | null
          assigned_supplier_id: string | null
          assistance_number: number
          building_id: string
          completed_date: string | null
          completion_photos_required: boolean | null
          created_at: string
          created_by: string | null
          deadline_response: string | null
          description: string | null
          escalated_at: string | null
          estimated_cost: number | null
          estimated_duration_hours: number | null
          expected_completion_date: string | null
          final_cost: number | null
          follow_up_count: number | null
          id: string
          idempotency_key: string | null
          idempotency_key_expires_at: string | null
          intervention_type_id: string
          last_follow_up_sent: string | null
          last_quotation_follow_up_sent: string | null
          last_work_reminder_sent: string | null
          priority: Database["public"]["Enums"]["assistance_priority"]
          progress_notes: string | null
          quotation_deadline: string | null
          quotation_follow_up_count: number | null
          quotation_requested_at: string | null
          requires_quotation: boolean | null
          requires_validation: boolean | null
          response_deadline: string | null
          scheduled_date: string | null
          scheduled_end_date: string | null
          scheduled_start_date: string | null
          source: string | null
          status: Database["public"]["Enums"]["assistance_status"]
          supplier_notes: string | null
          title: string
          updated_at: string
          validated_at: string | null
          validated_by: string | null
          work_reminder_count: number | null
        }
        Insert: {
          actual_end_date?: string | null
          actual_start_date?: string | null
          admin_notes?: string | null
          assigned_supplier_id?: string | null
          assistance_number: number
          building_id: string
          completed_date?: string | null
          completion_photos_required?: boolean | null
          created_at?: string
          created_by?: string | null
          deadline_response?: string | null
          description?: string | null
          escalated_at?: string | null
          estimated_cost?: number | null
          estimated_duration_hours?: number | null
          expected_completion_date?: string | null
          final_cost?: number | null
          follow_up_count?: number | null
          id?: string
          idempotency_key?: string | null
          idempotency_key_expires_at?: string | null
          intervention_type_id: string
          last_follow_up_sent?: string | null
          last_quotation_follow_up_sent?: string | null
          last_work_reminder_sent?: string | null
          priority?: Database["public"]["Enums"]["assistance_priority"]
          progress_notes?: string | null
          quotation_deadline?: string | null
          quotation_follow_up_count?: number | null
          quotation_requested_at?: string | null
          requires_quotation?: boolean | null
          requires_validation?: boolean | null
          response_deadline?: string | null
          scheduled_date?: string | null
          scheduled_end_date?: string | null
          scheduled_start_date?: string | null
          source?: string | null
          status?: Database["public"]["Enums"]["assistance_status"]
          supplier_notes?: string | null
          title: string
          updated_at?: string
          validated_at?: string | null
          validated_by?: string | null
          work_reminder_count?: number | null
        }
        Update: {
          actual_end_date?: string | null
          actual_start_date?: string | null
          admin_notes?: string | null
          assigned_supplier_id?: string | null
          assistance_number?: number
          building_id?: string
          completed_date?: string | null
          completion_photos_required?: boolean | null
          created_at?: string
          created_by?: string | null
          deadline_response?: string | null
          description?: string | null
          escalated_at?: string | null
          estimated_cost?: number | null
          estimated_duration_hours?: number | null
          expected_completion_date?: string | null
          final_cost?: number | null
          follow_up_count?: number | null
          id?: string
          idempotency_key?: string | null
          idempotency_key_expires_at?: string | null
          intervention_type_id?: string
          last_follow_up_sent?: string | null
          last_quotation_follow_up_sent?: string | null
          last_work_reminder_sent?: string | null
          priority?: Database["public"]["Enums"]["assistance_priority"]
          progress_notes?: string | null
          quotation_deadline?: string | null
          quotation_follow_up_count?: number | null
          quotation_requested_at?: string | null
          requires_quotation?: boolean | null
          requires_validation?: boolean | null
          response_deadline?: string | null
          scheduled_date?: string | null
          scheduled_end_date?: string | null
          scheduled_start_date?: string | null
          source?: string | null
          status?: Database["public"]["Enums"]["assistance_status"]
          supplier_notes?: string | null
          title?: string
          updated_at?: string
          validated_at?: string | null
          validated_by?: string | null
          work_reminder_count?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "assistances_assigned_supplier_id_fkey"
            columns: ["assigned_supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assistances_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "building_inspection_status"
            referencedColumns: ["building_id"]
          },
          {
            foreignKeyName: "assistances_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "building_insurance_status"
            referencedColumns: ["building_id"]
          },
          {
            foreignKeyName: "assistances_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "buildings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "assistances_intervention_type_id_fkey"
            columns: ["intervention_type_id"]
            isOneToOne: false
            referencedRelation: "intervention_types"
            referencedColumns: ["id"]
          },
        ]
      }
      building_administrators: {
        Row: {
          building_id: string
          created_at: string
          display_order: number
          email: string | null
          floor: string | null
          id: string
          is_primary: boolean
          name: string
          notes: string | null
          phone: string | null
          role: string | null
          updated_at: string
        }
        Insert: {
          building_id: string
          created_at?: string
          display_order?: number
          email?: string | null
          floor?: string | null
          id?: string
          is_primary?: boolean
          name: string
          notes?: string | null
          phone?: string | null
          role?: string | null
          updated_at?: string
        }
        Update: {
          building_id?: string
          created_at?: string
          display_order?: number
          email?: string | null
          floor?: string | null
          id?: string
          is_primary?: boolean
          name?: string
          notes?: string | null
          phone?: string | null
          role?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "building_administrators_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "building_inspection_status"
            referencedColumns: ["building_id"]
          },
          {
            foreignKeyName: "building_administrators_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "building_insurance_status"
            referencedColumns: ["building_id"]
          },
          {
            foreignKeyName: "building_administrators_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "buildings"
            referencedColumns: ["id"]
          },
        ]
      }
      building_documents: {
        Row: {
          building_id: string
          category: string
          created_at: string
          description: string | null
          document_date: string | null
          file_name: string
          file_path: string
          file_size: number | null
          id: string
          mime_type: string | null
          title: string
          updated_at: string
          uploaded_by: string | null
        }
        Insert: {
          building_id: string
          category?: string
          created_at?: string
          description?: string | null
          document_date?: string | null
          file_name: string
          file_path: string
          file_size?: number | null
          id?: string
          mime_type?: string | null
          title: string
          updated_at?: string
          uploaded_by?: string | null
        }
        Update: {
          building_id?: string
          category?: string
          created_at?: string
          description?: string | null
          document_date?: string | null
          file_name?: string
          file_path?: string
          file_size?: number | null
          id?: string
          mime_type?: string | null
          title?: string
          updated_at?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "building_documents_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "building_inspection_status"
            referencedColumns: ["building_id"]
          },
          {
            foreignKeyName: "building_documents_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "building_insurance_status"
            referencedColumns: ["building_id"]
          },
          {
            foreignKeyName: "building_documents_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "buildings"
            referencedColumns: ["id"]
          },
        ]
      }
      building_fractions: {
        Row: {
          building_id: string
          created_at: string
          display_order: number
          id: string
          label: string
          notes: string | null
          permillage: number | null
          updated_at: string
        }
        Insert: {
          building_id: string
          created_at?: string
          display_order?: number
          id?: string
          label: string
          notes?: string | null
          permillage?: number | null
          updated_at?: string
        }
        Update: {
          building_id?: string
          created_at?: string
          display_order?: number
          id?: string
          label?: string
          notes?: string | null
          permillage?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "building_fractions_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "building_inspection_status"
            referencedColumns: ["building_id"]
          },
          {
            foreignKeyName: "building_fractions_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "building_insurance_status"
            referencedColumns: ["building_id"]
          },
          {
            foreignKeyName: "building_fractions_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "buildings"
            referencedColumns: ["id"]
          },
        ]
      }
      building_inspections: {
        Row: {
          building_id: string
          category_id: string
          certificate_url: string | null
          company_contact: string | null
          company_email: string | null
          company_name: string | null
          created_at: string
          created_by: string | null
          id: string
          inspection_date: string | null
          maintenance_type: string | null
          next_due_date: string | null
          notes: string | null
          result: string
          updated_at: string
        }
        Insert: {
          building_id: string
          category_id: string
          certificate_url?: string | null
          company_contact?: string | null
          company_email?: string | null
          company_name?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          inspection_date?: string | null
          maintenance_type?: string | null
          next_due_date?: string | null
          notes?: string | null
          result?: string
          updated_at?: string
        }
        Update: {
          building_id?: string
          category_id?: string
          certificate_url?: string | null
          company_contact?: string | null
          company_email?: string | null
          company_name?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          inspection_date?: string | null
          maintenance_type?: string | null
          next_due_date?: string | null
          notes?: string | null
          result?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "building_inspections_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "building_inspection_status"
            referencedColumns: ["building_id"]
          },
          {
            foreignKeyName: "building_inspections_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "building_insurance_status"
            referencedColumns: ["building_id"]
          },
          {
            foreignKeyName: "building_inspections_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "buildings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "building_inspections_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "building_inspection_status"
            referencedColumns: ["category_id"]
          },
          {
            foreignKeyName: "building_inspections_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "inspection_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      building_insurances: {
        Row: {
          broker: string | null
          building_id: string
          contact: string | null
          coverage_type: string
          created_at: string
          created_by: string | null
          fractions_included: string | null
          id: string
          insurer: string | null
          notes: string | null
          observations: string | null
          policy_number: string | null
          policy_path: string | null
          renewal_date: string | null
          updated_at: string
        }
        Insert: {
          broker?: string | null
          building_id: string
          contact?: string | null
          coverage_type?: string
          created_at?: string
          created_by?: string | null
          fractions_included?: string | null
          id?: string
          insurer?: string | null
          notes?: string | null
          observations?: string | null
          policy_number?: string | null
          policy_path?: string | null
          renewal_date?: string | null
          updated_at?: string
        }
        Update: {
          broker?: string | null
          building_id?: string
          contact?: string | null
          coverage_type?: string
          created_at?: string
          created_by?: string | null
          fractions_included?: string | null
          id?: string
          insurer?: string | null
          notes?: string | null
          observations?: string | null
          policy_number?: string | null
          policy_path?: string | null
          renewal_date?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "building_insurances_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "building_inspection_status"
            referencedColumns: ["building_id"]
          },
          {
            foreignKeyName: "building_insurances_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "building_insurance_status"
            referencedColumns: ["building_id"]
          },
          {
            foreignKeyName: "building_insurances_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "buildings"
            referencedColumns: ["id"]
          },
        ]
      }
      buildings: {
        Row: {
          address: string | null
          admin_notes: string | null
          cadastral_code: string | null
          code: string | null
          created_at: string
          elevator_count: number
          elevator_supplier_id: string | null
          id: string
          is_active: boolean
          name: string
          nif: string | null
          updated_at: string
        }
        Insert: {
          address?: string | null
          admin_notes?: string | null
          cadastral_code?: string | null
          code?: string | null
          created_at?: string
          elevator_count?: number
          elevator_supplier_id?: string | null
          id?: string
          is_active?: boolean
          name: string
          nif?: string | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          admin_notes?: string | null
          cadastral_code?: string | null
          code?: string | null
          created_at?: string
          elevator_count?: number
          elevator_supplier_id?: string | null
          id?: string
          is_active?: boolean
          name?: string
          nif?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "buildings_elevator_supplier_id_fkey"
            columns: ["elevator_supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      communications_log: {
        Row: {
          assistance_id: string
          created_at: string
          id: string
          message: string
          message_type: string | null
          sender_id: string | null
          sender_type: string
        }
        Insert: {
          assistance_id: string
          created_at?: string
          id?: string
          message: string
          message_type?: string | null
          sender_id?: string | null
          sender_type: string
        }
        Update: {
          assistance_id?: string
          created_at?: string
          id?: string
          message?: string
          message_type?: string | null
          sender_id?: string | null
          sender_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "communications_log_assistance_id_fkey"
            columns: ["assistance_id"]
            isOneToOne: false
            referencedRelation: "assistances"
            referencedColumns: ["id"]
          },
        ]
      }
      condominium_contacts: {
        Row: {
          building_id: string
          created_at: string
          email: string
          first_name: string | null
          fraction: string | null
          id: string
          is_primary_contact: boolean | null
          last_name: string | null
          phone: string | null
          role: string | null
          updated_at: string
        }
        Insert: {
          building_id: string
          created_at?: string
          email: string
          first_name?: string | null
          fraction?: string | null
          id?: string
          is_primary_contact?: boolean | null
          last_name?: string | null
          phone?: string | null
          role?: string | null
          updated_at?: string
        }
        Update: {
          building_id?: string
          created_at?: string
          email?: string
          first_name?: string | null
          fraction?: string | null
          id?: string
          is_primary_contact?: boolean | null
          last_name?: string | null
          phone?: string | null
          role?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "condominium_contacts_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "building_inspection_status"
            referencedColumns: ["building_id"]
          },
          {
            foreignKeyName: "condominium_contacts_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "building_insurance_status"
            referencedColumns: ["building_id"]
          },
          {
            foreignKeyName: "condominium_contacts_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "buildings"
            referencedColumns: ["id"]
          },
        ]
      }
      email_logs: {
        Row: {
          ai_draft_status: string | null
          approved_at: string | null
          approved_by: string | null
          archived_at: string
          assistance_id: string | null
          email_content: string | null
          id: string
          idempotency_key: string | null
          idempotency_key_expires_at: string | null
          metadata: Json | null
          recipient_email: string
          sent_at: string
          status: string
          subject: string
          supplier_id: string | null
          template_used: string | null
        }
        Insert: {
          ai_draft_status?: string | null
          approved_at?: string | null
          approved_by?: string | null
          archived_at?: string
          assistance_id?: string | null
          email_content?: string | null
          id?: string
          idempotency_key?: string | null
          idempotency_key_expires_at?: string | null
          metadata?: Json | null
          recipient_email: string
          sent_at?: string
          status: string
          subject: string
          supplier_id?: string | null
          template_used?: string | null
        }
        Update: {
          ai_draft_status?: string | null
          approved_at?: string | null
          approved_by?: string | null
          archived_at?: string
          assistance_id?: string | null
          email_content?: string | null
          id?: string
          idempotency_key?: string | null
          idempotency_key_expires_at?: string | null
          metadata?: Json | null
          recipient_email?: string
          sent_at?: string
          status?: string
          subject?: string
          supplier_id?: string | null
          template_used?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "email_logs_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_logs_assistance_id_fkey"
            columns: ["assistance_id"]
            isOneToOne: false
            referencedRelation: "assistances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_logs_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      email_pendencies: {
        Row: {
          assigned_to: string | null
          assistance_id: string | null
          building_id: string
          created_at: string
          created_by: string | null
          description: string | null
          due_date: string | null
          email_sent_at: string | null
          id: string
          last_activity_at: string
          priority: Database["public"]["Enums"]["assistance_priority"]
          status: Database["public"]["Enums"]["pendency_status"]
          subject: string | null
          supplier_id: string | null
          title: string
          updated_at: string
        }
        Insert: {
          assigned_to?: string | null
          assistance_id?: string | null
          building_id: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          email_sent_at?: string | null
          id?: string
          last_activity_at?: string
          priority?: Database["public"]["Enums"]["assistance_priority"]
          status?: Database["public"]["Enums"]["pendency_status"]
          subject?: string | null
          supplier_id?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          assigned_to?: string | null
          assistance_id?: string | null
          building_id?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          email_sent_at?: string | null
          id?: string
          last_activity_at?: string
          priority?: Database["public"]["Enums"]["assistance_priority"]
          status?: Database["public"]["Enums"]["pendency_status"]
          subject?: string | null
          supplier_id?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_pendencies_assistance_id_fkey"
            columns: ["assistance_id"]
            isOneToOne: false
            referencedRelation: "assistances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_pendencies_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "building_inspection_status"
            referencedColumns: ["building_id"]
          },
          {
            foreignKeyName: "email_pendencies_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "building_insurance_status"
            referencedColumns: ["building_id"]
          },
          {
            foreignKeyName: "email_pendencies_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "buildings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "email_pendencies_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      email_pendency_attachments: {
        Row: {
          created_at: string
          description: string | null
          file_name: string
          file_path: string
          file_size: number | null
          id: string
          kind: string
          mime_type: string | null
          pendency_id: string
          uploaded_by: string | null
        }
        Insert: {
          created_at?: string
          description?: string | null
          file_name: string
          file_path: string
          file_size?: number | null
          id?: string
          kind?: string
          mime_type?: string | null
          pendency_id: string
          uploaded_by?: string | null
        }
        Update: {
          created_at?: string
          description?: string | null
          file_name?: string
          file_path?: string
          file_size?: number | null
          id?: string
          kind?: string
          mime_type?: string | null
          pendency_id?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "email_pendency_attachments_pendency_id_fkey"
            columns: ["pendency_id"]
            isOneToOne: false
            referencedRelation: "email_pendencies"
            referencedColumns: ["id"]
          },
        ]
      }
      email_pendency_notes: {
        Row: {
          author_id: string | null
          body: string
          created_at: string
          id: string
          metadata: Json | null
          note_type: string
          pendency_id: string
        }
        Insert: {
          author_id?: string | null
          body: string
          created_at?: string
          id?: string
          metadata?: Json | null
          note_type?: string
          pendency_id: string
        }
        Update: {
          author_id?: string | null
          body?: string
          created_at?: string
          id?: string
          metadata?: Json | null
          note_type?: string
          pendency_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_pendency_notes_pendency_id_fkey"
            columns: ["pendency_id"]
            isOneToOne: false
            referencedRelation: "email_pendencies"
            referencedColumns: ["id"]
          },
        ]
      }
      email_unsubscribes: {
        Row: {
          created_at: string
          email: string
          id: string
          source: string | null
          token: string
          unsubscribed_at: string | null
          updated_at: string
        }
        Insert: {
          created_at?: string
          email: string
          id?: string
          source?: string | null
          token: string
          unsubscribed_at?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          source?: string | null
          token?: string
          unsubscribed_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      follow_up_schedules: {
        Row: {
          assistance_id: string
          attempt_count: number
          created_at: string
          follow_up_type: string
          id: string
          max_attempts: number
          metadata: Json | null
          next_attempt_at: string | null
          priority: Database["public"]["Enums"]["assistance_priority"]
          scheduled_for: string
          sent_at: string | null
          status: string
          supplier_id: string | null
          updated_at: string
        }
        Insert: {
          assistance_id: string
          attempt_count?: number
          created_at?: string
          follow_up_type: string
          id?: string
          max_attempts?: number
          metadata?: Json | null
          next_attempt_at?: string | null
          priority?: Database["public"]["Enums"]["assistance_priority"]
          scheduled_for: string
          sent_at?: string | null
          status?: string
          supplier_id?: string | null
          updated_at?: string
        }
        Update: {
          assistance_id?: string
          attempt_count?: number
          created_at?: string
          follow_up_type?: string
          id?: string
          max_attempts?: number
          metadata?: Json | null
          next_attempt_at?: string | null
          priority?: Database["public"]["Enums"]["assistance_priority"]
          scheduled_for?: string
          sent_at?: string | null
          status?: string
          supplier_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "follow_up_schedules_assistance_id_fkey"
            columns: ["assistance_id"]
            isOneToOne: false
            referencedRelation: "assistances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "follow_up_schedules_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      inspection_alerts_log: {
        Row: {
          alert_date: string
          alert_type: string
          building_id: string | null
          category_id: string | null
          id: string
          inspection_id: string | null
          metadata: Json | null
          recipient_email: string
          sent_at: string
        }
        Insert: {
          alert_date?: string
          alert_type: string
          building_id?: string | null
          category_id?: string | null
          id?: string
          inspection_id?: string | null
          metadata?: Json | null
          recipient_email: string
          sent_at?: string
        }
        Update: {
          alert_date?: string
          alert_type?: string
          building_id?: string | null
          category_id?: string | null
          id?: string
          inspection_id?: string | null
          metadata?: Json | null
          recipient_email?: string
          sent_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "inspection_alerts_log_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "building_inspection_status"
            referencedColumns: ["building_id"]
          },
          {
            foreignKeyName: "inspection_alerts_log_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "building_insurance_status"
            referencedColumns: ["building_id"]
          },
          {
            foreignKeyName: "inspection_alerts_log_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "buildings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inspection_alerts_log_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "building_inspection_status"
            referencedColumns: ["category_id"]
          },
          {
            foreignKeyName: "inspection_alerts_log_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "inspection_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "inspection_alerts_log_inspection_id_fkey"
            columns: ["inspection_id"]
            isOneToOne: false
            referencedRelation: "building_inspection_status"
            referencedColumns: ["inspection_id"]
          },
          {
            foreignKeyName: "inspection_alerts_log_inspection_id_fkey"
            columns: ["inspection_id"]
            isOneToOne: false
            referencedRelation: "building_inspections"
            referencedColumns: ["id"]
          },
        ]
      }
      inspection_categories: {
        Row: {
          alert_days: number[]
          color: string
          created_at: string
          description: string | null
          display_order: number
          icon: string
          id: string
          is_active: boolean
          key: string
          label: string
          legal_reference: string | null
          updated_at: string
          validity_years: number
        }
        Insert: {
          alert_days?: number[]
          color?: string
          created_at?: string
          description?: string | null
          display_order?: number
          icon?: string
          id?: string
          is_active?: boolean
          key: string
          label: string
          legal_reference?: string | null
          updated_at?: string
          validity_years?: number
        }
        Update: {
          alert_days?: number[]
          color?: string
          created_at?: string
          description?: string | null
          display_order?: number
          icon?: string
          id?: string
          is_active?: boolean
          key?: string
          label?: string
          legal_reference?: string | null
          updated_at?: string
          validity_years?: number
        }
        Relationships: []
      }
      insurance_alerts_log: {
        Row: {
          alert_date: string
          alert_type: string
          building_id: string | null
          id: string
          insurance_id: string | null
          metadata: Json | null
          recipient_email: string
          sent_at: string
        }
        Insert: {
          alert_date?: string
          alert_type: string
          building_id?: string | null
          id?: string
          insurance_id?: string | null
          metadata?: Json | null
          recipient_email: string
          sent_at?: string
        }
        Update: {
          alert_date?: string
          alert_type?: string
          building_id?: string | null
          id?: string
          insurance_id?: string | null
          metadata?: Json | null
          recipient_email?: string
          sent_at?: string
        }
        Relationships: []
      }
      insurance_claim_attachments: {
        Row: {
          claim_id: string
          created_at: string
          description: string | null
          file_name: string
          file_path: string
          file_size: number | null
          id: string
          kind: string
          mime_type: string | null
          uploaded_by: string | null
        }
        Insert: {
          claim_id: string
          created_at?: string
          description?: string | null
          file_name: string
          file_path: string
          file_size?: number | null
          id?: string
          kind?: string
          mime_type?: string | null
          uploaded_by?: string | null
        }
        Update: {
          claim_id?: string
          created_at?: string
          description?: string | null
          file_name?: string
          file_path?: string
          file_size?: number | null
          id?: string
          kind?: string
          mime_type?: string | null
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "insurance_claim_attachments_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "insurance_claims"
            referencedColumns: ["id"]
          },
        ]
      }
      insurance_claim_notes: {
        Row: {
          author_id: string | null
          body: string
          claim_id: string
          created_at: string
          id: string
        }
        Insert: {
          author_id?: string | null
          body: string
          claim_id: string
          created_at?: string
          id?: string
        }
        Update: {
          author_id?: string | null
          body?: string
          claim_id?: string
          created_at?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "insurance_claim_notes_claim_id_fkey"
            columns: ["claim_id"]
            isOneToOne: false
            referencedRelation: "insurance_claims"
            referencedColumns: ["id"]
          },
        ]
      }
      insurance_claims: {
        Row: {
          assistance_id: string | null
          building_id: string
          claim_number: string
          created_at: string
          created_by: string | null
          damage_location: string | null
          description: string
          estimated_amount: number | null
          final_amount: number | null
          id: string
          insurance_id: string | null
          insurer_claim_ref: string | null
          insurer_contact: string | null
          notes: string | null
          occurrence_date: string | null
          reported_date: string | null
          status: Database["public"]["Enums"]["insurance_claim_status"]
          updated_at: string
        }
        Insert: {
          assistance_id?: string | null
          building_id: string
          claim_number: string
          created_at?: string
          created_by?: string | null
          damage_location?: string | null
          description: string
          estimated_amount?: number | null
          final_amount?: number | null
          id?: string
          insurance_id?: string | null
          insurer_claim_ref?: string | null
          insurer_contact?: string | null
          notes?: string | null
          occurrence_date?: string | null
          reported_date?: string | null
          status?: Database["public"]["Enums"]["insurance_claim_status"]
          updated_at?: string
        }
        Update: {
          assistance_id?: string | null
          building_id?: string
          claim_number?: string
          created_at?: string
          created_by?: string | null
          damage_location?: string | null
          description?: string
          estimated_amount?: number | null
          final_amount?: number | null
          id?: string
          insurance_id?: string | null
          insurer_claim_ref?: string | null
          insurer_contact?: string | null
          notes?: string | null
          occurrence_date?: string | null
          reported_date?: string | null
          status?: Database["public"]["Enums"]["insurance_claim_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "insurance_claims_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "building_inspection_status"
            referencedColumns: ["building_id"]
          },
          {
            foreignKeyName: "insurance_claims_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "building_insurance_status"
            referencedColumns: ["building_id"]
          },
          {
            foreignKeyName: "insurance_claims_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "buildings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "insurance_claims_insurance_id_fkey"
            columns: ["insurance_id"]
            isOneToOne: false
            referencedRelation: "building_insurance_status"
            referencedColumns: ["insurance_id"]
          },
          {
            foreignKeyName: "insurance_claims_insurance_id_fkey"
            columns: ["insurance_id"]
            isOneToOne: false
            referencedRelation: "building_insurances"
            referencedColumns: ["id"]
          },
        ]
      }
      insurance_fraction_status: {
        Row: {
          created_at: string
          fraction_id: string
          id: string
          insurance_id: string
          notes: string | null
          status: string
        }
        Insert: {
          created_at?: string
          fraction_id: string
          id?: string
          insurance_id: string
          notes?: string | null
          status?: string
        }
        Update: {
          created_at?: string
          fraction_id?: string
          id?: string
          insurance_id?: string
          notes?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "insurance_fraction_status_fraction_id_fkey"
            columns: ["fraction_id"]
            isOneToOne: false
            referencedRelation: "building_fractions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "insurance_fraction_status_insurance_id_fkey"
            columns: ["insurance_id"]
            isOneToOne: false
            referencedRelation: "building_insurance_status"
            referencedColumns: ["insurance_id"]
          },
          {
            foreignKeyName: "insurance_fraction_status_insurance_id_fkey"
            columns: ["insurance_id"]
            isOneToOne: false
            referencedRelation: "building_insurances"
            referencedColumns: ["id"]
          },
        ]
      }
      intervention_types: {
        Row: {
          category: string | null
          created_at: string
          description: string | null
          id: string
          name: string
          urgency_level: Database["public"]["Enums"]["assistance_priority"]
        }
        Insert: {
          category?: string | null
          created_at?: string
          description?: string | null
          id?: string
          name: string
          urgency_level?: Database["public"]["Enums"]["assistance_priority"]
        }
        Update: {
          category?: string | null
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          urgency_level?: Database["public"]["Enums"]["assistance_priority"]
        }
        Relationships: []
      }
      key_handovers: {
        Row: {
          assistance_id: string | null
          building_id: string
          company_name: string | null
          created_at: string
          created_by: string | null
          id: string
          notes: string | null
          picked_up_at: string
          picked_up_by_name: string
          picked_up_by_phone: string | null
          picked_up_collaborator: string | null
          purpose: string | null
          returned_at: string | null
          returned_by_name: string | null
          returned_collaborator: string | null
          supplier_id: string | null
          updated_at: string
        }
        Insert: {
          assistance_id?: string | null
          building_id: string
          company_name?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          picked_up_at?: string
          picked_up_by_name: string
          picked_up_by_phone?: string | null
          picked_up_collaborator?: string | null
          purpose?: string | null
          returned_at?: string | null
          returned_by_name?: string | null
          returned_collaborator?: string | null
          supplier_id?: string | null
          updated_at?: string
        }
        Update: {
          assistance_id?: string | null
          building_id?: string
          company_name?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          notes?: string | null
          picked_up_at?: string
          picked_up_by_name?: string
          picked_up_by_phone?: string | null
          picked_up_collaborator?: string | null
          purpose?: string | null
          returned_at?: string | null
          returned_by_name?: string | null
          returned_collaborator?: string | null
          supplier_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "key_handovers_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "building_inspection_status"
            referencedColumns: ["building_id"]
          },
          {
            foreignKeyName: "key_handovers_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "building_insurance_status"
            referencedColumns: ["building_id"]
          },
          {
            foreignKeyName: "key_handovers_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "buildings"
            referencedColumns: ["id"]
          },
        ]
      }
      knowledge_articles: {
        Row: {
          building_id: string | null
          category: string
          content: string
          created_at: string
          created_by: string | null
          id: string
          is_global: boolean | null
          is_published: boolean | null
          metadata: Json | null
          subcategory: string | null
          tags: string[] | null
          title: string
          updated_at: string
        }
        Insert: {
          building_id?: string | null
          category: string
          content: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_global?: boolean | null
          is_published?: boolean | null
          metadata?: Json | null
          subcategory?: string | null
          tags?: string[] | null
          title: string
          updated_at?: string
        }
        Update: {
          building_id?: string | null
          category?: string
          content?: string
          created_at?: string
          created_by?: string | null
          id?: string
          is_global?: boolean | null
          is_published?: boolean | null
          metadata?: Json | null
          subcategory?: string | null
          tags?: string[] | null
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "knowledge_articles_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "building_inspection_status"
            referencedColumns: ["building_id"]
          },
          {
            foreignKeyName: "knowledge_articles_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "building_insurance_status"
            referencedColumns: ["building_id"]
          },
          {
            foreignKeyName: "knowledge_articles_building_id_fkey"
            columns: ["building_id"]
            isOneToOne: false
            referencedRelation: "buildings"
            referencedColumns: ["id"]
          },
        ]
      }
      magic_code_attempts: {
        Row: {
          attempt_time: string | null
          id: string
          ip_address: unknown
          magic_code: string | null
          success: boolean | null
        }
        Insert: {
          attempt_time?: string | null
          id?: string
          ip_address?: unknown
          magic_code?: string | null
          success?: boolean | null
        }
        Update: {
          attempt_time?: string | null
          id?: string
          ip_address?: unknown
          magic_code?: string | null
          success?: boolean | null
        }
        Relationships: []
      }
      mcp_health_checks: {
        Row: {
          checked_at: string
          error: string | null
          http_status: number | null
          id: string
          latency_ms: number | null
          response_size: number | null
          run_id: string | null
          status: string
          tool_name: string
        }
        Insert: {
          checked_at?: string
          error?: string | null
          http_status?: number | null
          id?: string
          latency_ms?: number | null
          response_size?: number | null
          run_id?: string | null
          status: string
          tool_name: string
        }
        Update: {
          checked_at?: string
          error?: string | null
          http_status?: number | null
          id?: string
          latency_ms?: number | null
          response_size?: number | null
          run_id?: string | null
          status?: string
          tool_name?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          assistance_id: string
          created_at: string
          id: string
          metadata: Json | null
          notification_type: string
          priority: string
          reminder_count: number | null
          scheduled_for: string
          sent_at: string | null
          status: string
          supplier_id: string | null
          updated_at: string
        }
        Insert: {
          assistance_id: string
          created_at?: string
          id?: string
          metadata?: Json | null
          notification_type: string
          priority: string
          reminder_count?: number | null
          scheduled_for: string
          sent_at?: string | null
          status?: string
          supplier_id?: string | null
          updated_at?: string
        }
        Update: {
          assistance_id?: string
          created_at?: string
          id?: string
          metadata?: Json | null
          notification_type?: string
          priority?: string
          reminder_count?: number | null
          scheduled_for?: string
          sent_at?: string | null
          status?: string
          supplier_id?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      pendency_reminders: {
        Row: {
          attempt_count: number
          created_at: string
          created_by: string | null
          id: string
          max_attempts: number
          metadata: Json | null
          note: string | null
          pendency_id: string
          reminder_type: string
          scheduled_for: string
          sent_at: string | null
          status: string
          updated_at: string
        }
        Insert: {
          attempt_count?: number
          created_at?: string
          created_by?: string | null
          id?: string
          max_attempts?: number
          metadata?: Json | null
          note?: string | null
          pendency_id: string
          reminder_type?: string
          scheduled_for: string
          sent_at?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          attempt_count?: number
          created_at?: string
          created_by?: string | null
          id?: string
          max_attempts?: number
          metadata?: Json | null
          note?: string | null
          pendency_id?: string
          reminder_type?: string
          scheduled_for?: string
          sent_at?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "pendency_reminders_pendency_id_fkey"
            columns: ["pendency_id"]
            isOneToOne: false
            referencedRelation: "email_pendencies"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          first_name: string | null
          id: string
          last_name: string | null
          phone: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          first_name?: string | null
          id?: string
          last_name?: string | null
          phone?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          first_name?: string | null
          id?: string
          last_name?: string | null
          phone?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      quotations: {
        Row: {
          amount: number
          approved_at: string | null
          approved_by: string | null
          assistance_id: string
          created_at: string
          description: string | null
          id: string
          is_requested: boolean | null
          notes: string | null
          requested_at: string | null
          status: Database["public"]["Enums"]["quotation_status"]
          submitted_at: string | null
          supplier_id: string
          validity_days: number | null
        }
        Insert: {
          amount: number
          approved_at?: string | null
          approved_by?: string | null
          assistance_id: string
          created_at?: string
          description?: string | null
          id?: string
          is_requested?: boolean | null
          notes?: string | null
          requested_at?: string | null
          status?: Database["public"]["Enums"]["quotation_status"]
          submitted_at?: string | null
          supplier_id: string
          validity_days?: number | null
        }
        Update: {
          amount?: number
          approved_at?: string | null
          approved_by?: string | null
          assistance_id?: string
          created_at?: string
          description?: string | null
          id?: string
          is_requested?: boolean | null
          notes?: string | null
          requested_at?: string | null
          status?: Database["public"]["Enums"]["quotation_status"]
          submitted_at?: string | null
          supplier_id?: string
          validity_days?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "quotations_assistance_id_fkey"
            columns: ["assistance_id"]
            isOneToOne: false
            referencedRelation: "assistances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "quotations_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      rate_limits: {
        Row: {
          created_at: string
          endpoint: string
          id: string
          ip_address: unknown
          request_count: number
          window_start: string
        }
        Insert: {
          created_at?: string
          endpoint: string
          id?: string
          ip_address: unknown
          request_count?: number
          window_start?: string
        }
        Update: {
          created_at?: string
          endpoint?: string
          id?: string
          ip_address?: unknown
          request_count?: number
          window_start?: string
        }
        Relationships: []
      }
      security_events: {
        Row: {
          created_at: string
          details: Json | null
          event_type: string
          id: string
          ip_address: unknown
          severity: string
          user_agent: string | null
          user_id: string | null
        }
        Insert: {
          created_at?: string
          details?: Json | null
          event_type: string
          id?: string
          ip_address?: unknown
          severity?: string
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          details?: Json | null
          event_type?: string
          id?: string
          ip_address?: unknown
          severity?: string
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      supplier_access_log: {
        Row: {
          action: string
          created_at: string
          id: string
          ip_address: unknown
          magic_code: string
          metadata: Json | null
          success: boolean | null
          supplier_id: string | null
          user_agent: string | null
        }
        Insert: {
          action: string
          created_at?: string
          id?: string
          ip_address?: unknown
          magic_code: string
          metadata?: Json | null
          success?: boolean | null
          supplier_id?: string | null
          user_agent?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          id?: string
          ip_address?: unknown
          magic_code?: string
          metadata?: Json | null
          success?: boolean | null
          supplier_id?: string | null
          user_agent?: string | null
        }
        Relationships: []
      }
      supplier_magic_codes: {
        Row: {
          access_count: number | null
          assistance_id: string | null
          created_at: string
          expires_at: string
          id: string
          is_used: boolean
          last_used_at: string | null
          magic_code: string
          session_expires_at: string | null
          supplier_id: string
        }
        Insert: {
          access_count?: number | null
          assistance_id?: string | null
          created_at?: string
          expires_at: string
          id?: string
          is_used?: boolean
          last_used_at?: string | null
          magic_code: string
          session_expires_at?: string | null
          supplier_id: string
        }
        Update: {
          access_count?: number | null
          assistance_id?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          is_used?: boolean
          last_used_at?: string | null
          magic_code?: string
          session_expires_at?: string | null
          supplier_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "supplier_magic_codes_assistance_id_fkey"
            columns: ["assistance_id"]
            isOneToOne: false
            referencedRelation: "assistances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_magic_codes_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      supplier_responses: {
        Row: {
          assistance_id: string
          created_at: string
          decline_reason: string | null
          estimated_completion_date: string | null
          estimated_duration_hours: number | null
          id: string
          notes: string | null
          response_comments: string | null
          response_date: string | null
          response_type: string
          scheduled_end_date: string | null
          scheduled_start_date: string | null
          supplier_id: string
          updated_at: string
        }
        Insert: {
          assistance_id: string
          created_at?: string
          decline_reason?: string | null
          estimated_completion_date?: string | null
          estimated_duration_hours?: number | null
          id?: string
          notes?: string | null
          response_comments?: string | null
          response_date?: string | null
          response_type: string
          scheduled_end_date?: string | null
          scheduled_start_date?: string | null
          supplier_id: string
          updated_at?: string
        }
        Update: {
          assistance_id?: string
          created_at?: string
          decline_reason?: string | null
          estimated_completion_date?: string | null
          estimated_duration_hours?: number | null
          id?: string
          notes?: string | null
          response_comments?: string | null
          response_date?: string | null
          response_type?: string
          scheduled_end_date?: string | null
          scheduled_start_date?: string | null
          supplier_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "supplier_responses_assistance_id_fkey"
            columns: ["assistance_id"]
            isOneToOne: false
            referencedRelation: "assistances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_responses_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      suppliers: {
        Row: {
          address: string | null
          admin_notes: string | null
          created_at: string
          email: string | null
          id: string
          is_active: boolean
          name: string
          nif: string | null
          phone: string | null
          rating: number | null
          specialization: string | null
          total_jobs: number | null
          updated_at: string
        }
        Insert: {
          address?: string | null
          admin_notes?: string | null
          created_at?: string
          email?: string | null
          id?: string
          is_active?: boolean
          name: string
          nif?: string | null
          phone?: string | null
          rating?: number | null
          specialization?: string | null
          total_jobs?: number | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          admin_notes?: string | null
          created_at?: string
          email?: string | null
          id?: string
          is_active?: boolean
          name?: string
          nif?: string | null
          phone?: string | null
          rating?: number | null
          specialization?: string | null
          total_jobs?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      building_inspection_status: {
        Row: {
          building_code: string | null
          building_id: string | null
          building_name: string | null
          category_color: string | null
          category_icon: string | null
          category_id: string | null
          category_key: string | null
          category_label: string | null
          certificate_url: string | null
          company_contact: string | null
          company_email: string | null
          company_name: string | null
          days_until_due: number | null
          elevator_count: number | null
          inspection_date: string | null
          inspection_id: string | null
          maintenance_type: string | null
          next_due_date: string | null
          notes: string | null
          result: string | null
          status: string | null
          validity_years: number | null
        }
        Relationships: []
      }
      building_insurance_status: {
        Row: {
          broker: string | null
          building_code: string | null
          building_id: string | null
          building_name: string | null
          contact: string | null
          coverage_type: string | null
          days_until_renewal: number | null
          fractions_included: string | null
          insurance_id: string | null
          insurer: string | null
          observations: string | null
          policy_number: string | null
          policy_path: string | null
          renewal_date: string | null
          status: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      _caller_is_admin_or_service: { Args: never; Returns: boolean }
      assistance_needs_followup: {
        Args: { assistance_id: string }
        Returns: boolean
      }
      atualizar_estado_assistencia_por_codigo: {
        Args: {
          p_magic_code: string
          p_new_status: Database["public"]["Enums"]["assistance_status"]
          p_supplier_notes?: string
        }
        Returns: Json
      }
      auto_process_followups: { Args: never; Returns: Json }
      bytea_to_text: { Args: { data: string }; Returns: string }
      calculate_next_followup: {
        Args: {
          p_attempt_count: number
          p_base_date?: string
          p_follow_up_type: string
          p_priority: Database["public"]["Enums"]["assistance_priority"]
        }
        Returns: string
      }
      calculate_reminder_schedule: {
        Args: {
          assistance_priority: Database["public"]["Enums"]["assistance_priority"]
        }
        Returns: Json
      }
      can_complete_assistance: {
        Args: { assistance_id_param: string }
        Returns: boolean
      }
      check_magic_code_rate_limit: {
        Args: { p_ip_address: unknown; p_magic_code: string }
        Returns: Json
      }
      check_rate_limit: {
        Args: { p_ip: unknown; p_magic_code: string }
        Returns: boolean
      }
      check_supplier_dependencies: {
        Args: { p_supplier_id: string }
        Returns: Json
      }
      create_communication_via_code: {
        Args: {
          p_assistance_id: string
          p_magic_code: string
          p_message: string
          p_message_type?: string
        }
        Returns: Json
      }
      create_quotation_via_code: {
        Args: {
          p_amount: number
          p_assistance_id?: string
          p_description?: string
          p_magic_code: string
          p_notes?: string
          p_validity_days?: number
        }
        Returns: Json
      }
      create_supplier_session: {
        Args: { p_magic_code: string; p_supplier_id: string }
        Returns: Json
      }
      criar_resposta_fornecedor_por_codigo: {
        Args: {
          p_estimated_completion_date?: string
          p_estimated_duration_hours?: number
          p_magic_code: string
          p_notes?: string
          p_response_type: string
          p_scheduled_end_date?: string
          p_scheduled_start_date?: string
        }
        Returns: Json
      }
      force_delete_supplier_complete: {
        Args: { p_supplier_id: string }
        Returns: Json
      }
      generate_assistance_number: { Args: never; Returns: number }
      generate_magic_code: { Args: never; Returns: string }
      get_assistances_for_code: {
        Args: { p_magic_code: string }
        Returns: {
          actual_end_date: string
          actual_start_date: string
          building_address: string
          building_id: string
          building_name: string
          completion_photos_required: boolean
          created_at: string
          description: string
          id: string
          intervention_type_id: string
          intervention_type_name: string
          quotation_deadline: string
          quotation_requested_at: string
          requires_quotation: boolean
          requires_validation: boolean
          scheduled_end_date: string
          scheduled_start_date: string
          status: Database["public"]["Enums"]["assistance_status"]
          supplier_notes: string
          title: string
        }[]
      }
      get_basic_suppliers: {
        Args: never
        Returns: {
          id: string
          is_active: boolean
          name: string
          rating: number
          specialization: string
          total_jobs: number
        }[]
      }
      get_communications_for_code: {
        Args: { p_assistance_id: string; p_magic_code: string }
        Returns: {
          assistance_id: string
          created_at: string
          id: string
          message: string
          message_type: string
          sender_id: string
          sender_type: string
        }[]
      }
      get_followup_processing_stats: { Args: never; Returns: Json }
      get_setting_int: {
        Args: { p_default: number; p_key: string }
        Returns: number
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      http: {
        Args: { request: Database["public"]["CompositeTypes"]["http_request"] }
        Returns: Database["public"]["CompositeTypes"]["http_response"]
        SetofOptions: {
          from: "http_request"
          to: "http_response"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      http_delete:
        | {
            Args: { uri: string }
            Returns: Database["public"]["CompositeTypes"]["http_response"]
            SetofOptions: {
              from: "*"
              to: "http_response"
              isOneToOne: true
              isSetofReturn: false
            }
          }
        | {
            Args: { content: string; content_type: string; uri: string }
            Returns: Database["public"]["CompositeTypes"]["http_response"]
            SetofOptions: {
              from: "*"
              to: "http_response"
              isOneToOne: true
              isSetofReturn: false
            }
          }
      http_get:
        | {
            Args: { uri: string }
            Returns: Database["public"]["CompositeTypes"]["http_response"]
            SetofOptions: {
              from: "*"
              to: "http_response"
              isOneToOne: true
              isSetofReturn: false
            }
          }
        | {
            Args: { data: Json; uri: string }
            Returns: Database["public"]["CompositeTypes"]["http_response"]
            SetofOptions: {
              from: "*"
              to: "http_response"
              isOneToOne: true
              isSetofReturn: false
            }
          }
      http_head: {
        Args: { uri: string }
        Returns: Database["public"]["CompositeTypes"]["http_response"]
        SetofOptions: {
          from: "*"
          to: "http_response"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      http_header: {
        Args: { field: string; value: string }
        Returns: Database["public"]["CompositeTypes"]["http_header"]
        SetofOptions: {
          from: "*"
          to: "http_header"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      http_list_curlopt: {
        Args: never
        Returns: {
          curlopt: string
          value: string
        }[]
      }
      http_patch: {
        Args: { content: string; content_type: string; uri: string }
        Returns: Database["public"]["CompositeTypes"]["http_response"]
        SetofOptions: {
          from: "*"
          to: "http_response"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      http_post:
        | {
            Args: { content: string; content_type: string; uri: string }
            Returns: Database["public"]["CompositeTypes"]["http_response"]
            SetofOptions: {
              from: "*"
              to: "http_response"
              isOneToOne: true
              isSetofReturn: false
            }
          }
        | {
            Args: { data: Json; uri: string }
            Returns: Database["public"]["CompositeTypes"]["http_response"]
            SetofOptions: {
              from: "*"
              to: "http_response"
              isOneToOne: true
              isSetofReturn: false
            }
          }
      http_put: {
        Args: { content: string; content_type: string; uri: string }
        Returns: Database["public"]["CompositeTypes"]["http_response"]
        SetofOptions: {
          from: "*"
          to: "http_response"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      http_reset_curlopt: { Args: never; Returns: boolean }
      http_set_curlopt: {
        Args: { curlopt: string; value: string }
        Returns: boolean
      }
      is_admin: { Args: { _user_id: string }; Returns: boolean }
      link_code_to_latest_assistance: {
        Args: { p_magic_code: string }
        Returns: Json
      }
      log_cron_execution: {
        Args: { details?: string; job_name: string; success: boolean }
        Returns: undefined
      }
      log_security_event:
        | {
            Args: { details?: string; event_type: string; metadata?: Json }
            Returns: undefined
          }
        | {
            Args: {
              p_details?: Json
              p_event_type: string
              p_ip_address?: unknown
              p_severity?: string
              p_user_agent?: string
            }
            Returns: undefined
          }
      log_supplier_access: {
        Args: {
          p_action: string
          p_magic_code: string
          p_metadata?: Json
          p_success?: boolean
          p_supplier_id: string
        }
        Returns: undefined
      }
      magic_code_valid_days: { Args: never; Returns: number }
      mask_magic_code: { Args: { p_code: string }; Returns: string }
      process_pending_followups: { Args: never; Returns: number }
      pt_normalize_dates: { Args: { input: string }; Returns: string }
      purge_supplier_non_critical: {
        Args: { p_supplier_id: string }
        Returns: Json
      }
      safe_delete_supplier: { Args: { p_supplier_id: string }; Returns: Json }
      schedule_assistance_reminders: { Args: never; Returns: undefined }
      search_assistances_page: {
        Args: {
          p_assistance_number?: string
          p_building_id?: string
          p_date_from?: string
          p_date_to?: string
          p_elevator_only?: boolean
          p_limit?: number
          p_offset?: number
          p_priority?: string
          p_search?: string
          p_status?: string
          p_supplier_id?: string
        }
        Returns: Json
      }
      search_knowledge_articles: {
        Args: {
          filter_building_id?: string
          filter_category?: string
          filter_tags?: string[]
          result_limit?: number
          result_offset?: number
          search_query?: string
        }
        Returns: {
          building_id: string
          category: string
          content: string
          created_at: string
          created_by: string
          id: string
          is_global: boolean
          is_published: boolean
          metadata: Json
          rank: number
          subcategory: string
          tags: string[]
          title: string
          updated_at: string
        }[]
      }
      text_to_bytea: { Args: { data: string }; Returns: string }
      urlencode:
        | { Args: { data: Json }; Returns: string }
        | {
            Args: { string: string }
            Returns: {
              error: true
            } & "Could not choose the best candidate function between: public.urlencode(string => bytea), public.urlencode(string => varchar). Try renaming the parameters or the function itself in the database so function overloading can be resolved"
          }
        | {
            Args: { string: string }
            Returns: {
              error: true
            } & "Could not choose the best candidate function between: public.urlencode(string => bytea), public.urlencode(string => varchar). Try renaming the parameters or the function itself in the database so function overloading can be resolved"
          }
      validate_magic_code_secure: {
        Args: {
          p_ip_address?: unknown
          p_magic_code: string
          p_user_agent?: string
        }
        Returns: Json
      }
      validate_supplier_session: {
        Args: { p_magic_code: string }
        Returns: Json
      }
      validate_supplier_session_readonly: {
        Args: { p_magic_code: string }
        Returns: Json
      }
      validate_supplier_session_secure: {
        Args: {
          p_ip_address?: unknown
          p_magic_code: string
          p_user_agent?: string
        }
        Returns: Json
      }
      validate_supplier_session_simple: {
        Args: { p_magic_code: string }
        Returns: Json
      }
      verify_cron_secret: { Args: { p_secret: string }; Returns: boolean }
    }
    Enums: {
      app_role: "admin" | "user" | "supplier"
      assembly_call_type_enum: "primeira_convocatoria" | "segunda_convocatoria"
      assembly_status_enum:
        | "draft"
        | "processing_audio"
        | "awaiting_review"
        | "approved"
        | "archived"
        | "failed"
      assembly_type_enum: "ordinaria" | "extraordinaria"
      assistance_priority: "normal" | "urgent" | "critical"
      assistance_status:
        | "pending"
        | "awaiting_quotation"
        | "quotation_rejected"
        | "in_progress"
        | "completed"
        | "cancelled"
        | "accepted"
        | "scheduled"
      attendee_type_enum: "present" | "represented" | "absent"
      audio_job_status_enum:
        | "uploading"
        | "queued"
        | "processing"
        | "transcribed"
        | "draft_generating"
        | "draft_ready"
        | "failed"
      dispatch_type_enum: "email" | "download" | "portal"
      insurance_claim_status:
        | "aberto"
        | "em_analise"
        | "aguarda_peritagem"
        | "peritagem_realizada"
        | "aguarda_pagamento"
        | "pago"
        | "recusado"
        | "arquivado"
      minutes_version_status_enum:
        | "ai_draft"
        | "reviewed_draft"
        | "approved_final"
      pendency_status:
        | "aberto"
        | "aguarda_resposta"
        | "resposta_recebida"
        | "precisa_decisao"
        | "escalado"
        | "resolvido"
        | "cancelado"
      processing_job_type_enum:
        | "transcription_start"
        | "draft_generation"
        | "draft_regeneration"
        | "post_approval_sync"
        | "dispatch"
      processing_status_enum:
        | "pending"
        | "running"
        | "retrying"
        | "done"
        | "failed"
      quotation_status:
        | "pending"
        | "submitted"
        | "approved"
        | "rejected"
        | "expired"
    }
    CompositeTypes: {
      http_header: {
        field: string | null
        value: string | null
      }
      http_request: {
        method: unknown
        uri: string | null
        headers: Database["public"]["CompositeTypes"]["http_header"][] | null
        content_type: string | null
        content: string | null
      }
      http_response: {
        status: number | null
        content_type: string | null
        headers: Database["public"]["CompositeTypes"]["http_header"][] | null
        content: string | null
      }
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
  public: {
    Enums: {
      app_role: ["admin", "user", "supplier"],
      assembly_call_type_enum: [
        "primeira_convocatoria",
        "segunda_convocatoria",
      ],
      assembly_status_enum: [
        "draft",
        "processing_audio",
        "awaiting_review",
        "approved",
        "archived",
        "failed",
      ],
      assembly_type_enum: ["ordinaria", "extraordinaria"],
      assistance_priority: ["normal", "urgent", "critical"],
      assistance_status: [
        "pending",
        "awaiting_quotation",
        "quotation_rejected",
        "in_progress",
        "completed",
        "cancelled",
        "accepted",
        "scheduled",
      ],
      attendee_type_enum: ["present", "represented", "absent"],
      audio_job_status_enum: [
        "uploading",
        "queued",
        "processing",
        "transcribed",
        "draft_generating",
        "draft_ready",
        "failed",
      ],
      dispatch_type_enum: ["email", "download", "portal"],
      insurance_claim_status: [
        "aberto",
        "em_analise",
        "aguarda_peritagem",
        "peritagem_realizada",
        "aguarda_pagamento",
        "pago",
        "recusado",
        "arquivado",
      ],
      minutes_version_status_enum: [
        "ai_draft",
        "reviewed_draft",
        "approved_final",
      ],
      pendency_status: [
        "aberto",
        "aguarda_resposta",
        "resposta_recebida",
        "precisa_decisao",
        "escalado",
        "resolvido",
        "cancelado",
      ],
      processing_job_type_enum: [
        "transcription_start",
        "draft_generation",
        "draft_regeneration",
        "post_approval_sync",
        "dispatch",
      ],
      processing_status_enum: [
        "pending",
        "running",
        "retrying",
        "done",
        "failed",
      ],
      quotation_status: [
        "pending",
        "submitted",
        "approved",
        "rejected",
        "expired",
      ],
    },
  },
} as const
