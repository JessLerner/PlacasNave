export interface AuthUser {
  id: string;
  email: string;
  full_name: string;
}

export type DocType =
  | 'lista_precios'
  | 'circular_comercial'
  | 'circular_adjudicacion'
  | 'circular_financiacion'
  | 'bonificaciones'
  | 'ficha_tecnica'
  | 'fotografias'
  | 'otro';

export type ProcessingStatus =
  | 'pendiente'
  | 'procesando'
  | 'procesado'
  | 'error'
  | 'revision_requerida';

export type ValidationStatus =
  | 'borrador'
  | 'informacion_incompleta'
  | 'pendiente_revision'
  | 'conflicto_documental'
  | 'validado'
  | 'publicado'
  | 'desactualizado'
  | 'vencido'
  | 'archivado';

export type ProvenanceSourceType = 'extraido' | 'calculado' | 'manual';

export interface AppSettings {
  id: string;
  company_name: string;
  logo_url: string | null;
  primary_color: string;
  secondary_color: string;
  font_family: string;
  default_pdf_orientation: 'portrait' | 'landscape';
  setup_completed: boolean;
  storage_mode: 'supabase' | 'sqlite';
  updated_at: string;
}

export interface CustomFieldDefinition {
  key: string;
  label: string;
  type: 'text' | 'currency' | 'number' | 'percentage' | 'date';
  scope: 'publico' | 'interno';
  approved: boolean;
}

export interface Brand {
  id: string;
  name: string;
  slug: string;
  active: boolean;
  logo_url: string | null;
  primary_color: string;
  secondary_color: string;
  font_family: string;
  validity_status: ValidationStatus;
  custom_schema_fields: CustomFieldDefinition[];
  last_updated_at: string | null;
  created_at: string;
  vehicle_count?: number;
  modality_count?: number;
  document_count?: number;
  pending_proposals_count?: number;
  catalog_count?: number;
}

export interface DocumentRecord {
  id: string;
  brand_id: string | null;
  brand_name?: string;
  file_name: string;
  original_path: string;
  storage_url: string | null;
  mime_type: string;
  file_size: number;
  sha256_hash: string;
  doc_type: DocType;
  issue_date: string | null;
  valid_from: string | null;
  valid_until: string | null;
  circular_number: string | null;
  uploaded_by: string;
  uploaded_at: string;
  processing_status: ProcessingStatus;
  version: number;
  page_count: number | null;
  raw_extracted_json: any;
  ai_tokens_used: number;
  ai_cost_estimate: number;
  error_message: string | null;
}

export interface InstallmentRangeRow {
  range_label: string;
  pure_installment?: number | null;
  admin_fee?: number | null;
  subscription_fee_prorated?: number | null;
  life_insurance?: number | null;
  iva?: number | null;
  deferment_pct?: number | null;
  deferment_amount?: number | null;
  recovery_amount?: number | null;
  bonus_amount?: number | null;
  delivery_fee?: number | null;
  bank_taxes?: number | null;
  total_installment?: number | null;
  total_without_taxes?: number | null;
}

export interface StampDutyRow {
  province: string;
  rate_pct?: number | null;
  persona_fisica?: number | null;
  persona_juridica?: number | null;
  ambas?: number | null;
}

export interface Vehicle {
  id: string;
  brand_id: string;
  brand_name?: string;
  model: string;
  version: string;
  year_line: string | null;
  model_code: string | null;
  commercial_code: string | null;
  engine: string | null;
  transmission: string | null;
  fuel: string | null;
  segment: string | null;
  highlights: string[];
  status: ValidationStatus;
  created_at: string;
  updated_at: string;
  primary_image_url?: string | null;
  modalities?: CommercialModality[];
  images?: VehicleImage[];
}

export interface CommercialModality {
  id: string;
  vehicle_id: string;
  brand_id: string;
  modality_name: string;
  plan_name: string | null;
  plan_type: string | null;
  total_installments: number | null;
  list_price: number | null;
  mobile_value: number | null;
  cash_price: number | null;
  promo_price: number | null;
  discounts: string | null;
  admin_fees: number | null;
  delivery_fees: number | null;
  registration_fees: number | null;
  reservation_amount: number | null;
  down_payment: number | null;
  min_integration: string | null;
  financed_amount: number | null;
  financed_pct: number | null;
  pure_installment: number | null;
  first_installment: number | null;
  promo_installments: string | null;
  later_installments: string | null;
  extraordinary_installments: string | null;
  subscription_fee: number | null;
  adjudication_fee: number | null;
  min_bid: string | null;
  agreed_delivery: string | null;
  delivery_installment: string | null;
  adjudication_conditions: string | null;
  withdrawal_requirements: string | null;
  model_change_rules: string | null;
  version_differences: string | null;
  special_bonuses: string | null;
  restrictions: string | null;
  particular_conditions: string | null;
  valid_from: string | null;
  valid_until: string | null;
  notes: string | null;
  installment_schedule: InstallmentRangeRow[];
  stamp_duty_table: StampDutyRow[];
  custom_fields: Record<string, { value: string | number | null; scope: 'publico' | 'interno'; label?: string }>;
  visibility_scope: 'publico' | 'interno';
  validation_status: ValidationStatus;
  published: boolean;
  updated_at: string;
}

export interface DataProvenance {
  id: string;
  entity_type: string;
  entity_id: string;
  field_key: string;
  raw_value: string | null;
  unit_or_format: string | null;
  source_type: ProvenanceSourceType;
  document_id: string | null;
  document_name: string | null;
  page_or_sheet: string | null;
  text_snippet: string | null;
  formula_used: string | null;
  valid_from: string | null;
  valid_until: string | null;
  validation_status: string;
  confidence_score: number | null;
  updated_by: string | null;
  update_reason: string | null;
  updated_at: string;
}

export interface FormulaConfig {
  id: string;
  brand_id: string | null;
  brand_name?: string;
  modality_type: string;
  target_field: string;
  formula_expression: string;
  description: string | null;
  active: boolean;
  source_document_id: string | null;
  created_at: string;
}

export interface VehicleImage {
  id: string;
  vehicle_id: string | null;
  brand_id: string | null;
  version_filter: string | null;
  title: string;
  image_url: string;
  is_primary: boolean;
  is_official: boolean;
  crop_data: any;
  bg_removed: boolean;
  created_at: string;
}

export interface ChangeProposal {
  id: string;
  document_id: string;
  document_name?: string;
  brand_id: string | null;
  brand_name?: string;
  status: 'pendiente' | 'parcial' | 'aprobado' | 'rechazado';
  summary: string | null;
  contradictions: Array<{
    field_key: string;
    vehicle_label: string;
    existing_value: string;
    incoming_value: string;
    reason: string;
  }>;
  discovered_fields: Array<{
    key: string;
    label: string;
    sample_value: string;
    scope: 'publico' | 'interno';
    approved?: boolean;
  }>;
  created_at: string;
  reviewed_by: string | null;
  reviewed_at: string | null;
  items?: ChangeItem[];
}

export interface ChangeItem {
  id: string;
  proposal_id: string;
  vehicle_id: string | null;
  modality_id: string | null;
  vehicle_label: string;
  version_label: string;
  modality_label: string;
  field_key: string;
  field_label: string;
  old_value: string | null;
  new_value: string | null;
  abs_diff: number | null;
  pct_diff: number | null;
  document_id: string | null;
  document_name: string | null;
  page_or_sheet: string | null;
  text_snippet: string | null;
  change_reason: string | null;
  validation_status: string;
  is_contradiction: boolean;
  is_deactivation: boolean;
  action_status: 'pendiente' | 'aprobado' | 'rechazado' | 'editado';
  edited_value: string | null;
}

export type PlateBlockType =
  | 'header'
  | 'hero_photo'
  | 'price_summary'
  | 'installment_schedule'
  | 'adjudication_delivery'
  | 'highlights_specs'
  | 'bonuses_fees'
  | 'legal_validity'
  | 'document_refs';

export interface PlateBlockConfig {
  id: string;
  type: PlateBlockType;
  label: string;
  visible: boolean;
  order: number;
  fields: string[];
}

export interface PlateTemplateConfig {
  primaryColor: string;
  secondaryColor: string;
  backgroundColor: string;
  textColor: string;
  accentTextColor: string;
  fontFamily: string;
  baseFontSize: number;
  paddingPx: number;
  photoPosition: 'top' | 'left' | 'right';
  photoHeightPx: number;
  showNaveLogo: boolean;
  showBrandLogo: boolean;
  showDocumentRefs: boolean;
  headerText: string;
  footerText: string;
}

export interface PlateTemplate {
  id: string;
  brand_id: string | null;
  name: string;
  scope: 'interno' | 'publico';
  is_default: boolean;
  config: PlateTemplateConfig;
  blocks: PlateBlockConfig[];
  created_at: string;
  updated_at: string;
}

export interface GeneratedPlate {
  id: string;
  vehicle_id: string;
  modality_id: string;
  brand_id: string;
  template_id: string | null;
  version_number: number;
  status: ValidationStatus;
  snapshot_data: any;
  generated_at: string;
  generated_by: string;
}

export interface CatalogVersion {
  id: string;
  brand_id: string;
  brand_name?: string;
  version_label: string;
  title: string;
  status: 'borrador' | 'publicado' | 'archivado' | 'desactualizado';
  orientation: 'portrait' | 'landscape';
  page_count: number;
  vehicle_count: number;
  source_documents: Array<{ id: string; file_name: string; circular_number: string | null; issue_date: string | null }>;
  snapshot_plates: any[];
  pdf_storage_path: string | null;
  created_by: string;
  created_at: string;
}

export interface DashboardMetrics {
  activeBrands: number;
  registeredVehicles: number;
  commercialModalities: number;
  generatedPlates: number;
  activeCatalogs: number;
  pendingDocuments: number;
  pendingProposals: number;
  incompleteRecords: number;
  expiredConditions: number;
  totalAiTokens: number;
  estimatedAiCostUsd: number;
}
