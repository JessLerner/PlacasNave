import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Database,
  Download,
  FileUp,
  Palette,
  RefreshCw,
  Tag,
} from 'lucide-react';
import React, { useState } from 'react';
import { apiFetch } from '../api';
import type { AppSettings, Brand } from '../types';

interface SetupWizardProps {
  settings: AppSettings;
  supabaseStatus: {
    configured: boolean;
    hasUrl: boolean;
    hasAnonKey: boolean;
    url: string | null;
  };
  brands: Brand[];
  onSettingsUpdated: (next: AppSettings) => void;
  onBrandsChanged: () => void;
  onFinishToDocuments: () => void;
  onDismiss: () => void;
}

export function SetupWizard({
  settings,
  supabaseStatus,
  brands,
  onSettingsUpdated,
  onBrandsChanged,
  onFinishToDocuments,
  onDismiss,
}: SetupWizardProps) {
  const [step, setStep] = useState(1);
  const [companyName, setCompanyName] = useState(settings.company_name || 'NAVE.Plan');
  const [primaryColor, setPrimaryColor] = useState(settings.primary_color || '#1D4ED8');
  const [secondaryColor, setSecondaryColor] = useState(settings.secondary_color || '#0F172A');
  const [fontFamily, setFontFamily] = useState(settings.font_family || 'Plus Jakarta Sans');
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>(settings.default_pdf_orientation || 'portrait');
  const [logoUrl, setLogoUrl] = useState<string | null>(settings.logo_url);
  const [storageMode, setStorageMode] = useState<'supabase' | 'sqlite'>(settings.storage_mode || 'sqlite');

  const [testingSupa, setTestingSupa] = useState(false);
  const [supaDiag, setSupaDiag] = useState<{
    ok: boolean;
    configured: boolean;
    schemaReady: boolean;
    bucketsReady: boolean;
    message: string;
  } | null>(null);

  const [newBrandName, setNewBrandName] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleTestSupabase() {
    setTestingSupa(true);
    setError(null);
    try {
      const res = await apiFetch('/api/system/test-supabase', { method: 'POST' });
      setSupaDiag(res);
      if (res.ok) setStorageMode('supabase');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setTestingSupa(false);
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

  async function handleUploadLogo(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('image', file);
    fd.append('title', 'Logo NAVE.Plan');
    fd.append('is_official', 'true');
    try {
      const img = await apiFetch<{ image_url: string }>('/api/images/upload', { method: 'POST', body: fd });
      setLogoUrl(img.image_url);
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function handleSaveStep2() {
    setSaving(true);
    setError(null);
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
          storage_mode: storageMode,
        }),
      });
      onSettingsUpdated(updated);
      setStep(3);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleAddBrand(e: React.FormEvent) {
    e.preventDefault();
    if (!newBrandName.trim()) return;
    setError(null);
    try {
      await apiFetch('/api/brands', {
        method: 'POST',
        body: JSON.stringify({ name: newBrandName.trim() }),
      });
      setNewBrandName('');
      onBrandsChanged();
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function handleCompleteSetup(goToDocs: boolean) {
    setSaving(true);
    try {
      const updated = await apiFetch<AppSettings>('/api/settings', {
        method: 'PATCH',
        body: JSON.stringify({ setup_completed: true, storage_mode: storageMode }),
      });
      onSettingsUpdated(updated);
      if (goToDocs) onFinishToDocuments();
      else onDismiss();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  const steps = [
    { num: 1, title: 'Base de Datos', icon: Database },
    { num: 2, title: 'Identidad NAVE.Plan', icon: Palette },
    { num: 3, title: 'Marcas Iniciales', icon: Tag },
    { num: 4, title: 'Documentación Real', icon: FileUp },
  ];

  return (
    <div className="max-w-4xl mx-auto py-6 px-4">
      <div className="bg-white border border-slate-200 rounded-xl p-6 md:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-slate-200">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Asistente de Configuración Inicial</h1>
            <p className="text-sm text-slate-600 mt-1">
              Prepará la persistencia, identidad institucional y marcas antes de cargar listas de precios reales.
            </p>
          </div>
          {settings.setup_completed && (
            <button
              type="button"
              onClick={onDismiss}
              className="px-3 py-1.5 text-xs font-medium text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50"
            >
              Volver al panel
            </button>
          )}
        </div>

        {/* Stepper */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 my-6">
          {steps.map((s) => {
            const Icon = s.icon;
            const active = step === s.num;
            const done = step > s.num;
            return (
              <button
                key={s.num}
                type="button"
                onClick={() => setStep(s.num)}
                className={`flex items-center gap-2.5 px-3 py-2.5 rounded-lg border text-left transition-colors ${
                  active
                    ? 'border-blue-700 bg-blue-50 text-blue-900'
                    : done
                      ? 'border-emerald-200 bg-emerald-50/50 text-emerald-900'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <div className="min-w-0">
                  <div className="text-[11px] opacity-75">Paso 0{s.num}</div>
                  <div className="text-xs font-semibold truncate">{s.title}</div>
                </div>
              </button>
            );
          })}
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">{error}</div>
        )}

        {/* PASO 1: SUPABASE Y PERSISTENCIA */}
        {step === 1 && (
          <div className="space-y-5">
            <div className="p-4 rounded-lg border border-slate-200 bg-slate-50 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">Estado de Conexión a Supabase (PostgreSQL + Storage + Auth)</h2>
                  <p className="text-xs text-slate-600 mt-0.5">
                    Variables detectadas en el servidor: SUPABASE_URL ({supabaseStatus.hasUrl ? 'Configurada' : 'Pendiente'}) ·
                    SUPABASE_ANON_KEY ({supabaseStatus.hasAnonKey ? 'Configurada' : 'Pendiente'})
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDownloadSql}
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Descargar SQL (RLS + Storage)
                  </button>
                  <button
                    type="button"
                    onClick={handleTestSupabase}
                    disabled={testingSupa}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${testingSupa ? 'animate-spin' : ''}`} />
                    Probar conexión Supabase
                  </button>
                </div>
              </div>

              {!supabaseStatus.configured && (
                <div className="p-3 rounded-lg border border-amber-200 bg-amber-50 text-xs text-amber-900 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
                  <div>
                    <p className="font-semibold">Credenciales de Supabase no configuradas todavía</p>
                    <p className="mt-1">
                      Para conectar tu proyecto Supabase: 1) Creá un proyecto en Supabase, 2) Ejecutá el archivo{' '}
                      <span className="font-mono">001_initial_schema.sql</span> en el SQL Editor de Supabase, 3) Cargá{' '}
                      <span className="font-mono">SUPABASE_URL</span> y <span className="font-mono">SUPABASE_ANON_KEY</span>{' '}
                      en Settings &gt; Secrets.
                    </p>
                  </div>
                </div>
              )}

              {supaDiag && (
                <div
                  className={`p-3 rounded-lg border text-xs flex items-start gap-2 ${
                    supaDiag.ok ? 'border-emerald-200 bg-emerald-50 text-emerald-900' : 'border-amber-200 bg-amber-50 text-amber-900'
                  }`}
                >
                  {supaDiag.ok ? <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" /> : <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />}
                  <span>{supaDiag.message}</span>
                </div>
              )}
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-700">Modo de almacenamiento activo</label>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setStorageMode('sqlite')}
                  className={`p-4 rounded-lg border text-left transition-colors ${
                    storageMode === 'sqlite' ? 'border-blue-700 bg-blue-50/50' : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="text-sm font-semibold text-slate-900">Base Relacional Local del Servidor (SQLite)</div>
                  <p className="text-xs text-slate-600 mt-1">
                    Persistencia real en disco del servidor (<span className="font-mono">data/naveplan.db</span> y archivos en{' '}
                    <span className="font-mono">uploads/</span>) para operar de inmediato mientras vinculás Supabase.
                  </p>
                </button>

                <button
                  type="button"
                  disabled={!supaDiag?.ok && !supabaseStatus.configured}
                  onClick={() => setStorageMode('supabase')}
                  className={`p-4 rounded-lg border text-left transition-colors disabled:opacity-50 ${
                    storageMode === 'supabase' ? 'border-blue-700 bg-blue-50/50' : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="text-sm font-semibold text-slate-900">Supabase PostgreSQL + Storage</div>
                  <p className="text-xs text-slate-600 mt-1">
                    {supabaseStatus.configured
                      ? 'Credenciales detectadas. Verificá con "Probar conexión" antes de activar.'
                      : 'Requiere configurar SUPABASE_URL y claves en Secrets del servidor.'}
                  </p>
                </button>
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold rounded-lg inline-flex items-center gap-2"
              >
                <span>Continuar a Identidad Visual</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* PASO 2: IDENTIDAD VISUAL NAVE.Plan */}
        {step === 2 && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Nombre de la concesionaria</label>
                <input
                  type="text"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Tipografía institucional</label>
                <select
                  value={fontFamily}
                  onChange={(e) => setFontFamily(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="Plus Jakarta Sans">Plus Jakarta Sans</option>
                  <option value="Manrope">Manrope</option>
                  <option value="Outfit">Outfit</option>
                  <option value="DM Sans">DM Sans</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Color primario institucional</label>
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
                    className="flex-1 px-3 py-2 text-sm font-mono border border-slate-300 rounded-lg"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1.5">Orientación inicial de Catálogo A4</label>
                <select
                  value={orientation}
                  onChange={(e) => setOrientation(e.target.value as 'portrait' | 'landscape')}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
                >
                  <option value="portrait">Vertical (A4 Portrait)</option>
                  <option value="landscape">Horizontal (A4 Landscape)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Logotipo institucional de NAVE.Plan</label>
              <div className="flex items-center gap-4">
                {logoUrl ? (
                  <img src={logoUrl} alt="Logo NAVE.Plan" className="h-12 w-auto object-contain border border-slate-200 rounded p-1 bg-white" />
                ) : (
                  <div className="h-12 px-4 border border-dashed border-slate-300 rounded flex items-center text-xs text-slate-500">
                    Sin logotipo cargado
                  </div>
                )}
                <label className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer">
                  Subir logotipo (PNG/JPG/WEBP)
                  <input type="file" accept="image/*" onChange={handleUploadLogo} className="hidden" />
                </label>
              </div>
            </div>

            <div className="flex justify-between pt-4">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="px-4 py-2 text-sm font-medium text-slate-600 border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Anterior
              </button>
              <button
                type="button"
                onClick={handleSaveStep2}
                disabled={saving}
                className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold rounded-lg inline-flex items-center gap-2"
              >
                <span>{saving ? 'Guardando...' : 'Guardar y Continuar'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* PASO 3: MARCAS INICIALES */}
        {step === 3 && (
          <div className="space-y-4">
            <p className="text-xs text-slate-600">
              Sistema multimarca inicializado sin datos comerciales ficticios. Podés activar, desactivar o agregar nuevas marcas ahora o en cualquier momento.
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
              {brands.map((b) => (
                <div key={b.id} className="p-3 border border-slate-200 rounded-lg bg-slate-50/50">
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-sm shrink-0" style={{ backgroundColor: b.primary_color }} />
                    <span className="text-sm font-semibold text-slate-900 truncate">{b.name}</span>
                  </div>
                  <div className="text-[11px] text-slate-500 mt-1">{b.active ? 'Activa' : 'Inactiva'} · Sin vehículos</div>
                </div>
              ))}
            </div>

            <form onSubmit={handleAddBrand} className="flex gap-2 max-w-md">
              <input
                type="text"
                value={newBrandName}
                onChange={(e) => setNewBrandName(e.target.value)}
                placeholder="Agregar otra marca (ej: RAM, Leapmotor, MG)"
                className="flex-1 px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
              <button
                type="submit"
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg whitespace-nowrap"
              >
                Agregar marca
              </button>
            </form>

            <div className="flex justify-between pt-4">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="px-4 py-2 text-sm font-medium text-slate-600 border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Anterior
              </button>
              <button
                type="button"
                onClick={() => setStep(4)}
                className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold rounded-lg inline-flex items-center gap-2"
              >
                <span>Siguiente</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* PASO 4: PRIMER DOCUMENTO REAL */}
        {step === 4 && (
          <div className="space-y-5">
            <div className="p-5 rounded-lg border border-slate-200 bg-slate-50">
              <h3 className="text-sm font-semibold text-slate-900">Flujo listo para operar con documentación real</h3>
              <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                La base de datos comercial inicia completamente vacía para garantizar que ningún precio, versión o cuota sea inventada.
                A continuación podés ingresar al <strong>Centro de Documentación</strong> para cargar tu primera lista de precios o circular
                en PDF, Excel, CSV, Word o imagen, analizarla con Gemini y aprobar los registros detectados.
              </p>
            </div>

            <div className="flex flex-wrap justify-between gap-3 pt-2">
              <button
                type="button"
                onClick={() => setStep(3)}
                className="px-4 py-2 text-sm font-medium text-slate-600 border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Anterior
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => handleCompleteSetup(false)}
                  disabled={saving}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  Ir al Dashboard
                </button>
                <button
                  type="button"
                  onClick={() => handleCompleteSetup(true)}
                  disabled={saving}
                  className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold rounded-lg inline-flex items-center gap-2"
                >
                  <FileUp className="w-4 h-4" />
                  <span>Cargar primer documento</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
