import {
  Building2,
  Car,
  FileSpreadsheet,
  GitCompare,
  History,
  Image as ImageIcon,
  Layers,
  LayoutDashboard,
  LayoutTemplate,
  LogOut,
  Menu,
  Search,
  Settings as SettingsIcon,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { apiFetch, setAuthToken } from './api';
import { AuthGate } from './components/AuthGate';
import { BrandsView } from './components/BrandsView';
import { CatalogsView } from './components/CatalogsView';
import { DashboardView, type NavSection } from './components/DashboardView';
import { DocumentsView } from './components/DocumentsView';
import { HistoryView, type AuditLogRecord } from './components/HistoryView';
import { ImageLibraryView } from './components/ImageLibraryView';
import { PlateDesignerView } from './components/PlateDesignerView';
import { SettingsView } from './components/SettingsView';
import { SetupWizard } from './components/SetupWizard';
import { UpdatesView } from './components/UpdatesView';
import { VehiclesView } from './components/VehiclesView';
import { getBrowserSupabaseClient } from './supabaseClient';
import type {
  AppSettings,
  AuthUser,
  Brand,
  CatalogVersion,
  ChangeProposal,
  DashboardMetrics,
  DocumentRecord,
  FormulaConfig,
  GeneratedPlate,
  PlateTemplate,
  Vehicle,
  VehicleImage,
} from './types';

interface SystemStatusPayload {
  settings: AppSettings;
  supabase: {
    configured: boolean;
    hasUrl: boolean;
    hasAnonKey: boolean;
    url: string | null;
    anonKey: string | null;
  };
  geminiConfigured: boolean;
}

const EMPTY_METRICS: DashboardMetrics = {
  activeBrands: 0,
  registeredVehicles: 0,
  commercialModalities: 0,
  generatedPlates: 0,
  activeCatalogs: 0,
  pendingDocuments: 0,
  pendingProposals: 0,
  incompleteRecords: 0,
  expiredConditions: 0,
  totalAiTokens: 0,
  estimatedAiCostUsd: 0,
};

export default function App() {
  const [sysStatus, setSysStatus] = useState<SystemStatusPayload | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [showWizard, setShowWizard] = useState(false);

  const [section, setSection] = useState<NavSection>('dashboard');
  const [navBrandId, setNavBrandId] = useState<string | undefined>(undefined);
  const [navSubFilter, setNavSubFilter] = useState<string | undefined>(undefined);
  const [designerVehicleId, setDesignerVehicleId] = useState<string | undefined>(undefined);
  const [designerModalityId, setDesignerModalityId] = useState<string | undefined>(undefined);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [loadingData, setLoadingData] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [metrics, setMetrics] = useState<DashboardMetrics>(EMPTY_METRICS);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [proposals, setProposals] = useState<ChangeProposal[]>([]);
  const [images, setImages] = useState<VehicleImage[]>([]);
  const [templates, setTemplates] = useState<PlateTemplate[]>([]);
  const [catalogs, setCatalogs] = useState<CatalogVersion[]>([]);
  const [plates, setPlates] = useState<GeneratedPlate[]>([]);
  const [formulas, setFormulas] = useState<FormulaConfig[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);

  const fetchSystemStatus = useCallback(async () => {
    try {
      const status = await apiFetch<SystemStatusPayload>('/api/system/status');
      setSysStatus(status);
      setSettings(status.settings);
      return status;
    } catch (err: any) {
      setLoadError(err?.message || 'No se pudo consultar el estado del servidor.');
      return null;
    }
  }, []);

  const refreshAllData = useCallback(async () => {
    setLoadingData(true);
    setLoadError(null);
    try {
      const [
        nextSettings,
        dashRes,
        nextVehicles,
        nextImages,
        nextTemplates,
        nextCatalogs,
        nextPlates,
        nextFormulas,
        nextDocs,
        nextProposals,
        nextLogs,
      ] = await Promise.all([
        apiFetch<AppSettings>('/api/settings'),
        apiFetch<{ metrics: DashboardMetrics; brands: Brand[] }>('/api/dashboard'),
        apiFetch<Vehicle[]>('/api/vehicles'),
        apiFetch<VehicleImage[]>('/api/images'),
        apiFetch<PlateTemplate[]>('/api/templates'),
        apiFetch<CatalogVersion[]>('/api/catalogs'),
        apiFetch<GeneratedPlate[]>('/api/plates'),
        apiFetch<FormulaConfig[]>('/api/formulas'),
        apiFetch<DocumentRecord[]>('/api/documents'),
        apiFetch<ChangeProposal[]>('/api/proposals'),
        apiFetch<AuditLogRecord[]>('/api/audit-logs'),
      ]);

      setSettings(nextSettings);
      setMetrics(dashRes.metrics);
      setBrands(dashRes.brands);
      setVehicles(nextVehicles);
      setImages(nextImages);
      setTemplates(nextTemplates);
      setCatalogs(nextCatalogs);
      setPlates(nextPlates);
      setFormulas(nextFormulas);
      setDocuments(nextDocs);
      setProposals(nextProposals);
      setAuditLogs(nextLogs);
    } catch (err: any) {
      setLoadError(err?.message || 'Error cargando datos desde el servidor.');
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    let unsubscribe: (() => void) | undefined;

    (async () => {
      const status = await fetchSystemStatus();
      const supabase = status?.supabase.configured
        ? getBrowserSupabaseClient(status.supabase.url, status.supabase.anonKey)
        : null;

      if (!supabase) {
        setAuthChecked(true);
        return;
      }

      const { data } = await supabase.auth.getSession();
      if (data.session?.access_token && data.session.user) {
        setAuthToken(data.session.access_token);
        const mappedUser: AuthUser = {
          id: data.session.user.id,
          email: data.session.user.email || '',
          full_name:
            (typeof data.session.user.user_metadata?.full_name === 'string' &&
              data.session.user.user_metadata.full_name) ||
            data.session.user.email ||
            'Marketing NAVE.Plan',
        };
        setUser(mappedUser);
        if (!status?.settings.setup_completed) {
          setShowWizard(true);
        }
        await refreshAllData();
      }
      setAuthChecked(true);

      const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
        if (session?.access_token && session.user) {
          setAuthToken(session.access_token);
          setUser({
            id: session.user.id,
            email: session.user.email || '',
            full_name:
              (typeof session.user.user_metadata?.full_name === 'string' &&
                session.user.user_metadata.full_name) ||
              session.user.email ||
              'Marketing NAVE.Plan',
          });
        } else {
          setAuthToken(null);
          setUser(null);
        }
      });
      unsubscribe = () => listener.subscription.unsubscribe();
    })();

    return () => {
      unsubscribe?.();
    };
  }, [fetchSystemStatus, refreshAllData]);

  async function handleAuthenticated(loggedUser: AuthUser) {
    setUser(loggedUser);
    const status = await fetchSystemStatus();
    if (status && !status.settings.setup_completed) {
      setShowWizard(true);
    }
    await refreshAllData();
  }

  async function handleLogout() {
    const supabase = sysStatus?.supabase.configured
      ? getBrowserSupabaseClient(sysStatus.supabase.url, sysStatus.supabase.anonKey)
      : null;
    if (supabase) {
      await supabase.auth.signOut();
    }
    setAuthToken(null);
    setUser(null);
    setShowWizard(false);
    setSection('dashboard');
    fetchSystemStatus();
  }

  function handleNavigate(target: NavSection, brandId?: string, subFilter?: string) {
    setSection(target);
    setNavBrandId(brandId);
    setNavSubFilter(subFilter);
    setDesignerVehicleId(undefined);
    setDesignerModalityId(undefined);
    setMobileMenuOpen(false);
    setGlobalSearch('');
  }

  function handleOpenDesigner(vehicleId: string, modalityId: string) {
    const v = vehicles.find((x) => x.id === vehicleId);
    setSection('designer');
    setNavBrandId(v?.brand_id);
    setDesignerVehicleId(vehicleId);
    setDesignerModalityId(modalityId);
    setMobileMenuOpen(false);
  }

  const navItems = useMemo(() => {
    const items: Array<{
      id: NavSection;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
      badge?: number;
    }> = [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'brands', label: 'Marcas', icon: Building2 },
      { id: 'vehicles', label: 'Vehículos', icon: Car },
      {
        id: 'documents',
        label: 'Documentación',
        icon: FileSpreadsheet,
        badge: metrics.pendingDocuments || undefined,
      },
      {
        id: 'updates',
        label: 'Actualizaciones',
        icon: GitCompare,
        badge: metrics.pendingProposals || undefined,
      },
      { id: 'images', label: 'Biblioteca de Imágenes', icon: ImageIcon },
      { id: 'designer', label: 'Diseñador de Placas', icon: LayoutTemplate },
      { id: 'catalogs', label: 'Catálogos PDF', icon: Layers },
      { id: 'history', label: 'Historial', icon: History },
      { id: 'settings', label: 'Configuración', icon: SettingsIcon },
    ];
    return items;
  }, [metrics]);

  const searchResults = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    if (q.length < 2) return [];
    const results: Array<{ label: string; sub: string; action: () => void }> = [];

    for (const b of brands) {
      if (b.name.toLowerCase().includes(q)) {
        results.push({
          label: b.name,
          sub: 'Marca',
          action: () => handleNavigate('vehicles', b.id),
        });
      }
    }
    for (const v of vehicles) {
      if (`${v.brand_name || ''} ${v.model} ${v.version}`.toLowerCase().includes(q)) {
        results.push({
          label: `${v.brand_name || ''} ${v.model} · ${v.version}`,
          sub: 'Vehículo',
          action: () => handleNavigate('vehicles', v.brand_id),
        });
      }
    }
    for (const d of documents) {
      if (`${d.file_name} ${d.circular_number || ''}`.toLowerCase().includes(q)) {
        results.push({
          label: d.file_name,
          sub: 'Documento',
          action: () => handleNavigate('documents', d.brand_id || undefined),
        });
      }
    }
    for (const c of catalogs) {
      if (`${c.title} ${c.version_label} ${c.brand_name || ''}`.toLowerCase().includes(q)) {
        results.push({
          label: `${c.title} (${c.version_label})`,
          sub: 'Catálogo PDF',
          action: () => handleNavigate('history', c.brand_id),
        });
      }
    }
    return results.slice(0, 8);
  }, [globalSearch, brands, vehicles, documents, catalogs]);

  if (!sysStatus || !settings || !authChecked) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm text-slate-600">
        {loadError ? (
          <div className="p-6 bg-white border border-red-200 rounded-xl text-red-700 max-w-md">{loadError}</div>
        ) : (
          'Iniciando NAVE.Plan...'
        )}
      </div>
    );
  }

  if (!user) {
    return (
      <AuthGate
        companyName={settings.company_name || 'NAVE.Plan'}
        supabaseConfig={sysStatus.supabase}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  if (showWizard) {
    return (
      <div className="min-h-screen bg-slate-50">
        <SetupWizard
          settings={settings}
          supabaseStatus={sysStatus.supabase}
          brands={brands}
          onSettingsUpdated={(next) => {
            setSettings(next);
            refreshAllData();
          }}
          onBrandsChanged={() => refreshAllData()}
          onFinishToDocuments={() => {
            setShowWizard(false);
            handleNavigate('documents');
          }}
          onDismiss={() => setShowWizard(false)}
        />
      </div>
    );
  }

  return (
    <div
      className="min-h-screen bg-slate-50 text-slate-900 flex"
      style={{ fontFamily: `'${settings.font_family || 'Plus Jakarta Sans'}', 'DM Sans', sans-serif` }}
    >
      {/* Sidebar Desktop */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-slate-950 text-slate-100 border-r border-slate-800">
        <div className="h-16 px-5 flex items-center gap-3 border-b border-slate-800/80">
          {settings.logo_url ? (
            <img
              src={settings.logo_url}
              alt={settings.company_name}
              className="h-8 w-8 object-contain rounded bg-white p-0.5 shrink-0"
            />
          ) : (
            <div
              className="h-8 w-8 rounded flex items-center justify-center text-white font-bold text-xs shrink-0"
              style={{ backgroundColor: settings.primary_color || '#1D4ED8' }}
            >
              NP
            </div>
          )}
          <div className="min-w-0">
            <div className="text-sm font-bold text-white truncate">{settings.company_name}</div>
            <div className="text-[11px] text-slate-400 truncate">Marketing · Catálogos IA</div>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-xs font-medium transition-colors ${
                  active
                    ? 'bg-blue-700 text-white'
                    : 'text-slate-300 hover:bg-slate-900 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span className="font-mono tabular-nums text-[11px] font-semibold text-amber-300">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 text-[11px] text-slate-400 space-y-1">
          <div className="text-slate-300 font-medium truncate">{user.email}</div>
          <div>Uso interno Marketing</div>
          <div>
            Base: {settings.storage_mode === 'supabase' ? 'Supabase' : 'SQLite local'}
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-900/50" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative w-64 max-w-full bg-slate-950 text-slate-100 flex flex-col h-full">
            <div className="h-14 px-4 flex items-center justify-between border-b border-slate-800">
              <span className="text-sm font-bold text-white">{settings.company_name}</span>
              <button type="button" onClick={() => setMobileMenuOpen(false)} className="p-1 text-slate-300">
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = section === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigate(item.id)}
                    className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-xs font-medium ${
                      active ? 'bg-blue-700 text-white' : 'text-slate-300 hover:bg-slate-900'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </span>
                    {item.badge !== undefined && item.badge > 0 && (
                      <span className="font-mono text-[11px] text-amber-300">{item.badge}</span>
                    )}
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Topbar */}
        <header className="h-14 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 flex-1 max-w-xl relative">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 text-slate-600 hover:bg-slate-100 rounded-lg"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder="Buscar marca, vehículo, circular o catálogo..."
                className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              {searchResults.length > 0 && (
                <div className="absolute left-0 right-0 top-full mt-1 bg-white border border-slate-200 rounded-lg shadow-lg divide-y divide-slate-100 z-40">
                  {searchResults.map((res, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={res.action}
                      className="w-full px-3 py-2 text-left hover:bg-slate-50 flex items-center justify-between text-xs"
                    >
                      <span className="font-medium text-slate-900 truncate">{res.label}</span>
                      <span className="text-[11px] text-slate-500 ml-2 shrink-0">{res.sub}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {loadingData && <span className="text-xs text-slate-400">Actualizando...</span>}
            <span className="hidden sm:inline text-xs text-slate-600">{user.email}</span>
            <button
              type="button"
              onClick={handleLogout}
              className="px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-200 rounded-lg inline-flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Salir</span>
            </button>
          </div>
        </header>

        {/* Workspace */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {loadError && (
            <div className="mb-4 p-3.5 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
              {loadError}
            </div>
          )}

          {section === 'dashboard' && (
            <DashboardView metrics={metrics} brands={brands} onNavigate={handleNavigate} />
          )}

          {section === 'brands' && (
            <BrandsView brands={brands} onRefresh={() => refreshAllData()} />
          )}

          {section === 'vehicles' && (
            <VehiclesView
              key={`veh-${navBrandId || 'all'}`}
              vehicles={vehicles}
              brands={brands}
              initialBrandFilter={navBrandId}
              onRefresh={() => refreshAllData()}
              onOpenDesigner={handleOpenDesigner}
            />
          )}

          {section === 'documents' && (
            <DocumentsView
              key={`doc-${navBrandId || 'all'}-${navSubFilter || 'all'}`}
              documents={documents}
              brands={brands}
              initialBrandFilter={navBrandId}
              initialDocTypeFilter={navSubFilter}
              onRefresh={() => refreshAllData()}
              onProposalCreated={() => {
                refreshAllData();
                handleNavigate('updates', navBrandId);
              }}
            />
          )}

          {section === 'updates' && (
            <UpdatesView
              key={`upd-${navBrandId || 'all'}`}
              proposals={proposals}
              brands={brands}
              initialBrandFilter={navBrandId}
              onRefresh={() => refreshAllData()}
            />
          )}

          {section === 'images' && (
            <ImageLibraryView
              images={images}
              brands={brands}
              vehicles={vehicles}
              onRefresh={() => refreshAllData()}
            />
          )}

          {section === 'designer' && (
            <PlateDesignerView
              key={`des-${navBrandId || 'all'}-${designerVehicleId || 'none'}-${designerModalityId || 'none'}`}
              brands={brands}
              vehicles={vehicles}
              templates={templates}
              documents={documents}
              settings={settings}
              initialBrandId={navBrandId}
              initialVehicleId={designerVehicleId}
              initialModalityId={designerModalityId}
              onRefresh={() => refreshAllData()}
            />
          )}

          {section === 'catalogs' && (
            <CatalogsView
              key={`cat-${navBrandId || 'all'}`}
              brands={brands}
              vehicles={vehicles}
              templates={templates}
              documents={documents}
              catalogs={catalogs}
              settings={settings}
              initialBrandId={navBrandId}
              onRefresh={() => refreshAllData()}
            />
          )}

          {section === 'history' && (
            <HistoryView
              key={`his-${navBrandId || 'all'}`}
              brands={brands}
              catalogs={catalogs}
              plates={plates}
              vehicles={vehicles}
              auditLogs={auditLogs}
              initialBrandId={navBrandId}
            />
          )}

          {section === 'settings' && (
            <SettingsView
              settings={settings}
              supabaseStatus={sysStatus.supabase}
              brands={brands}
              formulas={formulas}
              documents={documents}
              vehicles={vehicles}
              onSettingsUpdated={(next) => {
                setSettings(next);
                fetchSystemStatus();
              }}
              onOpenWizard={() => setShowWizard(true)}
              onRefresh={() => refreshAllData()}
            />
          )}
        </main>
      </div>
    </div>
  );
}
