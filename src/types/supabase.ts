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
    PostgrestVersion: "14.17"
  }
  public: {
    Tables: {
      accounts_payable: {
        Row: {
          amount: number
          category_id: string | null
          company_id: string
          cost_center_id: string | null
          created_at: string
          created_by: string | null
          description: string
          due_date: string | null
          id: string
          issue_date: string
          notes: string | null
          paid_amount: number
          paid_at: string | null
          paid_method: Database["public"]["Enums"]["sale_payment_method"] | null
          purchase_order_id: string | null
          purchase_receipt_id: string | null
          status: Database["public"]["Enums"]["accounts_payable_status"]
          supplier_id: string
          updated_at: string
        }
        Insert: {
          amount: number
          category_id?: string | null
          company_id: string
          cost_center_id?: string | null
          created_at?: string
          created_by?: string | null
          description: string
          due_date?: string | null
          id?: string
          issue_date?: string
          notes?: string | null
          paid_amount?: number
          paid_at?: string | null
          paid_method?:
            | Database["public"]["Enums"]["sale_payment_method"]
            | null
          purchase_order_id?: string | null
          purchase_receipt_id?: string | null
          status?: Database["public"]["Enums"]["accounts_payable_status"]
          supplier_id: string
          updated_at?: string
        }
        Update: {
          amount?: number
          category_id?: string | null
          company_id?: string
          cost_center_id?: string | null
          created_at?: string
          created_by?: string | null
          description?: string
          due_date?: string | null
          id?: string
          issue_date?: string
          notes?: string | null
          paid_amount?: number
          paid_at?: string | null
          paid_method?:
            | Database["public"]["Enums"]["sale_payment_method"]
            | null
          purchase_order_id?: string | null
          purchase_receipt_id?: string | null
          status?: Database["public"]["Enums"]["accounts_payable_status"]
          supplier_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "accounts_payable_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accounts_payable_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "accounts_payable_purchase_order_id_fkey"
            columns: ["purchase_order_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accounts_payable_purchase_receipt_id_fkey"
            columns: ["purchase_receipt_id"]
            isOneToOne: false
            referencedRelation: "purchase_receipts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accounts_payable_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      appointment_items: {
        Row: {
          appointment_id: string
          company_id: string
          created_at: string
          description: string
          duration_minutes: number
          id: string
          item_type: Database["public"]["Enums"]["sale_item_type"]
          package_charged: boolean
          package_credit_id: string | null
          position: number
          product_id: string | null
          quantity: number
          service_id: string | null
          unit_price: number
        }
        Insert: {
          appointment_id: string
          company_id: string
          created_at?: string
          description: string
          duration_minutes?: number
          id?: string
          item_type: Database["public"]["Enums"]["sale_item_type"]
          package_charged?: boolean
          package_credit_id?: string | null
          position: number
          product_id?: string | null
          quantity: number
          service_id?: string | null
          unit_price: number
        }
        Update: {
          appointment_id?: string
          company_id?: string
          created_at?: string
          description?: string
          duration_minutes?: number
          id?: string
          item_type?: Database["public"]["Enums"]["sale_item_type"]
          package_charged?: boolean
          package_credit_id?: string | null
          position?: number
          product_id?: string | null
          quantity?: number
          service_id?: string | null
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "appointment_items_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointment_items_package_credit_id_fkey"
            columns: ["package_credit_id"]
            isOneToOne: false
            referencedRelation: "customer_package_credits"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_package_credits: {
        Row: {
          company_id: string
          customer_package_id: string
          id: string
          line_total: number
          sale_item_id: string
          service_id: string
          sessions: number
        }
        Insert: {
          company_id: string
          customer_package_id: string
          id?: string
          line_total: number
          sale_item_id: string
          service_id: string
          sessions: number
        }
        Update: {
          company_id?: string
          customer_package_id?: string
          id?: string
          line_total?: number
          sale_item_id?: string
          service_id?: string
          sessions?: number
        }
        Relationships: [
          {
            foreignKeyName: "customer_package_credits_customer_package_id_fkey"
            columns: ["customer_package_id"]
            isOneToOne: false
            referencedRelation: "customer_packages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_package_credits_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_package_credits_sale_item_id_fkey"
            columns: ["sale_item_id"]
            isOneToOne: true
            referencedRelation: "sale_items"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_packages: {
        Row: {
          closed_at: string | null
          closed_by: string | null
          closed_reason: string | null
          company_id: string
          created_at: string
          created_by: string | null
          customer_id: string
          expires_on: string | null
          id: string
          name: string
          package_id: string | null
          price: number
          sale_id: string
          status: string
        }
        Insert: {
          closed_at?: string | null
          closed_by?: string | null
          closed_reason?: string | null
          company_id: string
          created_at?: string
          created_by?: string | null
          customer_id: string
          expires_on?: string | null
          id?: string
          name: string
          package_id?: string | null
          price: number
          sale_id: string
          status?: string
        }
        Update: {
          closed_at?: string | null
          closed_by?: string | null
          closed_reason?: string | null
          company_id?: string
          created_at?: string
          created_by?: string | null
          customer_id?: string
          expires_on?: string | null
          id?: string
          name?: string
          package_id?: string | null
          price?: number
          sale_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_packages_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_packages_package_id_fkey"
            columns: ["package_id"]
            isOneToOne: false
            referencedRelation: "service_packages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_packages_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
        ]
      }
      service_package_items: {
        Row: {
          company_id: string
          package_id: string
          position: number
          service_id: string
          sessions: number
        }
        Insert: {
          company_id: string
          package_id: string
          position: number
          service_id: string
          sessions: number
        }
        Update: {
          company_id?: string
          package_id?: string
          position?: number
          service_id?: string
          sessions?: number
        }
        Relationships: [
          {
            foreignKeyName: "service_package_items_package_id_fkey"
            columns: ["package_id"]
            isOneToOne: false
            referencedRelation: "service_packages"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "service_package_items_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
        ]
      }
      service_packages: {
        Row: {
          company_id: string
          created_at: string
          id: string
          name: string
          price: number
          status: Database["public"]["Enums"]["service_status"]
          updated_at: string
          validity_days: number | null
        }
        Insert: {
          company_id: string
          created_at?: string
          id?: string
          name: string
          price: number
          status?: Database["public"]["Enums"]["service_status"]
          updated_at?: string
          validity_days?: number | null
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          name?: string
          price?: number
          status?: Database["public"]["Enums"]["service_status"]
          updated_at?: string
          validity_days?: number | null
        }
        Relationships: [
        ]
      }
      booking_requests: {
        Row: {
          any_professional: boolean
          appointment_id: string | null
          company_id: string
          consent_at: string
          created_at: string
          decided_at: string | null
          decided_by: string | null
          id: string
          ip_hash: string | null
          name: string
          notes: string | null
          professional_id: string | null
          refusal_reason: string | null
          service_id: string
          starts_at: string
          status: string
          whatsapp: string
        }
        Insert: {
          any_professional?: boolean
          appointment_id?: string | null
          company_id: string
          consent_at: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          ip_hash?: string | null
          name: string
          notes?: string | null
          professional_id?: string | null
          refusal_reason?: string | null
          service_id: string
          starts_at: string
          status?: string
          whatsapp: string
        }
        Update: {
          any_professional?: boolean
          appointment_id?: string | null
          company_id?: string
          consent_at?: string
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          ip_hash?: string | null
          name?: string
          notes?: string | null
          professional_id?: string | null
          refusal_reason?: string | null
          service_id?: string
          starts_at?: string
          status?: string
          whatsapp?: string
        }
        Relationships: [
          {
            foreignKeyName: "booking_requests_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_requests_professional_id_fkey"
            columns: ["professional_id"]
            isOneToOne: false
            referencedRelation: "professional_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "booking_requests_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
        ]
      }
      catalog_reviews: {
        Row: {
          id: string
          company_id: string
          order_id: string
          stars: number
          comment: string | null
          author: string
          status: string
          reply: string | null
          replied_at: string | null
          ip_hash: string | null
          consent_at: string
          created_at: string
          moderated_at: string | null
          moderated_by: string | null
        }
        Insert: {
          id?: string
          company_id: string
          order_id: string
          stars: number
          comment?: string | null
          author: string
          status?: string
          reply?: string | null
          replied_at?: string | null
          ip_hash?: string | null
          consent_at: string
          created_at?: string
          moderated_at?: string | null
          moderated_by?: string | null
        }
        Update: {
          id?: string
          company_id?: string
          order_id?: string
          stars?: number
          comment?: string | null
          author?: string
          status?: string
          reply?: string | null
          replied_at?: string | null
          ip_hash?: string | null
          consent_at?: string
          created_at?: string
          moderated_at?: string | null
          moderated_by?: string | null
        }
        Relationships: []
      }
      catalog_settings: {
        Row: {
          background_color: string | null
          style: string | null
          hours: Json | null
          accept_when_closed: boolean
          min_order: number
          payment_methods: string[]
          eta_min: number | null
          eta_max: number | null
          show_address: boolean
          company_id: string
          enabled: boolean
          slug: string
          whatsapp: string | null
          delivery_fee_type: string
          delivery_fee_value: number
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          background_color?: string | null
          style?: string | null
          hours?: Json | null
          accept_when_closed?: boolean
          min_order?: number
          payment_methods?: string[]
          eta_min?: number | null
          eta_max?: number | null
          show_address?: boolean
          company_id: string
          enabled?: boolean
          slug: string
          whatsapp?: string | null
          delivery_fee_type?: string
          delivery_fee_value?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          background_color?: string | null
          style?: string | null
          hours?: Json | null
          accept_when_closed?: boolean
          min_order?: number
          payment_methods?: string[]
          eta_min?: number | null
          eta_max?: number | null
          show_address?: boolean
          company_id?: string
          enabled?: boolean
          slug?: string
          whatsapp?: string | null
          delivery_fee_type?: string
          delivery_fee_value?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      catalog_delivery_neighborhoods: {
        Row: {
          id: string
          company_id: string
          neighborhood: string
          fee: number
        }
        Insert: {
          id?: string
          company_id: string
          neighborhood: string
          fee: number
        }
        Update: {
          id?: string
          company_id?: string
          neighborhood?: string
          fee?: number
        }
        Relationships: []
      }
      product_photos: {
        Row: {
          product_id: string
          company_id: string
          content_type: string
          data_base64: string
          updated_at: string
        }
        Insert: {
          product_id: string
          company_id: string
          content_type: string
          data_base64: string
          updated_at?: string
        }
        Update: {
          product_id?: string
          company_id?: string
          content_type?: string
          data_base64?: string
          updated_at?: string
        }
        Relationships: []
      }
      catalog_orders: {
        Row: {
          id: string
          company_id: string
          number: number
          source: string
          customer_name: string
          customer_phone: string
          customer_address: Json
          subtotal: number
          delivery_fee: number
          total: number
          payment_method: string
          ip_hash: string | null
          consent_at: string
          seen_at: string | null
          status: string
          created_at: string
          review_token: string
        }
        Insert: {
          id?: string
          company_id: string
          number: number
          source?: string
          customer_name: string
          customer_phone: string
          customer_address: Json
          subtotal: number
          delivery_fee: number
          total: number
          payment_method: string
          ip_hash?: string | null
          consent_at: string
          seen_at?: string | null
          status?: string
          created_at?: string
        }
        Update: {
          id?: string
          company_id?: string
          number?: number
          source?: string
          customer_name?: string
          customer_phone?: string
          customer_address?: Json
          subtotal?: number
          delivery_fee?: number
          total?: number
          payment_method?: string
          ip_hash?: string | null
          consent_at?: string
          seen_at?: string | null
          status?: string
          created_at?: string
          review_token?: string
        }
        Relationships: []
      }
      catalog_order_items: {
        Row: {
          id: string
          order_id: string
          company_id: string
          product_id: string | null
          name: string
          note: string | null
          unit: string
          quantity: number
          unit_price: number
        }
        Insert: {
          id?: string
          order_id: string
          company_id: string
          product_id?: string | null
          name: string
          note?: string | null
          unit: string
          quantity: number
          unit_price: number
        }
        Update: {
          id?: string
          order_id?: string
          company_id?: string
          product_id?: string | null
          name?: string
          note?: string | null
          unit?: string
          quantity?: number
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "catalog_order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "catalog_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      company_booking_settings: {
        Row: {
          company_id: string
          enabled: boolean
          max_days_ahead: number
          min_notice_hours: number
          notice: string | null
          slug: string
          step_minutes: number
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          company_id: string
          enabled?: boolean
          max_days_ahead?: number
          min_notice_hours?: number
          notice?: string | null
          slug: string
          step_minutes?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          company_id?: string
          enabled?: boolean
          max_days_ahead?: number
          min_notice_hours?: number
          notice?: string | null
          slug?: string
          step_minutes?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
        ]
      }
      anamnesis_templates: {
        Row: {
          company_id: string
          questions: Json
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          company_id: string
          questions: Json
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          company_id?: string
          questions?: Json
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      appointments: {
        Row: {
          cancellation_reason: string | null
          company_id: string
          created_at: string
          created_by: string | null
          customer_id: string | null
          duration_minutes: number
          ends_at: string
          id: string
          notes: string | null
          price: number
          professional_id: string | null
          sale_id: string | null
          service_id: string
          starts_at: string
          status: Database["public"]["Enums"]["appointment_status"]
          updated_at: string
        }
        Insert: {
          cancellation_reason?: string | null
          company_id: string
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          duration_minutes: number
          ends_at: string
          id?: string
          notes?: string | null
          price?: number
          professional_id?: string | null
          sale_id?: string | null
          service_id: string
          starts_at: string
          status?: Database["public"]["Enums"]["appointment_status"]
          updated_at?: string
        }
        Update: {
          cancellation_reason?: string | null
          company_id?: string
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          duration_minutes?: number
          ends_at?: string
          id?: string
          notes?: string | null
          price?: number
          professional_id?: string | null
          sale_id?: string | null
          service_id?: string
          starts_at?: string
          status?: Database["public"]["Enums"]["appointment_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "appointments_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "appointments_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_professional_id_fkey"
            columns: ["professional_id"]
            isOneToOne: false
            referencedRelation: "professional_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_logs: {
        Row: {
          action: string
          actor_user_id: string | null
          company_id: string | null
          created_at: string
          entity_id: string
          entity_type: string
          id: string
          metadata: Json
          target_user_id: string | null
        }
        Insert: {
          action: string
          actor_user_id?: string | null
          company_id?: string | null
          created_at?: string
          entity_id: string
          entity_type: string
          id?: string
          metadata?: Json
          target_user_id?: string | null
        }
        Update: {
          action?: string
          actor_user_id?: string | null
          company_id?: string | null
          created_at?: string
          entity_id?: string
          entity_type?: string
          id?: string
          metadata?: Json
          target_user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "audit_logs_actor_user_id_fkey"
            columns: ["actor_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "audit_logs_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "audit_logs_target_user_id_fkey"
            columns: ["target_user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      cash_movements: {
        Row: {
          amount: number
          cash_register_id: string
          company_id: string
          created_at: string
          created_by: string
          description: string
          direction: Database["public"]["Enums"]["cash_movement_direction"]
          id: string
          method: Database["public"]["Enums"]["sale_payment_method"]
          sale_payment_id: string | null
          source: Database["public"]["Enums"]["cash_movement_source"]
        }
        Insert: {
          amount: number
          cash_register_id: string
          company_id: string
          created_at?: string
          created_by: string
          description: string
          direction: Database["public"]["Enums"]["cash_movement_direction"]
          id?: string
          method: Database["public"]["Enums"]["sale_payment_method"]
          sale_payment_id?: string | null
          source: Database["public"]["Enums"]["cash_movement_source"]
        }
        Update: {
          amount?: number
          cash_register_id?: string
          company_id?: string
          created_at?: string
          created_by?: string
          description?: string
          direction?: Database["public"]["Enums"]["cash_movement_direction"]
          id?: string
          method?: Database["public"]["Enums"]["sale_payment_method"]
          sale_payment_id?: string | null
          source?: Database["public"]["Enums"]["cash_movement_source"]
        }
        Relationships: [
          {
            foreignKeyName: "cash_movements_cash_register_id_fkey"
            columns: ["cash_register_id"]
            isOneToOne: false
            referencedRelation: "cash_registers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_movements_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_movements_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "cash_movements_sale_payment_id_fkey"
            columns: ["sale_payment_id"]
            isOneToOne: false
            referencedRelation: "sale_payments"
            referencedColumns: ["id"]
          },
        ]
      }
      cash_registers: {
        Row: {
          cash_difference: number | null
          closed_at: string | null
          closed_by: string | null
          company_id: string
          created_at: string
          expected_cash_balance: number | null
          id: string
          informed_cash_balance: number | null
          notes: string | null
          opened_at: string
          opened_by: string
          opening_balance: number
          status: Database["public"]["Enums"]["cash_register_status"]
          updated_at: string
        }
        Insert: {
          cash_difference?: number | null
          closed_at?: string | null
          closed_by?: string | null
          company_id: string
          created_at?: string
          expected_cash_balance?: number | null
          id?: string
          informed_cash_balance?: number | null
          notes?: string | null
          opened_at?: string
          opened_by: string
          opening_balance?: number
          status?: Database["public"]["Enums"]["cash_register_status"]
          updated_at?: string
        }
        Update: {
          cash_difference?: number | null
          closed_at?: string | null
          closed_by?: string | null
          company_id?: string
          created_at?: string
          expected_cash_balance?: number | null
          id?: string
          informed_cash_balance?: number | null
          notes?: string | null
          opened_at?: string
          opened_by?: string
          opening_balance?: number
          status?: Database["public"]["Enums"]["cash_register_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cash_registers_closed_by_fkey"
            columns: ["closed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "cash_registers_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cash_registers_opened_by_fkey"
            columns: ["opened_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      companies: {
        Row: {
          business_type: Database["public"]["Enums"]["business_type"]
          created_at: string
          id: string
          name: string
          status: Database["public"]["Enums"]["company_status"]
          updated_at: string
        }
        Insert: {
          business_type?: Database["public"]["Enums"]["business_type"]
          created_at?: string
          id?: string
          name: string
          status?: Database["public"]["Enums"]["company_status"]
          updated_at?: string
        }
        Update: {
          business_type?: Database["public"]["Enums"]["business_type"]
          created_at?: string
          id?: string
          name?: string
          status?: Database["public"]["Enums"]["company_status"]
          updated_at?: string
        }
        Relationships: []
      }
      company_entitlements: {
        Row: {
          access_expires_at: string | null
          access_starts_at: string | null
          company_id: string
          early_access_enabled: boolean
          exclusive_groups_enabled: boolean
          id: string
          lifetime: boolean
          max_additional_users: number
          plan_id: string | null
          status: Database["public"]["Enums"]["subscription_status"]
          support_enabled: boolean
          tickets_enabled: boolean
          updated_at: string
        }
        Insert: {
          access_expires_at?: string | null
          access_starts_at?: string | null
          company_id: string
          early_access_enabled?: boolean
          exclusive_groups_enabled?: boolean
          id?: string
          lifetime?: boolean
          max_additional_users?: number
          plan_id?: string | null
          status: Database["public"]["Enums"]["subscription_status"]
          support_enabled?: boolean
          tickets_enabled?: boolean
          updated_at?: string
        }
        Update: {
          access_expires_at?: string | null
          access_starts_at?: string | null
          company_id?: string
          early_access_enabled?: boolean
          exclusive_groups_enabled?: boolean
          id?: string
          lifetime?: boolean
          max_additional_users?: number
          plan_id?: string | null
          status?: Database["public"]["Enums"]["subscription_status"]
          support_enabled?: boolean
          tickets_enabled?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_entitlements_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_entitlements_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
        ]
      }
      company_members: {
        Row: {
          company_id: string
          created_at: string
          id: string
          role: Database["public"]["Enums"]["company_role"]
          user_id: string
        }
        Insert: {
          company_id: string
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["company_role"]
          user_id: string
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["company_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "company_members_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      company_settings: {
        Row: {
          company_id: string
          created_at: string
          currency: string
          email_notifications_enabled: boolean
          locale: string
          notifications_enabled: boolean
          operational_preferences: Json
          timezone: string
          updated_at: string
          updated_by: string | null
          week_starts_on: number
        }
        Insert: {
          company_id: string
          created_at?: string
          currency?: string
          email_notifications_enabled?: boolean
          locale?: string
          notifications_enabled?: boolean
          operational_preferences?: Json
          timezone?: string
          updated_at?: string
          updated_by?: string | null
          week_starts_on?: number
        }
        Update: {
          company_id?: string
          created_at?: string
          currency?: string
          email_notifications_enabled?: boolean
          locale?: string
          notifications_enabled?: boolean
          operational_preferences?: Json
          timezone?: string
          updated_at?: string
          updated_by?: string | null
          week_starts_on?: number
        }
        Relationships: [
          {
            foreignKeyName: "company_settings_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "company_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      company_message_templates: {
        Row: {
          body: string
          company_id: string
          kind: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          body: string
          company_id: string
          kind: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          body?: string
          company_id?: string
          kind?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      company_revenue_goals: {
        Row: {
          company_id: string
          month: string
          target: number
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          company_id: string
          month: string
          target: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          company_id?: string
          month?: string
          target?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      cost_centers: {
        Row: {
          active: boolean
          company_id: string
          created_at: string
          id: string
          name: string
          updated_at: string
        }
        Insert: {
          active?: boolean
          company_id: string
          created_at?: string
          id?: string
          name: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          company_id?: string
          created_at?: string
          id?: string
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "cost_centers_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_document_files: {
        Row: { company_id: string; data_base64: string; document_id: string }
        Insert: { company_id: string; data_base64: string; document_id: string }
        Update: { company_id?: string; data_base64?: string; document_id?: string }
        Relationships: []
      }
      customer_vehicles: {
        Row: {
          company_id: string
          created_at: string
          customer_id: string
          id: string
          model: string | null
          plate: string
        }
        Insert: {
          company_id: string
          created_at?: string
          customer_id: string
          id?: string
          model?: string | null
          plate: string
        }
        Update: {
          company_id?: string
          created_at?: string
          customer_id?: string
          id?: string
          model?: string | null
          plate?: string
        }
        Relationships: [
          {
            foreignKeyName: "customer_vehicles_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_vehicles_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_documents: {
        Row: {
          company_id: string
          created_at: string
          customer_id: string
          file_name: string
          file_path: string
          file_size: number
          file_type: string
          id: string
          uploaded_by: string | null
        }
        Insert: {
          company_id: string
          created_at?: string
          customer_id: string
          file_name: string
          file_path: string
          file_size: number
          file_type: string
          id?: string
          uploaded_by?: string | null
        }
        Update: {
          company_id?: string
          created_at?: string
          customer_id?: string
          file_name?: string
          file_path?: string
          file_size?: number
          file_type?: string
          id?: string
          uploaded_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "customer_documents_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_documents_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_documents_uploaded_by_fkey"
            columns: ["uploaded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      customer_raffle_entries: {
        Row: {
          company_id: string
          customer_email_snapshot: string | null
          customer_id: string | null
          customer_name_snapshot: string
          customer_phone_snapshot: string | null
          id: string
          is_winner: boolean
          raffle_id: string
          winner_position: number | null
        }
        Insert: {
          company_id: string
          customer_email_snapshot?: string | null
          customer_id?: string | null
          customer_name_snapshot: string
          customer_phone_snapshot?: string | null
          id?: string
          is_winner?: boolean
          raffle_id: string
          winner_position?: number | null
        }
        Update: {
          company_id?: string
          customer_email_snapshot?: string | null
          customer_id?: string | null
          customer_name_snapshot?: string
          customer_phone_snapshot?: string | null
          id?: string
          is_winner?: boolean
          raffle_id?: string
          winner_position?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "customer_raffle_entries_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_raffle_entries_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_raffle_entries_raffle_id_fkey"
            columns: ["raffle_id"]
            isOneToOne: false
            referencedRelation: "customer_raffles"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_raffles: {
        Row: {
          company_id: string
          criteria: Json
          executed_at: string
          executed_by: string
          id: string
          name: string | null
          participant_count: number
          winner_count: number
        }
        Insert: {
          company_id: string
          criteria?: Json
          executed_at?: string
          executed_by: string
          id?: string
          name?: string | null
          participant_count: number
          winner_count: number
        }
        Update: {
          company_id?: string
          criteria?: Json
          executed_at?: string
          executed_by?: string
          id?: string
          name?: string | null
          participant_count?: number
          winner_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "customer_raffles_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "customer_raffles_executed_by_fkey"
            columns: ["executed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      customers: {
        Row: {
          address: string | null
          address_number: string | null
          birth_date: string | null
          city: string | null
          company_id: string
          complement: string | null
          created_at: string
          document: string | null
          email: string | null
          id: string
          name: string
          neighborhood: string | null
          notes: string | null
          phone: string | null
          postal_code: string | null
          preferences: Json
          state: string | null
          status: Database["public"]["Enums"]["customer_status"]
          updated_at: string
          whatsapp: string | null
        }
        Insert: {
          address?: string | null
          address_number?: string | null
          birth_date?: string | null
          city?: string | null
          company_id: string
          complement?: string | null
          created_at?: string
          document?: string | null
          email?: string | null
          id?: string
          name: string
          neighborhood?: string | null
          notes?: string | null
          phone?: string | null
          postal_code?: string | null
          preferences?: Json
          state?: string | null
          status?: Database["public"]["Enums"]["customer_status"]
          updated_at?: string
          whatsapp?: string | null
        }
        Update: {
          address?: string | null
          address_number?: string | null
          birth_date?: string | null
          city?: string | null
          company_id?: string
          complement?: string | null
          created_at?: string
          document?: string | null
          email?: string | null
          id?: string
          name?: string
          neighborhood?: string | null
          notes?: string | null
          phone?: string | null
          postal_code?: string | null
          preferences?: Json
          state?: string | null
          status?: Database["public"]["Enums"]["customer_status"]
          updated_at?: string
          whatsapp?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "customers_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      finance_default_seed_guard: {
        Row: {
          company_id: string
        }
        Insert: {
          company_id: string
        }
        Update: {
          company_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "finance_default_seed_guard_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_categories: {
        Row: {
          active: boolean
          company_id: string
          created_at: string
          id: string
          kind: Database["public"]["Enums"]["financial_category_kind"]
          name: string
          updated_at: string
        }
        Insert: {
          active?: boolean
          company_id: string
          created_at?: string
          id?: string
          kind: Database["public"]["Enums"]["financial_category_kind"]
          name: string
          updated_at?: string
        }
        Update: {
          active?: boolean
          company_id?: string
          created_at?: string
          id?: string
          kind?: Database["public"]["Enums"]["financial_category_kind"]
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "financial_categories_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      financial_entries: {
        Row: {
          amount: number
          category_id: string | null
          company_id: string
          cost_center_id: string | null
          created_at: string
          created_by: string | null
          customer_id: string | null
          description: string
          direction: Database["public"]["Enums"]["financial_entry_direction"]
          id: string
          method: Database["public"]["Enums"]["sale_payment_method"] | null
          notes: string | null
          occurred_on: string
          paid_at: string | null
          source_id: string | null
          source_type: string | null
          status: Database["public"]["Enums"]["financial_entry_status"]
          supplier_id: string | null
          updated_at: string
        }
        Insert: {
          amount: number
          category_id?: string | null
          company_id: string
          cost_center_id?: string | null
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          description: string
          direction: Database["public"]["Enums"]["financial_entry_direction"]
          id?: string
          method?: Database["public"]["Enums"]["sale_payment_method"] | null
          notes?: string | null
          occurred_on?: string
          paid_at?: string | null
          source_id?: string | null
          source_type?: string | null
          status?: Database["public"]["Enums"]["financial_entry_status"]
          supplier_id?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number
          category_id?: string | null
          company_id?: string
          cost_center_id?: string | null
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          description?: string
          direction?: Database["public"]["Enums"]["financial_entry_direction"]
          id?: string
          method?: Database["public"]["Enums"]["sale_payment_method"] | null
          notes?: string | null
          occurred_on?: string
          paid_at?: string | null
          source_id?: string | null
          source_type?: string | null
          status?: Database["public"]["Enums"]["financial_entry_status"]
          supplier_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "financial_entries_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "financial_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_entries_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_entries_cost_center_id_fkey"
            columns: ["cost_center_id"]
            isOneToOne: false
            referencedRelation: "cost_centers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_entries_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "financial_entries_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "financial_entries_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      legal_document_versions: {
        Row: {
          content_hash: string
          created_at: string
          document_type: string
          effective_at: string
          id: string
          status: string
          version: string
        }
        Insert: {
          content_hash: string
          created_at?: string
          document_type: string
          effective_at: string
          id?: string
          status?: string
          version: string
        }
        Update: {
          content_hash?: string
          created_at?: string
          document_type?: string
          effective_at?: string
          id?: string
          status?: string
          version?: string
        }
        Relationships: []
      }
      loyalty_accounts: {
        Row: {
          balance: number
          company_id: string
          created_at: string
          customer_id: string
          id: string
          lifetime_points: number
          updated_at: string
        }
        Insert: {
          balance?: number
          company_id: string
          created_at?: string
          customer_id: string
          id?: string
          lifetime_points?: number
          updated_at?: string
        }
        Update: {
          balance?: number
          company_id?: string
          created_at?: string
          customer_id?: string
          id?: string
          lifetime_points?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "loyalty_accounts_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loyalty_accounts_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: true
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      loyalty_campaigns: {
        Row: {
          bonus_points: number | null
          company_id: string
          created_at: string
          description: string | null
          ends_at: string
          id: string
          multiplier: number | null
          name: string
          product_id: string | null
          service_id: string | null
          starts_at: string
          status: Database["public"]["Enums"]["loyalty_campaign_status"]
          updated_at: string
        }
        Insert: {
          bonus_points?: number | null
          company_id: string
          created_at?: string
          description?: string | null
          ends_at: string
          id?: string
          multiplier?: number | null
          name: string
          product_id?: string | null
          service_id?: string | null
          starts_at: string
          status?: Database["public"]["Enums"]["loyalty_campaign_status"]
          updated_at?: string
        }
        Update: {
          bonus_points?: number | null
          company_id?: string
          created_at?: string
          description?: string | null
          ends_at?: string
          id?: string
          multiplier?: number | null
          name?: string
          product_id?: string | null
          service_id?: string | null
          starts_at?: string
          status?: Database["public"]["Enums"]["loyalty_campaign_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "loyalty_campaigns_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loyalty_campaigns_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loyalty_campaigns_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
        ]
      }
      loyalty_multipliers: {
        Row: {
          company_id: string
          created_at: string
          id: string
          multiplier: number
          product_id: string | null
          service_id: string | null
          updated_at: string
        }
        Insert: {
          company_id: string
          created_at?: string
          id?: string
          multiplier: number
          product_id?: string | null
          service_id?: string | null
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          multiplier?: number
          product_id?: string | null
          service_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "loyalty_multipliers_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loyalty_multipliers_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loyalty_multipliers_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
        ]
      }
      loyalty_settings: {
        Row: {
          birthday_bonus_points: number
          company_id: string
          created_at: string
          enabled: boolean
          first_purchase_bonus_points: number
          grant_on: Database["public"]["Enums"]["loyalty_grant_on"]
          id: string
          max_redeem_percent_per_sale: number | null
          min_points_to_redeem: number
          min_purchase_amount_for_points: number
          points_expire: boolean
          points_expire_after_days: number | null
          points_per_currency_unit: number
          redemption_value_per_point: number
          updated_at: string
        }
        Insert: {
          birthday_bonus_points?: number
          company_id: string
          created_at?: string
          enabled?: boolean
          first_purchase_bonus_points?: number
          grant_on?: Database["public"]["Enums"]["loyalty_grant_on"]
          id?: string
          max_redeem_percent_per_sale?: number | null
          min_points_to_redeem?: number
          min_purchase_amount_for_points?: number
          points_expire?: boolean
          points_expire_after_days?: number | null
          points_per_currency_unit?: number
          redemption_value_per_point?: number
          updated_at?: string
        }
        Update: {
          birthday_bonus_points?: number
          company_id?: string
          created_at?: string
          enabled?: boolean
          first_purchase_bonus_points?: number
          grant_on?: Database["public"]["Enums"]["loyalty_grant_on"]
          id?: string
          max_redeem_percent_per_sale?: number | null
          min_points_to_redeem?: number
          min_purchase_amount_for_points?: number
          points_expire?: boolean
          points_expire_after_days?: number | null
          points_per_currency_unit?: number
          redemption_value_per_point?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "loyalty_settings_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      loyalty_tier_thresholds: {
        Row: {
          company_id: string
          created_at: string
          id: string
          min_lifetime_points: number
          name: string
          sort_order: number
          updated_at: string
        }
        Insert: {
          company_id: string
          created_at?: string
          id?: string
          min_lifetime_points: number
          name: string
          sort_order: number
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          min_lifetime_points?: number
          name?: string
          sort_order?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "loyalty_tier_thresholds_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      loyalty_transactions: {
        Row: {
          balance_after: number
          company_id: string
          created_at: string
          customer_id: string
          expires_at: string | null
          id: string
          performed_by: string | null
          points: number
          reason: string | null
          reference_id: string | null
          reference_type: string | null
          remaining_points: number
          source: Database["public"]["Enums"]["loyalty_transaction_source"]
          type: Database["public"]["Enums"]["loyalty_transaction_type"]
        }
        Insert: {
          balance_after: number
          company_id: string
          created_at?: string
          customer_id: string
          expires_at?: string | null
          id?: string
          performed_by?: string | null
          points: number
          reason?: string | null
          reference_id?: string | null
          reference_type?: string | null
          remaining_points?: number
          source: Database["public"]["Enums"]["loyalty_transaction_source"]
          type: Database["public"]["Enums"]["loyalty_transaction_type"]
        }
        Update: {
          balance_after?: number
          company_id?: string
          created_at?: string
          customer_id?: string
          expires_at?: string | null
          id?: string
          performed_by?: string | null
          points?: number
          reason?: string | null
          reference_id?: string | null
          reference_type?: string | null
          remaining_points?: number
          source?: Database["public"]["Enums"]["loyalty_transaction_source"]
          type?: Database["public"]["Enums"]["loyalty_transaction_type"]
        }
        Relationships: [
          {
            foreignKeyName: "loyalty_transactions_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loyalty_transactions_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loyalty_transactions_performed_by_fkey"
            columns: ["performed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      payment_support_tickets: {
        Row: {
          company_id: string
          created_at: string
          id: string
          message: string
          opened_by: string | null
          payment_id: string
          reason: string
          reply: string | null
          resolved_at: string | null
          resolved_by: string | null
          status: string
        }
        Insert: {
          company_id: string
          created_at?: string
          id?: string
          message: string
          opened_by?: string | null
          payment_id: string
          reason: string
          reply?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          message?: string
          opened_by?: string | null
          payment_id?: string
          reason?: string
          reply?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "payment_support_tickets_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_support_tickets_opened_by_fkey"
            columns: ["opened_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "payment_support_tickets_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "subscription_payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_support_tickets_resolved_by_fkey"
            columns: ["resolved_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      payment_events: {
        Row: {
          created_at: string
          event_id: string
          event_type: string
          id: string
          payload: Json | null
          processed: boolean
          processed_at: string | null
          provider: string
          subscription_payment_id: string | null
        }
        Insert: {
          created_at?: string
          event_id: string
          event_type: string
          id?: string
          payload?: Json | null
          processed?: boolean
          processed_at?: string | null
          provider: string
          subscription_payment_id?: string | null
        }
        Update: {
          created_at?: string
          event_id?: string
          event_type?: string
          id?: string
          payload?: Json | null
          processed?: boolean
          processed_at?: string | null
          provider?: string
          subscription_payment_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payment_events_subscription_payment_id_fkey"
            columns: ["subscription_payment_id"]
            isOneToOne: false
            referencedRelation: "subscription_payments"
            referencedColumns: ["id"]
          },
        ]
      }
      plan_benefits: {
        Row: {
          archived_at: string | null
          created_at: string
          highlighted: boolean
          id: string
          included: boolean
          plan_id: string
          sort_order: number
          text: string
          updated_at: string
          visible: boolean
        }
        Insert: {
          archived_at?: string | null
          created_at?: string
          highlighted?: boolean
          id?: string
          included?: boolean
          plan_id: string
          sort_order?: number
          text: string
          updated_at?: string
          visible?: boolean
        }
        Update: {
          archived_at?: string | null
          created_at?: string
          highlighted?: boolean
          id?: string
          included?: boolean
          plan_id?: string
          sort_order?: number
          text?: string
          updated_at?: string
          visible?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "plan_benefits_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
        ]
      }
      plans: {
        Row: {
          access_duration_days: number | null
          additional_user_limit: number
          benefits_title: string | null
          billing_interval:
            | Database["public"]["Enums"]["billing_interval"]
            | null
          billing_interval_count: number | null
          code: string
          compare_price: number | null
          contact_url: string | null
          created_at: string
          cta_label: string | null
          currency: string
          description: string | null
          early_access_enabled: boolean
          exclusive_groups_enabled: boolean
          highlight: string | null
          id: string
          lifetime: boolean
          name: string
          price: number | null
          promo_enabled: boolean
          promo_ends_at: string | null
          promo_starts_at: string | null
          provider: string | null
          provider_plan_id: string | null
          public_visible: boolean
          show_compare_price: boolean
          show_discount_percent: boolean
          sort_order: number
          status: Database["public"]["Enums"]["plan_status"]
          support_enabled: boolean
          tagline: string | null
          tickets_enabled: boolean
          trial: boolean
          updated_at: string
        }
        Insert: {
          access_duration_days?: number | null
          additional_user_limit?: number
          benefits_title?: string | null
          billing_interval?:
            | Database["public"]["Enums"]["billing_interval"]
            | null
          billing_interval_count?: number | null
          code: string
          compare_price?: number | null
          contact_url?: string | null
          created_at?: string
          cta_label?: string | null
          currency?: string
          description?: string | null
          early_access_enabled?: boolean
          exclusive_groups_enabled?: boolean
          highlight?: string | null
          id?: string
          lifetime?: boolean
          name: string
          price?: number | null
          promo_enabled?: boolean
          promo_ends_at?: string | null
          promo_starts_at?: string | null
          provider?: string | null
          provider_plan_id?: string | null
          public_visible?: boolean
          show_compare_price?: boolean
          show_discount_percent?: boolean
          sort_order?: number
          status?: Database["public"]["Enums"]["plan_status"]
          support_enabled?: boolean
          tagline?: string | null
          tickets_enabled?: boolean
          trial?: boolean
          updated_at?: string
        }
        Update: {
          access_duration_days?: number | null
          additional_user_limit?: number
          benefits_title?: string | null
          billing_interval?:
            | Database["public"]["Enums"]["billing_interval"]
            | null
          billing_interval_count?: number | null
          code?: string
          compare_price?: number | null
          contact_url?: string | null
          created_at?: string
          cta_label?: string | null
          currency?: string
          description?: string | null
          early_access_enabled?: boolean
          exclusive_groups_enabled?: boolean
          highlight?: string | null
          id?: string
          lifetime?: boolean
          name?: string
          price?: number | null
          promo_enabled?: boolean
          promo_ends_at?: string | null
          promo_starts_at?: string | null
          provider?: string | null
          provider_plan_id?: string | null
          public_visible?: boolean
          show_compare_price?: boolean
          show_discount_percent?: boolean
          sort_order?: number
          status?: Database["public"]["Enums"]["plan_status"]
          support_enabled?: boolean
          tagline?: string | null
          tickets_enabled?: boolean
          trial?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      platform_operation_keys: {
        Row: {
          actor_user_id: string
          company_id: string | null
          created_at: string
          operation: string
          request_key: string
          result: Json | null
        }
        Insert: {
          actor_user_id: string
          company_id?: string | null
          created_at?: string
          operation: string
          request_key: string
          result?: Json | null
        }
        Update: {
          actor_user_id?: string
          company_id?: string | null
          created_at?: string
          operation?: string
          request_key?: string
          result?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "platform_operation_keys_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_settings: {
        Row: {
          key: string
          updated_at: string
          updated_by: string | null
          value: Json
        }
        Insert: {
          key: string
          updated_at?: string
          updated_by?: string | null
          value: Json
        }
        Update: {
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: Json
        }
        Relationships: [
          {
            foreignKeyName: "platform_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      product_categories: {
        Row: {
          company_id: string
          created_at: string
          description: string | null
          id: string
          name: string
          status: Database["public"]["Enums"]["product_status"]
          updated_at: string
        }
        Insert: {
          company_id: string
          created_at?: string
          description?: string | null
          id?: string
          name: string
          status?: Database["public"]["Enums"]["product_status"]
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          status?: Database["public"]["Enums"]["product_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_categories_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          barcode: string | null
          category_id: string | null
          company_id: string
          cost_price: number
          created_at: string
          description: string | null
          id: string
          minimum_stock: number
          name: string
          promo_price: number | null
          promo_starts_at: string | null
          promo_ends_at: string | null
          sale_price: number
          show_in_catalog: boolean
          tracks_stock: boolean
          is_addon: boolean
          accepts_addons: boolean
          sku: string | null
          status: Database["public"]["Enums"]["product_status"]
          stock_quantity: number
          unit: Database["public"]["Enums"]["product_unit"]
          updated_at: string
        }
        Insert: {
          barcode?: string | null
          category_id?: string | null
          company_id: string
          cost_price?: number
          created_at?: string
          description?: string | null
          id?: string
          minimum_stock?: number
          name: string
          promo_price?: number | null
          promo_starts_at?: string | null
          promo_ends_at?: string | null
          sale_price?: number
          show_in_catalog?: boolean
          tracks_stock?: boolean
          is_addon?: boolean
          accepts_addons?: boolean
          sku?: string | null
          status?: Database["public"]["Enums"]["product_status"]
          stock_quantity?: number
          unit?: Database["public"]["Enums"]["product_unit"]
          updated_at?: string
        }
        Update: {
          barcode?: string | null
          category_id?: string | null
          company_id?: string
          cost_price?: number
          created_at?: string
          description?: string | null
          id?: string
          minimum_stock?: number
          name?: string
          promo_price?: number | null
          promo_starts_at?: string | null
          promo_ends_at?: string | null
          sale_price?: number
          show_in_catalog?: boolean
          tracks_stock?: boolean
          is_addon?: boolean
          accepts_addons?: boolean
          sku?: string | null
          status?: Database["public"]["Enums"]["product_status"]
          stock_quantity?: number
          unit?: Database["public"]["Enums"]["product_unit"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "product_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "products_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      professional_availability: {
        Row: {
          active: boolean
          created_at: string
          end_time: string
          id: string
          professional_id: string
          start_time: string
          updated_at: string
          weekday: number
        }
        Insert: {
          active?: boolean
          created_at?: string
          end_time: string
          id?: string
          professional_id: string
          start_time: string
          updated_at?: string
          weekday: number
        }
        Update: {
          active?: boolean
          created_at?: string
          end_time?: string
          id?: string
          professional_id?: string
          start_time?: string
          updated_at?: string
          weekday?: number
        }
        Relationships: [
          {
            foreignKeyName: "professional_availability_professional_id_fkey"
            columns: ["professional_id"]
            isOneToOne: false
            referencedRelation: "professional_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      professional_blocks: {
        Row: {
          company_id: string
          created_at: string
          created_by: string | null
          ends_at: string
          id: string
          professional_id: string
          reason: string | null
          starts_at: string
        }
        Insert: {
          company_id: string
          created_at?: string
          created_by?: string | null
          ends_at: string
          id?: string
          professional_id: string
          reason?: string | null
          starts_at: string
        }
        Update: {
          company_id?: string
          created_at?: string
          created_by?: string | null
          ends_at?: string
          id?: string
          professional_id?: string
          reason?: string | null
          starts_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "professional_blocks_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "professional_blocks_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "professional_blocks_professional_id_fkey"
            columns: ["professional_id"]
            isOneToOne: false
            referencedRelation: "professional_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      professional_commission_rates: {
        Row: {
          company_id: string
          percent: number
          professional_id: string
          updated_at: string
          updated_by: string | null
          valid_from: string
        }
        Insert: {
          company_id?: string
          percent?: number
          professional_id?: string
          updated_at?: string
          updated_by?: string | null
          valid_from?: string
        }
        Update: {
          company_id?: string
          percent?: number
          professional_id?: string
          updated_at?: string
          updated_by?: string | null
          valid_from?: string
        }
        Relationships: []
      }
      professional_profiles: {
        Row: {
          online_booking: boolean
          active: boolean
          color: string
          company_id: string
          company_member_id: string
          created_at: string
          display_name: string
          health_access: boolean
          id: string
          notes: string | null
          phone: string | null
          specialty: string | null
          updated_at: string
        }
        Insert: {
          online_booking?: boolean
          active?: boolean
          color?: string
          company_id: string
          company_member_id: string
          created_at?: string
          display_name: string
          health_access?: boolean
          id?: string
          notes?: string | null
          phone?: string | null
          specialty?: string | null
          updated_at?: string
        }
        Update: {
          online_booking?: boolean
          active?: boolean
          color?: string
          company_id?: string
          company_member_id?: string
          created_at?: string
          display_name?: string
          health_access?: boolean
          id?: string
          notes?: string | null
          phone?: string | null
          specialty?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "professional_profiles_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "professional_profiles_company_member_id_fkey"
            columns: ["company_member_id"]
            isOneToOne: true
            referencedRelation: "company_members"
            referencedColumns: ["id"]
          },
        ]
      }
      professional_services: {
        Row: {
          created_at: string
          duration_override_minutes: number | null
          id: string
          price_override: number | null
          professional_id: string
          service_id: string
        }
        Insert: {
          created_at?: string
          duration_override_minutes?: number | null
          id?: string
          price_override?: number | null
          professional_id: string
          service_id: string
        }
        Update: {
          created_at?: string
          duration_override_minutes?: number | null
          id?: string
          price_override?: number | null
          professional_id?: string
          service_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "professional_services_professional_id_fkey"
            columns: ["professional_id"]
            isOneToOne: false
            referencedRelation: "professional_profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "professional_services_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          clerk_user_id: string | null
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          last_login_at: string | null
          role: Database["public"]["Enums"]["user_role"]
          status: Database["public"]["Enums"]["user_status"]
          updated_at: string
          user_id: string
        }
        Insert: {
          avatar_url?: string | null
          clerk_user_id?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          last_login_at?: string | null
          role?: Database["public"]["Enums"]["user_role"]
          status?: Database["public"]["Enums"]["user_status"]
          updated_at?: string
          user_id: string
        }
        Update: {
          avatar_url?: string | null
          clerk_user_id?: string | null
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          last_login_at?: string | null
          role?: Database["public"]["Enums"]["user_role"]
          status?: Database["public"]["Enums"]["user_status"]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      purchase_order_items: {
        Row: {
          company_id: string
          created_at: string
          description: string
          id: string
          product_id: string
          purchase_order_id: string
          quantity: number
          received_quantity: number
          total_amount: number
          unit_cost: number
        }
        Insert: {
          company_id: string
          created_at?: string
          description: string
          id?: string
          product_id: string
          purchase_order_id: string
          quantity: number
          received_quantity?: number
          total_amount: number
          unit_cost: number
        }
        Update: {
          company_id?: string
          created_at?: string
          description?: string
          id?: string
          product_id?: string
          purchase_order_id?: string
          quantity?: number
          received_quantity?: number
          total_amount?: number
          unit_cost?: number
        }
        Relationships: [
          {
            foreignKeyName: "purchase_order_items_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_order_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_order_items_purchase_order_id_fkey"
            columns: ["purchase_order_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_orders: {
        Row: {
          company_id: string
          created_at: string
          created_by: string | null
          discount_amount: number
          due_date: string | null
          expected_at: string | null
          id: string
          notes: string | null
          order_number: string | null
          ordered_at: string | null
          received_at: string | null
          status: Database["public"]["Enums"]["purchase_order_status"]
          subtotal: number
          supplier_id: string
          total_amount: number
          updated_at: string
        }
        Insert: {
          company_id: string
          created_at?: string
          created_by?: string | null
          discount_amount?: number
          due_date?: string | null
          expected_at?: string | null
          id?: string
          notes?: string | null
          order_number?: string | null
          ordered_at?: string | null
          received_at?: string | null
          status?: Database["public"]["Enums"]["purchase_order_status"]
          subtotal?: number
          supplier_id: string
          total_amount?: number
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          created_by?: string | null
          discount_amount?: number
          due_date?: string | null
          expected_at?: string | null
          id?: string
          notes?: string | null
          order_number?: string | null
          ordered_at?: string | null
          received_at?: string | null
          status?: Database["public"]["Enums"]["purchase_order_status"]
          subtotal?: number
          supplier_id?: string
          total_amount?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_orders_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_orders_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "purchase_orders_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_receipt_items: {
        Row: {
          company_id: string
          created_at: string
          id: string
          previous_cost_price: number
          product_id: string
          purchase_order_item_id: string
          purchase_receipt_id: string
          quantity: number
          total_amount: number
          unit_cost: number
        }
        Insert: {
          company_id: string
          created_at?: string
          id?: string
          previous_cost_price?: number
          product_id: string
          purchase_order_item_id: string
          purchase_receipt_id: string
          quantity: number
          total_amount: number
          unit_cost: number
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          previous_cost_price?: number
          product_id?: string
          purchase_order_item_id?: string
          purchase_receipt_id?: string
          quantity?: number
          total_amount?: number
          unit_cost?: number
        }
        Relationships: [
          {
            foreignKeyName: "purchase_receipt_items_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_receipt_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_receipt_items_purchase_order_item_id_fkey"
            columns: ["purchase_order_item_id"]
            isOneToOne: false
            referencedRelation: "purchase_order_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_receipt_items_purchase_receipt_id_fkey"
            columns: ["purchase_receipt_id"]
            isOneToOne: false
            referencedRelation: "purchase_receipts"
            referencedColumns: ["id"]
          },
        ]
      }
      purchase_receipts: {
        Row: {
          company_id: string
          created_at: string
          id: string
          notes: string | null
          purchase_order_id: string
          received_at: string
          received_by: string
          status: Database["public"]["Enums"]["purchase_receipt_status"]
          supplier_id: string
          total_amount: number
        }
        Insert: {
          company_id: string
          created_at?: string
          id?: string
          notes?: string | null
          purchase_order_id: string
          received_at?: string
          received_by: string
          status?: Database["public"]["Enums"]["purchase_receipt_status"]
          supplier_id: string
          total_amount?: number
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          notes?: string | null
          purchase_order_id?: string
          received_at?: string
          received_by?: string
          status?: Database["public"]["Enums"]["purchase_receipt_status"]
          supplier_id?: string
          total_amount?: number
        }
        Relationships: [
          {
            foreignKeyName: "purchase_receipts_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_receipts_purchase_order_id_fkey"
            columns: ["purchase_order_id"]
            isOneToOne: false
            referencedRelation: "purchase_orders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_receipts_received_by_fkey"
            columns: ["received_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "purchase_receipts_supplier_id_fkey"
            columns: ["supplier_id"]
            isOneToOne: false
            referencedRelation: "suppliers"
            referencedColumns: ["id"]
          },
        ]
      }
      sale_item_professionals: {
        Row: {
          company_id: string
          professional_id: string
          sale_item_id: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          company_id?: string
          professional_id?: string
          sale_item_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          company_id?: string
          professional_id?: string
          sale_item_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      sale_items: {
        Row: {
          company_id: string
          created_at: string
          description: string
          discount_amount: number
          id: string
          item_type: Database["public"]["Enums"]["sale_item_type"]
          note: string | null
          product_id: string | null
          quantity: number
          sale_id: string
          service_id: string | null
          subtotal: number
          total_amount: number
          unit_cost: number
          unit_price: number
        }
        Insert: {
          company_id: string
          created_at?: string
          description: string
          discount_amount?: number
          id?: string
          item_type: Database["public"]["Enums"]["sale_item_type"]
          note?: string | null
          product_id?: string | null
          quantity: number
          sale_id: string
          service_id?: string | null
          subtotal: number
          total_amount: number
          unit_cost?: number
          unit_price: number
        }
        Update: {
          company_id?: string
          created_at?: string
          description?: string
          discount_amount?: number
          id?: string
          item_type?: Database["public"]["Enums"]["sale_item_type"]
          note?: string | null
          product_id?: string | null
          quantity?: number
          sale_id?: string
          service_id?: string | null
          subtotal?: number
          total_amount?: number
          unit_cost?: number
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "sale_items_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_items_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_items_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_items_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
        ]
      }
      sale_payments: {
        Row: {
          amount: number
          company_id: string
          created_at: string
          id: string
          method: Database["public"]["Enums"]["sale_payment_method"]
          notes: string | null
          paid_at: string | null
          sale_id: string
          status: Database["public"]["Enums"]["sale_payment_status"]
          updated_at: string
        }
        Insert: {
          amount: number
          company_id: string
          created_at?: string
          id?: string
          method: Database["public"]["Enums"]["sale_payment_method"]
          notes?: string | null
          paid_at?: string | null
          sale_id: string
          status?: Database["public"]["Enums"]["sale_payment_status"]
          updated_at?: string
        }
        Update: {
          amount?: number
          company_id?: string
          created_at?: string
          id?: string
          method?: Database["public"]["Enums"]["sale_payment_method"]
          notes?: string | null
          paid_at?: string | null
          sale_id?: string
          status?: Database["public"]["Enums"]["sale_payment_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "sale_payments_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_payments_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
        ]
      }
      sales: {
        Row: {
          cancelled_at: string | null
          cancelled_by: string | null
          cancelled_reason: string | null
          company_id: string
          completed_at: string | null
          courtesy_reason: string | null
          created_at: string
          customer_id: string | null
          discount_amount: number
          estimated_margin: number
          id: string
          loyalty_discount_amount: number
          loyalty_points_redeemed: number
          notes: string | null
          payment_status: Database["public"]["Enums"]["sale_payment_status"]
          sold_at: string
          status: Database["public"]["Enums"]["sale_status"]
          subtotal: number
          total_amount: number
          total_cost: number
          updated_at: string
          user_id: string
        }
        Insert: {
          cancelled_at?: string | null
          cancelled_by?: string | null
          cancelled_reason?: string | null
          company_id: string
          completed_at?: string | null
          courtesy_reason?: string | null
          created_at?: string
          customer_id?: string | null
          discount_amount?: number
          estimated_margin?: number
          id?: string
          loyalty_discount_amount?: number
          loyalty_points_redeemed?: number
          notes?: string | null
          payment_status?: Database["public"]["Enums"]["sale_payment_status"]
          sold_at?: string
          status?: Database["public"]["Enums"]["sale_status"]
          subtotal?: number
          total_amount?: number
          total_cost?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          cancelled_at?: string | null
          cancelled_by?: string | null
          cancelled_reason?: string | null
          company_id?: string
          completed_at?: string | null
          courtesy_reason?: string | null
          created_at?: string
          customer_id?: string | null
          discount_amount?: number
          estimated_margin?: number
          id?: string
          loyalty_discount_amount?: number
          loyalty_points_redeemed?: number
          notes?: string | null
          payment_status?: Database["public"]["Enums"]["sale_payment_status"]
          sold_at?: string
          status?: Database["public"]["Enums"]["sale_status"]
          subtotal?: number
          total_amount?: number
          total_cost?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sales_cancelled_by_fkey"
            columns: ["cancelled_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "sales_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      service_categories: {
        Row: {
          company_id: string
          created_at: string
          description: string | null
          id: string
          name: string
          status: Database["public"]["Enums"]["service_status"]
          updated_at: string
        }
        Insert: {
          company_id: string
          created_at?: string
          description?: string | null
          id?: string
          name: string
          status?: Database["public"]["Enums"]["service_status"]
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          description?: string | null
          id?: string
          name?: string
          status?: Database["public"]["Enums"]["service_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "service_categories_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      services: {
        Row: {
          online_booking: boolean
          category_id: string | null
          company_id: string
          cost_price: number
          created_at: string
          description: string | null
          duration_minutes: number
          id: string
          name: string
          sale_price: number
          status: Database["public"]["Enums"]["service_status"]
          updated_at: string
        }
        Insert: {
          online_booking?: boolean
          category_id?: string | null
          company_id: string
          cost_price?: number
          created_at?: string
          description?: string | null
          duration_minutes?: number
          id?: string
          name: string
          sale_price?: number
          status?: Database["public"]["Enums"]["service_status"]
          updated_at?: string
        }
        Update: {
          online_booking?: boolean
          category_id?: string | null
          company_id?: string
          cost_price?: number
          created_at?: string
          description?: string | null
          duration_minutes?: number
          id?: string
          name?: string
          sale_price?: number
          status?: Database["public"]["Enums"]["service_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "services_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "service_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "services_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_movements: {
        Row: {
          company_id: string
          created_at: string
          created_by: string | null
          direction: Database["public"]["Enums"]["stock_movement_direction"]
          id: string
          product_id: string
          quantity: number
          reason: string
          reference_id: string | null
          source: Database["public"]["Enums"]["stock_movement_source"]
          stock_after: number
          stock_before: number
        }
        Insert: {
          company_id: string
          created_at?: string
          created_by?: string | null
          direction: Database["public"]["Enums"]["stock_movement_direction"]
          id?: string
          product_id: string
          quantity: number
          reason: string
          reference_id?: string | null
          source: Database["public"]["Enums"]["stock_movement_source"]
          stock_after: number
          stock_before: number
        }
        Update: {
          company_id?: string
          created_at?: string
          created_by?: string | null
          direction?: Database["public"]["Enums"]["stock_movement_direction"]
          id?: string
          product_id?: string
          quantity?: number
          reason?: string
          reference_id?: string | null
          source?: Database["public"]["Enums"]["stock_movement_source"]
          stock_after?: number
          stock_before?: number
        }
        Relationships: [
          {
            foreignKeyName: "stock_movements_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "stock_movements_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "stock_movements_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      subscription_payments: {
        Row: {
          amount: number
          amount_with_tax: number | null
          card_attempts: number
          card_brand: string | null
          card_last4: string | null
          card_submitted_at: string | null
          charge_method: string | null
          company_id: string
          created_at: string
          currency: string
          due_at: string | null
          end_to_end_id: string | null
          external_reference: string | null
          id: string
          method: string | null
          notes: string | null
          order_number: number
          paid_at: string | null
          payer_document: string | null
          payer_name: string | null
          pix_qr_code_base64: string | null
          pix_qr_code_text: string | null
          pix_qr_code_url: string | null
          plan_id: string
          provider: string
          provider_transaction_id: string | null
          recorded_by: string | null
          status: Database["public"]["Enums"]["subscription_payment_status"]
          status_checks: number
          subscription_id: string | null
          tax_amount: number | null
          updated_at: string
        }
        Insert: {
          amount: number
          amount_with_tax?: number | null
          card_attempts?: number
          card_brand?: string | null
          card_last4?: string | null
          card_submitted_at?: string | null
          charge_method?: string | null
          company_id: string
          created_at?: string
          currency?: string
          due_at?: string | null
          end_to_end_id?: string | null
          external_reference?: string | null
          id?: string
          method?: string | null
          notes?: string | null
          paid_at?: string | null
          payer_document?: string | null
          payer_name?: string | null
          pix_qr_code_base64?: string | null
          pix_qr_code_text?: string | null
          pix_qr_code_url?: string | null
          plan_id: string
          provider?: string
          provider_transaction_id?: string | null
          recorded_by?: string | null
          status?: Database["public"]["Enums"]["subscription_payment_status"]
          status_checks?: number
          subscription_id?: string | null
          tax_amount?: number | null
          updated_at?: string
        }
        Update: {
          amount?: number
          amount_with_tax?: number | null
          card_attempts?: number
          card_brand?: string | null
          card_last4?: string | null
          card_submitted_at?: string | null
          charge_method?: string | null
          company_id?: string
          created_at?: string
          currency?: string
          due_at?: string | null
          end_to_end_id?: string | null
          external_reference?: string | null
          id?: string
          method?: string | null
          notes?: string | null
          paid_at?: string | null
          payer_document?: string | null
          payer_name?: string | null
          pix_qr_code_base64?: string | null
          pix_qr_code_text?: string | null
          pix_qr_code_url?: string | null
          plan_id?: string
          provider?: string
          provider_transaction_id?: string | null
          recorded_by?: string | null
          status?: Database["public"]["Enums"]["subscription_payment_status"]
          status_checks?: number
          subscription_id?: string | null
          tax_amount?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscription_payments_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscription_payments_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscription_payments_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "subscription_payments_subscription_id_fkey"
            columns: ["subscription_id"]
            isOneToOne: false
            referencedRelation: "subscriptions"
            referencedColumns: ["id"]
          },
        ]
      }
      subscriptions: {
        Row: {
          cancelled_at: string | null
          company_id: string
          created_at: string
          expires_at: string | null
          id: string
          lifetime: boolean
          plan_id: string
          provider: string | null
          provider_customer_id: string | null
          provider_subscription_id: string | null
          starts_at: string
          status: Database["public"]["Enums"]["subscription_status"]
          trial_claimed_by: string | null
          updated_at: string
        }
        Insert: {
          cancelled_at?: string | null
          company_id: string
          created_at?: string
          expires_at?: string | null
          id?: string
          lifetime?: boolean
          plan_id: string
          provider?: string | null
          provider_customer_id?: string | null
          provider_subscription_id?: string | null
          starts_at?: string
          status: Database["public"]["Enums"]["subscription_status"]
          trial_claimed_by?: string | null
          updated_at?: string
        }
        Update: {
          cancelled_at?: string | null
          company_id?: string
          created_at?: string
          expires_at?: string | null
          id?: string
          lifetime?: boolean
          plan_id?: string
          provider?: string | null
          provider_customer_id?: string | null
          provider_subscription_id?: string | null
          starts_at?: string
          status?: Database["public"]["Enums"]["subscription_status"]
          trial_claimed_by?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: true
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_trial_claimed_by_fkey"
            columns: ["trial_claimed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      supplier_products: {
        Row: {
          company_id: string
          created_at: string
          id: string
          lead_time_days: number | null
          minimum_order_quantity: number
          product_id: string
          supplier_code: string | null
          supplier_id: string
          unit_cost: number
          updated_at: string
        }
        Insert: {
          company_id: string
          created_at?: string
          id?: string
          lead_time_days?: number | null
          minimum_order_quantity?: number
          product_id: string
          supplier_code?: string | null
          supplier_id: string
          unit_cost?: number
          updated_at?: string
        }
        Update: {
          company_id?: string
          created_at?: string
          id?: string
          lead_time_days?: number | null
          minimum_order_quantity?: number
          product_id?: string
          supplier_code?: string | null
          supplier_id?: string
          unit_cost?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "supplier_products_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_products_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supplier_products_supplier_id_fkey"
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
          address_number: string | null
          city: string | null
          company_id: string
          complement: string | null
          created_at: string
          document: string | null
          email: string | null
          id: string
          legal_name: string | null
          name: string
          neighborhood: string | null
          notes: string | null
          phone: string | null
          postal_code: string | null
          state: string | null
          status: Database["public"]["Enums"]["supplier_status"]
          updated_at: string
          whatsapp: string | null
        }
        Insert: {
          address?: string | null
          address_number?: string | null
          city?: string | null
          company_id: string
          complement?: string | null
          created_at?: string
          document?: string | null
          email?: string | null
          id?: string
          legal_name?: string | null
          name: string
          neighborhood?: string | null
          notes?: string | null
          phone?: string | null
          postal_code?: string | null
          state?: string | null
          status?: Database["public"]["Enums"]["supplier_status"]
          updated_at?: string
          whatsapp?: string | null
        }
        Update: {
          address?: string | null
          address_number?: string | null
          city?: string | null
          company_id?: string
          complement?: string | null
          created_at?: string
          document?: string | null
          email?: string | null
          id?: string
          legal_name?: string | null
          name?: string
          neighborhood?: string | null
          notes?: string | null
          phone?: string | null
          postal_code?: string | null
          state?: string | null
          status?: Database["public"]["Enums"]["supplier_status"]
          updated_at?: string
          whatsapp?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "suppliers_company_id_fkey"
            columns: ["company_id"]
            isOneToOne: false
            referencedRelation: "companies"
            referencedColumns: ["id"]
          },
        ]
      }
      trial_signup_events: {
        Row: {
          consumed_at: string | null
          created_at: string
          id: string
          ip_hash: string
          outcome: string
          user_id: string
        }
        Insert: {
          consumed_at?: string | null
          created_at?: string
          id?: string
          ip_hash: string
          outcome: string
          user_id: string
        }
        Update: {
          consumed_at?: string | null
          created_at?: string
          id?: string
          ip_hash?: string
          outcome?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "trial_signup_events_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      two_factor_session_verifications: {
        Row: {
          clerk_session_id: string
          user_id: string
          verified_at: string
        }
        Insert: {
          clerk_session_id: string
          user_id: string
          verified_at?: string
        }
        Update: {
          clerk_session_id?: string
          user_id?: string
          verified_at?: string
        }
        Relationships: []
      }
      user_two_factor: {
        Row: {
          created_at: string
          enabled: boolean
          enabled_at: string | null
          failed_attempts: number
          last_used_step: number
          locked_until: string | null
          secret_enc: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          enabled?: boolean
          enabled_at?: string | null
          failed_attempts?: number
          last_used_step?: number
          locked_until?: string | null
          secret_enc: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          enabled?: boolean
          enabled_at?: string | null
          failed_attempts?: number
          last_used_step?: number
          locked_until?: string | null
          secret_enc?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_two_factor_backup_codes: {
        Row: {
          code_hash: string
          created_at: string
          id: string
          used_at: string | null
          user_id: string
        }
        Insert: {
          code_hash: string
          created_at?: string
          id?: string
          used_at?: string | null
          user_id: string
        }
        Update: {
          code_hash?: string
          created_at?: string
          id?: string
          used_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      user_consents: {
        Row: {
          consent_type: string
          context: string
          created_at: string
          document_hash: string
          document_type: string
          document_version_id: string
          granted: boolean
          granted_at: string
          id: string
          user_id: string
        }
        Insert: {
          consent_type: string
          context: string
          created_at?: string
          document_hash: string
          document_type: string
          document_version_id: string
          granted?: boolean
          granted_at?: string
          id?: string
          user_id: string
        }
        Update: {
          consent_type?: string
          context?: string
          created_at?: string
          document_hash?: string
          document_type?: string
          document_version_id?: string
          granted?: boolean
          granted_at?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_consents_document_version_id_fkey"
            columns: ["document_version_id"]
            isOneToOne: false
            referencedRelation: "legal_document_versions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "user_consents_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      user_preferences: {
        Row: {
          created_at: string
          density: string
          email_notifications_enabled: boolean
          locale: string
          notifications_enabled: boolean
          theme: string
          timezone: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          density?: string
          email_notifications_enabled?: boolean
          locale?: string
          notifications_enabled?: boolean
          theme?: string
          timezone?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          density?: string
          email_notifications_enabled?: boolean
          locale?: string
          notifications_enabled?: boolean
          theme?: string
          timezone?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_preferences_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      user_presence: {
        Row: {
          last_seen_at: string
          user_id: string
        }
        Insert: {
          last_seen_at?: string
          user_id: string
        }
        Update: {
          last_seen_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_presence_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      user_session_slots: {
        Row: {
          first_seen_at: string
          last_seen_at: string
          session_id: string
          state: string
          user_id: string
          verified_at: string
        }
        Insert: {
          first_seen_at?: string
          last_seen_at?: string
          session_id: string
          state: string
          user_id: string
          verified_at?: string
        }
        Update: {
          first_seen_at?: string
          last_seen_at?: string
          session_id?: string
          state?: string
          user_id?: string
          verified_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_session_slots_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      webhook_deliveries: {
        Row: {
          detail: string | null
          external_id: string | null
          id: string
          outcome: string
          payment_id: string | null
          provider: string
          received_at: string
        }
        Insert: {
          detail?: string | null
          external_id?: string | null
          id?: string
          outcome: string
          payment_id?: string | null
          provider: string
          received_at?: string
        }
        Update: {
          detail?: string | null
          external_id?: string | null
          id?: string
          outcome?: string
          payment_id?: string | null
          provider?: string
          received_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "webhook_deliveries_payment_id_fkey"
            columns: ["payment_id"]
            isOneToOne: false
            referencedRelation: "subscription_payments"
            referencedColumns: ["id"]
          },
        ]
      }
      zz_scripts: {
        Row: {
          body: string
          name: string
        }
        Insert: {
          body: string
          name: string
        }
        Update: {
          body?: string
          name?: string
        }
        Relationships: []
      }
    }
    Views: {
      customer_package_credit_balances: {
        Row: {
          company_id: string | null
          credit_id: string | null
          customer_package_id: string | null
          remaining: number | null
          reserved: number | null
          service_id: string | null
          sessions: number | null
          used: number | null
        }
        Relationships: []
      }
    }
    Functions: {
      add_existing_company_member: {
        Args: {
          p_email: string
          p_role?: Database["public"]["Enums"]["company_role"]
        }
        Returns: {
          company_id: string
          created_at: string
          id: string
          role: Database["public"]["Enums"]["company_role"]
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "company_members"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      add_sale_payment: {
        Args: {
          p_amount: number
          p_method: Database["public"]["Enums"]["sale_payment_method"]
          p_notes?: string
          p_sale_id: string
        }
        Returns: {
          amount: number
          company_id: string
          created_at: string
          id: string
          method: Database["public"]["Enums"]["sale_payment_method"]
          notes: string | null
          paid_at: string | null
          sale_id: string
          status: Database["public"]["Enums"]["sale_payment_status"]
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "sale_payments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      adjust_loyalty_points: {
        Args: { p_customer_id: string; p_points: number; p_reason: string }
        Returns: number
      }
      adjust_product_stock: {
        Args: { p_new_quantity: number; p_product_id: string; p_reason: string }
        Returns: {
          barcode: string | null
          category_id: string | null
          company_id: string
          cost_price: number
          created_at: string
          description: string | null
          id: string
          minimum_stock: number
          name: string
          sale_price: number
          sku: string | null
          status: Database["public"]["Enums"]["product_status"]
          stock_quantity: number
          unit: Database["public"]["Enums"]["product_unit"]
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "products"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_add_company_member: {
        Args: {
          p_company_id: string
          p_email: string
          p_reason: string
          p_request_key: string
          p_role: Database["public"]["Enums"]["company_role"]
        }
        Returns: Json
      }
      admin_adjust_access_expiry: {
        Args: { p_company_id: string; p_expires_at: string; p_reason?: string }
        Returns: Json
      }
      admin_assign_plan: {
        Args: {
          p_company_id: string
          p_days?: number
          p_plan_id: string
          p_reason?: string
        }
        Returns: Json
      }
      admin_audit_payment_reverify: {
        Args: { p_outcome: string; p_payment_id: string }
        Returns: undefined
      }
      admin_audit_reconciliation: {
        Args: {
          p_checked: number
          p_confirmed: number
          p_errors: number
          p_still_pending: number
        }
        Returns: undefined
      }
      admin_cancel_subscription: {
        Args: { p_company_id: string; p_reason?: string }
        Returns: undefined
      }
      admin_find_user_by_email: {
        Args: { p_email: string }
        Returns: {
          clerk_linked: boolean
          email: string
          full_name: string
          role: Database["public"]["Enums"]["user_role"]
          status: Database["public"]["Enums"]["user_status"]
          user_id: string
        }[]
      }
      admin_grant_access_days: {
        Args: {
          p_company_id: string
          p_days: number
          p_plan_id?: string
          p_reason?: string
        }
        Returns: Json
      }
      admin_grant_license: {
        Args: {
          p_company_id: string
          p_days: number
          p_kind: string
          p_plan_id: string
          p_reason: string
          p_request_key: string
        }
        Returns: Json
      }
      admin_mark_expired_subscriptions: { Args: never; Returns: number }
      admin_reactivate_subscription: {
        Args: { p_company_id: string; p_days?: number; p_reason?: string }
        Returns: Json
      }
      admin_record_manual_payment: {
        Args: {
          p_amount: number
          p_apply_access?: boolean
          p_company_id: string
          p_method: string
          p_notes?: string
          p_paid_at?: string
          p_plan_id: string
          p_reference?: string
          p_request_key?: string
        }
        Returns: Json
      }
      admin_release_30_days: {
        Args: { p_company_id: string; p_plan_id?: string; p_reason?: string }
        Returns: Json
      }
      admin_remove_company_member: {
        Args: { p_company_id: string; p_reason: string; p_user_id: string }
        Returns: undefined
      }
      admin_save_plan: {
        Args: { p_payload: Json; p_plan_id: string }
        Returns: string
      }
      admin_set_company_member_role: {
        Args: {
          p_company_id: string
          p_reason: string
          p_role: Database["public"]["Enums"]["company_role"]
          p_user_id: string
        }
        Returns: undefined
      }
      admin_sync_company_entitlements: {
        Args: { p_company_id: string }
        Returns: undefined
      }
      admin_transfer_company_ownership: {
        Args: {
          p_company_id: string
          p_new_owner_user_id: string
          p_reason: string
          p_request_key: string
        }
        Returns: Json
      }
      admin_reset_two_factor: {
        Args: { p_user_id: string }
        Returns: undefined
      }
      two_factor_gate_status: {
        Args: { p_session_id: string }
        Returns: Json
      }
      two_factor_reserve_attempt: {
        Args: { p_user_id: string }
        Returns: string
      }
      admin_update_company: {
        Args: {
          p_business_type: Database["public"]["Enums"]["business_type"]
          p_company_id: string
          p_name: string
        }
        Returns: undefined
      }
      admin_update_user_profile: {
        Args: { p_full_name: string; p_user_id: string }
        Returns: undefined
      }
      admin_void_manual_payment: {
        Args: { p_payment_id: string; p_reason?: string }
        Returns: undefined
      }
      authorize_trial_signup: {
        Args: { p_ip_hash: string; p_user_id: string }
        Returns: Json
      }
      cancel_purchase_order: {
        Args: { p_purchase_order_id: string; p_reason?: string }
        Returns: {
          company_id: string
          created_at: string
          created_by: string | null
          discount_amount: number
          due_date: string | null
          expected_at: string | null
          id: string
          notes: string | null
          order_number: string | null
          ordered_at: string | null
          received_at: string | null
          status: Database["public"]["Enums"]["purchase_order_status"]
          subtotal: number
          supplier_id: string
          total_amount: number
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "purchase_orders"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      cancel_purchase_receipt: {
        Args: { p_purchase_receipt_id: string; p_reason?: string }
        Returns: {
          company_id: string
          created_at: string
          id: string
          notes: string | null
          purchase_order_id: string
          received_at: string
          received_by: string
          status: Database["public"]["Enums"]["purchase_receipt_status"]
          supplier_id: string
          total_amount: number
        }
        SetofOptions: {
          from: "*"
          to: "purchase_receipts"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      cancel_sale: {
        Args: { p_reason?: string; p_sale_id: string }
        Returns: {
          cancelled_at: string | null
          cancelled_by: string | null
          cancelled_reason: string | null
          company_id: string
          completed_at: string | null
          created_at: string
          customer_id: string | null
          discount_amount: number
          estimated_margin: number
          id: string
          loyalty_discount_amount: number
          loyalty_points_redeemed: number
          notes: string | null
          payment_status: Database["public"]["Enums"]["sale_payment_status"]
          sold_at: string
          status: Database["public"]["Enums"]["sale_status"]
          subtotal: number
          total_amount: number
          total_cost: number
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "sales"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      claim_gateway_payment: {
        Args: {
          p_amount: number
          p_company_id: string
          p_currency?: string
          p_method?: string
          p_plan_id: string
          p_provider?: string
          p_stale_seconds?: number
        }
        Returns: {
          created: boolean
          has_charge: boolean
          payment_id: string
          payment_status: Database["public"]["Enums"]["subscription_payment_status"]
        }[]
      }
      claim_subscription_payment: {
        Args: {
          p_amount: number
          p_company_id: string
          p_currency?: string
          p_plan_id: string
          p_stale_seconds?: number
        }
        Returns: {
          created: boolean
          has_charge: boolean
          payment_id: string
          payment_status: Database["public"]["Enums"]["subscription_payment_status"]
        }[]
      }
      close_cash_register: {
        Args: {
          p_cash_register_id: string
          p_informed_cash_balance: number
          p_notes?: string
        }
        Returns: {
          cash_difference: number | null
          closed_at: string | null
          closed_by: string | null
          company_id: string
          created_at: string
          expected_cash_balance: number | null
          id: string
          informed_cash_balance: number | null
          notes: string | null
          opened_at: string
          opened_by: string
          opening_balance: number
          status: Database["public"]["Enums"]["cash_register_status"]
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "cash_registers"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      anamnesis_access: {
        Args: { p_company_id: string }
        Returns: string
      }
      create_anamnesis: {
        Args: {
          p_answers: Json
          p_authorized: boolean
          p_customer_id: string
          p_guardian_name?: string
          p_minor?: boolean
        }
        Returns: string
      }
      delete_customer_anamnesis: {
        Args: { p_customer_id: string }
        Returns: number
      }
      get_anamnesis: {
        Args: { p_record_id: string }
        Returns: Json
      }
      list_anamnesis: {
        Args: { p_customer_id: string }
        Returns: {
          can_open: boolean
          created_at: string
          filled_by_name: string
          id: string
        }[]
      }
      save_anamnesis_template: {
        Args: { p_company_id: string; p_questions: Json }
        Returns: undefined
      }
      set_anamnesis_access: {
        Args: { p_allowed: boolean; p_professional_id: string }
        Returns: undefined
      }
      complete_sale_as_courtesy: {
        Args: { p_reason: string; p_sale_id: string }
        Returns: Database["public"]["Tables"]["sales"]["Row"]
      }
      complete_appointment: {
        Args: {
          p_amount?: number
          p_appointment_id: string
          p_at_service_date?: boolean
          p_courtesy_reason?: string
          p_paid_today?: boolean
          p_method?: Database["public"]["Enums"]["sale_payment_method"]
        }
        Returns: {
          cancellation_reason: string | null
          company_id: string
          created_at: string
          created_by: string | null
          customer_id: string | null
          duration_minutes: number
          ends_at: string
          id: string
          notes: string | null
          price: number
          professional_id: string | null
          sale_id: string | null
          service_id: string
          starts_at: string
          status: Database["public"]["Enums"]["appointment_status"]
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "appointments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      complete_sale: {
        Args: { p_sale_id: string }
        Returns: {
          cancelled_at: string | null
          cancelled_by: string | null
          cancelled_reason: string | null
          company_id: string
          completed_at: string | null
          created_at: string
          customer_id: string | null
          discount_amount: number
          estimated_margin: number
          id: string
          loyalty_discount_amount: number
          loyalty_points_redeemed: number
          notes: string | null
          payment_status: Database["public"]["Enums"]["sale_payment_status"]
          sold_at: string
          status: Database["public"]["Enums"]["sale_status"]
          subtotal: number
          total_amount: number
          total_cost: number
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "sales"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      confirm_subscription_payment: {
        Args: {
          p_end_to_end_id: string
          p_event_id: string
          p_event_payload: Json
          p_event_type: string
          p_payment_id: string
          p_provider_amount?: number
          p_provider_status: Database["public"]["Enums"]["subscription_payment_status"]
        }
        Returns: {
          already_processed: boolean
          new_status: Database["public"]["Enums"]["subscription_payment_status"]
          not_found: boolean
          ok: boolean
          rejection: string
        }[]
      }
      create_appointment_with_items: {
        Args: {
          p_customer_id?: string
          p_duration_minutes?: number
          p_items?: Json
          p_notes?: string
          p_professional_id?: string
          p_starts_at?: string
        }
        Returns: Database["public"]["Tables"]["appointments"]["Row"]
      }
      create_appointment: {
        Args: {
          p_customer_id?: string
          p_duration_minutes?: number
          p_notes?: string
          p_price?: number
          p_professional_id?: string
          p_service_id?: string
          p_starts_at?: string
        }
        Returns: {
          cancellation_reason: string | null
          company_id: string
          created_at: string
          created_by: string | null
          customer_id: string | null
          duration_minutes: number
          ends_at: string
          id: string
          notes: string | null
          price: number
          professional_id: string | null
          sale_id: string | null
          service_id: string
          starts_at: string
          status: Database["public"]["Enums"]["appointment_status"]
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "appointments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_cash_movement: {
        Args: {
          p_amount: number
          p_description: string
          p_direction: Database["public"]["Enums"]["cash_movement_direction"]
          p_method: Database["public"]["Enums"]["sale_payment_method"]
        }
        Returns: {
          amount: number
          cash_register_id: string
          company_id: string
          created_at: string
          created_by: string
          description: string
          direction: Database["public"]["Enums"]["cash_movement_direction"]
          id: string
          method: Database["public"]["Enums"]["sale_payment_method"]
          sale_payment_id: string | null
          source: Database["public"]["Enums"]["cash_movement_source"]
        }
        SetofOptions: {
          from: "*"
          to: "cash_movements"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_company_with_owner: {
        Args: {
          p_business_type?: Database["public"]["Enums"]["business_type"]
          p_name: string
        }
        Returns: {
          business_type: Database["public"]["Enums"]["business_type"]
          created_at: string
          id: string
          name: string
          status: Database["public"]["Enums"]["company_status"]
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "companies"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_cost_center: {
        Args: { p_name: string }
        Returns: {
          active: boolean
          company_id: string
          created_at: string
          id: string
          name: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "cost_centers"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_financial_category: {
        Args: {
          p_kind: Database["public"]["Enums"]["financial_category_kind"]
          p_name: string
        }
        Returns: {
          active: boolean
          company_id: string
          created_at: string
          id: string
          kind: Database["public"]["Enums"]["financial_category_kind"]
          name: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "financial_categories"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_financial_entry: {
        Args: {
          p_amount: number
          p_category_id?: string
          p_cost_center_id?: string
          p_description: string
          p_direction: Database["public"]["Enums"]["financial_entry_direction"]
          p_method: Database["public"]["Enums"]["sale_payment_method"]
          p_notes?: string
          p_occurred_on: string
        }
        Returns: {
          amount: number
          category_id: string | null
          company_id: string
          cost_center_id: string | null
          created_at: string
          created_by: string | null
          customer_id: string | null
          description: string
          direction: Database["public"]["Enums"]["financial_entry_direction"]
          id: string
          method: Database["public"]["Enums"]["sale_payment_method"] | null
          notes: string | null
          occurred_on: string
          paid_at: string | null
          source_id: string | null
          source_type: string | null
          status: Database["public"]["Enums"]["financial_entry_status"]
          supplier_id: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "financial_entries"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_platform_plan: {
        Args: {
          p_access_duration_days?: number
          p_additional_user_limit?: number
          p_billing_interval?: Database["public"]["Enums"]["billing_interval"]
          p_code: string
          p_description?: string
          p_early_access_enabled?: boolean
          p_exclusive_groups_enabled?: boolean
          p_name: string
          p_price?: number
          p_sort_order?: number
          p_support_enabled?: boolean
          p_tickets_enabled?: boolean
          p_trial?: boolean
        }
        Returns: string
      }
      create_professional_block: {
        Args: {
          p_ends_at: string
          p_professional_id: string
          p_reason?: string
          p_starts_at: string
        }
        Returns: {
          company_id: string
          created_at: string
          created_by: string | null
          ends_at: string
          id: string
          professional_id: string
          reason: string | null
          starts_at: string
        }
        SetofOptions: {
          from: "*"
          to: "professional_blocks"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_purchase_order: {
        Args: {
          p_due_date?: string
          p_expected_at?: string
          p_items: Json
          p_notes?: string
          p_supplier_id: string
        }
        Returns: {
          company_id: string
          created_at: string
          created_by: string | null
          discount_amount: number
          due_date: string | null
          expected_at: string | null
          id: string
          notes: string | null
          order_number: string | null
          ordered_at: string | null
          received_at: string | null
          status: Database["public"]["Enums"]["purchase_order_status"]
          subtotal: number
          supplier_id: string
          total_amount: number
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "purchase_orders"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      current_profile_user_id: { Args: never; Returns: string }
      delete_professional_block: {
        Args: { p_block_id: string }
        Returns: undefined
      }
      ensure_profile: {
        Args: { p_email: string; p_full_name: string }
        Returns: string
      }
      expire_loyalty_points_batch: { Args: never; Returns: number }
      get_company_seat_usage: { Args: never; Returns: Json }
      get_current_legal_documents: {
        Args: never
        Returns: {
          content_hash: string
          document_type: string
          effective_at: string
          version: string
        }[]
      }
      get_my_legal_consent_history: {
        Args: never
        Returns: {
          consent_type: string
          context: string
          document_hash: string
          document_type: string
          granted: boolean
          granted_at: string
          version: string
        }[]
      }
      get_my_legal_consent_status: { Args: never; Returns: Json }
      get_my_trial_status: { Args: never; Returns: Json }
      get_platform_admin_overview: {
        Args: never
        Returns: {
          active_companies: number
          active_plans: number
          active_users: number
          companies_without_subscription: number
          inactive_companies: number
          inactive_users: number
          platform_admins: number
          subscriptions_active: number
          subscriptions_cancelled: number
          subscriptions_expired: number
          subscriptions_trialing: number
          suspended_users: number
          total_companies: number
          total_users: number
        }[]
      }
      get_platform_company_detail: {
        Args: { p_company_id: string }
        Returns: Json
      }
      get_platform_dashboard: { Args: never; Returns: Json }
      get_platform_payment_detail: {
        Args: { p_payment_id: string }
        Returns: Json
      }
      get_platform_settings: {
        Args: never
        Returns: {
          default_value: number
          description: string
          key: string
          max_value: number
          min_value: number
          updated_at: string
          updated_by_email: string
          value: number
        }[]
      }
      get_platform_user_detail: { Args: { p_user_id: string }; Returns: Json }
      get_public_plans: {
        Args: never
        Returns: {
          access_duration_days: number
          additional_user_limit: number
          benefits: Json
          benefits_title: string
          code: string
          compare_price: number
          contact_url: string
          cta_label: string
          currency: string
          description: string
          discount_percent: number
          early_access_enabled: boolean
          exclusive_groups_enabled: boolean
          highlight: string
          id: string
          kind: string
          name: string
          price: number
          promo_ends_at: string
          savings_amount: number
          sort_order: number
          status: Database["public"]["Enums"]["plan_status"]
          support_enabled: boolean
          tagline: string
          tickets_enabled: boolean
          trial: boolean
        }[]
      }
      grant_loyalty_points_for_sale: {
        Args: { p_sale_id: string }
        Returns: undefined
      }
      is_platform_admin: { Args: never; Returns: boolean }
      is_super_admin: { Args: never; Returns: boolean }
      legal_current_version: {
        Args: { p_type: string }
        Returns: {
          content_hash: string
          created_at: string
          document_type: string
          effective_at: string
          id: string
          status: string
          version: string
        }
        SetofOptions: {
          from: "*"
          to: "legal_document_versions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      list_company_team: {
        Args: never
        Returns: {
          avatar_url: string
          color: string
          display_name: string
          email: string
          full_name: string
          member_id: string
          notes: string
          phone: string
          professional_active: boolean
          professional_id: string
          role: Database["public"]["Enums"]["company_role"]
          specialty: string
          user_id: string
        }[]
      }
      list_platform_admin_companies: {
        Args: {
          p_limit?: number
          p_offset?: number
          p_plan_code?: string
          p_search?: string
          p_sort?: string
          p_status?: Database["public"]["Enums"]["company_status"]
          p_subscription?: string
        }
        Returns: {
          access_active: boolean
          business_type: Database["public"]["Enums"]["business_type"]
          company_id: string
          created_at: string
          members_count: number
          name: string
          owner_email: string
          owner_name: string
          paid_total: number
          plan_code: string
          plan_name: string
          status: Database["public"]["Enums"]["company_status"]
          subscription_expires_at: string
          subscription_status: Database["public"]["Enums"]["subscription_status"]
          total_count: number
        }[]
      }
      list_platform_admin_users: {
        Args: {
          p_limit?: number
          p_offset?: number
          p_plan_code?: string
          p_presence?: string
          p_role?: Database["public"]["Enums"]["user_role"]
          p_search?: string
          p_sort?: string
          p_status?: Database["public"]["Enums"]["user_status"]
          p_subscription?: string
        }
        Returns: {
          access_active: boolean
          clerk_linked: boolean
          company_id: string
          company_name: string
          company_role: Database["public"]["Enums"]["company_role"]
          created_at: string
          email: string
          full_name: string
          last_seen_at: string
          plan_code: string
          plan_name: string
          presence: string
          role: Database["public"]["Enums"]["user_role"]
          status: Database["public"]["Enums"]["user_status"]
          subscription_expires_at: string
          subscription_status: Database["public"]["Enums"]["subscription_status"]
          total_count: number
          user_id: string
        }[]
      }
      list_platform_administrators: {
        Args: never
        Returns: {
          clerk_linked: boolean
          created_at: string
          email: string
          full_name: string
          last_login_at: string
          role: Database["public"]["Enums"]["user_role"]
          status: Database["public"]["Enums"]["user_status"]
          user_id: string
        }[]
      }
      list_platform_audit: {
        Args: {
          p_actor_user_id?: string
          p_category?: string
          p_company_id?: string
          p_from?: string
          p_limit?: number
          p_offset?: number
          p_search?: string
          p_to?: string
        }
        Returns: {
          action: string
          actor_email: string
          actor_user_id: string
          category: string
          company_id: string
          company_name: string
          created_at: string
          entity_id: string
          entity_type: string
          id: string
          metadata: Json
          target_email: string
          target_user_id: string
          total_count: number
        }[]
      }
      list_platform_payment_events: {
        Args: {
          p_limit?: number
          p_offset?: number
          p_processed?: boolean
          p_provider?: string
        }
        Returns: {
          company_name: string
          created_at: string
          event_id: string
          event_row_id: string
          event_type: string
          payment_id: string
          processed: boolean
          processed_at: string
          provider: string
          total_count: number
        }[]
      }
      list_platform_payment_tickets: {
        Args: { p_limit?: number; p_offset?: number; p_status?: string }
        Returns: {
          amount: number
          company_id: string
          company_name: string
          created_at: string
          message: string
          opened_by_email: string
          order_number: number
          payment_id: string
          payment_status: Database["public"]["Enums"]["subscription_payment_status"]
          plan_name: string
          reason: string
          status: string
          ticket_id: string
          total_count: number
        }[]
      }
      open_payment_ticket: {
        Args: { p_message: string; p_payment_id: string; p_reason: string }
        Returns: string
      }
      resolve_platform_payment_ticket: {
        Args: { p_reply: string; p_ticket_id: string }
        Returns: undefined
      }
      list_platform_payments: {
        Args: {
          p_from?: string
          p_limit?: number
          p_method?: string
          p_offset?: number
          p_plan_code?: string
          p_provider?: string
          p_search?: string
          p_sort?: string
          p_status?: Database["public"]["Enums"]["subscription_payment_status"]
          p_to?: string
        }
        Returns: {
          amount: number
          company_id: string
          company_name: string
          created_at: string
          currency: string
          external_reference: string
          method: string
          order_number: number
          paid_at: string
          payment_id: string
          plan_code: string
          plan_name: string
          provider: string
          recorded_by_email: string
          status: Database["public"]["Enums"]["subscription_payment_status"]
          total_count: number
        }[]
      }
      list_platform_plan_history: {
        Args: { p_limit?: number; p_plan_id: string }
        Returns: {
          action: string
          actor_email: string
          created_at: string
          id: string
          metadata: Json
        }[]
      }
      list_platform_plans: {
        Args: never
        Returns: {
          access_duration_days: number
          active_subscriptions_count: number
          additional_user_limit: number
          benefits: Json
          benefits_title: string
          billing_interval: Database["public"]["Enums"]["billing_interval"]
          code: string
          compare_price: number
          contact_url: string
          created_at: string
          cta_label: string
          currency: string
          description: string
          discount_percent: number
          early_access_enabled: boolean
          exclusive_groups_enabled: boolean
          highlight: string
          is_protected: boolean
          kind: string
          lifetime: boolean
          name: string
          payments_count: number
          plan_id: string
          price: number
          promo_enabled: boolean
          promo_ends_at: string
          promo_starts_at: string
          promo_state: string
          public_visible: boolean
          show_compare_price: boolean
          show_discount_percent: boolean
          sort_order: number
          status: Database["public"]["Enums"]["plan_status"]
          subscriptions_count: number
          support_enabled: boolean
          tagline: string
          tickets_enabled: boolean
          trial: boolean
          updated_at: string
        }[]
      }
      list_platform_subscriptions: {
        Args: {
          p_expiring_days?: number
          p_limit?: number
          p_offset?: number
          p_plan_code?: string
          p_provider?: string
          p_search?: string
          p_sort?: string
          p_state?: string
        }
        Returns: {
          company_id: string
          company_name: string
          company_status: Database["public"]["Enums"]["company_status"]
          days_left: number
          expires_at: string
          last_paid_at: string
          lifetime: boolean
          paid_total: number
          plan_code: string
          plan_name: string
          provider: string
          starts_at: string
          state: string
          status: Database["public"]["Enums"]["subscription_status"]
          subscription_id: string
          total_count: number
          updated_at: string
        }[]
      }
      list_platform_webhook_deliveries: {
        Args: {
          p_from?: string
          p_limit?: number
          p_offset?: number
          p_outcome?: string
          p_provider?: string
          p_to?: string
        }
        Returns: {
          company_id: string
          company_name: string
          delivery_id: string
          detail: string
          external_id: string
          outcome: string
          payment_id: string
          provider: string
          received_at: string
          total_count: number
        }[]
      }
      open_cash_register: {
        Args: { p_notes?: string; p_opening_balance: number }
        Returns: {
          cash_difference: number | null
          closed_at: string | null
          closed_by: string | null
          company_id: string
          created_at: string
          expected_cash_balance: number | null
          id: string
          informed_cash_balance: number | null
          notes: string | null
          opened_at: string
          opened_by: string
          opening_balance: number
          status: Database["public"]["Enums"]["cash_register_status"]
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "cash_registers"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      pay_accounts_payable: {
        Args: {
          p_amount: number
          p_method: Database["public"]["Enums"]["sale_payment_method"]
          p_notes?: string
          p_payable_id: string
          p_payment_date?: string
        }
        Returns: {
          amount: number
          category_id: string | null
          company_id: string
          cost_center_id: string | null
          created_at: string
          created_by: string | null
          description: string
          due_date: string | null
          id: string
          issue_date: string
          notes: string | null
          paid_amount: number
          paid_at: string | null
          paid_method: Database["public"]["Enums"]["sale_payment_method"] | null
          purchase_order_id: string | null
          purchase_receipt_id: string | null
          status: Database["public"]["Enums"]["accounts_payable_status"]
          supplier_id: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "accounts_payable"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      plan_discount_percent: {
        Args: { p_compare: number; p_price: number }
        Returns: number
      }
      plan_kind: {
        Args: { p_code: string; p_lifetime: boolean; p_trial: boolean }
        Returns: string
      }
      plan_promo_state: {
        Args: {
          p_at?: string
          p_enabled: boolean
          p_ends: string
          p_starts: string
        }
        Returns: string
      }
      platform_apply_access: {
        Args: {
          p_company_id: string
          p_expires_at: string
          p_lifetime?: boolean
          p_plan_id: string
          p_provider?: string
          p_starts_at?: string
          p_status: Database["public"]["Enums"]["subscription_status"]
        }
        Returns: {
          cancelled_at: string | null
          company_id: string
          created_at: string
          expires_at: string | null
          id: string
          lifetime: boolean
          plan_id: string
          provider: string | null
          provider_customer_id: string | null
          provider_subscription_id: string | null
          starts_at: string
          status: Database["public"]["Enums"]["subscription_status"]
          trial_claimed_by: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "subscriptions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      platform_assert_company: {
        Args: { p_company_id: string }
        Returns: undefined
      }
      platform_assert_not_repeated: {
        Args: { p_action: string; p_company_id: string }
        Returns: undefined
      }
      platform_audit_category: { Args: { p_action: string }; Returns: string }
      platform_begin_operation: {
        Args: { p_company_id: string; p_key: string; p_operation: string }
        Returns: Json
      }
      platform_clean_reason: { Args: { p_reason: string }; Returns: string }
      platform_diagnostics: {
        Args: never
        Returns: {
          affected: number
          check_key: string
          hint: string
          label: string
          severity: string
        }[]
      }
      platform_extend_access_core: {
        Args: { p_company_id: string; p_days: number; p_plan_id: string }
        Returns: Record<string, unknown>
      }
      platform_finish_operation: {
        Args: { p_key: string; p_result: Json }
        Returns: undefined
      }
      platform_global_search: {
        Args: { p_query: string }
        Returns: {
          extra: string
          id: string
          kind: string
          subtitle: string
          title: string
        }[]
      }
      platform_integrations_status: { Args: never; Returns: Json }
      platform_payments_summary: {
        Args: { p_from?: string; p_to?: string }
        Returns: Json
      }
      platform_presence_status: {
        Args: { p_last_seen: string }
        Returns: string
      }
      platform_reconcile_candidates: {
        Args: { p_limit?: number; p_min_age_minutes?: number }
        Returns: {
          age_minutes: number
          company_id: string
          company_name: string
          created_at: string
          payment_id: string
        }[]
      }
      platform_safe_metadata: { Args: { p_meta: Json }; Returns: Json }
      platform_setting_definitions: {
        Args: never
        Returns: {
          default_value: number
          description: string
          key: string
          max_value: number
          min_value: number
        }[]
      }
      platform_setting_int: {
        Args: { p_default: number; p_key: string }
        Returns: number
      }
      platform_validate_plan_fields: {
        Args: {
          p_code: string
          p_days: number
          p_name: string
          p_price: number
          p_sort: number
          p_users: number
        }
        Returns: undefined
      }
      recalculate_sale_totals: {
        Args: { p_sale_id: string }
        Returns: {
          cancelled_at: string | null
          cancelled_by: string | null
          cancelled_reason: string | null
          company_id: string
          completed_at: string | null
          created_at: string
          customer_id: string | null
          discount_amount: number
          estimated_margin: number
          id: string
          loyalty_discount_amount: number
          loyalty_points_redeemed: number
          notes: string | null
          payment_status: Database["public"]["Enums"]["sale_payment_status"]
          sold_at: string
          status: Database["public"]["Enums"]["sale_status"]
          subtotal: number
          total_amount: number
          total_cost: number
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "sales"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      receive_purchase_order: {
        Args: { p_items: Json; p_notes?: string; p_purchase_order_id: string }
        Returns: {
          company_id: string
          created_at: string
          id: string
          notes: string | null
          purchase_order_id: string
          received_at: string
          received_by: string
          status: Database["public"]["Enums"]["purchase_receipt_status"]
          supplier_id: string
          total_amount: number
        }
        SetofOptions: {
          from: "*"
          to: "purchase_receipts"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      receive_sale_payment: {
        Args: {
          p_amount: number
          p_method: Database["public"]["Enums"]["sale_payment_method"]
          p_notes?: string
          p_paid_at?: string
          p_sale_id: string
        }
        Returns: {
          amount: number
          company_id: string
          created_at: string
          id: string
          method: Database["public"]["Enums"]["sale_payment_method"]
          notes: string | null
          paid_at: string | null
          sale_id: string
          status: Database["public"]["Enums"]["sale_payment_status"]
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "sale_payments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      record_legal_consent: {
        Args: {
          p_context?: string
          p_privacy_version: string
          p_terms_version: string
        }
        Returns: Json
      }
      redeem_loyalty_points: {
        Args: { p_points: number; p_sale_id: string }
        Returns: number
      }
      remove_draft_sale_payment: {
        Args: { p_payment_id: string }
        Returns: undefined
      }
      discard_draft_sale: {
        Args: { p_sale_id: string }
        Returns: undefined
      }
      hr_reverse_advance: {
        Args: { p_adjustment_id: string }
        Returns: undefined
      }
      register_session_slot: {
        Args: {
          p_active_session_ids: string[]
          p_session_id: string
          p_user_id: string
        }
        Returns: Json
      }
      release_session_slot: {
        Args: { p_session_id: string; p_user_id: string }
        Returns: boolean
      }
      remove_company_member: {
        Args: { p_member_id: string }
        Returns: undefined
      }
      report_agenda: {
        Args: { p_company_id: string; p_from: string; p_to: string }
        Returns: Json
      }
      report_commission: {
        Args: { p_company_id: string; p_from: string; p_to: string }
        Returns: Json
      }
      report_customers: {
        Args: {
          p_company_id: string
          p_from: string
          p_inactive_days?: number
          p_to: string
        }
        Returns: Json
      }
      report_quotes: {
        Args: { p_company_id: string; p_from_date: string; p_to_date: string }
        Returns: Json
      }
      report_sales: {
        Args: {
          p_company_id: string
          p_customer_id?: string
          p_from: string
          p_item?: string
          p_to: string
          p_user_id?: string
          p_without_customer?: boolean
        }
        Returns: Json
      }
      report_summary: {
        Args: {
          p_appointments_to: string
          p_company_id: string
          p_from: string
          p_to: string
        }
        Returns: Json
      }
      reschedule_appointment: {
        Args: { p_appointment_id: string; p_starts_at: string }
        Returns: {
          cancellation_reason: string | null
          company_id: string
          created_at: string
          created_by: string | null
          customer_id: string | null
          duration_minutes: number
          ends_at: string
          id: string
          notes: string | null
          price: number
          professional_id: string | null
          sale_id: string | null
          service_id: string
          starts_at: string
          status: Database["public"]["Enums"]["appointment_status"]
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "appointments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      reverse_loyalty_points_for_sale: {
        Args: { p_sale_id: string }
        Returns: undefined
      }
      seed_financial_defaults: {
        Args: { p_company_id: string }
        Returns: undefined
      }
      session_slot_status: { Args: { p_session_id?: string }; Returns: Json }
      set_commission_rate: {
        Args: { p_from: string; p_percent: number; p_professional_id: string }
        Returns: undefined
      }
      set_sale_item_professional: {
        Args: { p_professional_id: string; p_sale_item_id: string }
        Returns: undefined
      }
      charge_package_session: {
        Args: { p_appointment_id: string; p_charge: boolean }
        Returns: undefined
      }
      close_customer_package: {
        Args: { p_customer_package_id: string; p_reason?: string }
        Returns: Database["public"]["Tables"]["customer_packages"]["Row"]
      }
      extend_customer_package: {
        Args: { p_customer_package_id: string; p_expires_on: string }
        Returns: Database["public"]["Tables"]["customer_packages"]["Row"]
      }
      approve_booking_request: {
        Args: { p_professional_id?: string; p_request_id: string }
        Returns: Database["public"]["Tables"]["booking_requests"]["Row"]
      }
      expire_booking_requests: {
        Args: never
        Returns: undefined
      }
      refuse_booking_request: {
        Args: { p_reason?: string; p_request_id: string }
        Returns: Database["public"]["Tables"]["booking_requests"]["Row"]
      }
      save_booking_settings: {
        Args: {
          p_enabled: boolean
          p_max_days_ahead: number
          p_min_notice_hours: number
          p_notice: string | null
          p_professional_ids: string[]
          p_service_ids: string[]
          p_step_minutes: number
        }
        Returns: Database["public"]["Tables"]["company_booking_settings"]["Row"]
      }
      record_site_visit: {
        Args: {
          p_country: string | null
          p_device: string
          p_network: string
          p_path: string
          p_ping: boolean
          p_source: string | null
          p_visitor: string
        }
        Returns: undefined
      }
      get_platform_metrics: {
        Args: { p_period: string }
        Returns: Json
      }
      public_catalog_info: {
        Args: { p_slug: string }
        Returns: Json
      }
      public_catalog_review_info: {
        Args: { p_slug: string; p_token: string }
        Returns: Json
      }
      public_catalog_review_submit: {
        Args: {
          p_comment: string | null
          p_consent: boolean
          p_ip_hash: string | null
          p_slug: string
          p_stars: number
          p_token: string
        }
        Returns: Json
      }
      moderate_catalog_review: {
        Args: { p_reply?: string | null; p_review: string; p_status?: string | null }
        Returns: Database["public"]["Tables"]["catalog_reviews"]["Row"]
      }
      catalog_review_author: {
        Args: { p_name: string }
        Returns: string
      }
      public_catalog_order: {
        Args: {
          p_address: Json
          p_consent: boolean
          p_ip_hash: string | null
          p_items: Json
          p_name: string
          p_neighborhood_id: string | null
          p_payment: string
          p_phone: string
          p_slug: string
        }
        Returns: Json
      }
      public_catalog_logo: {
        Args: { p_slug: string }
        Returns: { content_type: string; data_base64: string }[]
      }
      public_catalog_photo: {
        Args: { p_product_id: string; p_slug: string }
        Returns: { content_type: string; data_base64: string }[]
      }
      save_catalog_settings: {
        Args: {
          p_background?: string | null
          p_delivery_fee_type: string
          p_delivery_fee_value: number
          p_enabled: boolean
          p_neighborhoods: Json
          p_slug: string
          p_store?: Json | null
          p_style?: string | null
          p_whatsapp: string
        }
        Returns: Database["public"]["Tables"]["catalog_settings"]["Row"]
      }
      public_booking_info: {
        Args: { p_slug: string }
        Returns: Json
      }
      public_booking_request: {
        Args: {
          p_consent: boolean
          p_ip_hash: string | null
          p_name: string
          p_notes: string | null
          p_professional_id: string | null
          p_service_id: string
          p_slug: string
          p_starts_at: string
          p_whatsapp: string
        }
        Returns: Json
      }
      public_booking_slots: {
        Args: { p_day: string; p_professional_id: string | null; p_service_id: string; p_slug: string }
        Returns: Json
      }
      reopen_package_session: {
        Args: { p_appointment_id: string }
        Returns: Database["public"]["Tables"]["appointments"]["Row"]
      }
      save_service_package: {
        Args: {
          p_id: string | null
          p_items: Json
          p_name: string
          p_price: number
          p_status?: Database["public"]["Enums"]["service_status"]
          p_validity_days: number | null
        }
        Returns: Database["public"]["Tables"]["service_packages"]["Row"]
      }
      sell_customer_package: {
        Args: {
          p_amount?: number
          p_customer_id: string
          p_method?: Database["public"]["Enums"]["sale_payment_method"]
          p_notes?: string
          p_package_id: string
          p_price?: number
        }
        Returns: Database["public"]["Tables"]["customer_packages"]["Row"]
      }
      set_appointment_items: {
        Args: { p_appointment_id: string; p_duration_minutes?: number; p_items: Json }
        Returns: Database["public"]["Tables"]["appointments"]["Row"]
      }
      set_message_template: {
        Args: { p_body: string; p_company_id: string; p_kind: string }
        Returns: undefined
      }
      set_revenue_goal: {
        Args: { p_company_id: string; p_target: number }
        Returns: {
          company_id: string
          month: string
          target: number
          updated_at: string
          updated_by: string | null
        }
      }
      set_appointment_status: {
        Args: {
          p_appointment_id: string
          p_reason?: string
          p_status: Database["public"]["Enums"]["appointment_status"]
        }
        Returns: {
          cancellation_reason: string | null
          company_id: string
          created_at: string
          created_by: string | null
          customer_id: string | null
          duration_minutes: number
          ends_at: string
          id: string
          notes: string | null
          price: number
          professional_id: string | null
          sale_id: string | null
          service_id: string
          starts_at: string
          status: Database["public"]["Enums"]["appointment_status"]
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "appointments"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_platform_company_status: {
        Args: {
          p_company_id: string
          p_status: Database["public"]["Enums"]["company_status"]
        }
        Returns: {
          business_type: Database["public"]["Enums"]["business_type"]
          created_at: string
          id: string
          name: string
          status: Database["public"]["Enums"]["company_status"]
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "companies"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_platform_plan_status: {
        Args: {
          p_plan_id: string
          p_status: Database["public"]["Enums"]["plan_status"]
        }
        Returns: undefined
      }
      set_platform_setting: {
        Args: { p_key: string; p_reason?: string; p_value: number }
        Returns: undefined
      }
      set_active_payment_gateway: {
        Args: { p_provider: string; p_reason?: string }
        Returns: undefined
      }
      get_active_payment_gateway: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      set_platform_user_role: {
        Args: {
          p_role: Database["public"]["Enums"]["user_role"]
          p_target_user_id: string
        }
        Returns: undefined
      }
      set_platform_user_status: {
        Args: {
          p_status: Database["public"]["Enums"]["user_status"]
          p_target_user_id: string
        }
        Returns: undefined
      }
      set_professional_availability: {
        Args: { p_professional_id: string; p_schedule: Json }
        Returns: undefined
      }
      set_professional_services: {
        Args: { p_professional_id: string; p_services: Json }
        Returns: undefined
      }
      subscription_access_active: {
        Args: {
          p_expires_at: string
          p_lifetime: boolean
          p_status: Database["public"]["Enums"]["subscription_status"]
        }
        Returns: boolean
      }
      run_daily_maintenance: { Args: Record<PropertyKey, never>; Returns: boolean }
      touch_presence: { Args: never; Returns: undefined }
      undo_loyalty_redemption_for_draft_sale: {
        Args: { p_sale_id: string }
        Returns: undefined
      }
      update_company_member_role: {
        Args: {
          p_member_id: string
          p_role: Database["public"]["Enums"]["company_role"]
        }
        Returns: {
          company_id: string
          created_at: string
          id: string
          role: Database["public"]["Enums"]["company_role"]
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "company_members"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      update_own_company: {
        Args: {
          p_business_type: Database["public"]["Enums"]["business_type"]
          p_name: string
        }
        Returns: {
          business_type: Database["public"]["Enums"]["business_type"]
          created_at: string
          id: string
          name: string
          status: Database["public"]["Enums"]["company_status"]
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "companies"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      update_platform_plan: {
        Args: {
          p_access_duration_days: number
          p_additional_user_limit: number
          p_billing_interval: Database["public"]["Enums"]["billing_interval"]
          p_description: string
          p_early_access_enabled: boolean
          p_exclusive_groups_enabled: boolean
          p_name: string
          p_plan_id: string
          p_price: number
          p_sort_order: number
          p_support_enabled: boolean
          p_tickets_enabled: boolean
          p_trial: boolean
        }
        Returns: undefined
      }
      upsert_professional_profile: {
        Args: {
          p_active?: boolean
          p_color?: string
          p_company_member_id: string
          p_display_name: string
          p_notes?: string
          p_phone?: string
          p_specialty?: string
        }
        Returns: {
          active: boolean
          color: string
          company_id: string
          company_member_id: string
          created_at: string
          display_name: string
          id: string
          notes: string | null
          phone: string | null
          specialty: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "professional_profiles"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      write_audit_log: {
        Args: {
          p_action: string
          p_actor_user_id?: string
          p_company_id: string
          p_entity_id: string
          p_entity_type: string
          p_metadata?: Json
        }
        Returns: undefined
      }
      write_platform_audit_log: {
        Args: {
          p_action: string
          p_company_id?: string
          p_entity_id: string
          p_entity_type: string
          p_metadata?: Json
          p_target_user_id?: string
        }
        Returns: undefined
      }
    }
    Enums: {
      accounts_payable_status: "open" | "paid" | "cancelled" | "partial"
      accounts_receivable_status: "open" | "paid" | "cancelled"
      appointment_status:
        | "scheduled"
        | "confirmed"
        | "completed"
        | "cancelled"
        | "no_show"
      billing_interval: "month" | "year"
      business_type:
        | "bakery"
        | "car_wash"
        | "automotive_detailing"
        | "grocery"
        | "restaurant"
        | "snack_bar"
        | "beauty_salon"
        | "workshop"
        | "service_provider"
        | "other"
      cash_movement_direction: "in" | "out"
      cash_movement_source: "sale_payment" | "manual"
      cash_register_status: "open" | "closed"
      company_role: "owner" | "admin" | "employee"
      company_status: "active" | "inactive"
      customer_status: "active" | "inactive"
      financial_category_kind: "income" | "expense"
      financial_entry_direction: "income" | "expense"
      financial_entry_status: "posted" | "cancelled"
      loyalty_campaign_status: "active" | "inactive"
      loyalty_grant_on: "completion" | "full_payment"
      loyalty_transaction_source:
        | "sale"
        | "manual"
        | "campaign"
        | "birthday"
        | "first_purchase"
        | "expiration"
        | "reversal"
      loyalty_transaction_type:
        | "ganho"
        | "resgate"
        | "ajuste"
        | "expirado"
        | "reversao"
      plan_status: "active" | "inactive"
      product_status: "active" | "inactive"
      product_unit: "un" | "kg" | "g" | "l" | "ml" | "m" | "cx" | "pct" | "kit"
      purchase_order_status:
        | "draft"
        | "ordered"
        | "partially_received"
        | "received"
        | "cancelled"
      purchase_receipt_status: "posted" | "cancelled"
      sale_item_type: "product" | "service"
      sale_payment_method: "cash" | "pix" | "debit" | "credit" | "other"
      sale_payment_status: "pending" | "paid" | "cancelled" | "refunded"
      sale_status: "draft" | "completed" | "cancelled" | "courtesy"
      service_status: "active" | "inactive"
      stock_movement_direction: "in" | "out" | "adjustment"
      stock_movement_source:
        | "opening"
        | "manual"
        | "sale"
        | "sale_cancellation"
        | "purchase"
        | "purchase_cancellation"
      subscription_payment_status:
        | "pending"
        | "paid"
        | "expired"
        | "cancelled"
        | "failed"
        | "refunded"
      subscription_status:
        | "trialing"
        | "pending"
        | "active"
        | "expired"
        | "cancelled"
      supplier_status: "active" | "inactive"
      user_role: "user" | "admin" | "super_admin"
      user_status: "active" | "inactive" | "suspended"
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
  public: {
    Enums: {
      accounts_payable_status: ["open", "paid", "cancelled", "partial"],
      accounts_receivable_status: ["open", "paid", "cancelled"],
      appointment_status: [
        "scheduled",
        "confirmed",
        "completed",
        "cancelled",
        "no_show",
      ],
      billing_interval: ["month", "year"],
      business_type: [
        "bakery",
        "car_wash",
        "automotive_detailing",
        "grocery",
        "restaurant",
        "snack_bar",
        "beauty_salon",
        "workshop",
        "service_provider",
        "other",
      ],
      cash_movement_direction: ["in", "out"],
      cash_movement_source: ["sale_payment", "manual"],
      cash_register_status: ["open", "closed"],
      company_role: ["owner", "admin", "employee"],
      company_status: ["active", "inactive"],
      customer_status: ["active", "inactive"],
      financial_category_kind: ["income", "expense"],
      financial_entry_direction: ["income", "expense"],
      financial_entry_status: ["posted", "cancelled"],
      loyalty_campaign_status: ["active", "inactive"],
      loyalty_grant_on: ["completion", "full_payment"],
      loyalty_transaction_source: [
        "sale",
        "manual",
        "campaign",
        "birthday",
        "first_purchase",
        "expiration",
        "reversal",
      ],
      loyalty_transaction_type: [
        "ganho",
        "resgate",
        "ajuste",
        "expirado",
        "reversao",
      ],
      plan_status: ["active", "inactive"],
      product_status: ["active", "inactive"],
      product_unit: ["un", "kg", "g", "l", "ml", "m", "cx", "pct", "kit"],
      purchase_order_status: [
        "draft",
        "ordered",
        "partially_received",
        "received",
        "cancelled",
      ],
      purchase_receipt_status: ["posted", "cancelled"],
      sale_item_type: ["product", "service"],
      sale_payment_method: ["cash", "pix", "debit", "credit", "other"],
      sale_payment_status: ["pending", "paid", "cancelled", "refunded"],
      sale_status: ["draft", "completed", "cancelled", "courtesy"],
      service_status: ["active", "inactive"],
      stock_movement_direction: ["in", "out", "adjustment"],
      stock_movement_source: [
        "opening",
        "manual",
        "sale",
        "sale_cancellation",
        "purchase",
        "purchase_cancellation",
      ],
      subscription_payment_status: [
        "pending",
        "paid",
        "expired",
        "cancelled",
        "failed",
        "refunded",
      ],
      subscription_status: [
        "trialing",
        "pending",
        "active",
        "expired",
        "cancelled",
      ],
      supplier_status: ["active", "inactive"],
      user_role: ["user", "admin", "super_admin"],
      user_status: ["active", "inactive", "suspended"],
    },
  },
} as const
