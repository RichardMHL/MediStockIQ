export type UserRole = 'admin' | 'hospital_staff' | 'supplier' | 'sponsor';

export interface User {
  id: number;
  username: string;
  email: string;
  full_name: string;
  role: UserRole;
  organization_id?: number | null;
  organization_type?: string | null;
  is_active: boolean;
  created_at: string;
}

export interface Hospital {
  id: number;
  code: string;
  name: string;
  province: string;
  district: string;
  facility_type: string;
  bed_capacity: number;
  contact_person: string;
  contact_phone: string;
  contact_email: string;
  is_fictional: boolean;
  created_at: string;
}

export interface Supplier {
  id: number;
  code: string;
  name: string;
  categories_supplied: string;
  declared_availability_notes?: string;
  min_order_value_usd: number;
  lead_time_days: number;
  contact_name: string;
  contact_phone: string;
  contact_email: string;
  is_fictional: boolean;
  created_at: string;
}

export interface Sponsor {
  id: number;
  name: string;
  sponsor_type: string;
  focus_areas: string;
  contact_name: string;
  contact_phone: string;
  contact_email: string;
  total_pledged_usd: number;
  is_fictional: boolean;
  created_at: string;
}

export interface Product {
  id: number;
  code: string;
  name: string;
  generic_name: string;
  category: string;
  dosage_form?: string;
  strength_specification?: string;
  unit_of_measure: string;
  default_min_threshold: number;
  target_stock_level: number;
  unit_price_estimate_usd: number;
  requires_expiry_tracking: boolean;
  is_active: boolean;
  created_at: string;
}

export interface Batch {
  id: number;
  inventory_id: number;
  batch_number: string;
  quantity: number;
  initial_quantity: number;
  expiry_date?: string | null;
  status: 'usable' | 'expiring_30' | 'expiring_60' | 'expiring_90' | 'expired' | 'quarantined' | 'depleted';
  storage_location: string;
  received_date: string;
}

export interface InventoryItem {
  id: number;
  hospital_id: number;
  hospital_name?: string;
  product_id: number;
  product: Product;
  current_usable_stock: number;
  total_physical_stock: number;
  min_stock_threshold: number;
  target_stock_level: number;
  avg_daily_consumption?: number | null;
  days_of_cover?: number | null;
  status_label: 'Stockout' | 'Critical Low' | 'Low Warning' | 'Adequate' | 'Surplus';
  batches: Batch[];
  last_updated: string;
}

export interface StockMovement {
  id: number;
  hospital_id: number;
  hospital_name?: string;
  product_id: number;
  product_name?: string;
  batch_id?: number | null;
  movement_type: 'RECEIPT' | 'ISSUE' | 'ADJUSTMENT' | 'EXPIRED_WRITE_OFF' | 'TRANSFER_IN' | 'TRANSFER_OUT';
  quantity: number;
  previous_stock: number;
  new_stock: number;
  reason: string;
  reference_number?: string;
  performed_by_user?: string;
  performed_at: string;
}

export interface SupplyRequestItem {
  id: number;
  request_id: number;
  product_id: number;
  product: Product;
  requested_quantity: number;
  approved_quantity: number;
  fulfilled_quantity: number;
  unit_price_estimate_usd: number;
}

export interface SupplierResponse {
  id: number;
  request_id: number;
  supplier_id: number;
  supplier_name?: string;
  response_status: 'Under Review' | 'Accepted' | 'Partially Accepted' | 'Rejected' | 'Fulfilled';
  declared_available_quantity: number;
  estimated_lead_time_days: number;
  supplier_notes?: string;
  responded_at: string;
}

export interface SponsorCommitment {
  id: number;
  request_id: number;
  sponsor_id: number;
  sponsor_name?: string;
  commitment_type: 'Full Sponsorship' | 'Partial Sponsorship' | 'In-Kind Medical Supply';
  committed_amount_usd: number;
  notes?: string;
  status: 'Pledged' | 'Approved' | 'Stock In Transit' | 'Disbursed' | 'Cancelled';
  created_at: string;
}

export interface SupplyRequest {
  id: number;
  request_number: string;
  hospital_id: number;
  hospital_name?: string;
  requester_user_id?: number;
  requester_name?: string;
  status: 'Draft' | 'Submitted' | 'Under Review' | 'Awaiting Supplier Response' | 'Partially Fulfilled' | 'Fulfilled' | 'Rejected' | 'Cancelled';
  priority: 'Routine' | 'Urgent' | 'Critical Emergency';
  reason: string;
  estimated_cost_usd: number;
  items: SupplyRequestItem[];
  supplier_responses: SupplierResponse[];
  sponsor_commitments: SponsorCommitment[];
  created_at: string;
  updated_at: string;
}

export interface Alert {
  id: number;
  hospital_id: number;
  hospital_name?: string;
  product_id: number;
  product_name?: string;
  alert_type: string;
  severity: 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  message: string;
  explanation: string;
  recommended_action: string;
  metrics_snapshot?: Record<string, any>;
  is_resolved: boolean;
  created_at: string;
  resolved_at?: string | null;
}

export interface ActivityLog {
  id: number;
  user_id?: number;
  user_role: string;
  user_name: string;
  action_type: string;
  entity_type: string;
  entity_id?: string;
  details: string;
  timestamp: string;
}

export interface SystemSetting {
  key: string;
  value: string;
  description?: string;
  updated_at: string;
}

export interface DashboardStats {
  total_products_tracked: number;
  total_stock_units: number;
  products_below_threshold: number;
  stockouts_count: number;
  products_expiring_soon: number;
  products_expired: number;
  open_requests_count: number;
  potential_supply_gaps_count: number;
  requests_awaiting_action: number;
}

export interface TransferRecommendation {
  product_id: number;
  product_name: string;
  category: string;
  donor_hospital_id: number;
  donor_hospital_name: string;
  donor_batch_number: string;
  batch_quantity: number;
  days_until_expiry: number;
  recipient_hospital_id: number;
  recipient_hospital_name: string;
  recipient_current_stock: number;
  recipient_min_threshold: number;
  suggested_transfer_quantity: number;
  recommendation_reason: string;
}

export interface HospitalTransfer {
  id: number; transfer_number: string; source_hospital_id: number; source_hospital_name: string;
  destination_hospital_id: number; destination_hospital_name: string; product_id: number;
  product_name: string; unit_of_measure: string; quantity: number; priority: string; status: string;
  notes?: string | null; latitude?: number | null; longitude?: number | null;
  location_updated_at?: string | null; created_at: string;
}

export interface NetworkShortage {
  hospital_id: number; hospital_name: string; product_id: number; product_name: string;
  category: string; unit_of_measure: string; stock: number; threshold: number; severity: string;
}

export interface HospitalCashDonation { id:number;reference_number:string;hospital_id:number;hospital_name:string;donor_name:string;amount_usd:number;notes?:string|null;status:string;created_at:string; }
