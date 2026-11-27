import {
  ArrowRight,
  ClipboardList,
  FileDown,
  GitCompare,
  History,
  LayoutTemplate,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { downloadAuthenticatedFile } from '../api';
import { formatARS, formatDateAR } from '../../shared/calculator';
import type {
  Brand,
  CatalogVersion,
  GeneratedPlate,
  Vehicle,
} from '../types';
import { StatusLabel } from './StatusLabel';

export interface AuditLogRecord {
  id: string;
  user_email: string;
  action: string;
  entity_type: string;
  entity_id: string | null;
  details: Record<string, any>;
  created_at: string;
}

interface HistoryViewProps {
  brands: Brand[];
  catalogs: CatalogVersion[];
  plates: GeneratedPlate[];
  vehicles: Vehicle[];
  auditLogs: AuditLogRecord[];
  initialBrandId?: string;
}

export function HistoryView({
  brands,
  catalogs,
  plates,
  vehicles,
  auditLogs,
  initialBrandId,
}: HistoryViewProps) {
  const [tab, setTab] = useState<'catalogs' | 'compare' | 'plates' | 'audit'>('catalogs');
  const [brandFilter, setBrandFilter] = useState(initialBrandId || '');
  const [leftCatalogId, setLeftCatalogId] = useState<string>('');
  const [rightCatalogId, setRightCatalogId] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  const filteredCatalogs = useMemo(
    () => catalogs.filter((c) => (!brandFilter ? true : c.brand_id === brandFilter)),
    [catalogs, brandFilter]
  );

  const filteredPlates = useMemo(
    () => plates.filter((p) => (!brandFilter ? true : p.brand_id === brandFilter)),
    [plates, brandFilter]
  );

  const leftCatalog = catalogs.find((c) => c.id === leftCatalogId) || filteredCatalogs[1] || null;
  const rightCatalog = catalogs.find((c) => c.id === rightCatalogId) || filteredCatalogs[0] || null;

  const comparisonRows = useMemo(() => {
    if (!leftCatalog || !rightCatalog) return [];
    const mapKey = (p: any) =>
      `${p.model || ''}::${p.version || ''}::${p.modality_name || ''}`.toLowerCase();

    const leftMap = new Map<string, any>();
    for (const p of leftCatalog.snapshot_plates || []) {
      leftMap.set(mapKey(p), p);
    }

    const rightMap = new Map<string, any>();
    for (const p of rightCatalog.snapshot_plates || []) {
      rightMap.set(mapKey(p), p);
    }

    const allKeys = Array.from(new Set([...leftMap.keys(), ...rightMap.keys()]));
    return allKeys.map((k) => {
      const a = leftMap.get(k);
      const b = rightMap.get(k);
      const label = b
        ? `${b.model} · ${b.version} (${b.modality_name})`
        : `${a.model} · ${a.version} (${a.modality_name})`;

      const oldPrice = a?.list_price ?? null;
      const newPrice = b?.list_price ?? null;
      const oldInst = a?.first_installment ?? null;
      const newInst = b?.first_installment ?? null;

      let changeType: 'nuevo' | 'eliminado' | 'modificado' | 'sin_cambios' = 'sin_cambios';
      if (!a && b) changeType = 'nuevo';
      else if (a && !b) changeType = 'eliminado';
      else if (oldPrice !== newPrice || oldInst !== newInst) changeType = 'modificado';

      return {
        key: k,
        label,
        oldPrice,
        newPrice,
        oldInst,
        newInst,
        changeType,
      };
    });
  }, [leftCatalog, rightCatalog]);

  async function handleDownload(cat: CatalogVersion) {
    setError(null);
    try {
      await downloadAuthenticatedFile(
        `/api/catalogs/${cat.id}/download`,
        `${cat.title}_${cat.version_label}.pdf`
      );
    } catch (err: any) {
      setError(err.message);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Historial de Versiones y Auditoría</h1>
          <p className="text-sm text-slate-600 mt-1">
            Respaldo inmutable de catálogos PDF publicados, placas emitidas y trazabilidad de aprobaciones.
          </p>
        </div>

        <div className="w-56">
          <select
            value={brandFilter}
            onChange={(e) => setBrandFilter(e.target.value)}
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
      </div>

      {error && (
        <div className="p-3.5 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">{error}</div>
      )}

      {/* Pestañas */}
      <div className="flex flex-wrap border-b border-slate-200 gap-1">
        <button
          type="button"
          onClick={() => setTab('catalogs')}
          className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors inline-flex items-center gap-1.5 ${
            tab === 'catalogs'
              ? 'border-blue-700 text-blue-700'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <History className="w-3.5 h-3.5" />
          <span>Catálogos PDF ({filteredCatalogs.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setTab('compare')}
          className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors inline-flex items-center gap-1.5 ${
            tab === 'compare'
              ? 'border-blue-700 text-blue-700'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <GitCompare className="w-3.5 h-3.5" />
          <span>Comparar Versiones</span>
        </button>

        <button
          type="button"
          onClick={() => setTab('plates')}
          className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors inline-flex items-center gap-1.5 ${
            tab === 'plates'
              ? 'border-blue-700 text-blue-700'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <LayoutTemplate className="w-3.5 h-3.5" />
          <span>Placas Guardadas ({filteredPlates.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setTab('audit')}
          className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors inline-flex items-center gap-1.5 ${
            tab === 'audit'
              ? 'border-blue-700 text-blue-700'
              : 'border-transparent text-slate-600 hover:text-slate-900'
          }`}
        >
          <ClipboardList className="w-3.5 h-3.5" />
          <span>Bitácora de Auditoría ({auditLogs.length})</span>
        </button>
      </div>

      {/* TAB 1: CATÁLOGOS PDF */}
      {tab === 'catalogs' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {filteredCatalogs.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              Todavía no existen catálogos PDF registrados para el filtro seleccionado.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="py-3 px-4 font-semibold">Versión</th>
                    <th className="py-3 px-4 font-semibold">Marca / Título</th>
                    <th className="py-3 px-4 font-semibold">Estado</th>
                    <th className="py-3 px-4 font-semibold">Unidades / Págs.</th>
                    <th className="py-3 px-4 font-semibold">Documentos Fuente</th>
                    <th className="py-3 px-4 font-semibold">Emisión</th>
                    <th className="py-3 px-4 font-semibold text-right">PDF</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredCatalogs.map((cat) => (
                    <tr key={cat.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono font-bold text-blue-700 whitespace-nowrap">
                        {cat.version_label}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900">{cat.title}</div>
                        <div className="text-[11px] text-slate-500">
                          {cat.brand_name} · {cat.orientation === 'landscape' ? 'A4 Horizontal' : 'A4 Vertical'}
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <StatusLabel status={cat.status} />
                      </td>
                      <td className="py-3 px-4 font-mono tabular-nums text-slate-700">
                        {cat.vehicle_count} u. · {cat.page_count} pág.
                      </td>
                      <td className="py-3 px-4 text-slate-600 max-w-xs">
                        {cat.source_documents?.length > 0 ? (
                          <span className="line-clamp-2">
                            {cat.source_documents
                              .map((d) => `${d.file_name}${d.circular_number ? ` (Circ. ${d.circular_number})` : ''}`)
                              .join(' · ')}
                          </span>
                        ) : (
                          <span className="text-slate-400">Sin referencias adjuntas</span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                        <div>{formatDateAR(cat.created_at)}</div>
                        <div className="text-[11px] text-slate-400">{cat.created_by}</div>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleDownload(cat)}
                          className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-medium rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
                        >
                          <FileDown className="w-3.5 h-3.5" />
                          <span>Descargar</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: COMPARADOR DE VERSIONES */}
      {tab === 'compare' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Versión Base (Anterior)</label>
              <select
                value={leftCatalog?.id || ''}
                onChange={(e) => setLeftCatalogId(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Seleccionar versión...</option>
                {filteredCatalogs.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.brand_name} · {c.version_label} ({formatDateAR(c.created_at)}) — {c.title}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Versión Comparada (Reciente)</label>
              <select
                value={rightCatalog?.id || ''}
                onChange={(e) => setRightCatalogId(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="">Seleccionar versión...</option>
                {filteredCatalogs.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.brand_name} · {c.version_label} ({formatDateAR(c.created_at)}) — {c.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {!leftCatalog || !rightCatalog ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
              Se necesitan al menos dos catálogos generados para realizar una comparación entre versiones.
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-800 inline-flex items-center gap-2">
                  <span>{leftCatalog.brand_name} {leftCatalog.version_label}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                  <span>{rightCatalog.brand_name} {rightCatalog.version_label}</span>
                </span>
                <span className="text-slate-500">{comparisonRows.length} unidades analizadas</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-600 bg-white">
                      <th className="py-2.5 px-4 font-semibold">Vehículo / Modalidad</th>
                      <th className="py-2.5 px-4 font-semibold">Estado</th>
                      <th className="py-2.5 px-4 font-semibold">Precio Anterior</th>
                      <th className="py-2.5 px-4 font-semibold">Precio Nuevo</th>
                      <th className="py-2.5 px-4 font-semibold">Cuota 1 Anterior</th>
                      <th className="py-2.5 px-4 font-semibold">Cuota 1 Nueva</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {comparisonRows.map((row) => (
                      <tr key={row.key} className="hover:bg-slate-50/60">
                        <td className="py-2.5 px-4 font-medium text-slate-900">{row.label}</td>
                        <td className="py-2.5 px-4 font-medium">
                          {row.changeType === 'nuevo' && <span className="text-emerald-700">Incorporado</span>}
                          {row.changeType === 'eliminado' && <span className="text-red-700">Quitado</span>}
                          {row.changeType === 'modificado' && <span className="text-amber-700">Actualizado</span>}
                          {row.changeType === 'sin_cambios' && <span className="text-slate-500">Sin cambios</span>}
                        </td>
                        <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600">
                          {row.oldPrice !== null ? formatARS(row.oldPrice) : '—'}
                        </td>
                        <td className="py-2.5 px-4 font-mono tabular-nums text-slate-900 font-semibold">
                          {row.newPrice !== null ? formatARS(row.newPrice) : '—'}
                        </td>
                        <td className="py-2.5 px-4 font-mono tabular-nums text-slate-600">
                          {row.oldInst !== null ? formatARS(row.oldInst) : '—'}
                        </td>
                        <td className="py-2.5 px-4 font-mono tabular-nums text-slate-900 font-semibold">
                          {row.newInst !== null ? formatARS(row.newInst) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: PLACAS GENERADAS */}
      {tab === 'plates' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {filteredPlates.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              Todavía no se guardaron snapshots individuales desde el Diseñador de Placas.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="py-3 px-4 font-semibold">Versión</th>
                    <th className="py-3 px-4 font-semibold">Vehículo</th>
                    <th className="py-3 px-4 font-semibold">Estado</th>
                    <th className="py-3 px-4 font-semibold">Generado por</th>
                    <th className="py-3 px-4 font-semibold">Fecha</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPlates.map((p) => {
                    const v = vehicles.find((x) => x.id === p.vehicle_id);
                    const b = brands.find((x) => x.id === p.brand_id);
                    return (
                      <tr key={p.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-mono font-bold text-blue-700">v{p.version_number}</td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900">
                            {b?.name || ''} {v ? `${v.model} · ${v.version}` : p.snapshot_data?.vehicle_label || p.vehicle_id}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {p.snapshot_data?.modality_name || 'Modalidad comercial'}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <StatusLabel status={p.status} />
                        </td>
                        <td className="py-3 px-4 text-slate-600">{p.generated_by}</td>
                        <td className="py-3 px-4 text-slate-600 whitespace-nowrap">{formatDateAR(p.generated_at)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: AUDITORÍA */}
      {tab === 'audit' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          {auditLogs.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">Sin eventos registrados.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="py-3 px-4 font-semibold">Fecha</th>
                    <th className="py-3 px-4 font-semibold">Usuario</th>
                    <th className="py-3 px-4 font-semibold">Acción</th>
                    <th className="py-3 px-4 font-semibold">Entidad</th>
                    <th className="py-3 px-4 font-semibold">Detalle</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {auditLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-4 text-slate-600 whitespace-nowrap">{formatDateAR(log.created_at)}</td>
                      <td className="py-2.5 px-4 font-medium text-slate-900">{log.user_email}</td>
                      <td className="py-2.5 px-4 font-mono text-blue-700">{log.action}</td>
                      <td className="py-2.5 px-4 text-slate-600">{log.entity_type}</td>
                      <td className="py-2.5 px-4 font-mono text-[11px] text-slate-500 max-w-sm truncate">
                        {JSON.stringify(log.details)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
