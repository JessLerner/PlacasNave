import {
  AlertTriangle,
  Car,
  FileSpreadsheet,
  FileText,
  GitCompare,
  Layers,
  LayoutTemplate,
  Sparkles,
} from 'lucide-react';
import React from 'react';
import { formatDateAR } from '../../shared/calculator';
import type { Brand, DashboardMetrics } from '../types';
import { StatusLabel } from './StatusLabel';

export type NavSection =
  | 'dashboard'
  | 'brands'
  | 'vehicles'
  | 'documents'
  | 'updates'
  | 'images'
  | 'designer'
  | 'catalogs'
  | 'history'
  | 'settings';

interface DashboardViewProps {
  metrics: DashboardMetrics;
  brands: Brand[];
  onNavigate: (section: NavSection, brandId?: string, subFilter?: string) => void;
}

export function DashboardView({ metrics, brands, onNavigate }: DashboardViewProps) {
  const kpis = [
    { label: 'Marcas activas', value: metrics.activeBrands, target: 'brands' as NavSection },
    { label: 'Vehículos registrados', value: metrics.registeredVehicles, target: 'vehicles' as NavSection },
    { label: 'Modalidades / Versiones', value: metrics.commercialModalities, target: 'vehicles' as NavSection },
    { label: 'Placas generadas', value: metrics.generatedPlates, target: 'designer' as NavSection },
    { label: 'Catálogos vigentes', value: metrics.activeCatalogs, target: 'catalogs' as NavSection },
    { label: 'Docs. pendientes', value: metrics.pendingDocuments, target: 'documents' as NavSection, warn: metrics.pendingDocuments > 0 },
    { label: 'Cambios por aprobar', value: metrics.pendingProposals, target: 'updates' as NavSection, warn: metrics.pendingProposals > 0 },
    { label: 'Info. incompleta', value: metrics.incompleteRecords, target: 'vehicles' as NavSection, warn: metrics.incompleteRecords > 0 },
    { label: 'Condiciones vencidas', value: metrics.expiredConditions, target: 'vehicles' as NavSection, danger: metrics.expiredConditions > 0 },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Panel de Control Comercial</h1>
          <p className="text-sm text-slate-600 mt-1">
            Indicadores calculados en tiempo real sobre la base de datos persistente de NAVE.Plan.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('documents')}
            className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold rounded-lg transition-colors whitespace-nowrap"
          >
            Cargar Documentación
          </button>
          <button
            type="button"
            onClick={() => onNavigate('catalogs')}
            className="px-4 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap"
          >
            Exportar Catálogo PDF
          </button>
        </div>
      </div>

      {/* KPIs calculados de base de datos */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {kpis.map((kpi) => (
          <button
            key={kpi.label}
            type="button"
            onClick={() => onNavigate(kpi.target)}
            className="p-4 bg-white border border-slate-200 rounded-xl text-left hover:border-slate-300 transition-colors"
          >
            <div className="text-xs text-slate-500 truncate">{kpi.label}</div>
            <div
              className={`text-2xl font-bold font-mono tabular-nums mt-1 ${
                kpi.danger ? 'text-red-700' : kpi.warn ? 'text-amber-700' : 'text-slate-900'
              }`}
            >
              {kpi.value}
            </div>
          </button>
        ))}

        <div className="p-4 bg-white border border-slate-200 rounded-xl text-left">
          <div className="text-xs text-slate-500 flex items-center gap-1">
            <Sparkles className="w-3.5 h-3.5 text-blue-700" />
            <span>Consumo Gemini IA</span>
          </div>
          <div className="text-lg font-bold font-mono tabular-nums text-slate-900 mt-1">
            {new Intl.NumberFormat('es-AR').format(metrics.totalAiTokens)} tok
          </div>
          <div className="text-[11px] text-slate-500 font-mono tabular-nums">
            Est. USD {metrics.estimatedAiCostUsd.toFixed(4)}
          </div>
        </div>
      </div>

      {/* Estado vacío si todavía no hay vehículos reales */}
      {metrics.registeredVehicles === 0 && (
        <div className="p-6 bg-white border border-slate-200 rounded-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-slate-900">Base comercial lista para recibir documentación real</h2>
            <p className="text-sm text-slate-600 max-w-2xl">
              Todavía no hay vehículos ni listas de precios cargadas. Subí una lista oficial o circular en PDF, Excel, CSV o imagen para
              que el motor de IA extraiga los modelos, valide diferencias y genere las primeras placas comerciales.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('documents')}
            className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg whitespace-nowrap shrink-0"
          >
            Ir al Centro de Documentación
          </button>
        </div>
      )}

      {/* Tarjetas individuales por marca */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-base font-semibold text-slate-900">Marcas Comercializadas</h2>
          <button
            type="button"
            onClick={() => onNavigate('brands')}
            className="text-xs font-medium text-blue-700 hover:underline"
          >
            Administrar marcas
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {brands.map((brand) => (
            <div key={brand.id} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {brand.logo_url ? (
                      <img
                        src={brand.logo_url}
                        alt={brand.name}
                        className="w-10 h-10 object-contain rounded border border-slate-200 p-1 bg-white shrink-0"
                      />
                    ) : (
                      <div
                        className="w-10 h-10 rounded flex items-center justify-center text-white font-bold text-sm shrink-0"
                        style={{ backgroundColor: brand.primary_color }}
                      >
                        {brand.name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <h3 className="text-base font-bold text-slate-900 truncate">{brand.name}</h3>
                      <div className="text-xs text-slate-500 flex items-center gap-1.5">
                        <span>{brand.active ? 'Activa' : 'Inactiva'}</span>
                        <span aria-hidden="true">·</span>
                        <span>Act.: {brand.last_updated_at ? formatDateAR(brand.last_updated_at) : 'Sin datos'}</span>
                      </div>
                    </div>
                  </div>
                  <StatusLabel status={brand.validity_status} />
                </div>

                <div className="grid grid-cols-3 gap-2 mt-4 pt-3 border-t border-slate-100 text-xs">
                  <div>
                    <span className="text-slate-500 block">Vehículos</span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900">{brand.vehicle_count ?? 0}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Modalidades</span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900">{brand.modality_count ?? 0}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 block">Catálogos</span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900">{brand.catalog_count ?? 0}</span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => onNavigate('vehicles', brand.id)}
                  className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg inline-flex items-center gap-1.5 truncate"
                >
                  <Car className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Vehículos</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('documents', brand.id, 'lista_precios')}
                  className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg inline-flex items-center gap-1.5 truncate"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Listas de precios</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('documents', brand.id, 'circular_comercial')}
                  className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg inline-flex items-center gap-1.5 truncate"
                >
                  <FileText className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Circulares</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('designer', brand.id)}
                  className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg inline-flex items-center gap-1.5 truncate"
                >
                  <LayoutTemplate className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Placas</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('catalogs', brand.id)}
                  className="px-2.5 py-1.5 text-xs font-medium text-blue-700 bg-blue-50/60 hover:bg-blue-50 border border-blue-200 rounded-lg inline-flex items-center gap-1.5 truncate"
                >
                  <Layers className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">Catálogo PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('updates', brand.id)}
                  className={`px-2.5 py-1.5 text-xs font-medium border rounded-lg inline-flex items-center gap-1.5 truncate ${
                    (brand.pending_proposals_count ?? 0) > 0
                      ? 'text-amber-800 bg-amber-50 border-amber-200 hover:bg-amber-100/70'
                      : 'text-slate-700 bg-slate-50 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  {(brand.pending_proposals_count ?? 0) > 0 ? (
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <GitCompare className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span className="truncate">
                    Pendientes ({brand.pending_proposals_count ?? 0})
                  </span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
