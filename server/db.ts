import Database from 'better-sqlite3';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AppSettings,
  Brand,
  CatalogVersion,
  ChangeItem,
  ChangeProposal,
  CommercialModality,
  DashboardMetrics,
  DataProvenance,
  DocumentRecord,
  FormulaConfig,
  GeneratedPlate,
  PlateBlockConfig,
  PlateTemplate,
  PlateTemplateConfig,
  Vehicle,
  VehicleImage,
} from '../src/types';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');
const DOCS_DIR = path.join(UPLOADS_DIR, 'documents');
const IMAGES_DIR = path.join(UPLOADS_DIR, 'images');
const CATALOGS_DIR = path.join(UPLOADS_DIR, 'catalogs');

for (const dir of [DATA_DIR, UPLOADS_DIR, DOCS_DIR, IMAGES_DIR, CATALOGS_DIR]) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

export const STORAGE_PATHS = {
  DOCS_DIR,
  IMAGES_DIR,
  CATALOGS_DIR,
};

const DB_FILE = path.join(DATA_DIR, 'naveplan.db');
const sqlite = new Database(DB_FILE);
sqlite.pragma('journal_mode = WAL');
sqlite.pragma('foreign_keys = ON');

// Inicializar esquema SQLite relacional (espejo del esquema PostgreSQL/Supabase)
sqlite.exec(`
  create table if not exists app_settings (
    id text primary key default 'default',
    company_name text not null default 'NAVE.Plan',
    logo_url text,
    primary_color text not null default '#1D4ED8',
    secondary_color text not null default '#0F172A',
    font_family text not null default 'Plus Jakarta Sans',
    default_pdf_orientation text not null default 'portrait',
    setup_completed integer not null default 0,
    storage_mode text not null default 'sqlite',
    updated_at text not null
  );

  create table if not exists brands (
    id text primary key,
    name text not null unique,
    slug text not null unique,
    active integer not null default 1,
    logo_url text,
    primary_color text not null default '#1E293B',
    secondary_color text not null default '#F8FAFC',
    font_family text not null default 'Plus Jakarta Sans',
    validity_status text not null default 'borrador',
    custom_schema_fields text not null default '[]',
    last_updated_at text,
    created_at text not null
  );

  create table if not exists documents (
    id text primary key,
    brand_id text references brands(id) on delete set null,
    file_name text not null,
    original_path text not null,
    storage_url text,
    mime_type text not null,
    file_size integer not null default 0,
    sha256_hash text not null,
    doc_type text not null,
    issue_date text,
    valid_from text,
    valid_until text,
    circular_number text,
    uploaded_by text not null,
    uploaded_at text not null,
    processing_status text not null default 'pendiente',
    version integer not null default 1,
    page_count integer,
    raw_extracted_json text,
    ai_tokens_used integer not null default 0,
    ai_cost_estimate real not null default 0,
    error_message text
  );

  create index if not exists idx_docs_hash on documents(sha256_hash);

  create table if not exists vehicles (
    id text primary key,
    brand_id text not null references brands(id) on delete cascade,
    model text not null,
    version text not null,
    year_line text,
    model_code text,
    commercial_code text,
    engine text,
    transmission text,
    fuel text,
    segment text,
    highlights text not null default '[]',
    status text not null default 'borrador',
    created_at text not null,
    updated_at text not null,
    unique(brand_id, model, version)
  );

  create table if not exists commercial_modalities (
    id text primary key,
    vehicle_id text not null references vehicles(id) on delete cascade,
    brand_id text not null references brands(id) on delete cascade,
    modality_name text not null,
    plan_name text,
    plan_type text,
    total_installments integer,
    list_price real,
    mobile_value real,
    cash_price real,
    promo_price real,
    discounts text,
    admin_fees real,
    delivery_fees real,
    registration_fees real,
    reservation_amount real,
    down_payment real,
    min_integration text,
    financed_amount real,
    financed_pct real,
    pure_installment real,
    first_installment real,
    promo_installments text,
    later_installments text,
    extraordinary_installments text,
    subscription_fee real,
    adjudication_fee real,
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
    valid_from text,
    valid_until text,
    notes text,
    installment_schedule text not null default '[]',
    stamp_duty_table text not null default '[]',
    custom_fields text not null default '{}',
    visibility_scope text not null default 'publico',
    validation_status text not null default 'borrador',
    published integer not null default 0,
    updated_at text not null
  );

  create table if not exists data_provenance (
    id text primary key,
    entity_type text not null,
    entity_id text not null,
    field_key text not null,
    raw_value text,
    unit_or_format text,
    source_type text not null,
    document_id text references documents(id) on delete set null,
    document_name text,
    page_or_sheet text,
    text_snippet text,
    formula_used text,
    valid_from text,
    valid_until text,
    validation_status text not null default 'validado',
    confidence_score real,
    updated_by text,
    update_reason text,
    updated_at text not null
  );

  create table if not exists formula_configs (
    id text primary key,
    brand_id text references brands(id) on delete cascade,
    modality_type text not null,
    target_field text not null,
    formula_expression text not null,
    description text,
    active integer not null default 1,
    source_document_id text references documents(id) on delete set null,
    created_at text not null
  );

  create table if not exists vehicle_images (
    id text primary key,
    vehicle_id text references vehicles(id) on delete set null,
    brand_id text references brands(id) on delete set null,
    version_filter text,
    title text not null,
    image_url text not null,
    is_primary integer not null default 0,
    is_official integer not null default 1,
    crop_data text,
    bg_removed integer not null default 0,
    created_at text not null
  );

  create table if not exists change_proposals (
    id text primary key,
    document_id text not null references documents(id) on delete cascade,
    brand_id text references brands(id) on delete set null,
    status text not null default 'pendiente',
    summary text,
    contradictions text not null default '[]',
    discovered_fields text not null default '[]',
    created_at text not null,
    reviewed_by text,
    reviewed_at text
  );

  create table if not exists change_items (
    id text primary key,
    proposal_id text not null references change_proposals(id) on delete cascade,
    vehicle_id text references vehicles(id) on delete set null,
    modality_id text references commercial_modalities(id) on delete set null,
    vehicle_label text not null,
    version_label text not null,
    modality_label text not null,
    field_key text not null,
    field_label text not null,
    old_value text,
    new_value text,
    abs_diff real,
    pct_diff real,
    document_id text references documents(id) on delete set null,
    document_name text,
    page_or_sheet text,
    text_snippet text,
    change_reason text,
    validation_status text not null default 'pendiente_revision',
    is_contradiction integer not null default 0,
    is_deactivation integer not null default 0,
    action_status text not null default 'pendiente',
    edited_value text
  );

  create table if not exists plate_templates (
    id text primary key,
    brand_id text references brands(id) on delete cascade,
    name text not null,
    scope text not null default 'publico',
    is_default integer not null default 0,
    config text not null,
    blocks text not null,
    created_at text not null,
    updated_at text not null
  );

  create table if not exists generated_plates (
    id text primary key,
    vehicle_id text not null references vehicles(id) on delete cascade,
    modality_id text not null references commercial_modalities(id) on delete cascade,
    brand_id text not null references brands(id) on delete cascade,
    template_id text references plate_templates(id) on delete set null,
    version_number integer not null default 1,
    status text not null default 'validado',
    snapshot_data text not null,
    generated_at text not null,
    generated_by text not null
  );

  create table if not exists catalog_versions (
    id text primary key,
    brand_id text not null references brands(id) on delete cascade,
    version_label text not null,
    title text not null,
    status text not null default 'publicado',
    orientation text not null default 'portrait',
    page_count integer not null default 0,
    vehicle_count integer not null default 0,
    source_documents text not null default '[]',
    snapshot_plates text not null default '[]',
    pdf_storage_path text,
    created_by text not null,
    created_at text not null
  );

  create table if not exists audit_logs (
    id text primary key,
    user_email text not null,
    user_role text not null,
    action text not null,
    entity_type text not null,
    entity_id text,
    details text not null default '{}',
    created_at text not null
  );
`);

function nowIso(): string {
  return new Date().toISOString();
}

export function uuid(): string {
  return crypto.randomUUID();
}

export function slugify(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

export function getDefaultBlocks(): PlateBlockConfig[] {
  return [
    { id: 'blk-header', type: 'header', label: 'Encabezado Institucional', visible: true, order: 1, fields: ['brand_name', 'model', 'version', 'plan_name'] },
    { id: 'blk-photo', type: 'hero_photo', label: 'Fotografía Oficial', visible: true, order: 2, fields: ['primary_image_url'] },
    { id: 'blk-price', type: 'price_summary', label: 'Valor y Financiación', visible: true, order: 3, fields: ['list_price', 'mobile_value', 'cash_price', 'promo_price', 'plan_type', 'total_installments', 'pure_installment', 'first_installment'] },
    { id: 'blk-schedule', type: 'installment_schedule', label: 'Detalle de Cuotas', visible: true, order: 4, fields: ['installment_schedule'] },
    { id: 'blk-adj', type: 'adjudication_delivery', label: 'Adjudicación y Entrega', visible: true, order: 5, fields: ['agreed_delivery', 'adjudication_conditions', 'min_bid', 'withdrawal_requirements'] },
    { id: 'blk-specs', type: 'highlights_specs', label: 'Ficha y Equipamiento', visible: true, order: 6, fields: ['engine', 'transmission', 'fuel', 'segment', 'highlights'] },
    { id: 'blk-bonuses', type: 'bonuses_fees', label: 'Bonificaciones y Gastos', visible: true, order: 7, fields: ['special_bonuses', 'discounts', 'admin_fees', 'delivery_fees', 'registration_fees'] },
    { id: 'blk-legal', type: 'legal_validity', label: 'Vigencia y Condiciones Legales', visible: true, order: 8, fields: ['valid_from', 'valid_until', 'restrictions', 'particular_conditions', 'notes'] },
    { id: 'blk-refs', type: 'document_refs', label: 'Referencias Documentales', visible: false, order: 9, fields: ['source_documents'] },
  ];
}

export function getDefaultTemplateConfig(primaryColor = '#1E293B', fontFamily = 'Plus Jakarta Sans'): PlateTemplateConfig {
  return {
    primaryColor,
    secondaryColor: '#0F172A',
    backgroundColor: '#FFFFFF',
    textColor: '#0F172A',
    accentTextColor: '#FFFFFF',
    fontFamily,
    baseFontSize: 12,
    paddingPx: 24,
    photoPosition: 'top',
    photoHeightPx: 210,
    showNaveLogo: true,
    showBrandLogo: true,
    showDocumentRefs: false,
    headerText: 'NAVE.Plan · Ficha Comercial',
    footerText: 'Valores sujetos a lista vigente. Información respaldada documentalmente.',
  };
}

function initializeBaseStructure(): void {
  const existingSettings = sqlite.prepare('select id from app_settings where id = ?').get('default');
  if (!existingSettings) {
    const hasSupabase = Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY);
    sqlite
      .prepare(
        `insert into app_settings (id, company_name, primary_color, secondary_color, font_family, default_pdf_orientation, setup_completed, storage_mode, updated_at)
         values (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        'default',
        'NAVE.Plan',
        '#1D4ED8',
        '#0F172A',
        'Plus Jakarta Sans',
        'portrait',
        0,
        hasSupabase ? 'supabase' : 'sqlite',
        nowIso()
      );
  }

  // Crear únicamente la estructura base de las 5 marcas iniciales (sin precios, modelos ni datos comerciales ficticios)
  const existingBrandsCount = (sqlite.prepare('select count(*) as c from brands').get() as { c: number }).c;
  if (existingBrandsCount === 0) {
    const initialBrands = [
      { name: 'Peugeot', primary_color: '#0072CE', font_family: 'Plus Jakarta Sans' },
      { name: 'Fiat', primary_color: '#B91C1C', font_family: 'Manrope' },
      { name: 'Jeep', primary_color: '#D97706', font_family: 'Outfit' },
      { name: 'Citroën', primary_color: '#0F766E', font_family: 'Plus Jakarta Sans' },
      { name: 'Renault', primary_color: '#CA8A04', font_family: 'Manrope' },
    ];
    const insertBrand = sqlite.prepare(
      `insert into brands (id, name, slug, active, primary_color, secondary_color, font_family, validity_status, custom_schema_fields, created_at)
       values (?, ?, ?, 1, ?, '#F8FAFC', ?, 'borrador', '[]', ?)`
    );
    const insertTemplate = sqlite.prepare(
      `insert into plate_templates (id, brand_id, name, scope, is_default, config, blocks, created_at, updated_at)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );

    const ts = nowIso();
    for (const b of initialBrands) {
      const brandId = uuid();
      insertBrand.run(brandId, b.name, slugify(b.name), b.primary_color, b.font_family, ts);
      insertTemplate.run(
        uuid(),
        brandId,
        `${b.name} · Ficha Comercial Interna`,
        'interno',
        1,
        JSON.stringify({ ...getDefaultTemplateConfig(b.primary_color, b.font_family), showDocumentRefs: true }),
        JSON.stringify(getDefaultBlocks().map((blk) => (blk.type === 'document_refs' ? { ...blk, visible: true } : blk))),
        ts,
        ts
      );
      insertTemplate.run(
        uuid(),
        brandId,
        `${b.name} · Publicación Pública / Redes`,
        'publico',
        0,
        JSON.stringify({ ...getDefaultTemplateConfig(b.primary_color, b.font_family), showDocumentRefs: false }),
        JSON.stringify(getDefaultBlocks()),
        ts,
        ts
      );
    }
  }
}

initializeBaseStructure();

// Cliente opcional de Supabase (cuando existen credenciales en variables de entorno)
export function getSupabaseStatus(): {
  configured: boolean;
  hasUrl: boolean;
  hasAnonKey: boolean;
  url: string | null;
  anonKey: string | null;
} {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || null;
  const anonKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || null;
  return {
    configured: Boolean(url && anonKey),
    hasUrl: Boolean(url),
    hasAnonKey: Boolean(anonKey),
    url,
    anonKey,
  };
}

export function getSupabaseClient(accessToken?: string): SupabaseClient | null {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return null;
  return createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: accessToken
      ? { headers: { Authorization: `Bearer ${accessToken}` } }
      : undefined,
  });
}

export async function testSupabaseConnection(accessToken?: string): Promise<{
  ok: boolean;
  configured: boolean;
  schemaReady: boolean;
  bucketsReady: boolean;
  message: string;
}> {
  const status = getSupabaseStatus();
  if (!status.configured) {
    return {
      ok: false,
      configured: false,
      schemaReady: false,
      bucketsReady: false,
      message: 'Faltan variables de entorno SUPABASE_URL y SUPABASE_ANON_KEY.',
    };
  }
  const client = getSupabaseClient(accessToken);
  if (!client) {
    return {
      ok: false,
      configured: false,
      schemaReady: false,
      bucketsReady: false,
      message: 'No se pudo inicializar el cliente de Supabase.',
    };
  }

  try {
    const { error: tableErr } = await client.from('app_settings').select('id').limit(1);
    if (tableErr) {
      return {
        ok: false,
        configured: true,
        schemaReady: false,
        bucketsReady: false,
        message: `Conexión establecida, pero falta ejecutar la migración SQL o iniciar sesión: ${tableErr.message}`,
      };
    }

    const { data: buckets, error: bucketErr } = await client.storage.listBuckets();
    const bucketNames = (buckets ?? []).map((b) => b.name);
    const hasAllBuckets = ['naveplan-documents', 'naveplan-images', 'naveplan-catalogs'].every((n) =>
      bucketNames.includes(n)
    );

    return {
      ok: true,
      configured: true,
      schemaReady: true,
      bucketsReady: !bucketErr && hasAllBuckets,
      message: !bucketErr && hasAllBuckets
        ? 'Conexión a Supabase PostgreSQL y Storage privado verificada correctamente.'
        : 'Tablas PostgreSQL verificadas. Verificá que los buckets privados naveplan-documents, naveplan-images y naveplan-catalogs estén creados en Supabase Storage.',
    };
  } catch (err: any) {
    return {
      ok: false,
      configured: true,
      schemaReady: false,
      bucketsReady: false,
      message: err?.message || 'Error conectando a Supabase.',
    };
  }
}

// Helpers de parseo seguro
function parseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

// --- SETTINGS ---
export function getAppSettings(): AppSettings {
  const row = sqlite.prepare('select * from app_settings where id = ?').get('default') as any;
  return {
    id: row.id,
    company_name: row.company_name,
    logo_url: row.logo_url,
    primary_color: row.primary_color,
    secondary_color: row.secondary_color,
    font_family: row.font_family,
    default_pdf_orientation: row.default_pdf_orientation,
    setup_completed: Boolean(row.setup_completed),
    storage_mode: row.storage_mode,
    updated_at: row.updated_at,
  };
}

export function updateAppSettings(patch: Partial<AppSettings>): AppSettings {
  const current = getAppSettings();
  const next: AppSettings = {
    ...current,
    ...patch,
    updated_at: nowIso(),
  };
  sqlite
    .prepare(
      `update app_settings set company_name = ?, logo_url = ?, primary_color = ?, secondary_color = ?,
       font_family = ?, default_pdf_orientation = ?, setup_completed = ?, storage_mode = ?, updated_at = ?
       where id = 'default'`
    )
    .run(
      next.company_name,
      next.logo_url,
      next.primary_color,
      next.secondary_color,
      next.font_family,
      next.default_pdf_orientation,
      next.setup_completed ? 1 : 0,
      next.storage_mode,
      next.updated_at
    );
  return next;
}

// Gestión de usuarios delegada íntegramente a Supabase Auth nativa.

// --- BRANDS ---
export function listBrands(includeInactive = true): Brand[] {
  const sql = includeInactive
    ? 'select * from brands order by name asc'
    : 'select * from brands where active = 1 order by name asc';
  const rows = sqlite.prepare(sql).all() as any[];

  return rows.map((r) => {
    const vehicleCount = (sqlite.prepare('select count(*) as c from vehicles where brand_id = ?').get(r.id) as { c: number }).c;
    const modalityCount = (sqlite.prepare('select count(*) as c from commercial_modalities where brand_id = ?').get(r.id) as { c: number }).c;
    const docCount = (sqlite.prepare('select count(*) as c from documents where brand_id = ?').get(r.id) as { c: number }).c;
    const pendingProps = (sqlite.prepare("select count(*) as c from change_proposals where brand_id = ? and status in ('pendiente', 'parcial')").get(r.id) as { c: number }).c;
    const catalogCount = (sqlite.prepare('select count(*) as c from catalog_versions where brand_id = ?').get(r.id) as { c: number }).c;

    return {
      id: r.id,
      name: r.name,
      slug: r.slug,
      active: Boolean(r.active),
      logo_url: r.logo_url,
      primary_color: r.primary_color,
      secondary_color: r.secondary_color,
      font_family: r.font_family,
      validity_status: r.validity_status,
      custom_schema_fields: parseJson(r.custom_schema_fields, []),
      last_updated_at: r.last_updated_at,
      created_at: r.created_at,
      vehicle_count: vehicleCount,
      modality_count: modalityCount,
      document_count: docCount,
      pending_proposals_count: pendingProps,
      catalog_count: catalogCount,
    };
  });
}

export function getBrandById(id: string): Brand | null {
  const r = sqlite.prepare('select * from brands where id = ?').get(id) as any;
  if (!r) return null;
  return {
    id: r.id,
    name: r.name,
    slug: r.slug,
    active: Boolean(r.active),
    logo_url: r.logo_url,
    primary_color: r.primary_color,
    secondary_color: r.secondary_color,
    font_family: r.font_family,
    validity_status: r.validity_status,
    custom_schema_fields: parseJson(r.custom_schema_fields, []),
    last_updated_at: r.last_updated_at,
    created_at: r.created_at,
  };
}

export function findBrandByName(name: string): Brand | null {
  const normalized = slugify(name);
  const rows = listBrands(true);
  return rows.find((b) => slugify(b.name) === normalized || b.name.toLowerCase() === name.toLowerCase()) || null;
}

export function createBrand(data: {
  name: string;
  primary_color?: string;
  secondary_color?: string;
  font_family?: string;
  logo_url?: string | null;
}): Brand {
  const id = uuid();
  const ts = nowIso();
  const color = data.primary_color || '#1E293B';
  const font = data.font_family || 'Plus Jakarta Sans';
  sqlite
    .prepare(
      `insert into brands (id, name, slug, active, logo_url, primary_color, secondary_color, font_family, validity_status, custom_schema_fields, created_at)
       values (?, ?, ?, 1, ?, ?, ?, ?, 'borrador', '[]', ?)`
    )
    .run(id, data.name.trim(), slugify(data.name), data.logo_url ?? null, color, data.secondary_color || '#F8FAFC', font, ts);

  // Plantillas iniciales de la marca (sin datos comerciales)
  sqlite
    .prepare(
      `insert into plate_templates (id, brand_id, name, scope, is_default, config, blocks, created_at, updated_at)
       values (?, ?, ?, 'interno', 1, ?, ?, ?, ?)`
    )
    .run(
      uuid(),
      id,
      `${data.name.trim()} · Ficha Comercial Interna`,
      JSON.stringify({ ...getDefaultTemplateConfig(color, font), showDocumentRefs: true }),
      JSON.stringify(getDefaultBlocks().map((blk) => (blk.type === 'document_refs' ? { ...blk, visible: true } : blk))),
      ts,
      ts
    );

  sqlite
    .prepare(
      `insert into plate_templates (id, brand_id, name, scope, is_default, config, blocks, created_at, updated_at)
       values (?, ?, ?, 'publico', 0, ?, ?, ?, ?)`
    )
    .run(
      uuid(),
      id,
      `${data.name.trim()} · Publicación Pública / Redes`,
      JSON.stringify({ ...getDefaultTemplateConfig(color, font), showDocumentRefs: false }),
      JSON.stringify(getDefaultBlocks()),
      ts,
      ts
    );

  return getBrandById(id)!;
}

export function updateBrand(id: string, patch: Partial<Brand>): Brand | null {
  const cur = getBrandById(id);
  if (!cur) return null;
  const next = {
    name: patch.name ?? cur.name,
    slug: patch.name ? slugify(patch.name) : cur.slug,
    active: patch.active !== undefined ? (patch.active ? 1 : 0) : cur.active ? 1 : 0,
    logo_url: patch.logo_url !== undefined ? patch.logo_url : cur.logo_url,
    primary_color: patch.primary_color ?? cur.primary_color,
    secondary_color: patch.secondary_color ?? cur.secondary_color,
    font_family: patch.font_family ?? cur.font_family,
    validity_status: patch.validity_status ?? cur.validity_status,
    custom_schema_fields: JSON.stringify(patch.custom_schema_fields ?? cur.custom_schema_fields),
    last_updated_at: patch.last_updated_at ?? cur.last_updated_at,
  };
  sqlite
    .prepare(
      `update brands set name = ?, slug = ?, active = ?, logo_url = ?, primary_color = ?, secondary_color = ?,
       font_family = ?, validity_status = ?, custom_schema_fields = ?, last_updated_at = ? where id = ?`
    )
    .run(
      next.name,
      next.slug,
      next.active,
      next.logo_url,
      next.primary_color,
      next.secondary_color,
      next.font_family,
      next.validity_status,
      next.custom_schema_fields,
      next.last_updated_at,
      id
    );
  return getBrandById(id);
}

export function deleteBrand(id: string): boolean {
  const info = sqlite.prepare('delete from brands where id = ?').run(id);
  return info.changes > 0;
}

// --- DOCUMENTS ---
export function listDocuments(brandId?: string): DocumentRecord[] {
  const sql = brandId
    ? `select d.*, b.name as brand_name from documents d left join brands b on d.brand_id = b.id where d.brand_id = ? order by d.uploaded_at desc`
    : `select d.*, b.name as brand_name from documents d left join brands b on d.brand_id = b.id order by d.uploaded_at desc`;
  const rows = (brandId ? sqlite.prepare(sql).all(brandId) : sqlite.prepare(sql).all()) as any[];
  return rows.map((r) => ({
    ...r,
    raw_extracted_json: parseJson(r.raw_extracted_json, null),
  }));
}

export function getDocumentById(id: string): DocumentRecord | null {
  const r = sqlite
    .prepare(`select d.*, b.name as brand_name from documents d left join brands b on d.brand_id = b.id where d.id = ?`)
    .get(id) as any;
  if (!r) return null;
  return { ...r, raw_extracted_json: parseJson(r.raw_extracted_json, null) };
}

export function findDocumentByHash(sha256: string): DocumentRecord | null {
  const r = sqlite
    .prepare(`select d.*, b.name as brand_name from documents d left join brands b on d.brand_id = b.id where d.sha256_hash = ? limit 1`)
    .get(sha256) as any;
  if (!r) return null;
  return { ...r, raw_extracted_json: parseJson(r.raw_extracted_json, null) };
}

export function createDocument(doc: Omit<DocumentRecord, 'id' | 'uploaded_at' | 'brand_name'>): DocumentRecord {
  const id = uuid();
  const ts = nowIso();
  sqlite
    .prepare(
      `insert into documents (id, brand_id, file_name, original_path, storage_url, mime_type, file_size, sha256_hash,
       doc_type, issue_date, valid_from, valid_until, circular_number, uploaded_by, uploaded_at, processing_status,
       version, page_count, raw_extracted_json, ai_tokens_used, ai_cost_estimate, error_message)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      doc.brand_id,
      doc.file_name,
      doc.original_path,
      doc.storage_url,
      doc.mime_type,
      doc.file_size,
      doc.sha256_hash,
      doc.doc_type,
      doc.issue_date,
      doc.valid_from,
      doc.valid_until,
      doc.circular_number,
      doc.uploaded_by,
      ts,
      doc.processing_status,
      doc.version,
      doc.page_count,
      doc.raw_extracted_json ? JSON.stringify(doc.raw_extracted_json) : null,
      doc.ai_tokens_used ?? 0,
      doc.ai_cost_estimate ?? 0,
      doc.error_message
    );
  return getDocumentById(id)!;
}

export function updateDocument(id: string, patch: Partial<DocumentRecord>): DocumentRecord | null {
  const cur = getDocumentById(id);
  if (!cur) return null;
  sqlite
    .prepare(
      `update documents set brand_id = ?, doc_type = ?, issue_date = ?, valid_from = ?, valid_until = ?,
       circular_number = ?, processing_status = ?, page_count = ?, raw_extracted_json = ?,
       ai_tokens_used = ?, ai_cost_estimate = ?, error_message = ? where id = ?`
    )
    .run(
      patch.brand_id !== undefined ? patch.brand_id : cur.brand_id,
      patch.doc_type ?? cur.doc_type,
      patch.issue_date !== undefined ? patch.issue_date : cur.issue_date,
      patch.valid_from !== undefined ? patch.valid_from : cur.valid_from,
      patch.valid_until !== undefined ? patch.valid_until : cur.valid_until,
      patch.circular_number !== undefined ? patch.circular_number : cur.circular_number,
      patch.processing_status ?? cur.processing_status,
      patch.page_count !== undefined ? patch.page_count : cur.page_count,
      patch.raw_extracted_json !== undefined
        ? JSON.stringify(patch.raw_extracted_json)
        : cur.raw_extracted_json
          ? JSON.stringify(cur.raw_extracted_json)
          : null,
      patch.ai_tokens_used ?? cur.ai_tokens_used,
      patch.ai_cost_estimate ?? cur.ai_cost_estimate,
      patch.error_message !== undefined ? patch.error_message : cur.error_message,
      id
    );
  return getDocumentById(id);
}

export function deleteDocument(id: string): boolean {
  const doc = getDocumentById(id);
  if (doc && doc.original_path && fs.existsSync(doc.original_path)) {
    try {
      fs.unlinkSync(doc.original_path);
    } catch {
      // ignorar si ya no existe
    }
  }
  const info = sqlite.prepare('delete from documents where id = ?').run(id);
  return info.changes > 0;
}

// --- VEHICLES & MODALITIES ---
function hydrateModality(r: any): CommercialModality {
  return {
    ...r,
    published: Boolean(r.published),
    installment_schedule: parseJson(r.installment_schedule, []),
    stamp_duty_table: parseJson(r.stamp_duty_table, []),
    custom_fields: parseJson(r.custom_fields, {}),
  };
}

export function listVehicles(options?: { brandId?: string; onlyPublished?: boolean }): Vehicle[] {
  const clauses: string[] = [];
  const params: any[] = [];
  if (options?.brandId) {
    clauses.push('v.brand_id = ?');
    params.push(options.brandId);
  }
  if (options?.onlyPublished) {
    clauses.push("v.status = 'publicado'");
  }
  const where = clauses.length ? `where ${clauses.join(' and ')}` : '';
  const rows = sqlite
    .prepare(
      `select v.*, b.name as brand_name from vehicles v join brands b on v.brand_id = b.id ${where} order by b.name asc, v.model asc, v.version asc`
    )
    .all(...params) as any[];

  return rows.map((r) => {
    const modWhere = options?.onlyPublished
      ? "where vehicle_id = ? and published = 1 and visibility_scope = 'publico'"
      : 'where vehicle_id = ?';
    const mods = (sqlite.prepare(`select * from commercial_modalities ${modWhere} order by modality_name asc`).all(r.id) as any[]).map(
      hydrateModality
    );
    const imgs = sqlite.prepare('select * from vehicle_images where vehicle_id = ? order by is_primary desc, created_at desc').all(r.id) as any[];
    const primaryImg = imgs.find((i) => i.is_primary) || imgs[0] || null;
    return {
      ...r,
      highlights: parseJson(r.highlights, []),
      modalities: mods,
      images: imgs.map((i) => ({ ...i, is_primary: Boolean(i.is_primary), is_official: Boolean(i.is_official), bg_removed: Boolean(i.bg_removed), crop_data: parseJson(i.crop_data, null) })),
      primary_image_url: primaryImg ? primaryImg.image_url : null,
    };
  });
}

export function getVehicleById(id: string): Vehicle | null {
  const r = sqlite.prepare('select v.*, b.name as brand_name from vehicles v join brands b on v.brand_id = b.id where v.id = ?').get(id) as any;
  if (!r) return null;
  const mods = (sqlite.prepare('select * from commercial_modalities where vehicle_id = ? order by modality_name asc').all(id) as any[]).map(
    hydrateModality
  );
  const imgs = sqlite.prepare('select * from vehicle_images where vehicle_id = ? order by is_primary desc, created_at desc').all(id) as any[];
  const primaryImg = imgs.find((i) => i.is_primary) || imgs[0] || null;
  return {
    ...r,
    highlights: parseJson(r.highlights, []),
    modalities: mods,
    images: imgs.map((i) => ({ ...i, is_primary: Boolean(i.is_primary), is_official: Boolean(i.is_official), bg_removed: Boolean(i.bg_removed), crop_data: parseJson(i.crop_data, null) })),
    primary_image_url: primaryImg ? primaryImg.image_url : null,
  };
}

export function upsertVehicle(data: {
  id?: string;
  brand_id: string;
  model: string;
  version: string;
  year_line?: string | null;
  model_code?: string | null;
  commercial_code?: string | null;
  engine?: string | null;
  transmission?: string | null;
  fuel?: string | null;
  segment?: string | null;
  highlights?: string[];
  status?: Vehicle['status'];
}): Vehicle {
  const ts = nowIso();
  if (data.id) {
    const existing = getVehicleById(data.id);
    if (existing) {
      sqlite
        .prepare(
          `update vehicles set brand_id = ?, model = ?, version = ?, year_line = ?, model_code = ?,
           commercial_code = ?, engine = ?, transmission = ?, fuel = ?, segment = ?, highlights = ?,
           status = ?, updated_at = ? where id = ?`
        )
        .run(
          data.brand_id,
          data.model.trim(),
          data.version.trim(),
          data.year_line ?? existing.year_line,
          data.model_code ?? existing.model_code,
          data.commercial_code ?? existing.commercial_code,
          data.engine ?? existing.engine,
          data.transmission ?? existing.transmission,
          data.fuel ?? existing.fuel,
          data.segment ?? existing.segment,
          JSON.stringify(data.highlights ?? existing.highlights),
          data.status ?? existing.status,
          ts,
          data.id
        );
      return getVehicleById(data.id)!;
    }
  }

  const byKey = sqlite
    .prepare('select id from vehicles where brand_id = ? and lower(model) = lower(?) and lower(version) = lower(?)')
    .get(data.brand_id, data.model.trim(), data.version.trim()) as { id: string } | undefined;

  if (byKey) {
    return upsertVehicle({ ...data, id: byKey.id });
  }

  const id = uuid();
  sqlite
    .prepare(
      `insert into vehicles (id, brand_id, model, version, year_line, model_code, commercial_code, engine,
       transmission, fuel, segment, highlights, status, created_at, updated_at)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      data.brand_id,
      data.model.trim(),
      data.version.trim(),
      data.year_line ?? null,
      data.model_code ?? null,
      data.commercial_code ?? null,
      data.engine ?? null,
      data.transmission ?? null,
      data.fuel ?? null,
      data.segment ?? null,
      JSON.stringify(data.highlights ?? []),
      data.status ?? 'borrador',
      ts,
      ts
    );
  return getVehicleById(id)!;
}

export function deleteVehicle(id: string): boolean {
  const info = sqlite.prepare('delete from vehicles where id = ?').run(id);
  return info.changes > 0;
}

export function getModalityById(id: string): CommercialModality | null {
  const r = sqlite.prepare('select * from commercial_modalities where id = ?').get(id) as any;
  return r ? hydrateModality(r) : null;
}

export function upsertModality(data: Partial<CommercialModality> & { vehicle_id: string; brand_id: string; modality_name: string }): CommercialModality {
  const ts = nowIso();
  let existing: CommercialModality | null = null;
  if (data.id) {
    existing = getModalityById(data.id);
  } else {
    const found = sqlite
      .prepare('select * from commercial_modalities where vehicle_id = ? and lower(modality_name) = lower(?)')
      .get(data.vehicle_id, data.modality_name.trim()) as any;
    if (found) existing = hydrateModality(found);
  }

  if (existing) {
    const merged = { ...existing, ...data, updated_at: ts };
    sqlite
      .prepare(
        `update commercial_modalities set modality_name = ?, plan_name = ?, plan_type = ?, total_installments = ?,
         list_price = ?, mobile_value = ?, cash_price = ?, promo_price = ?, discounts = ?, admin_fees = ?,
         delivery_fees = ?, registration_fees = ?, reservation_amount = ?, down_payment = ?, min_integration = ?,
         financed_amount = ?, financed_pct = ?, pure_installment = ?, first_installment = ?, promo_installments = ?,
         later_installments = ?, extraordinary_installments = ?, subscription_fee = ?, adjudication_fee = ?,
         min_bid = ?, agreed_delivery = ?, delivery_installment = ?, adjudication_conditions = ?,
         withdrawal_requirements = ?, model_change_rules = ?, version_differences = ?, special_bonuses = ?,
         restrictions = ?, particular_conditions = ?, valid_from = ?, valid_until = ?, notes = ?,
         installment_schedule = ?, stamp_duty_table = ?, custom_fields = ?, visibility_scope = ?,
         validation_status = ?, published = ?, updated_at = ? where id = ?`
      )
      .run(
        merged.modality_name,
        merged.plan_name ?? null,
        merged.plan_type ?? null,
        merged.total_installments ?? null,
        merged.list_price ?? null,
        merged.mobile_value ?? null,
        merged.cash_price ?? null,
        merged.promo_price ?? null,
        merged.discounts ?? null,
        merged.admin_fees ?? null,
        merged.delivery_fees ?? null,
        merged.registration_fees ?? null,
        merged.reservation_amount ?? null,
        merged.down_payment ?? null,
        merged.min_integration ?? null,
        merged.financed_amount ?? null,
        merged.financed_pct ?? null,
        merged.pure_installment ?? null,
        merged.first_installment ?? null,
        merged.promo_installments ?? null,
        merged.later_installments ?? null,
        merged.extraordinary_installments ?? null,
        merged.subscription_fee ?? null,
        merged.adjudication_fee ?? null,
        merged.min_bid ?? null,
        merged.agreed_delivery ?? null,
        merged.delivery_installment ?? null,
        merged.adjudication_conditions ?? null,
        merged.withdrawal_requirements ?? null,
        merged.model_change_rules ?? null,
        merged.version_differences ?? null,
        merged.special_bonuses ?? null,
        merged.restrictions ?? null,
        merged.particular_conditions ?? null,
        merged.valid_from ?? null,
        merged.valid_until ?? null,
        merged.notes ?? null,
        JSON.stringify(merged.installment_schedule ?? []),
        JSON.stringify(merged.stamp_duty_table ?? []),
        JSON.stringify(merged.custom_fields ?? {}),
        merged.visibility_scope ?? 'publico',
        merged.validation_status ?? 'borrador',
        merged.published ? 1 : 0,
        ts,
        existing.id
      );
    return getModalityById(existing.id)!;
  }

  const id = uuid();
  sqlite
    .prepare(
      `insert into commercial_modalities (id, vehicle_id, brand_id, modality_name, plan_name, plan_type, total_installments,
       list_price, mobile_value, cash_price, promo_price, discounts, admin_fees, delivery_fees, registration_fees,
       reservation_amount, down_payment, min_integration, financed_amount, financed_pct, pure_installment,
       first_installment, promo_installments, later_installments, extraordinary_installments, subscription_fee,
       adjudication_fee, min_bid, agreed_delivery, delivery_installment, adjudication_conditions,
       withdrawal_requirements, model_change_rules, version_differences, special_bonuses, restrictions,
       particular_conditions, valid_from, valid_until, notes, installment_schedule, stamp_duty_table,
       custom_fields, visibility_scope, validation_status, published, updated_at)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      data.vehicle_id,
      data.brand_id,
      data.modality_name.trim(),
      data.plan_name ?? null,
      data.plan_type ?? null,
      data.total_installments ?? null,
      data.list_price ?? null,
      data.mobile_value ?? null,
      data.cash_price ?? null,
      data.promo_price ?? null,
      data.discounts ?? null,
      data.admin_fees ?? null,
      data.delivery_fees ?? null,
      data.registration_fees ?? null,
      data.reservation_amount ?? null,
      data.down_payment ?? null,
      data.min_integration ?? null,
      data.financed_amount ?? null,
      data.financed_pct ?? null,
      data.pure_installment ?? null,
      data.first_installment ?? null,
      data.promo_installments ?? null,
      data.later_installments ?? null,
      data.extraordinary_installments ?? null,
      data.subscription_fee ?? null,
      data.adjudication_fee ?? null,
      data.min_bid ?? null,
      data.agreed_delivery ?? null,
      data.delivery_installment ?? null,
      data.adjudication_conditions ?? null,
      data.withdrawal_requirements ?? null,
      data.model_change_rules ?? null,
      data.version_differences ?? null,
      data.special_bonuses ?? null,
      data.restrictions ?? null,
      data.particular_conditions ?? null,
      data.valid_from ?? null,
      data.valid_until ?? null,
      data.notes ?? null,
      JSON.stringify(data.installment_schedule ?? []),
      JSON.stringify(data.stamp_duty_table ?? []),
      JSON.stringify(data.custom_fields ?? {}),
      data.visibility_scope ?? 'publico',
      data.validation_status ?? 'borrador',
      data.published ? 1 : 0,
      ts
    );
  return getModalityById(id)!;
}

export function deleteModality(id: string): boolean {
  const info = sqlite.prepare('delete from commercial_modalities where id = ?').run(id);
  return info.changes > 0;
}

// --- PROVENANCE ---
export function addProvenance(entry: Omit<DataProvenance, 'id' | 'updated_at'>): DataProvenance {
  const id = uuid();
  const ts = nowIso();
  sqlite
    .prepare(
      `insert into data_provenance (id, entity_type, entity_id, field_key, raw_value, unit_or_format,
       source_type, document_id, document_name, page_or_sheet, text_snippet, formula_used,
       valid_from, valid_until, validation_status, confidence_score, updated_by, update_reason, updated_at)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      entry.entity_type,
      entry.entity_id,
      entry.field_key,
      entry.raw_value,
      entry.unit_or_format,
      entry.source_type,
      entry.document_id,
      entry.document_name,
      entry.page_or_sheet,
      entry.text_snippet,
      entry.formula_used,
      entry.valid_from,
      entry.valid_until,
      entry.validation_status,
      entry.confidence_score,
      entry.updated_by,
      entry.update_reason,
      ts
    );
  return { ...entry, id, updated_at: ts };
}

export function listProvenance(entityId?: string): DataProvenance[] {
  const sql = entityId
    ? 'select * from data_provenance where entity_id = ? order by updated_at desc'
    : 'select * from data_provenance order by updated_at desc limit 300';
  return (entityId ? sqlite.prepare(sql).all(entityId) : sqlite.prepare(sql).all()) as DataProvenance[];
}

// --- FORMULAS ---
export function listFormulas(brandId?: string): FormulaConfig[] {
  const sql = brandId
    ? `select f.*, b.name as brand_name from formula_configs f left join brands b on f.brand_id = b.id where f.brand_id = ? order by f.created_at desc`
    : `select f.*, b.name as brand_name from formula_configs f left join brands b on f.brand_id = b.id order by f.created_at desc`;
  const rows = (brandId ? sqlite.prepare(sql).all(brandId) : sqlite.prepare(sql).all()) as any[];
  return rows.map((r) => ({ ...r, active: Boolean(r.active) }));
}

export function createFormula(data: Omit<FormulaConfig, 'id' | 'created_at' | 'brand_name'>): FormulaConfig {
  const id = uuid();
  const ts = nowIso();
  sqlite
    .prepare(
      `insert into formula_configs (id, brand_id, modality_type, target_field, formula_expression, description, active, source_document_id, created_at)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      data.brand_id,
      data.modality_type,
      data.target_field,
      data.formula_expression,
      data.description,
      data.active ? 1 : 0,
      data.source_document_id,
      ts
    );
  const r = sqlite.prepare('select f.*, b.name as brand_name from formula_configs f left join brands b on f.brand_id = b.id where f.id = ?').get(id) as any;
  return { ...r, active: Boolean(r.active) };
}

export function deleteFormula(id: string): boolean {
  return sqlite.prepare('delete from formula_configs where id = ?').run(id).changes > 0;
}

// --- VEHICLE IMAGES ---
export function listImages(brandId?: string, vehicleId?: string): VehicleImage[] {
  const clauses: string[] = [];
  const params: any[] = [];
  if (brandId) {
    clauses.push('brand_id = ?');
    params.push(brandId);
  }
  if (vehicleId) {
    clauses.push('vehicle_id = ?');
    params.push(vehicleId);
  }
  const where = clauses.length ? `where ${clauses.join(' and ')}` : '';
  const rows = sqlite.prepare(`select * from vehicle_images ${where} order by is_primary desc, created_at desc`).all(...params) as any[];
  return rows.map((r) => ({
    ...r,
    is_primary: Boolean(r.is_primary),
    is_official: Boolean(r.is_official),
    bg_removed: Boolean(r.bg_removed),
    crop_data: parseJson(r.crop_data, null),
  }));
}

export function createImage(data: Omit<VehicleImage, 'id' | 'created_at'>): VehicleImage {
  const id = uuid();
  const ts = nowIso();
  if (data.is_primary && data.vehicle_id) {
    sqlite.prepare('update vehicle_images set is_primary = 0 where vehicle_id = ?').run(data.vehicle_id);
  }
  sqlite
    .prepare(
      `insert into vehicle_images (id, vehicle_id, brand_id, version_filter, title, image_url, is_primary, is_official, crop_data, bg_removed, created_at)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      data.vehicle_id,
      data.brand_id,
      data.version_filter,
      data.title,
      data.image_url,
      data.is_primary ? 1 : 0,
      data.is_official ? 1 : 0,
      data.crop_data ? JSON.stringify(data.crop_data) : null,
      data.bg_removed ? 1 : 0,
      ts
    );
  return listImages().find((i) => i.id === id)!;
}

export function updateImage(id: string, patch: Partial<VehicleImage>): VehicleImage | null {
  const cur = sqlite.prepare('select * from vehicle_images where id = ?').get(id) as any;
  if (!cur) return null;
  const vehicleId = patch.vehicle_id !== undefined ? patch.vehicle_id : cur.vehicle_id;
  if (patch.is_primary && vehicleId) {
    sqlite.prepare('update vehicle_images set is_primary = 0 where vehicle_id = ?').run(vehicleId);
  }
  sqlite
    .prepare(
      `update vehicle_images set vehicle_id = ?, brand_id = ?, version_filter = ?, title = ?, image_url = ?,
       is_primary = ?, is_official = ?, crop_data = ?, bg_removed = ? where id = ?`
    )
    .run(
      vehicleId,
      patch.brand_id !== undefined ? patch.brand_id : cur.brand_id,
      patch.version_filter !== undefined ? patch.version_filter : cur.version_filter,
      patch.title ?? cur.title,
      patch.image_url ?? cur.image_url,
      patch.is_primary !== undefined ? (patch.is_primary ? 1 : 0) : cur.is_primary,
      patch.is_official !== undefined ? (patch.is_official ? 1 : 0) : cur.is_official,
      patch.crop_data !== undefined ? JSON.stringify(patch.crop_data) : cur.crop_data,
      patch.bg_removed !== undefined ? (patch.bg_removed ? 1 : 0) : cur.bg_removed,
      id
    );
  return listImages().find((i) => i.id === id) || null;
}

export function deleteImage(id: string): boolean {
  return sqlite.prepare('delete from vehicle_images where id = ?').run(id).changes > 0;
}

// --- PROPOSALS & CHANGE ITEMS ---
export function listProposals(): ChangeProposal[] {
  const rows = sqlite
    .prepare(
      `select p.*, d.file_name as document_name, b.name as brand_name
       from change_proposals p
       left join documents d on p.document_id = d.id
       left join brands b on p.brand_id = b.id
       order by p.created_at desc`
    )
    .all() as any[];

  return rows.map((r) => {
    const items = (sqlite.prepare('select * from change_items where proposal_id = ? order by vehicle_label asc').all(r.id) as any[]).map(
      (it) => ({
        ...it,
        is_contradiction: Boolean(it.is_contradiction),
        is_deactivation: Boolean(it.is_deactivation),
      })
    );
    return {
      ...r,
      contradictions: parseJson(r.contradictions, []),
      discovered_fields: parseJson(r.discovered_fields, []),
      items,
    };
  });
}

export function getProposalById(id: string): ChangeProposal | null {
  return listProposals().find((p) => p.id === id) || null;
}

export function createProposal(
  proposal: Omit<ChangeProposal, 'id' | 'created_at' | 'items' | 'document_name' | 'brand_name'>,
  items: Array<Omit<ChangeItem, 'id' | 'proposal_id'>>
): ChangeProposal {
  const id = uuid();
  const ts = nowIso();
  sqlite
    .prepare(
      `insert into change_proposals (id, document_id, brand_id, status, summary, contradictions, discovered_fields, created_at, reviewed_by, reviewed_at)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      proposal.document_id,
      proposal.brand_id,
      proposal.status,
      proposal.summary,
      JSON.stringify(proposal.contradictions ?? []),
      JSON.stringify(proposal.discovered_fields ?? []),
      ts,
      proposal.reviewed_by,
      proposal.reviewed_at
    );

  const insertItem = sqlite.prepare(
    `insert into change_items (id, proposal_id, vehicle_id, modality_id, vehicle_label, version_label, modality_label,
     field_key, field_label, old_value, new_value, abs_diff, pct_diff, document_id, document_name, page_or_sheet,
     text_snippet, change_reason, validation_status, is_contradiction, is_deactivation, action_status, edited_value)
     values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  for (const it of items) {
    insertItem.run(
      uuid(),
      id,
      it.vehicle_id,
      it.modality_id,
      it.vehicle_label,
      it.version_label,
      it.modality_label,
      it.field_key,
      it.field_label,
      it.old_value,
      it.new_value,
      it.abs_diff,
      it.pct_diff,
      it.document_id,
      it.document_name,
      it.page_or_sheet,
      it.text_snippet,
      it.change_reason,
      it.validation_status,
      it.is_contradiction ? 1 : 0,
      it.is_deactivation ? 1 : 0,
      it.action_status,
      it.edited_value
    );
  }
  return getProposalById(id)!;
}

export function updateChangeItemStatus(
  itemId: string,
  actionStatus: ChangeItem['action_status'],
  editedValue?: string | null
): ChangeItem | null {
  sqlite
    .prepare('update change_items set action_status = ?, edited_value = ? where id = ?')
    .run(actionStatus, editedValue ?? null, itemId);
  const row = sqlite.prepare('select * from change_items where id = ?').get(itemId) as any;
  if (!row) return null;
  return { ...row, is_contradiction: Boolean(row.is_contradiction), is_deactivation: Boolean(row.is_deactivation) };
}

export function updateProposalStatus(id: string, status: ChangeProposal['status'], reviewedBy: string): void {
  sqlite
    .prepare('update change_proposals set status = ?, reviewed_by = ?, reviewed_at = ? where id = ?')
    .run(status, reviewedBy, nowIso(), id);
}

// --- TEMPLATES & PLATES ---
export function listTemplates(brandId?: string): PlateTemplate[] {
  const sql = brandId
    ? 'select * from plate_templates where brand_id = ? or brand_id is null order by is_default desc, name asc'
    : 'select * from plate_templates order by is_default desc, name asc';
  const rows = (brandId ? sqlite.prepare(sql).all(brandId) : sqlite.prepare(sql).all()) as any[];
  return rows.map((r) => ({
    ...r,
    is_default: Boolean(r.is_default),
    config: parseJson(r.config, getDefaultTemplateConfig()),
    blocks: parseJson(r.blocks, getDefaultBlocks()),
  }));
}

export function saveTemplate(tpl: Partial<PlateTemplate> & { name: string; config: PlateTemplateConfig; blocks: PlateBlockConfig[] }): PlateTemplate {
  const ts = nowIso();
  if (tpl.id) {
    const exists = sqlite.prepare('select id from plate_templates where id = ?').get(tpl.id);
    if (exists) {
      sqlite
        .prepare(
          'update plate_templates set brand_id = ?, name = ?, scope = ?, is_default = ?, config = ?, blocks = ?, updated_at = ? where id = ?'
        )
        .run(
          tpl.brand_id ?? null,
          tpl.name,
          tpl.scope ?? 'publico',
          tpl.is_default ? 1 : 0,
          JSON.stringify(tpl.config),
          JSON.stringify(tpl.blocks),
          ts,
          tpl.id
        );
      return listTemplates().find((t) => t.id === tpl.id)!;
    }
  }
  const id = uuid();
  sqlite
    .prepare(
      `insert into plate_templates (id, brand_id, name, scope, is_default, config, blocks, created_at, updated_at)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      tpl.brand_id ?? null,
      tpl.name,
      tpl.scope ?? 'publico',
      tpl.is_default ? 1 : 0,
      JSON.stringify(tpl.config),
      JSON.stringify(tpl.blocks),
      ts,
      ts
    );
  return listTemplates().find((t) => t.id === id)!;
}

export function deleteTemplate(id: string): boolean {
  return sqlite.prepare('delete from plate_templates where id = ?').run(id).changes > 0;
}

export function listGeneratedPlates(brandId?: string): GeneratedPlate[] {
  const sql = brandId
    ? 'select * from generated_plates where brand_id = ? order by generated_at desc'
    : 'select * from generated_plates order by generated_at desc';
  const rows = (brandId ? sqlite.prepare(sql).all(brandId) : sqlite.prepare(sql).all()) as any[];
  return rows.map((r) => ({ ...r, snapshot_data: parseJson(r.snapshot_data, {}) }));
}

export function createGeneratedPlate(data: Omit<GeneratedPlate, 'id' | 'generated_at'>): GeneratedPlate {
  const id = uuid();
  const ts = nowIso();
  sqlite
    .prepare(
      `insert into generated_plates (id, vehicle_id, modality_id, brand_id, template_id, version_number, status, snapshot_data, generated_at, generated_by)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      data.vehicle_id,
      data.modality_id,
      data.brand_id,
      data.template_id,
      data.version_number,
      data.status,
      JSON.stringify(data.snapshot_data),
      ts,
      data.generated_by
    );
  return listGeneratedPlates().find((p) => p.id === id)!;
}

// --- CATALOGS ---
export function listCatalogs(brandId?: string, onlyPublished = false): CatalogVersion[] {
  const clauses: string[] = [];
  const params: any[] = [];
  if (brandId) {
    clauses.push('c.brand_id = ?');
    params.push(brandId);
  }
  if (onlyPublished) {
    clauses.push("c.status = 'publicado'");
  }
  const where = clauses.length ? `where ${clauses.join(' and ')}` : '';
  const rows = sqlite
    .prepare(`select c.*, b.name as brand_name from catalog_versions c join brands b on c.brand_id = b.id ${where} order by c.created_at desc`)
    .all(...params) as any[];
  return rows.map((r) => ({
    ...r,
    source_documents: parseJson(r.source_documents, []),
    snapshot_plates: parseJson(r.snapshot_plates, []),
  }));
}

export function getCatalogById(id: string): CatalogVersion | null {
  const r = sqlite
    .prepare('select c.*, b.name as brand_name from catalog_versions c join brands b on c.brand_id = b.id where c.id = ?')
    .get(id) as any;
  if (!r) return null;
  return {
    ...r,
    source_documents: parseJson(r.source_documents, []),
    snapshot_plates: parseJson(r.snapshot_plates, []),
  };
}

export function createCatalogVersion(data: Omit<CatalogVersion, 'id' | 'created_at' | 'brand_name'>): CatalogVersion {
  const id = uuid();
  const ts = nowIso();
  if (data.status === 'publicado') {
    sqlite.prepare("update catalog_versions set status = 'archivado' where brand_id = ? and status = 'publicado'").run(data.brand_id);
  }
  sqlite
    .prepare(
      `insert into catalog_versions (id, brand_id, version_label, title, status, orientation, page_count, vehicle_count,
       source_documents, snapshot_plates, pdf_storage_path, created_by, created_at)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      data.brand_id,
      data.version_label,
      data.title,
      data.status,
      data.orientation,
      data.page_count,
      data.vehicle_count,
      JSON.stringify(data.source_documents ?? []),
      JSON.stringify(data.snapshot_plates ?? []),
      data.pdf_storage_path,
      data.created_by,
      ts
    );
  return getCatalogById(id)!;
}

// --- AUDIT LOGS & METRICS ---
export function addAuditLog(entry: {
  user_email: string;
  user_role?: string;
  action: string;
  entity_type: string;
  entity_id?: string | null;
  details?: Record<string, any>;
}): void {
  sqlite
    .prepare(
      `insert into audit_logs (id, user_email, user_role, action, entity_type, entity_id, details, created_at)
       values (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      uuid(),
      entry.user_email,
      entry.user_role || 'marketing',
      entry.action,
      entry.entity_type,
      entry.entity_id ?? null,
      JSON.stringify(entry.details ?? {}),
      nowIso()
    );
}

export function listAuditLogs(limit = 150): any[] {
  const rows = sqlite.prepare('select * from audit_logs order by created_at desc limit ?').all(limit) as any[];
  return rows.map((r) => ({ ...r, details: parseJson(r.details, {}) }));
}

export function getDashboardMetrics(): DashboardMetrics {
  const todayIso = new Date().toISOString().slice(0, 10);
  const activeBrands = (sqlite.prepare('select count(*) as c from brands where active = 1').get() as { c: number }).c;
  const registeredVehicles = (sqlite.prepare('select count(*) as c from vehicles').get() as { c: number }).c;
  const commercialModalities = (sqlite.prepare('select count(*) as c from commercial_modalities').get() as { c: number }).c;
  const generatedPlates = (sqlite.prepare('select count(*) as c from generated_plates').get() as { c: number }).c;
  const activeCatalogs = (sqlite.prepare("select count(*) as c from catalog_versions where status = 'publicado'").get() as { c: number }).c;
  const pendingDocuments = (sqlite.prepare("select count(*) as c from documents where processing_status in ('pendiente', 'procesando', 'error', 'revision_requerida')").get() as { c: number }).c;
  const pendingProposals = (sqlite.prepare("select count(*) as c from change_proposals where status in ('pendiente', 'parcial')").get() as { c: number }).c;
  const incompleteRecords = (sqlite.prepare("select count(*) as c from vehicles where status = 'informacion_incompleta'").get() as { c: number }).c;
  const expiredConditions = (sqlite.prepare("select count(*) as c from commercial_modalities where valid_until is not null and valid_until < ?").get(todayIso) as { c: number }).c;
  const aiStats = sqlite.prepare('select coalesce(sum(ai_tokens_used), 0) as tokens, coalesce(sum(ai_cost_estimate), 0) as cost from documents').get() as { tokens: number; cost: number };

  return {
    activeBrands,
    registeredVehicles,
    commercialModalities,
    generatedPlates,
    activeCatalogs,
    pendingDocuments,
    pendingProposals,
    incompleteRecords,
    expiredConditions,
    totalAiTokens: aiStats.tokens,
    estimatedAiCostUsd: Number(aiStats.cost.toFixed(4)),
  };
}
