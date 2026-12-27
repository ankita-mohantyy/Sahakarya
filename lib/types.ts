export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type ConditionOverall = "like_new" | "good" | "fair";
export type ItemStatus = "active" | "paused" | "deleted";
export type ItemPhotoKind = "listing";
export type AvailabilityBlockReason = "booked" | "owner_blocked";
export type BookingStatus =
  | "requested"
  | "confirmed"
  | "handed_over"
  | "returned"
  | "completed"
  | "cancelled"
  | "disputed";
export type ConditionStage = "checkout" | "return";
export type DamageClaimStatus = "open" | "approved_full" | "approved_partial" | "rejected";
export type WouldHaveBought = "yes" | "no" | "not_sure";
export type UserRole = "borrower" | "lender" | "both";

type Table<Row, Insert = Partial<Row>, Update = Partial<Insert>> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

type ItemRow = {
  id: string;
  owner_id: string;
  category_id: string;
  title: string;
  description: string;
  manufactured_on: string | null;
  purchase_year: number | null;
  information: string | null;
  condition_overall: ConditionOverall;
  checklist: Json;
  price_per_day_paise: number;
  deposit_paise: number;
  pickup_area_id: string;
  status: ItemStatus;
  move_out_listing: boolean;
  available_from: string | null;
  created_at: string;
};

export interface Database {
  public: {
    Tables: {
      users: Table<{
        id: string;
        name: string;
        phone: string | null;
        email: string | null;
        avatar_url: string | null;
        area_id: string | null;
        role: UserRole;
        is_verified: boolean;
        sharescore: number;
        eligible_loans: number;
        is_suspended: boolean;
        is_admin: boolean;
        created_at: string;
      }>;
      areas: Table<{
        id: string;
        name: string;
        city: string;
        pincode: string | null;
        lat: number | null;
        lng: number | null;
      }>;
      categories: Table<{
        id: string;
        name: string;
        suggested_price_min: number;
        suggested_price_max: number;
        default_deposit_pct: number;
      }>;
      items: Table<ItemRow>;
      item_photos: Table<{
        id: string;
        item_id: string;
        url: string;
        kind: ItemPhotoKind;
        created_at: string;
      }>;
      availability_blocks: Table<{
        id: string;
        item_id: string;
        start_date: string;
        end_date: string;
        reason: AvailabilityBlockReason;
      }>;
      bookings: Table<{
        id: string;
        item_id: string;
        borrower_id: string;
        lender_id: string;
        start_date: string;
        end_date: string;
        days: number;
        rental_paise: number;
        renter_fee_paise: number;
        lender_commission_paise: number;
        deposit_paise: number;
        status: BookingStatus;
        payment_ref: string | null;
        deposit_ref: string | null;
        created_at: string;
      }>;
      deposit_ledger: Table<{
        id: string;
        booking_id: string;
        entry_type: "hold" | "refund" | "deduct";
        amount_paise: number;
        created_at: string;
        note: string | null;
      }>;
      condition_records: Table<{
        id: string;
        booking_id: string;
        stage: ConditionStage;
        submitted_by: string;
        checklist: Json;
        notes: string | null;
        created_at: string;
      }>;
      condition_photos: Table<{
        id: string;
        record_id: string;
        url: string;
        taken_at: string;
      }>;
      damage_claims: Table<{
        id: string;
        booking_id: string;
        raised_by: string;
        description: string;
        claimed_amount_paise: number;
        status: DamageClaimStatus;
        approved_amount_paise: number | null;
        reviewer_id: string | null;
        reviewer_note: string | null;
        created_at: string;
        resolved_at: string | null;
      }>;
      ratings: Table<{
        id: string;
        booking_id: string;
        rater_id: string;
        ratee_id: string;
        stars: number;
        comment: string | null;
        created_at: string;
      }>;
      impact_responses: Table<{
        id: string;
        booking_id: string;
        would_have_bought: WouldHaveBought;
        created_at: string;
      }>;
      category_assumptions: Table<{
        category_id: string;
        avg_replacement_price_paise: number;
        co2e_kg_per_item: number;
        note: string;
      }>;
      config: Table<{ key: string; value: string }>;
      audit_log: Table<{
        id: string;
        actor_id: string | null;
        entity: string;
        entity_id: string | null;
        action: string;
        payload: Json;
        created_at: string;
      }>;
    };
    Views: {
      listings_public: {
        Row: Omit<ItemRow, "owner_id">;
        Relationships: [];
      };
    };
    Functions: {
      is_admin: { Args: {}; Returns: boolean };
    };
    Enums: {
      condition_overall: ConditionOverall;
      item_status: ItemStatus;
      item_photo_kind: ItemPhotoKind;
      availability_block_reason: AvailabilityBlockReason;
      booking_status: BookingStatus;
      condition_stage: ConditionStage;
      damage_claim_status: DamageClaimStatus;
      would_have_bought: WouldHaveBought;
    };
    CompositeTypes: Record<string, never>;
  };
}
