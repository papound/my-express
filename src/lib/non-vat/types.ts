export type NonVatCustomerType = "line_oa" | "walk_in";
export type NonVatDocType = "quotation" | "cash_sale";
export type NonVatDocStatus = "draft" | "issued" | "converted" | "cancelled";

export interface NonVatCompanySettings {
  id: number;
  issuer_name: string;
  issuer_address: string;
  issuer_phone: string;
  cash_sale_prefix: string;
  cash_sale_seq: number;
  quotation_prefix: string;
  quotation_seq: number;
  updated_at: string;
}

export interface NonVatCustomer {
  cus_code: string;
  customer_type: NonVatCustomerType;
  name: string;
  address: string;
  phone: string;
  line_name: string;
  line_id: string;
  ship_name: string;
  ship_address: string;
  ship_phone: string;
  created_at: string;
  updated_at: string;
}

export interface NonVatProduct {
  stk_code: string;
  description: string;
  unit_price: number;
  unit: string;
  source: "express_import" | "manual";
  updated_at: string;
}

export interface NonVatDocumentItem {
  id?: number;
  doc_id?: number;
  seq_num: number;
  stk_code?: string;
  unit?: string;
  description: string;
  quantity: number;
  unit_price: number;
  amount: number;
}

export interface NonVatDocument {
  id: number;
  doc_num: string;
  doc_type: NonVatDocType;
  doc_date: string;
  cus_code: string;
  customer_name?: string;
  customer_address?: string;
  customer_phone?: string;
  customer_type?: NonVatCustomerType;
  remark: string;
  promo_buy3_get1?: number | boolean;
  discount_amount?: number;
  total_amount: number;
  status: NonVatDocStatus;
  converted_from: string | null;
  created_at: string;
  updated_at: string;
  items?: NonVatDocumentItem[];
}
