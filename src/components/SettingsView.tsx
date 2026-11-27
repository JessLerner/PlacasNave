import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  Database,
  Download,
  Palette,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  Wand2,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { apiFetch } from '../api';
import {
  CALCULATOR_VARIABLES_CATALOG,
  evaluateFormula,
  formatARS,
} from '../../shared/calculator';
import type {
  AppSettings,
  Brand,
  DocumentRecord,
  FormulaConfig,
  Vehicle,
} from '../types';

interface SettingsViewProps {
  settings: AppSettings;
  supabaseStatus: {
    configured: boolean;
    hasUrl: boolean;
    hasAnonKey: boolean;
    url: string | null;
  };
  brands: Brand[];
  formulas: FormulaConfig[];
  documents: DocumentRecord[];
  vehicles: Vehicle[];
  onSettingsUpdated: (next: AppSettings) => void;
  onOpenWizard: () => void;
  onRefresh: () => void;
}

const TARGET_FIELD_OPTIONS = [
  { key: 'pure_installment', label: 'Cuota pura (pure_installment)' },
  { key: 'first_installment', label: 'Primera cuota (first_installment)' },
  { key: 'financed_amount', label: 'Monto financiado (financed_amount)' },
  { key: 'down_payment', label: 'Anticipo / Integración mínima (down_payment)' },
  { key: 'admin_fees', label: 'Gastos administrativos (admin_fees)' },
  { key: 'subscription_fee', label: 'Derecho de suscripción (subscription_fee)' },
  { key: 'adjudication_fee', label: 'Derecho de adjudicación (adjudication_fee)' },
  { key: 'delivery_fees', label: 'Gastos de entrega (delivery_fees)' },
  { key: 'registration_fees', label: 'Patentamiento (registration_fees)' },
  { key: 'promo_price', label: 'Precio promocional (promo_price)' },
  { key: 'cash_price', label: 'Precio de contado (cash_price)' },
];

export function SettingsView({
  settings,
  supabaseStatus,
  brands,
  formulas,
  documents,
  vehicles,
  onSettingsUpdated,
  onOpenWizard,
  onRefresh,
}: SettingsViewProps) {
  const [tab, setTab] = useState<'identity' | 'formulas' | 'database'>('identity');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Identidad NAVE.Plan
  const [companyName, setCompanyName] = useState(settings.company_name);
  const [primaryColor, setPrimaryColor] = useState(settings.primary_color);
  const [secondaryColor, setSecondaryColor] = useState(settings.secondary_color);
  const [fontFamily, setFontFamily] = useState(settings.font_family);
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>(settings.default_pdf_orientation);
  const [logoUrl, setLogoUrl] = useState<string | null>(settings.logo_url);
  const [savingIdentity, setSavingIdentity] = useState(false);

  // Fórmulas deterministas
  const [fBrandId, setFBrandId] = useState('');
  const [fModalityType, setFModalityType] = useState('*');
  const [fTargetField, setFTargetField] = useState('pure_installment');
  const [fExpression, setFExpression] = useState('mobile_value * (financed_pct / 100) / total_installments');
  const [fDescription, setFDescription] = useState('');
  const [fSourceDocId, setFSourceDocId] = useState('');
  const [testVars, setTestVars] = useState<Record<string, number>>({
    list_price: 0,
    mobile_value: 0,
    total_installments: 84,
    financed_pct: 80,
    admin_fees: 0,
    subscription_fee: 0,
  });

  // Supabase diagnostic
  const [testingSupa, setTestingSupa] = useState(false);
  const [supaDiag, setSupaDiag] = useState<{
    ok: boolean;
    configured: boolean;
    schemaReady: boolean;
    bucketsReady: boolean;
    message: string;
  } | null>(null);

  const testResult = useMemo(() => {
    return evaluateFormula(fExpression, testVars);
  }, [fExpression, testVars]);

  async function handleUploadLogo(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    const fd = new FormData();
    fd.append('image', file);
    fd.append('title', 'Logo NAVE.Plan');
    fd.append('is_official', 'true');
    try {
      const res = await apiFetch<{ image_url: string }>('/api/images/upload', { method: 'POST', body: fd });
      setLogoUrl(res.image_url);
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function handleSaveIdentity(e: React.FormEvent) {
    e.preventDefault();
    setSavingIdentity(true);
    setError(null);
    setFeedback(null);
    try {
      const updated = await apiFetch<AppSettings>('/api/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          company_name: companyName,
          primary_color: primaryColor,
          secondary_color: secondaryColor,
          font_family: fontFamily,
          default_pdf_orientation: orientation,
          logo_url: logoUrl,
        }),
      });
      onSettingsUpdated(updated);
      setFeedback('Identidad institucional actualizada.');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSavingIdentity(false);
    }
  }

  async function handleCreateFormula(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    try {
      await apiFetch('/api/formulas', {
        method: 'POST',
        body: JSON.stringify({
          brand_id: fBrandId || null,
          modality_type: fModalityType.trim() || '*',
          target_field: fTargetField,
          formula_expression: fExpression.trim(),
          description: fDescription.trim() || null,
          source_document_id: fSourceDocId || null,
        }),
      });
      setFDescription('');
      setFeedback('Fórmula determinista registrada correctamente.');
      onRefresh();
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function handleDeleteFormula(id: string) {
    setError(null);
    try {
      await apiFetch(`/api/formulas/${id}`, { method: 'DELETE' });
      onRefresh();
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function handleTestSupabase() {
    setTestingSupa(true);
    setError(null);
    try {
      const res = await apiFetch('/api/system/test-supabase', { method: 'POST' });
      setSupaDiag(res);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setTestingSupa(false);
    }
  }

  async function handleSwitchStorageMode(mode: 'sqlite' | 'supabase') {
    setError(null);
    setFeedback(null);
    try {
      const updated = await apiFetch<AppSettings>('/api/settings', {
        method: 'PATCH',
        body: JSON.stringify({ storage_mode: mode }),
      });
      onSettingsUpdated(updated);
      setFeedback(`Modo de almacenamiento cambiado a ${mode === 'supabase' ? 'Supabase PostgreSQL' : 'SQLite local del servidor'}.`);
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function handleDownloadSql() {
    try {
      const sql = await apiFetch<string>('/api/system/migration-sql');
      const blob = new Blob([sql], { type: 'text/sql;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = '001_initial_schema.sql';
      a.click();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setError(err.message);
    }
  }

  function loadTestVarsFromVehicle(vehicleId: string) {
    const v = vehicles.find((x) => x.id === vehicleId);
    const mod = v?.modalities?.[0];
    if (!mod) return;
    setTestVars({
      list_price: mod.list_price ?? 0,
      mobile_value: mod.mobile_value ?? mod.list_price ?? 0,
      total_installments: mod.total_installments ?? 84,
      financed_pct: mod.financed_pct ?? 100,
      admin_fees: mod.admin_fees ?? 0,
      subscription_fee: mod.subscription_fee ?? 0,
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Configuración de Marketing</h1>
        <p className="text-sm text-slate-600 mt-1">
          Identidad visual de NAVE.Plan, motor de fórmulas comerciales deterministas y conexión con Supabase.
        </p>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-lg border border-emerald-200 bg-emerald-50 text-xs text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">{error}</div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap border-b border-slate-200 gap-1">
        <button
          type="button"
          onClick={() => setTab('identity')}
          className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors inline-flex items-center gap-1.5 ${
            tab === 'identity'
              ? 'border-blue-700 text-blue-700'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <Palette className="w-3.5 h-3.5" />
          <span>Identidad NAVE.Plan</span>
        </button>

        <button
          type="button"
          onClick={() => setTab('formulas')}
          className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors inline-flex items-center gap-1.5 ${
            tab === 'formulas'
              ? 'border-blue-700 text-blue-700'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <Calculator className="w-3.5 h-3.5" />
          <span>Fórmulas Comerciales ({formulas.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setTab('database')}
          className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors inline-flex items-center gap-1.5 ${
            tab === 'database'
              ? 'border-blue-700 text-blue-700'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <Database className="w-3.5 h-3.5" />
          <span>Persistencia y Supabase</span>
        </button>
      </div>

      {/* TAB 1: IDENTIDAD */}
      {tab === 'identity' && (
        <form onSubmit={handleSaveIdentity} className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 max-w-3xl">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Nombre de la concesionaria</label>
              <input
                type="text"
                required
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Tipografía institucional</label>
              <select
                value={fontFamily}
                onChange={(e) => setFontFamily(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="Plus Jakarta Sans">Plus Jakarta Sans</option>
                <option value="Manrope">Manrope</option>
                <option value="Outfit">Outfit</option>
                <option value="DM Sans">DM Sans</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Color primario</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                  className="h-9 w-12 rounded border border-slate-300 cursor-pointer"
                />
                <input
                  type="text"
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                  className="flex-1 px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Color secundario</label>
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={secondaryColor}
                  onChange={(e) => setSecondaryColor(e.target.value)}
                  className="h-9 w-12 rounded border border-slate-300 cursor-pointer"
                />
                <input
                  type="text"
                  value={secondaryColor}
                  onChange={(e) => setSecondaryColor(e.target.value)}
                  className="flex-1 px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Orientación A4 predeterminada</label>
              <select
                value={orientation}
                onChange={(e) => setOrientation(e.target.value as 'portrait' | 'landscape')}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="portrait">A4 Vertical</option>
                <option value="landscape">A4 Horizontal</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Logotipo institucional</label>
              <div className="flex items-center gap-3">
                {logoUrl ? (
                  <img src={logoUrl} alt="Logo" className="h-10 w-auto object-contain border border-slate-200 rounded p-1" />
                ) : (
                  <span className="text-xs text-slate-400">Sin logo</span>
                )}
                <label className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer">
                  Subir imagen
                  <input type="file" accept="image/*" onChange={handleUploadLogo} className="hidden" />
                </label>
              </div>
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={savingIdentity}
              className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{savingIdentity ? 'Guardando...' : 'Guardar Identidad'}</span>
            </button>
          </div>
        </form>
      )}

      {/* TAB 2: MOTOR DE FÓRMULAS DETERMINISTA */}
      {tab === 'formulas' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form onSubmit={handleCreateFormula} className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900">Nueva Regla de Cálculo Determinista</h2>
                <span className="text-[11px] text-slate-500">Sin IA · Aritmética validada</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Marca aplicable</label>
                  <select
                    value={fBrandId}
                    onChange={(e) => setFBrandId(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">Todas las marcas</option>
                    {brands.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Modalidad (* = todas)</label>
                  <input
                    type="text"
                    value={fModalityType}
                    onChange={(e) => setFModalityType(e.target.value)}
                    placeholder="Ej: * o Plan 80/20"
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Campo destino calculado</label>
                  <select
                    value={fTargetField}
                    onChange={(e) => setFTargetField(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    {TARGET_FIELD_OPTIONS.map((opt) => (
                      <option key={opt.key} value={opt.key}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Circular de respaldo (opcional)</label>
                  <select
                    value={fSourceDocId}
                    onChange={(e) => setFSourceDocId(e.target.value)}
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="">Sin documento asociado</option>
                    {documents.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.file_name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Expresión matemática</label>
                <input
                  type="text"
                  required
                  value={fExpression}
                  onChange={(e) => setFExpression(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono border border-slate-300 rounded-lg"
                />
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {CALCULATOR_VARIABLES_CATALOG.map((v) => (
                    <button
                      key={v.key}
                      type="button"
                      onClick={() => setFExpression((prev) => `${prev ? `${prev} ` : ''}${v.key}`)}
                      className="px-2 py-1 text-[11px] font-mono bg-slate-100 hover:bg-slate-200 text-slate-700 rounded border border-slate-200"
                      title={v.label}
                    >
                      {v.key}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Descripción / Nota comercial</label>
                <input
                  type="text"
                  value={fDescription}
                  onChange={(e) => setFDescription(e.target.value)}
                  placeholder="Ej: Cálculo de alícuota pura según circular oficial"
                  className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Guardar Fórmula</span>
                </button>
              </div>
            </form>

            {/* Banco de Pruebas */}
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-slate-900">Verificador en Vivo</h2>
                {vehicles.length > 0 && (
                  <select
                    onChange={(e) => loadTestVarsFromVehicle(e.target.value)}
                    defaultValue=""
                    className="px-2.5 py-1 text-[11px] border border-slate-300 rounded bg-white max-w-[180px]"
                  >
                    <option value="">Cargar valores de vehículo...</option>
                    {vehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.model} · {v.version}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {Object.entries(testVars).map(([k, val]) => (
                  <div key={k}>
                    <label className="block text-[11px] font-mono text-slate-600 mb-0.5">{k}</label>
                    <input
                      type="number"
                      value={val}
                      onChange={(e) => setTestVars({ ...testVars, [k]: Number(e.target.value) })}
                      className="w-full px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg"
                    />
                  </div>
                ))}
              </div>

              <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50">
                <div className="text-[11px] text-slate-500">Resultado determinista ({fTargetField})</div>
                {testResult.ok ? (
                  <div className="text-lg font-bold font-mono tabular-nums text-emerald-700 mt-0.5">
                    {formatARS(testResult.value, 2)}
                  </div>
                ) : (
                  <div className="text-xs text-red-700 mt-1">{testResult.error}</div>
                )}
              </div>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-700">
              Fórmulas Registradas en Base de Datos
            </div>
            {formulas.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No hay fórmulas configuradas todavía. Las extracciones mostrarán valores directos hasta que definas reglas explícitas.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {formulas.map((f) => (
                  <div key={f.id} className="p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div>
                      <div className="font-semibold text-slate-900">
                        {f.brand_name || 'Todas las marcas'} · Modalidad: <span className="font-mono">{f.modality_type}</span> →{' '}
                        <span className="text-blue-700 font-mono">{f.target_field}</span>
                      </div>
                      <div className="font-mono text-slate-700 mt-1 bg-slate-50 px-2 py-1 rounded border border-slate-200 inline-block">
                        = {f.formula_expression}
                      </div>
                      {f.description && <div className="text-slate-500 mt-1">{f.description}</div>}
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteFormula(f.id)}
                      className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg"
                      title="Eliminar fórmula"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: BASE DE DATOS Y SUPABASE */}
      {tab === 'database' && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5 max-w-3xl">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold text-slate-900">Estado de Persistencia Real</h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Modo activo actual:{' '}
                <strong className="text-slate-900">
                  {settings.storage_mode === 'supabase' ? 'Supabase PostgreSQL + Storage' : 'SQLite Relacional Local (data/naveplan.db)'}
                </strong>
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenWizard}
              className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5"
            >
              <Wand2 className="w-3.5 h-3.5" />
              <span>Abrir Asistente Inicial</span>
            </button>
          </div>

          <div className="p-4 rounded-lg border border-slate-200 bg-slate-50 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-slate-800">
                Variables Supabase: SUPABASE_URL ({supabaseStatus.hasUrl ? 'OK' : 'Falta'}) · SUPABASE_ANON_KEY ({supabaseStatus.hasAnonKey ? 'OK' : 'Falta'})
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleDownloadSql}
                  className="px-3 py-1.5 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 inline-flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Descargar SQL (RLS + Storage)</span>
                </button>
                <button
                  type="button"
                  onClick={handleTestSupabase}
                  disabled={testingSupa}
                  className="px-3 py-1.5 bg-blue-700 hover:bg-blue-800 text-white font-semibold rounded-lg inline-flex items-center gap-1.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${testingSupa ? 'animate-spin' : ''}`} />
                  <span>Probar Conexión</span>
                </button>
              </div>
            </div>

            {supaDiag && (
              <div
                className={`p-3 rounded-lg border flex items-start gap-2 ${
                  supaDiag.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-amber-200 bg-amber-50 text-amber-900'
                }`}
              >
                {supaDiag.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
                <span>{supaDiag.message}</span>
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => handleSwitchStorageMode('sqlite')}
              className={`px-4 py-2 text-xs font-semibold rounded-lg border ${
                settings.storage_mode === 'sqlite'
                  ? 'border-blue-700 bg-blue-50 text-blue-800'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              Usar Base Local SQLite
            </button>
            <button
              type="button"
              disabled={!supabaseStatus.configured && !supaDiag?.ok}
              onClick={() => handleSwitchStorageMode('supabase')}
              className={`px-4 py-2 text-xs font-semibold rounded-lg border disabled:opacity-40 ${
                settings.storage_mode === 'supabase'
                  ? 'border-blue-700 bg-blue-50 text-blue-800'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              Usar Supabase PostgreSQL + Storage
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
