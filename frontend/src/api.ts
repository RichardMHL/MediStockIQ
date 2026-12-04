import {
  User, Hospital, Supplier, Sponsor, Product, InventoryItem,
  StockMovement, SupplyRequest, Alert, ActivityLog, SystemSetting,
  DashboardStats, TransferRecommendation, HospitalTransfer, NetworkShortage, HospitalCashDonation
} from './types';

const API_BASE = import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, '')
  || (import.meta.env.DEV ? 'http://localhost:8000' : '');

function getHeaders(customHeaders: Record<string, string> = {}): HeadersInit {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...customHeaders,
  };
  const token = localStorage.getItem('medistockiq_token');
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }
  return headers;
}

async function handleResponse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let errMsg = `Request failed (${res.status})`;
    try {
      const errData = await res.json();
      errMsg = errData.detail || errData.message || errMsg;
    } catch {
      // fallback to status text
      errMsg = res.statusText || errMsg;
    }
    throw new Error(errMsg);
  }
  return res.json();
}

export const api = {
  async getNetworkShortages(): Promise<NetworkShortage[]> {
    return handleResponse(await fetch(`${API_BASE}/api/hospital-network/shortages`, { headers: getHeaders() }));
  },
  async getHospitalTransfers(): Promise<HospitalTransfer[]> {
    return handleResponse(await fetch(`${API_BASE}/api/hospital-network/transfers`, { headers: getHeaders() }));
  },
  async getCashDonations(): Promise<HospitalCashDonation[]> {
    return handleResponse(await fetch(`${API_BASE}/api/hospital-network/cash-donations`, { headers: getHeaders() }));
  },
  async createCashDonation(data:{hospital_id:number;donor_name:string;amount_usd:number;notes:string}):Promise<HospitalCashDonation> {
    return handleResponse(await fetch(`${API_BASE}/api/hospital-network/cash-donations`,{method:'POST',headers:getHeaders(),body:JSON.stringify(data)}));
  },
  async createHospitalTransfer(data: {source_hospital_id:number;destination_hospital_id:number;product_id:number;quantity:number;priority:string;notes:string}): Promise<HospitalTransfer> {
    return handleResponse(await fetch(`${API_BASE}/api/hospital-network/transfers`, {method:'POST',headers:getHeaders(),body:JSON.stringify(data)}));
  },
  async updateHospitalTransfer(id:number,data: {status?:string;latitude?:number;longitude?:number}): Promise<HospitalTransfer> {
    return handleResponse(await fetch(`${API_BASE}/api/hospital-network/transfers/${id}`, {method:'PATCH',headers:getHeaders(),body:JSON.stringify(data)}));
  },
  // --- Auth ---
  async login(username: string, password: string): Promise<{ access_token: string; user: User }> {
    const res = await fetch(`${API_BASE}/api/auth/login`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ username, password }),
    });
    return handleResponse(res);
  },

  async demoLogin(accountKey: string): Promise<{ access_token: string; user: User }> {
    const res = await fetch(`${API_BASE}/api/auth/demo-login/${accountKey}`, {
      method: 'POST',
      headers: getHeaders(),
    });
    return handleResponse(res);
  },

  async getMe(): Promise<User> {
    const res = await fetch(`${API_BASE}/api/auth/me`, {
      headers: getHeaders(),
    });
    return handleResponse(res);
  },

  async getDemoAccounts(): Promise<any[]> {
    const res = await fetch(`${API_BASE}/api/auth/demo-accounts`, {
      headers: getHeaders(),
    });
    return handleResponse(res);
  },

  // --- Hospitals ---
  async getHospitals(): Promise<Hospital[]> {
    const res = await fetch(`${API_BASE}/api/hospitals`, { headers: getHeaders() });
    return handleResponse(res);
  },

  // --- Products ---
  async getProducts(category?: string, search?: string): Promise<Product[]> {
    const params = new URLSearchParams();
    if (category) params.append('category', category);
    if (search) params.append('search', search);
    const res = await fetch(`${API_BASE}/api/products?${params.toString()}`, { headers: getHeaders() });
    return handleResponse(res);
  },

  async getCategories(): Promise<string[]> {
    const res = await fetch(`${API_BASE}/api/products/categories`, { headers: getHeaders() });
    return handleResponse(res);
  },

  async createProduct(data: Partial<Product>): Promise<Product> {
    const res = await fetch(`${API_BASE}/api/products`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  // --- Inventory ---
  async getInventory(params?: { hospital_id?: number; category?: string; stock_status?: string; search?: string }): Promise<InventoryItem[]> {
    const query = new URLSearchParams();
    if (params?.hospital_id) query.append('hospital_id', params.hospital_id.toString());
    if (params?.category) query.append('category', params.category);
    if (params?.stock_status) query.append('stock_status', params.stock_status);
    if (params?.search) query.append('search', params.search);
    const res = await fetch(`${API_BASE}/api/inventory?${query.toString()}`, { headers: getHeaders() });
    return handleResponse(res);
  },

  async getInventoryItem(id: number): Promise<InventoryItem> {
    const res = await fetch(`${API_BASE}/api/inventory/${id}`, { headers: getHeaders() });
    return handleResponse(res);
  },

  async recordReceipt(data: {
    hospital_id: number;
    product_id: number;
    batch_number: string;
    quantity: number;
    expiry_date?: string;
    storage_location?: string;
    supplier_id?: number;
    reference_number?: string;
    reason?: string;
  }): Promise<any> {
    const res = await fetch(`${API_BASE}/api/inventory/receipt`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async recordIssue(data: {
    hospital_id: number;
    product_id: number;
    batch_id?: number;
    quantity: number;
    recipient_department?: string;
    reference_number?: string;
    reason?: string;
  }): Promise<any> {
    const res = await fetch(`${API_BASE}/api/inventory/issue`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async recordAdjustment(data: {
    hospital_id: number;
    product_id: number;
    batch_id?: number;
    adjusted_usable_stock: number;
    reason: string;
  }): Promise<any> {
    const res = await fetch(`${API_BASE}/api/inventory/adjustment`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async updateThresholds(inventoryId: number, data: {
    min_stock_threshold: number;
    target_stock_level: number;
    avg_daily_consumption?: number | null;
  }): Promise<any> {
    const res = await fetch(`${API_BASE}/api/inventory/${inventoryId}/thresholds`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async getMovements(params?: { hospital_id?: number; product_id?: number; movement_type?: string }): Promise<StockMovement[]> {
    const query = new URLSearchParams();
    if (params?.hospital_id) query.append('hospital_id', params.hospital_id.toString());
    if (params?.product_id) query.append('product_id', params.product_id.toString());
    if (params?.movement_type) query.append('movement_type', params.movement_type);
    const res = await fetch(`${API_BASE}/api/inventory/movements?${query.toString()}`, { headers: getHeaders() });
    return handleResponse(res);
  },

  // --- Alerts ---
  async getAlerts(params?: { hospital_id?: number; severity?: string; alert_type?: string; is_resolved?: boolean }): Promise<Alert[]> {
    const query = new URLSearchParams();
    if (params?.hospital_id) query.append('hospital_id', params.hospital_id.toString());
    if (params?.severity) query.append('severity', params.severity);
    if (params?.alert_type) query.append('alert_type', params.alert_type);
    if (params?.is_resolved !== undefined) query.append('is_resolved', params.is_resolved.toString());
    const res = await fetch(`${API_BASE}/api/alerts?${query.toString()}`, { headers: getHeaders() });
    return handleResponse(res);
  },

  async recalculateAlerts(): Promise<any> {
    const res = await fetch(`${API_BASE}/api/alerts/recalculate`, {
      method: 'POST',
      headers: getHeaders(),
    });
    return handleResponse(res);
  },

  async resolveAlert(alertId: number): Promise<any> {
    const res = await fetch(`${API_BASE}/api/alerts/${alertId}/resolve`, {
      method: 'PUT',
      headers: getHeaders(),
    });
    return handleResponse(res);
  },

  // --- Requests ---
  async getRequests(params?: { hospital_id?: number; status?: string; priority?: string }): Promise<SupplyRequest[]> {
    const query = new URLSearchParams();
    if (params?.hospital_id) query.append('hospital_id', params.hospital_id.toString());
    if (params?.status) query.append('status', params.status);
    if (params?.priority) query.append('priority', params.priority);
    const res = await fetch(`${API_BASE}/api/requests?${query.toString()}`, { headers: getHeaders() });
    return handleResponse(res);
  },

  async getRequest(id: number): Promise<SupplyRequest> {
    const res = await fetch(`${API_BASE}/api/requests/${id}`, { headers: getHeaders() });
    return handleResponse(res);
  },

  async createRequest(data: {
    hospital_id: number;
    priority: string;
    reason: string;
    items: { product_id: number; requested_quantity: number; unit_price_estimate_usd?: number }[];
  }): Promise<SupplyRequest> {
    const res = await fetch(`${API_BASE}/api/requests`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async updateRequestStatus(requestId: number, status: string, reason_or_notes?: string): Promise<SupplyRequest> {
    const res = await fetch(`${API_BASE}/api/requests/${requestId}/status`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify({ status, reason_or_notes }),
    });
    return handleResponse(res);
  },

  async recordSupplierResponse(requestId: number, data: {
    supplier_id: number;
    response_status: string;
    declared_available_quantity: number;
    estimated_lead_time_days: number;
    supplier_notes?: string;
  }): Promise<any> {
    const res = await fetch(`${API_BASE}/api/requests/${requestId}/supplier-response`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async recordSponsorCommitment(requestId: number, data: {
    sponsor_id: number;
    commitment_type: string;
    committed_amount_usd: number;
    notes?: string;
  }): Promise<any> {
    const res = await fetch(`${API_BASE}/api/requests/${requestId}/sponsor-commitment`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify(data),
    });
    return handleResponse(res);
  },

  async confirmDeliveryReceipt(requestId: number, params: {
    product_id: number;
    delivered_quantity: number;
    batch_number: string;
    expiry_date?: string;
  }): Promise<any> {
    const query = new URLSearchParams({
      product_id: params.product_id.toString(),
      delivered_quantity: params.delivered_quantity.toString(),
      batch_number: params.batch_number,
    });
    if (params.expiry_date) query.append('expiry_date', params.expiry_date);
    const res = await fetch(`${API_BASE}/api/requests/${requestId}/confirm-receipt?${query.toString()}`, {
      method: 'POST',
      headers: getHeaders(),
    });
    return handleResponse(res);
  },

  // --- Suppliers ---
  async getSuppliers(category?: string, search?: string): Promise<Supplier[]> {
    const query = new URLSearchParams();
    if (category) query.append('category', category);
    if (search) query.append('search', search);
    const res = await fetch(`${API_BASE}/api/suppliers?${query.toString()}`, { headers: getHeaders() });
    return handleResponse(res);
  },

  async getSupplierRecommendations(productId: number): Promise<{
    product_id: number;
    product_name: string;
    category: string;
    suggested_suppliers: any[];
  }> {
    const res = await fetch(`${API_BASE}/api/suppliers/recommendations/${productId}`, { headers: getHeaders() });
    return handleResponse(res);
  },

  async updateSupplierProfile(supplierId: number, data: {
    declared_availability_notes?: string;
    lead_time_days?: number;
    min_order_value_usd?: number;
  }): Promise<any> {
    const query = new URLSearchParams();
    if (data.declared_availability_notes !== undefined) query.append('declared_availability_notes', data.declared_availability_notes);
    if (data.lead_time_days !== undefined) query.append('lead_time_days', data.lead_time_days.toString());
    if (data.min_order_value_usd !== undefined) query.append('min_order_value_usd', data.min_order_value_usd.toString());
    const res = await fetch(`${API_BASE}/api/suppliers/${supplierId}?${query.toString()}`, {
      method: 'PUT',
      headers: getHeaders(),
    });
    return handleResponse(res);
  },

  // --- Sponsors ---
  async getSponsors(): Promise<Sponsor[]> {
    const res = await fetch(`${API_BASE}/api/sponsors`, { headers: getHeaders() });
    return handleResponse(res);
  },

  async getUnmetNeeds(): Promise<any[]> {
    const res = await fetch(`${API_BASE}/api/sponsors/unmet-needs`, { headers: getHeaders() });
    return handleResponse(res);
  },

  // --- Analytics ---
  async getDashboardSummary(hospitalId?: number): Promise<DashboardStats> {
    const query = hospitalId ? `?hospital_id=${hospitalId}` : '';
    const res = await fetch(`${API_BASE}/api/analytics/dashboard-summary${query}`, { headers: getHeaders() });
    return handleResponse(res);
  },

  async getCategoryDistribution(hospitalId?: number): Promise<any[]> {
    const query = hospitalId ? `?hospital_id=${hospitalId}` : '';
    const res = await fetch(`${API_BASE}/api/analytics/category-distribution${query}`, { headers: getHeaders() });
    return handleResponse(res);
  },

  async getShortagesByCategory(hospitalId?: number): Promise<any[]> {
    const query = hospitalId ? `?hospital_id=${hospitalId}` : '';
    const res = await fetch(`${API_BASE}/api/analytics/shortages-by-category${query}`, { headers: getHeaders() });
    return handleResponse(res);
  },

  async getExpiryTimeline(hospitalId?: number): Promise<any[]> {
    const query = hospitalId ? `?hospital_id=${hospitalId}` : '';
    const res = await fetch(`${API_BASE}/api/analytics/expiry-timeline${query}`, { headers: getHeaders() });
    return handleResponse(res);
  },

  async getDemandVsSupply(): Promise<any[]> {
    const res = await fetch(`${API_BASE}/api/analytics/demand-vs-supply`, { headers: getHeaders() });
    return handleResponse(res);
  },

  async getRequestStatusBreakdown(hospitalId?: number): Promise<any[]> {
    const query = hospitalId ? `?hospital_id=${hospitalId}` : '';
    const res = await fetch(`${API_BASE}/api/analytics/request-status-breakdown${query}`, { headers: getHeaders() });
    return handleResponse(res);
  },

  async getTransferRecommendations(): Promise<TransferRecommendation[]> {
    const res = await fetch(`${API_BASE}/api/analytics/inter-hospital-transfers`, { headers: getHeaders() });
    return handleResponse(res);
  },

  // --- Logs & Settings ---
  async getLogs(actionType?: string, userRole?: string): Promise<ActivityLog[]> {
    const query = new URLSearchParams();
    if (actionType) query.append('action_type', actionType);
    if (userRole) query.append('user_role', userRole);
    const res = await fetch(`${API_BASE}/api/logs?${query.toString()}`, { headers: getHeaders() });
    return handleResponse(res);
  },

  async getSettings(): Promise<SystemSetting[]> {
    const res = await fetch(`${API_BASE}/api/settings`, { headers: getHeaders() });
    return handleResponse(res);
  },

  async updateSetting(key: string, value: string): Promise<SystemSetting> {
    const res = await fetch(`${API_BASE}/api/settings/${key}`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify({ value }),
    });
    return handleResponse(res);
  },

  async resetDemoData(): Promise<any> {
    const res = await fetch(`${API_BASE}/api/settings/reset-demo-data`, {
      method: 'POST',
      headers: getHeaders(),
    });
    return handleResponse(res);
  },

  // --- CSV Export URLs ---
  getInventoryCsvUrl(): string {
    return `${API_BASE}/api/export/inventory-csv`;
  },
  getAlertsCsvUrl(): string {
    return `${API_BASE}/api/export/alerts-csv`;
  },
  getRequestsCsvUrl(): string {
    return `${API_BASE}/api/export/requests-csv`;
  },
};
