import {
  AlertTriangle,
  Calculator,
  Edit2,
  Eye,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { apiFetch } from '../api';
import { formatARS, formatDateAR } from '../../shared/calculator';
import type {
  Brand,
  CommercialModality,
  DataProvenance,
  Vehicle,
} from '../types';
import { StatusLabel } from './StatusLabel';

interface VehiclesViewProps {
  vehicles: Vehicle[];
  brands: Brand[];
  initialBrandFilter?: string;
  onRefresh: () => void;
  onOpenDesigner: (vehicleId: string, modalityId: string) => void;
}

export function VehiclesView({
  vehicles,
  brands,
  initialBrandFilter,
  onRefresh,
  onOpenDesigner,
}: VehiclesViewProps) {
  const [brandFilter, setBrandFilter] = useState(initialBrandFilter || '');
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'model' | 'price' | 'updated'>('model');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  // Modal de detalle/edición
  const [activeVehicle, setActiveVehicle] = useState<Vehicle | null>(null);
  const [activeTab, setActiveTab] = useState<'general' | 'modalities' | 'provenance'>('modalities');
  const [provenance, setProvenance] = useState<DataProvenance[]>([]);
  const [creatingVehicle, setCreatingVehicle] = useState(false);

  // Formulario nuevo vehículo
  const [vForm, setVForm] = useState<Partial<Vehicle>>({
    brand_id: brands[0]?.id || '',
    model: '',
    version: '',
    year_line: '',
    model_code: '',
    commercial_code: '',
    engine: '',
    transmission: '',
    fuel: '',
    segment: '',
    highlights: [],
    status: 'borrador',
  });

  // Formulario modalidad activa
  const [editingMod, setEditingMod] = useState<Partial<CommercialModality> | null>(null);
  const [updateReason, setUpdateReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const filteredVehicles = useMemo(() => {
    const list = vehicles.filter((v) => {
      if (brandFilter && v.brand_id !== brandFilter) return false;
      if (statusFilter && v.status !== statusFilter) return false;
      if (search) {
        const q = search.toLowerCase();
        const hay = `${v.brand_name || ''} ${v.model} ${v.version} ${v.model_code || ''} ${v.segment || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'price') {
        const pa = a.modalities?.[0]?.list_price ?? a.modalities?.[0]?.mobile_value ?? 0;
        const pb = b.modalities?.[0]?.list_price ?? b.modalities?.[0]?.mobile_value ?? 0;
        return pb - pa;
      }
      if (sortBy === 'updated') {
        return b.updated_at.localeCompare(a.updated_at);
      }
      return `${a.brand_name} ${a.model} ${a.version}`.localeCompare(`${b.brand_name} ${b.model} ${b.version}`);
    });
  }, [vehicles, brandFilter, statusFilter, search, sortBy]);

  async function openDetail(v: Vehicle) {
    setError(null);
    setFeedback(null);
    setCreatingVehicle(false);
    try {
      const full = await apiFetch<Vehicle & { provenance: DataProvenance[] }>(`/api/vehicles/${v.id}`);
      setActiveVehicle(full);
      setVForm(full);
      setProvenance(full.provenance || []);
      setActiveTab('modalities');
      setEditingMod(null);
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function handleSaveVehicle(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      if (creatingVehicle) {
        const created = await apiFetch<Vehicle>('/api/vehicles', {
          method: 'POST',
          body: JSON.stringify(vForm),
        });
        setCreatingVehicle(false);
        onRefresh();
        await openDetail(created);
      } else if (activeVehicle) {
        const updated = await apiFetch<Vehicle>(`/api/vehicles/${activeVehicle.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ ...vForm, update_reason: updateReason || 'Actualización manual de ficha técnica' }),
        });
        setActiveVehicle(updated);
        setFeedback('Ficha general del vehículo actualizada.');
        onRefresh();
      }
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function handleSaveModality(e: React.FormEvent) {
    e.preventDefault();
    if (!activeVehicle || !editingMod) return;
    setError(null);
    try {
      await apiFetch('/api/modalities', {
        method: 'POST',
        body: JSON.stringify({
          ...editingMod,
          vehicle_id: activeVehicle.id,
          brand_id: activeVehicle.brand_id,
          update_reason: updateReason || 'Edición manual de modalidad comercial',
        }),
      });
      setEditingMod(null);
      setUpdateReason('');
      setFeedback('Modalidad guardada y fórmulas recalculadas.');
      onRefresh();
      await openDetail(activeVehicle);
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function handleRecalculate(modId: string) {
    if (!activeVehicle) return;
    try {
      await apiFetch(`/api/modalities/${modId}/recalculate`, { method: 'POST' });
      setFeedback('Fórmulas comerciales recalculadas con éxito.');
      await openDetail(activeVehicle);
      onRefresh();
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function handleDeleteVehicle(id: string) {
    try {
      await apiFetch(`/api/vehicles/${id}`, { method: 'DELETE' });
      setActiveVehicle(null);
      onRefresh();
    } catch (err: any) {
      setError(err.message);
    }
  }

  function getVehicleAlerts(v: Vehicle): string[] {
    const alerts: string[] = [];
    if (!v.primary_image_url) alerts.push('Sin fotografía oficial');
    if (!v.modalities || v.modalities.length === 0) alerts.push('Sin modalidades comerciales');
    const today = new Date().toISOString().slice(0, 10);
    for (const m of v.modalities || []) {
      if (!m.list_price && !m.mobile_value && !m.cash_price && !m.promo_price) {
        alerts.push(`${m.modality_name}: sin precio`);
      }
      if (m.valid_until && m.valid_until < today) {
        alerts.push(`${m.modality_name}: circular vencida`);
      }
    }
    return alerts;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Base Centralizada de Vehículos</h1>
          <p className="text-sm text-slate-600 mt-1">
            Jerarquía Marca → Modelo → Versión → Modalidad comercial. Trazabilidad separada entre datos extraídos, calculados y manuales.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setActiveVehicle(null);
            setCreatingVehicle(true);
            setVForm({
              brand_id: brandFilter || brands[0]?.id || '',
              model: '',
              version: '',
              year_line: '',
              model_code: '',
              commercial_code: '',
              engine: '',
              transmission: '',
              fuel: '',
              segment: '',
              highlights: [],
              status: 'borrador',
            });
          }}
          className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-2 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>Nuevo Vehículo</span>
        </button>
      </div>

      {/* Barra de filtros */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar modelo, versión, código o segmento..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
          />
        </div>
        <select
          value={brandFilter}
          onChange={(e) => setBrandFilter(e.target.value)}
          className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
        >
          <option value="">Todas las marcas</option>
          {brands.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
        >
          <option value="">Todos los estados</option>
          <option value="borrador">Borrador</option>
          <option value="informacion_incompleta">Información incompleta</option>
          <option value="pendiente_revision">Pendiente de revisión</option>
          <option value="validado">Validado</option>
          <option value="publicado">Publicado</option>
          <option value="vencido">Vencido</option>
        </select>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as any)}
          className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
        >
          <option value="model">Ordenar por Marca / Modelo</option>
          <option value="price">Ordenar por Precio (mayor a menor)</option>
          <option value="updated">Ordenar por Actualización</option>
        </select>
      </div>

      {error && <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">{error}</div>}
      {feedback && <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50 text-xs text-emerald-900">{feedback}</div>}

      {/* Tabla de vehículos */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        {filteredVehicles.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No hay vehículos registrados todavía. Cargá una lista de precios en Documentación o agregá un vehículo manualmente.
          </div>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-600 bg-slate-50">
                <th className="py-3 px-3 w-8">
                  <input
                    type="checkbox"
                    checked={selectedIds.length > 0 && selectedIds.length === filteredVehicles.length}
                    onChange={(e) =>
                      setSelectedIds(e.target.checked ? filteredVehicles.map((v) => v.id) : [])
                    }
                  />
                </th>
                <th className="py-3 px-4">Vehículo (Marca · Modelo · Versión)</th>
                <th className="py-3 px-4">Modalidades</th>
                <th className="py-3 px-4 text-right">Precio Ref.</th>
                <th className="py-3 px-4">Estado</th>
                <th className="py-3 px-4">Alertas</th>
                <th className="py-3 px-4 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredVehicles.map((v) => {
                const alerts = getVehicleAlerts(v);
                const firstMod = v.modalities?.[0];
                const refPrice = firstMod?.list_price ?? firstMod?.mobile_value ?? firstMod?.cash_price;
                return (
                  <tr key={v.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-3">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(v.id)}
                        onChange={(e) =>
                          setSelectedIds((prev) =>
                            e.target.checked ? [...prev, v.id] : prev.filter((id) => id !== v.id)
                          )
                        }
                      />
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3">
                        {v.primary_image_url ? (
                          <img
                            src={v.primary_image_url}
                            alt={`${v.model} ${v.version}`}
                            className="w-12 h-8 object-contain rounded border border-slate-200 bg-white shrink-0"
                          />
                        ) : (
                          <div className="w-12 h-8 rounded border border-dashed border-slate-300 bg-slate-50 flex items-center justify-center text-[10px] text-slate-400 shrink-0">
                            Sin foto
                          </div>
                        )}
                        <div>
                          <div className="font-semibold text-slate-900">
                            {v.brand_name} · {v.model}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {v.version}
                            {v.model_code ? ` · Cód. ${v.model_code}` : ''}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      {(v.modalities || []).length === 0 ? (
                        <span className="text-slate-400">Pendiente de completar</span>
                      ) : (
                        <div className="space-y-0.5">
                          {(v.modalities || []).map((m) => (
                            <div key={m.id} className="text-slate-700">
                              <span className="font-medium">{m.modality_name}</span>
                              {m.plan_type ? ` (${m.plan_type})` : ''}
                              {m.visibility_scope === 'interno' ? ' · Uso interno' : ''}
                            </div>
                          ))}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900">
                      {refPrice ? formatARS(refPrice) : <span className="text-slate-400 font-normal">Pendiente</span>}
                    </td>
                    <td className="py-3 px-4">
                      <StatusLabel status={v.status} />
                    </td>
                    <td className="py-3 px-4">
                      {alerts.length > 0 ? (
                        <div className="text-[11px] text-amber-700 flex items-start gap-1">
                          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span>{alerts.join(' · ')}</span>
                        </div>
                      ) : (
                        <span className="text-[11px] text-emerald-700">Completo</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openDetail(v)}
                          className="px-2.5 py-1.5 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 rounded-md inline-flex items-center gap-1"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Ficha</span>
                        </button>
                        {firstMod && (
                          <button
                            type="button"
                            onClick={() => onOpenDesigner(v.id, firstMod.id)}
                            className="px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-md"
                          >
                            Ver Placa
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Modal de creación o ficha completa */}
      {(creatingVehicle || activeVehicle) && (
        <div className="fixed inset-0 bg-slate-900/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-5xl w-full max-h-[90vh] flex flex-col overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  {creatingVehicle
                    ? 'Nuevo Vehículo'
                    : `${activeVehicle?.brand_name} ${activeVehicle?.model} · ${activeVehicle?.version}`}
                </h2>
                {!creatingVehicle && activeVehicle && (
                  <div className="flex items-center gap-3 mt-1">
                    <StatusLabel status={activeVehicle.status} />
                    <span className="text-xs text-slate-500">
                      Actualizado: {formatDateAR(activeVehicle.updated_at)}
                    </span>
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2">
                {!creatingVehicle && activeVehicle && (
                  <button
                    type="button"
                    onClick={() => handleDeleteVehicle(activeVehicle.id)}
                    className="p-2 text-red-600 hover:bg-red-50 rounded-lg"
                    title="Eliminar vehículo"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setActiveVehicle(null);
                    setCreatingVehicle(false);
                  }}
                  className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  Cerrar
                </button>
              </div>
            </div>

            {!creatingVehicle && (
              <div className="px-6 pt-3 border-b border-slate-200 flex gap-2 bg-slate-50">
                {[
                  { id: 'modalities', label: 'Modalidades y Precios' },
                  { id: 'general', label: 'Información General' },
                  { id: 'provenance', label: `Trazabilidad (${provenance.length})` },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id as any)}
                    className={`px-3 py-2 text-xs font-semibold border-b-2 transition-colors ${
                      activeTab === t.id
                        ? 'border-blue-700 text-blue-700'
                        : 'border-transparent text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            )}

            <div className="p-6 overflow-y-auto space-y-5">
              {/* TAB: INFORMACION GENERAL / CREACION */}
              {(creatingVehicle || activeTab === 'general') && (
                <form onSubmit={handleSaveVehicle} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Marca</label>
                      <select
                        value={vForm.brand_id || ''}
                        onChange={(e) => setVForm({ ...vForm, brand_id: e.target.value })}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                      >
                        {brands.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Modelo</label>
                      <input
                        type="text"
                        required
                        value={vForm.model || ''}
                        onChange={(e) => setVForm({ ...vForm, model: e.target.value })}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Versión</label>
                      <input
                        type="text"
                        required
                        value={vForm.version || ''}
                        onChange={(e) => setVForm({ ...vForm, version: e.target.value })}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Año / Línea</label>
                      <input
                        type="text"
                        value={vForm.year_line || ''}
                        onChange={(e) => setVForm({ ...vForm, year_line: e.target.value })}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Código de modelo</label>
                      <input
                        type="text"
                        value={vForm.model_code || ''}
                        onChange={(e) => setVForm({ ...vForm, model_code: e.target.value })}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Código comercial</label>
                      <input
                        type="text"
                        value={vForm.commercial_code || ''}
                        onChange={(e) => setVForm({ ...vForm, commercial_code: e.target.value })}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Motorización</label>
                      <input
                        type="text"
                        value={vForm.engine || ''}
                        onChange={(e) => setVForm({ ...vForm, engine: e.target.value })}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Transmisión</label>
                      <input
                        type="text"
                        value={vForm.transmission || ''}
                        onChange={(e) => setVForm({ ...vForm, transmission: e.target.value })}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Combustible</label>
                      <input
                        type="text"
                        value={vForm.fuel || ''}
                        onChange={(e) => setVForm({ ...vForm, fuel: e.target.value })}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Segmento</label>
                      <input
                        type="text"
                        value={vForm.segment || ''}
                        onChange={(e) => setVForm({ ...vForm, segment: e.target.value })}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Estado de publicación</label>
                      <select
                        value={vForm.status || 'borrador'}
                        onChange={(e) => setVForm({ ...vForm, status: e.target.value as any })}
                        className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
                      >
                        <option value="borrador">Borrador</option>
                        <option value="informacion_incompleta">Información incompleta</option>
                        <option value="pendiente_revision">Pendiente de revisión</option>
                        <option value="validado">Validado</option>
                        <option value="publicado">Publicado</option>
                        <option value="archivado">Archivado</option>
                      </select>
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold rounded-lg"
                    >
                      Guardar Información General
                    </button>
                  </div>
                </form>
              )}

              {/* TAB: MODALIDADES COMERCIALES */}
              {!creatingVehicle && activeTab === 'modalities' && activeVehicle && (
                <div className="space-y-4">
                  {!editingMod && (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() =>
                          setEditingMod({
                            modality_name: '',
                            plan_type: '',
                            visibility_scope: 'publico',
                            validation_status: 'borrador',
                            published: false,
                          })
                        }
                        className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Agregar Modalidad Comercial</span>
                      </button>
                    </div>
                  )}

                  {editingMod ? (
                    <form onSubmit={handleSaveModality} className="p-4 border border-slate-200 rounded-xl bg-slate-50 space-y-4">
                      <div className="flex items-center justify-between">
                        <h3 className="text-sm font-bold text-slate-900">
                          {editingMod.id ? `Editando: ${editingMod.modality_name}` : 'Nueva Modalidad Comercial'}
                        </h3>
                        <button
                          type="button"
                          onClick={() => setEditingMod(null)}
                          className="text-xs text-slate-600 hover:underline"
                        >
                          Cancelar
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-700 mb-1">Nombre modalidad</label>
                          <input
                            type="text"
                            required
                            value={editingMod.modality_name || ''}
                            onChange={(e) => setEditingMod({ ...editingMod, modality_name: e.target.value })}
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-700 mb-1">Tipo de plan (ej. 80/20)</label>
                          <input
                            type="text"
                            value={editingMod.plan_type || ''}
                            onChange={(e) => setEditingMod({ ...editingMod, plan_type: e.target.value })}
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-700 mb-1">Cantidad de cuotas</label>
                          <input
                            type="number"
                            value={editingMod.total_installments ?? ''}
                            onChange={(e) =>
                              setEditingMod({
                                ...editingMod,
                                total_installments: e.target.value ? Number(e.target.value) : null,
                              })
                            }
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-700 mb-1">Precio de lista / Móvil (ARS)</label>
                          <input
                            type="number"
                            step="0.01"
                            value={editingMod.list_price ?? editingMod.mobile_value ?? ''}
                            onChange={(e) =>
                              setEditingMod({
                                ...editingMod,
                                list_price: e.target.value ? Number(e.target.value) : null,
                              })
                            }
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-700 mb-1">Cuota pura (ARS)</label>
                          <input
                            type="number"
                            step="0.01"
                            value={editingMod.pure_installment ?? ''}
                            onChange={(e) =>
                              setEditingMod({
                                ...editingMod,
                                pure_installment: e.target.value ? Number(e.target.value) : null,
                              })
                            }
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-700 mb-1">Primera cuota (ARS)</label>
                          <input
                            type="number"
                            step="0.01"
                            value={editingMod.first_installment ?? ''}
                            onChange={(e) =>
                              setEditingMod({
                                ...editingMod,
                                first_installment: e.target.value ? Number(e.target.value) : null,
                              })
                            }
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-700 mb-1">Entrega pactada</label>
                          <input
                            type="text"
                            value={editingMod.agreed_delivery || ''}
                            onChange={(e) => setEditingMod({ ...editingMod, agreed_delivery: e.target.value })}
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-700 mb-1">Bonificaciones especiales</label>
                          <input
                            type="text"
                            value={editingMod.special_bonuses || ''}
                            onChange={(e) => setEditingMod({ ...editingMod, special_bonuses: e.target.value })}
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-700 mb-1">Vigencia desde</label>
                          <input
                            type="date"
                            value={editingMod.valid_from || ''}
                            onChange={(e) => setEditingMod({ ...editingMod, valid_from: e.target.value })}
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-700 mb-1">Vencimiento</label>
                          <input
                            type="date"
                            value={editingMod.valid_until || ''}
                            onChange={(e) => setEditingMod({ ...editingMod, valid_until: e.target.value })}
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-700 mb-1">Ámbito de visibilidad</label>
                          <select
                            value={editingMod.visibility_scope || 'publico'}
                            onChange={(e) =>
                              setEditingMod({ ...editingMod, visibility_scope: e.target.value as 'publico' | 'interno' })
                            }
                            className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                          >
                            <option value="publico">Público (Catálogo y Redes)</option>
                            <option value="interno">Uso Interno Comercial</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-700 mb-1">Estado / Publicación</label>
                          <label className="flex items-center gap-2 text-xs mt-1.5">
                            <input
                              type="checkbox"
                              checked={Boolean(editingMod.published)}
                              onChange={(e) =>
                                setEditingMod({
                                  ...editingMod,
                                  published: e.target.checked,
                                  validation_status: e.target.checked ? 'publicado' : 'validado',
                                })
                              }
                            />
                            <span>Publicado para equipo Comercial</span>
                          </label>
                        </div>
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-slate-700 mb-1">Motivo de la corrección / carga manual</label>
                        <input
                          type="text"
                          required
                          value={updateReason}
                          onChange={(e) => setUpdateReason(e.target.value)}
                          placeholder="Ej: Ajuste según circular vigente..."
                          className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded bg-white"
                        />
                      </div>
                      <div className="flex justify-end">
                        <button
                          type="submit"
                          className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold rounded-lg"
                        >
                          Guardar Modalidad
                        </button>
                      </div>
                    </form>
                  ) : (
                    (activeVehicle.modalities || []).map((m) => (
                      <div key={m.id} className="border border-slate-200 rounded-xl p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                          <div>
                            <div className="text-sm font-bold text-slate-900">
                              {m.modality_name} {m.plan_name ? `· ${m.plan_name}` : ''}
                            </div>
                            <div className="text-xs text-slate-500">
                              {m.plan_type || 'Modalidad estándar'} ·{' '}
                              {m.total_installments ? `${m.total_installments} cuotas` : 'Cuotas pendientes'} ·{' '}
                              {m.visibility_scope === 'interno' ? 'Uso Interno' : 'Público'}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <StatusLabel status={m.validation_status} />
                            <button
                              type="button"
                              onClick={() => handleRecalculate(m.id)}
                              title="Recalcular fórmulas deterministas"
                              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg hover:bg-slate-50 inline-flex items-center gap-1"
                            >
                              <Calculator className="w-3.5 h-3.5" />
                              <span>Recalcular</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingMod(m)}
                              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-lg hover:bg-slate-50 inline-flex items-center gap-1"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                              <span>Editar</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onOpenDesigner(activeVehicle.id, m.id)}
                              className="px-2.5 py-1.5 text-xs bg-blue-700 hover:bg-blue-800 text-white font-semibold rounded-lg"
                            >
                              Diseñar / Exportar Placa
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                          <div>
                            <span className="text-slate-500 block">Precio lista / Móvil</span>
                            <span className="font-mono tabular-nums font-semibold">
                              {formatARS(m.list_price ?? m.mobile_value)}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-500 block">Cuota pura</span>
                            <span className="font-mono tabular-nums font-semibold">{formatARS(m.pure_installment)}</span>
                          </div>
                          <div>
                            <span className="text-slate-500 block">Primera cuota</span>
                            <span className="font-mono tabular-nums font-semibold">{formatARS(m.first_installment)}</span>
                          </div>
                          <div>
                            <span className="text-slate-500 block">Entrega pactada</span>
                            <span className="font-medium">{m.agreed_delivery || 'Pendiente de completar'}</span>
                          </div>
                        </div>

                        {m.installment_schedule && m.installment_schedule.length > 0 && (
                          <div className="pt-2 overflow-x-auto">
                            <table className="w-full text-left text-[11px] border border-slate-200">
                              <thead className="bg-slate-50 text-slate-600">
                                <tr>
                                  <th className="py-1.5 px-2">Tramo</th>
                                  <th className="py-1.5 px-2 text-right">Alícuota</th>
                                  <th className="py-1.5 px-2 text-right">Adm.</th>
                                  <th className="py-1.5 px-2 text-right">Der. Susc.</th>
                                  <th className="py-1.5 px-2 text-right">Seg. Vida</th>
                                  <th className="py-1.5 px-2 text-right">Total Cuota</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                                {m.installment_schedule.map((row, idx) => (
                                  <tr key={idx}>
                                    <td className="py-1.5 px-2 font-sans font-medium">{row.range_label}</td>
                                    <td className="py-1.5 px-2 text-right">{row.pure_installment ? formatARS(row.pure_installment) : '-'}</td>
                                    <td className="py-1.5 px-2 text-right">{row.admin_fee ? formatARS(row.admin_fee) : '-'}</td>
                                    <td className="py-1.5 px-2 text-right">{row.subscription_fee_prorated ? formatARS(row.subscription_fee_prorated) : '-'}</td>
                                    <td className="py-1.5 px-2 text-right">{row.life_insurance ? formatARS(row.life_insurance) : '-'}</td>
                                    <td className="py-1.5 px-2 text-right font-semibold">{row.total_installment ? formatARS(row.total_installment) : '-'}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              )}

              {/* TAB: TRAZABILIDAD */}
              {!creatingVehicle && activeTab === 'provenance' && (
                <div className="space-y-2">
                  {provenance.length === 0 ? (
                    <p className="text-xs text-slate-500">Sin registros de trazabilidad todavía.</p>
                  ) : (
                    <table className="w-full text-left text-xs border border-slate-200">
                      <thead className="bg-slate-50 text-slate-600">
                        <tr>
                          <th className="py-2 px-3">Origen</th>
                          <th className="py-2 px-3">Campo</th>
                          <th className="py-2 px-3">Valor</th>
                          <th className="py-2 px-3">Documento / Fórmula</th>
                          <th className="py-2 px-3">Usuario / Fecha</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {provenance.map((p) => (
                          <tr key={p.id}>
                            <td className="py-2 px-3 font-semibold uppercase text-[10px]">
                              {p.source_type === 'extraido'
                                ? 'Extraído IA'
                                : p.source_type === 'calculado'
                                  ? 'Calculado'
                                  : 'Manual'}
                            </td>
                            <td className="py-2 px-3 font-medium">{p.field_key}</td>
                            <td className="py-2 px-3 font-mono tabular-nums">{p.raw_value}</td>
                            <td className="py-2 px-3 text-slate-600">
                              {p.document_name ? `${p.document_name} (${p.page_or_sheet || ''})` : p.formula_used || p.update_reason}
                            </td>
                            <td className="py-2 px-3 text-slate-500 font-mono">
                              {p.updated_by} · {formatDateAR(p.updated_at)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
