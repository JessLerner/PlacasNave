import {
  AlertTriangle,
  Check,
  CheckCheck,
  Edit3,
  PlusCircle,
  X,
} from 'lucide-react';
import React, { useState } from 'react';
import { apiFetch } from '../api';
import { formatARS, formatDateAR } from '../../shared/calculator';
import type { Brand, ChangeItem, ChangeProposal } from '../types';
import { StatusLabel } from './StatusLabel';

interface UpdatesViewProps {
  proposals: ChangeProposal[];
  brands: Brand[];
  initialBrandFilter?: string;
  onRefresh: () => void;
}

export function UpdatesView({ proposals, brands, initialBrandFilter, onRefresh }: UpdatesViewProps) {
  const [selectedBrandId, setSelectedBrandId] = useState(initialBrandFilter || '');
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const visibleProposals = proposals.filter((p) => (selectedBrandId ? p.brand_id === selectedBrandId : true));

  async function reviewItem(proposalId: string, item: ChangeItem, action: 'aprobar' | 'rechazar' | 'editar') {
    setBusyId(item.id);
    setError(null);
    setFeedback(null);
    try {
      await apiFetch(`/api/proposals/items/${item.id}/review`, {
        method: 'POST',
        body: JSON.stringify({
          proposal_id: proposalId,
          action,
          edited_value: action === 'editar' ? editValue : undefined,
        }),
      });
      setEditingItemId(null);
      setFeedback(`Modificación en "${item.vehicle_label}" marcada como ${action}.`);
      onRefresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  async function approveAllValid(proposalId: string) {
    setBusyId(proposalId);
    setError(null);
    setFeedback(null);
    try {
      const res = await apiFetch<{ appliedCount: number }>(`/api/proposals/${proposalId}/approve-all`, {
        method: 'POST',
      });
      setFeedback(`Se aprobaron y aplicaron ${res.appliedCount} cambio(s) válidos. Las contradicciones o bajas requieren revisión individual.`);
      onRefresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setBusyId(null);
    }
  }

  async function approveDiscoveredField(proposalId: string, brandId: string | null, field: any) {
    if (!brandId) {
      setError('Asigná una marca a la propuesta para incorporar campos a su esquema.');
      return;
    }
    try {
      await apiFetch(`/api/proposals/${proposalId}/approve-field-schema`, {
        method: 'POST',
        body: JSON.stringify({ brand_id: brandId, field }),
      });
      setFeedback(`Campo "${field.label}" incorporado al esquema personalizado de la marca.`);
      onRefresh();
    } catch (err: any) {
      setError(err.message);
    }
  }

  function formatDisplayVal(item: ChangeItem, raw: string | null): string {
    if (!raw) return 'Pendiente de completar';
    if (item.field_key === '__new_vehicle_and_modality__' || item.field_key === '__new_modality__') {
      try {
        const parsed = JSON.parse(raw);
        const mod = parsed.modality || parsed;
        const price = mod.list_price ?? mod.mobile_value;
        return `Alta: ${mod.plan_type || ''} ${mod.total_installments ? `${mod.total_installments}c` : ''} ${price ? `· ${formatARS(price)}` : ''} ${mod.first_installment ? `· Cta 1: ${formatARS(mod.first_installment)}` : ''}`;
      } catch {
        return raw;
      }
    }
    if (item.field_key === 'installment_schedule') {
      try {
        const arr = JSON.parse(raw);
        return `${Array.isArray(arr) ? arr.length : 0} tramos de cuota`;
      } catch {
        return raw;
      }
    }
    if (item.abs_diff !== null && !Number.isNaN(Number(raw))) {
      return formatARS(Number(raw));
    }
    return raw;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Sistema Inteligente de Actualización</h1>
          <p className="text-sm text-slate-600 mt-1">
            Revisá, editá y aprobá cambios detectados entre listas nuevas y registros vigentes. Ningún precio publicado se modifica sin tu aprobación.
          </p>
        </div>

        <select
          value={selectedBrandId}
          onChange={(e) => setSelectedBrandId(e.target.value)}
          className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
        >
          <option value="">Todas las marcas</option>
          {brands.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-lg border border-emerald-200 bg-emerald-50 text-xs text-emerald-900">{feedback}</div>
      )}
      {error && (
        <div className="p-3.5 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">{error}</div>
      )}

      {visibleProposals.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          No hay propuestas de actualización pendientes. Subí y analizá una lista de precios o circular en el Centro de Documentación.
        </div>
      ) : (
        <div className="space-y-6">
          {visibleProposals.map((prop) => {
            const items = prop.items || [];
            const pendingValidCount = items.filter(
              (i) => i.action_status === 'pendiente' && !i.is_contradiction && !i.is_deactivation
            ).length;

            return (
              <div key={prop.id} className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="px-5 py-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-3">
                      <h2 className="text-sm font-bold text-slate-900">
                        {prop.document_name || 'Documento analizado'}
                      </h2>
                      <StatusLabel status={prop.status} />
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5">
                      {prop.brand_name || 'Multimarca'} · Generada: {formatDateAR(prop.created_at)} ·{' '}
                      {prop.summary || `${items.length} cambio(s) detectado(s)`}
                    </p>
                  </div>

                  {pendingValidCount > 0 && (
                    <button
                      type="button"
                      disabled={busyId === prop.id}
                      onClick={() => approveAllValid(prop.id)}
                      className="px-3.5 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <CheckCheck className="w-4 h-4" />
                      <span>Aprobar todos los válidos ({pendingValidCount})</span>
                    </button>
                  )}
                </div>

                {/* Alertas de contradicciones */}
                {prop.contradictions && prop.contradictions.length > 0 && (
                  <div className="px-5 py-3 bg-red-50 border-b border-red-200 text-xs text-red-900 space-y-1">
                    <div className="font-semibold flex items-center gap-1.5">
                      <AlertTriangle className="w-4 h-4 text-red-700" />
                      <span>Contradicciones documentales detectadas (requieren revisión humana explícita):</span>
                    </div>
                    {prop.contradictions.map((c, i) => (
                      <div key={i} className="pl-5">
                        {c.vehicle_label} · {c.field_key}: Vigente ({c.existing_value}) vs Entrante ({c.incoming_value}) — {c.reason}
                      </div>
                    ))}
                  </div>
                )}

                {/* Campos nuevos descubiertos */}
                {prop.discovered_fields && prop.discovered_fields.length > 0 && (
                  <div className="px-5 py-3 bg-blue-50/70 border-b border-blue-200 text-xs text-blue-950">
                    <div className="font-semibold mb-1.5">Campos adicionales descubiertos en el documento:</div>
                    <div className="flex flex-wrap gap-2">
                      {prop.discovered_fields.map((df) => (
                        <button
                          key={df.key}
                          type="button"
                          onClick={() => approveDiscoveredField(prop.id, prop.brand_id, df)}
                          className="px-2.5 py-1 bg-white border border-blue-200 rounded-md hover:bg-blue-50 inline-flex items-center gap-1.5"
                        >
                          <PlusCircle className="w-3.5 h-3.5 text-blue-700" />
                          <span>
                            {df.label}: <strong>{df.sample_value}</strong> ({df.scope})
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Tabla comparativa */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-600 bg-slate-50/60">
                        <th className="py-2.5 px-3">Vehículo / Versión</th>
                        <th className="py-2.5 px-3">Modalidad</th>
                        <th className="py-2.5 px-3">Campo</th>
                        <th className="py-2.5 px-3">Valor anterior</th>
                        <th className="py-2.5 px-3">Valor nuevo</th>
                        <th className="py-2.5 px-3 text-right">Dif. Abs / %</th>
                        <th className="py-2.5 px-3">Origen / Motivo</th>
                        <th className="py-2.5 px-3">Estado</th>
                        <th className="py-2.5 px-3 text-right">Resolución</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {items.map((it) => (
                        <tr key={it.id} className={it.is_contradiction ? 'bg-red-50/40' : it.is_deactivation ? 'bg-amber-50/40' : ''}>
                          <td className="py-2.5 px-3">
                            <div className="font-semibold text-slate-900">{it.vehicle_label}</div>
                            <div className="text-[11px] text-slate-500">{it.version_label}</div>
                          </td>
                          <td className="py-2.5 px-3 text-slate-700">{it.modality_label}</td>
                          <td className="py-2.5 px-3 font-medium text-slate-800">{it.field_label}</td>
                          <td className="py-2.5 px-3 font-mono tabular-nums text-slate-500 max-w-[160px] truncate">
                            {formatDisplayVal(it, it.old_value)}
                          </td>
                          <td className="py-2.5 px-3 font-mono tabular-nums text-slate-900 max-w-[200px]">
                            {editingItemId === it.id ? (
                              <div className="flex items-center gap-1">
                                <input
                                  type="text"
                                  value={editValue}
                                  onChange={(e) => setEditValue(e.target.value)}
                                  className="w-28 px-2 py-1 text-xs border border-blue-500 rounded"
                                />
                                <button
                                  type="button"
                                  onClick={() => reviewItem(prop.id, it, 'editar')}
                                  className="px-2 py-1 bg-blue-700 text-white rounded text-[11px]"
                                >
                                  OK
                                </button>
                              </div>
                            ) : (
                              <span className="break-words">{formatDisplayVal(it, it.edited_value || it.new_value)}</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                            {it.abs_diff !== null ? (
                              <span className={it.abs_diff > 0 ? 'text-amber-700' : 'text-emerald-700'}>
                                {it.abs_diff > 0 ? '+' : ''}
                                {formatARS(it.abs_diff)}
                                {it.pct_diff !== null ? ` (${it.pct_diff > 0 ? '+' : ''}${it.pct_diff}%)` : ''}
                              </span>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 max-w-[220px]">
                            <div className="text-[11px] text-slate-700 font-medium">{it.page_or_sheet || 'Documento'}</div>
                            <div className="text-[11px] text-slate-500 truncate" title={it.text_snippet || it.change_reason || ''}>
                              {it.change_reason}
                            </div>
                          </td>
                          <td className="py-2.5 px-3">
                            <StatusLabel status={it.action_status === 'pendiente' ? it.validation_status : it.action_status} />
                          </td>
                          <td className="py-2.5 px-3 text-right">
                            {it.action_status === 'pendiente' ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={busyId === it.id}
                                  onClick={() => reviewItem(prop.id, it, 'aprobar')}
                                  title="Aprobar cambio"
                                  className="p-1.5 text-emerald-700 hover:bg-emerald-50 border border-emerald-200 rounded"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                {!it.field_key.startsWith('__new_') && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingItemId(it.id);
                                      setEditValue(it.new_value || '');
                                    }}
                                    title="Editar valor antes de aprobar"
                                    className="p-1.5 text-blue-700 hover:bg-blue-50 border border-blue-200 rounded"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={busyId === it.id}
                                  onClick={() => reviewItem(prop.id, it, 'rechazar')}
                                  title="Rechazar cambio"
                                  className="p-1.5 text-red-700 hover:bg-red-50 border border-red-200 rounded"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <span className="text-[11px] text-slate-400">Resuelto</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
