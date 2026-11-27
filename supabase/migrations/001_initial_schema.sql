-- NAVE.Plan — Migración Inicial PostgreSQL / Supabase (Uso interno Marketing)
-- Incluye tablas relacionales, índices, políticas RLS autenticadas y buckets de Storage privados.

create extension if not exists "pgcrypto";

-- 1. Configuración global del sistema e identidad visual de NAVE.Plan
create table if not exists public.app_settings (
  id text primary key default 'default',
  company_name text not null default 'NAVE.Plan',
  logo_url text,
  primary_color text not null default '#1D4ED8',
  secondary_color text not null default '#0F172A',
  font_family text not null default 'Plus Jakarta Sans',
  default_pdf_orientation text not null default 'portrait',
  setup_completed boolean not null default false,
  storage_mode text not null default 'supabase',
  updated_at timestamptz not null default now()
);

-- 2. Administración de marcas
create table if not exists public.brands (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  slug text not null unique,
  active boolean not null default true,
  logo_url text,
  primary_color text not null default '#1E293B',
  secondary_color text not null default '#F8FAFC',
  font_family text not null default 'Plus Jakarta Sans',
  validity_status text not null default 'borrador',
  custom_schema_fields jsonb not null default '[]'::jsonb,
  last_updated_at timestamptz,
  created_at timestamptz not null default now()
);

-- 3. Centro de documentación
create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid references public.brands(id) on delete set null,
  file_name text not null,
  original_path text not null,
  storage_url text,
  mime_type text not null,
  file_size bigint not null default 0,
  sha256_hash text not null,
  doc_type text not null check (doc_type in (
    'lista_precios', 'circular_comercial', 'circular_adjudicacion',
    'circular_financiacion', 'bonificaciones', 'ficha_tecnica', 'fotografias', 'otro'
  )),
  issue_date date,
  valid_from date,
  valid_until date,
  circular_number text,
  uploaded_by text not null,
  uploaded_at timestamptz not null default now(),
  processing_status text not null check (processing_status in (
    'pendiente', 'procesando', 'procesado', 'error', 'revision_requerida'
  )) default 'pendiente',
  version integer not null default 1,
  page_count integer,
  raw_extracted_json jsonb,
  ai_tokens_used integer not null default 0,
  ai_cost_estimate numeric(12, 6) not null default 0,
  error_message text
);

create index if not exists idx_documents_sha256 on public.documents(sha256_hash);
create index if not exists idx_documents_brand on public.documents(brand_id);

-- 4. Vehículos (Marca -> Modelo -> Versión)
create table if not exists public.vehicles (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  model text not null,
  version text not null,
  year_line text,
  model_code text,
  commercial_code text,
  engine text,
  transmission text,
  fuel text,
  segment text,
  highlights jsonb not null default '[]'::jsonb,
  status text not null check (status in (
    'borrador', 'informacion_incompleta', 'pendiente_revision',
    'conflicto_documental', 'validado', 'publicado', 'desactualizado', 'vencido', 'archivado'
  )) default 'borrador',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (brand_id, model, version)
);

-- 5. Modalidades comerciales y planes por vehículo
create table if not exists public.commercial_modalities (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references public.vehicles(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  modality_name text not null,
  plan_name text,
  plan_type text,
  total_installments integer,
  list_price numeric(15, 2),
  mobile_value numeric(15, 2),
  cash_price numeric(15, 2),
  promo_price numeric(15, 2),
  discounts text,
  admin_fees numeric(15, 2),
  delivery_fees numeric(15, 2),
  registration_fees numeric(15, 2),
  reservation_amount numeric(15, 2),
  down_payment numeric(15, 2),
  min_integration text,
  financed_amount numeric(15, 2),
  financed_pct numeric(6, 2),
  pure_installment numeric(15, 2),
  first_installment numeric(15, 2),
  promo_installments text,
  later_installments text,
  extraordinary_installments text,
  subscription_fee numeric(15, 2),
  adjudication_fee numeric(15, 2),
  min_bid text,
  agreed_delivery text,
  delivery_installment text,
  adjudication_conditions text,
  withdrawal_requirements text,
  model_change_rules text,
  version_differences text,
  special_bonuses text,
  restrictions text,
  particular_conditions text,
  valid_from date,
  valid_until date,
  notes text,
  installment_schedule jsonb not null default '[]'::jsonb,
  stamp_duty_table jsonb not null default '[]'::jsonb,
  custom_fields jsonb not null default '{}'::jsonb,
  visibility_scope text not null check (visibility_scope in ('publico', 'interno')) default 'publico',
  validation_status text not null check (validation_status in (
    'borrador', 'informacion_incompleta', 'pendiente_revision',
    'conflicto_documental', 'validado', 'publicado', 'desactualizado', 'vencido', 'archivado'
  )) default 'borrador',
  published boolean not null default false,
  updated_at timestamptz not null default now()
);

-- 6. Trazabilidad campo por campo (Extraído vs Calculado vs Manual)
create table if not exists public.data_provenance (
  id uuid primary key default gen_random_uuid(),
  entity_type text not null,
  entity_id uuid not null,
  field_key text not null,
  raw_value text,
  unit_or_format text,
  source_type text not null check (source_type in ('extraido', 'calculado', 'manual')),
  document_id uuid references public.documents(id) on delete set null,
  document_name text,
  page_or_sheet text,
  text_snippet text,
  formula_used text,
  valid_from date,
  valid_until date,
  validation_status text not null default 'validado',
  confidence_score numeric(4, 3),
  updated_by text,
  update_reason text,
  updated_at timestamptz not null default now()
);

-- 7. Motor de fórmulas comerciales deterministas
create table if not exists public.formula_configs (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid references public.brands(id) on delete cascade,
  modality_type text not null,
  target_field text not null,
  formula_expression text not null,
  description text,
  active boolean not null default true,
  source_document_id uuid references public.documents(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 8. Biblioteca de imágenes
create table if not exists public.vehicle_images (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid references public.vehicles(id) on delete set null,
  brand_id uuid references public.brands(id) on delete set null,
  version_filter text,
  title text not null,
  image_url text not null,
  is_primary boolean not null default false,
  is_official boolean not null default true,
  crop_data jsonb,
  bg_removed boolean not null default false,
  created_at timestamptz not null default now()
);

-- 9. Propuestas de actualización inteligente
create table if not exists public.change_proposals (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.documents(id) on delete cascade,
  brand_id uuid references public.brands(id) on delete set null,
  status text not null check (status in ('pendiente', 'parcial', 'aprobado', 'rechazado')) default 'pendiente',
  summary text,
  contradictions jsonb not null default '[]'::jsonb,
  discovered_fields jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  reviewed_by text,
  reviewed_at timestamptz
);

create table if not exists public.change_items (
  id uuid primary key default gen_random_uuid(),
  proposal_id uuid not null references public.change_proposals(id) on delete cascade,
  vehicle_id uuid references public.vehicles(id) on delete set null,
  modality_id uuid references public.commercial_modalities(id) on delete set null,
  vehicle_label text not null,
  version_label text not null,
  modality_label text not null,
  field_key text not null,
  field_label text not null,
  old_value text,
  new_value text,
  abs_diff numeric(15, 2),
  pct_diff numeric(8, 2),
  document_id uuid references public.documents(id) on delete set null,
  document_name text,
  page_or_sheet text,
  text_snippet text,
  change_reason text,
  validation_status text not null default 'pendiente_revision',
  is_contradiction boolean not null default false,
  is_deactivation boolean not null default false,
  action_status text not null check (action_status in ('pendiente', 'aprobado', 'rechazado', 'editado')) default 'pendiente',
  edited_value text
);

-- 10. Plantillas y placas generadas
create table if not exists public.plate_templates (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid references public.brands(id) on delete cascade,
  name text not null,
  scope text not null check (scope in ('interno', 'publico')) default 'publico',
  is_default boolean not null default false,
  config jsonb not null,
  blocks jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.generated_plates (
  id uuid primary key default gen_random_uuid(),
  vehicle_id uuid not null references public.vehicles(id) on delete cascade,
  modality_id uuid not null references public.commercial_modalities(id) on delete cascade,
  brand_id uuid not null references public.brands(id) on delete cascade,
  template_id uuid references public.plate_templates(id) on delete set null,
  version_number integer not null default 1,
  status text not null default 'validado',
  snapshot_data jsonb not null,
  generated_at timestamptz not null default now(),
  generated_by text not null
);

-- 11. Historial de catálogos PDF inmutables
create table if not exists public.catalog_versions (
  id uuid primary key default gen_random_uuid(),
  brand_id uuid not null references public.brands(id) on delete cascade,
  version_label text not null,
  title text not null,
  status text not null check (status in ('borrador', 'publicado', 'archivado', 'desactualizado')) default 'publicado',
  orientation text not null default 'portrait',
  page_count integer not null default 0,
  vehicle_count integer not null default 0,
  source_documents jsonb not null default '[]'::jsonb,
  snapshot_plates jsonb not null default '[]'::jsonb,
  pdf_storage_path text,
  created_by text not null,
  created_at timestamptz not null default now()
);

-- 12. Auditoría
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_email text not null,
  action text not null,
  entity_type text not null,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- Habilitar RLS en todas las tablas
alter table public.app_settings enable row level security;
alter table public.brands enable row level security;
alter table public.documents enable row level security;
alter table public.vehicles enable row level security;
alter table public.commercial_modalities enable row level security;
alter table public.data_provenance enable row level security;
alter table public.formula_configs enable row level security;
alter table public.vehicle_images enable row level security;
alter table public.change_proposals enable row level security;
alter table public.change_items enable row level security;
alter table public.plate_templates enable row level security;
alter table public.generated_plates enable row level security;
alter table public.catalog_versions enable row level security;
alter table public.audit_logs enable row level security;

-- Políticas básicas de seguridad: acceso exclusivo a la cuenta autenticada
create policy "Acceso autenticado app_settings" on public.app_settings
  for all to authenticated using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

create policy "Acceso autenticado brands" on public.brands
  for all to authenticated using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

create policy "Acceso autenticado documents" on public.documents
  for all to authenticated using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

create policy "Acceso autenticado vehicles" on public.vehicles
  for all to authenticated using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

create policy "Acceso autenticado commercial_modalities" on public.commercial_modalities
  for all to authenticated using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

create policy "Acceso autenticado data_provenance" on public.data_provenance
  for all to authenticated using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

create policy "Acceso autenticado formula_configs" on public.formula_configs
  for all to authenticated using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

create policy "Acceso autenticado vehicle_images" on public.vehicle_images
  for all to authenticated using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

create policy "Acceso autenticado change_proposals" on public.change_proposals
  for all to authenticated using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

create policy "Acceso autenticado change_items" on public.change_items
  for all to authenticated using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

create policy "Acceso autenticado plate_templates" on public.plate_templates
  for all to authenticated using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

create policy "Acceso autenticado generated_plates" on public.generated_plates
  for all to authenticated using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

create policy "Acceso autenticado catalog_versions" on public.catalog_versions
  for all to authenticated using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

create policy "Acceso autenticado audit_logs" on public.audit_logs
  for all to authenticated using (auth.role() = 'authenticated') with check (auth.role() = 'authenticated');

-- Buckets privados de Supabase Storage
insert into storage.buckets (id, name, public)
values
  ('naveplan-documents', 'naveplan-documents', false),
  ('naveplan-images', 'naveplan-images', false),
  ('naveplan-catalogs', 'naveplan-catalogs', false)
on conflict (id) do update set public = false;

create policy "Almacenamiento privado autenticado" on storage.objects
  for all to authenticated
  using (bucket_id in ('naveplan-documents', 'naveplan-images', 'naveplan-catalogs'))
  with check (bucket_id in ('naveplan-documents', 'naveplan-images', 'naveplan-catalogs'));
