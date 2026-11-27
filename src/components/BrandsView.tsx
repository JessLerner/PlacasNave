import { Edit2, Plus, Power, Trash2, Upload } from 'lucide-react';
import React, { useState } from 'react';
import { apiFetch } from '../api';
import { formatDateAR } from '../../shared/calculator';
import type { Brand } from '../types';
import { StatusLabel } from './StatusLabel';

interface BrandsViewProps {
  brands: Brand[];
  onRefresh: () => void;
}

export function BrandsView({ brands, onRefresh }: BrandsViewProps) {
  const [editing, setEditing] = useState<Brand | null>(null);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [primaryColor, setPrimaryColor] = useState('#1E293B');
  const [secondaryColor, setSecondaryColor] = useState('#F8FAFC');
  const [fontFamily, setFontFamily] = useState('Plus Jakarta Sans');
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function openNew() {
    setCreating(true);
    setEditing(null);
    setName('');
    setPrimaryColor('#1E293B');
    setSecondaryColor('#F8FAFC');
    setFontFamily('Plus Jakarta Sans');
    setLogoUrl(null);
    setError(null);
  }

  function openEdit(b: Brand) {
    setEditing(b);
    setCreating(false);
    setName(b.name);
    setPrimaryColor(b.primary_color);
    setSecondaryColor(b.secondary_color);
    setFontFamily(b.font_family);
    setLogoUrl(b.logo_url);
    setError(null);
  }

  async function handleLogoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append('image', file);
    fd.append('title', `Logo ${name || 'Marca'}`);
    fd.append('is_official', 'true');
    if (editing) fd.append('brand_id', editing.id);
    try {
      const res = await apiFetch<{ image_url: string }>('/api/images/upload', { method: 'POST', body: fd });
      setLogoUrl(res.image_url);
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      if (creating) {
        await apiFetch('/api/brands', {
          method: 'POST',
          body: JSON.stringify({
            name,
            primary_color: primaryColor,
            secondary_color: secondaryColor,
            font_family: fontFamily,
            logo_url: logoUrl,
          }),
        });
      } else if (editing) {
        await apiFetch(`/api/brands/${editing.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            name,
            primary_color: primaryColor,
            secondary_color: secondaryColor,
            font_family: fontFamily,
            logo_url: logoUrl,
          }),
        });
      }
      setCreating(false);
      setEditing(null);
      onRefresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(b: Brand) {
    try {
      await apiFetch(`/api/brands/${b.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: !b.active }),
      });
      onRefresh();
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function handleDelete(id: string) {
    try {
      await apiFetch(`/api/brands/${id}`, { method: 'DELETE' });
      setConfirmDeleteId(null);
      onRefresh();
    } catch (err: any) {
      setError(err.message);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Administración de Marcas</h1>
          <p className="text-sm text-slate-600 mt-1">
            Configurá logotipos, colores institucionales, tipografía y campos descubiertos por cada marca.
          </p>
        </div>
        <button
          type="button"
          onClick={openNew}
          className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-2 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>Nueva Marca</span>
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">{error}</div>
      )}

      {(creating || editing) && (
        <form onSubmit={handleSubmit} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">
              {creating ? 'Agregar Nueva Marca' : `Editar Marca: ${editing?.name}`}
            </h2>
            <button
              type="button"
              onClick={() => {
                setCreating(false);
                setEditing(null);
              }}
              className="text-xs text-slate-500 hover:text-slate-900"
            >
              Cancelar
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Nombre de la marca</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej: Leapmotor / RAM"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Color institucional</label>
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
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Tipografía de placas</label>
              <select
                value={fontFamily}
                onChange={(e) => setFontFamily(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white"
              >
                <option value="Plus Jakarta Sans">Plus Jakarta Sans</option>
                <option value="Manrope">Manrope</option>
                <option value="Outfit">Outfit</option>
                <option value="Oswald">Oswald</option>
                <option value="DM Sans">DM Sans</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1.5">Logotipo oficial</label>
              <div className="flex items-center gap-2">
                {logoUrl && <img src={logoUrl} alt="Logo" className="h-9 w-9 object-contain border border-slate-200 rounded bg-white" />}
                <label className="px-3 py-2 text-xs font-medium text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer inline-flex items-center gap-1.5 whitespace-nowrap">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Subir PNG/JPG</span>
                  <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
                </label>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold rounded-lg"
            >
              {saving ? 'Guardando...' : 'Guardar Marca'}
            </button>
          </div>
        </form>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="border-b border-slate-200 text-xs font-semibold text-slate-600 bg-slate-50">
              <th className="py-3 px-4">Marca</th>
              <th className="py-3 px-4">Identidad</th>
              <th className="py-3 px-4">Estado</th>
              <th className="py-3 px-4 text-right">Vehículos</th>
              <th className="py-3 px-4 text-right">Docs.</th>
              <th className="py-3 px-4 text-right">Campos propios</th>
              <th className="py-3 px-4">Última actualización</th>
              <th className="py-3 px-4 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-sm">
            {brands.map((b) => (
              <tr key={b.id} className="hover:bg-slate-50/70">
                <td className="py-3 px-4">
                  <div className="flex items-center gap-3">
                    {b.logo_url ? (
                      <img src={b.logo_url} alt={b.name} className="w-8 h-8 object-contain rounded border border-slate-200 bg-white p-0.5" />
                    ) : (
                      <div
                        className="w-8 h-8 rounded flex items-center justify-center text-white text-xs font-bold"
                        style={{ backgroundColor: b.primary_color }}
                      >
                        {b.name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div>
                      <div className="font-semibold text-slate-900">{b.name}</div>
                      <div className="text-xs text-slate-500">{b.active ? 'Habilitada' : 'Desactivada'}</div>
                    </div>
                  </div>
                </td>
                <td className="py-3 px-4 text-xs text-slate-600">
                  <div className="flex items-center gap-2">
                    <span className="w-3.5 h-3.5 rounded-sm border border-slate-300" style={{ backgroundColor: b.primary_color }} />
                    <span className="font-mono">{b.primary_color}</span>
                    <span>·</span>
                    <span>{b.font_family}</span>
                  </div>
                </td>
                <td className="py-3 px-4">
                  <StatusLabel status={b.validity_status} />
                </td>
                <td className="py-3 px-4 text-right font-mono tabular-nums">{b.vehicle_count ?? 0}</td>
                <td className="py-3 px-4 text-right font-mono tabular-nums">{b.document_count ?? 0}</td>
                <td className="py-3 px-4 text-right font-mono tabular-nums">{b.custom_schema_fields.length}</td>
                <td className="py-3 px-4 text-xs font-mono tabular-nums text-slate-600">
                  {b.last_updated_at ? formatDateAR(b.last_updated_at) : 'Pendiente'}
                </td>
                <td className="py-3 px-4 text-right">
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEdit(b)}
                      title="Editar marca"
                      className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleActive(b)}
                      title={b.active ? 'Desactivar marca' : 'Activar marca'}
                      className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded"
                    >
                      <Power className="w-4 h-4" />
                    </button>
                    {confirmDeleteId === b.id ? (
                      <button
                        type="button"
                        onClick={() => handleDelete(b.id)}
                        className="px-2 py-1 text-xs font-semibold text-white bg-red-600 rounded hover:bg-red-700"
                      >
                        Confirmar
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(b.id)}
                        title="Eliminar marca"
                        className="p-1.5 text-red-600 hover:bg-red-50 rounded"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
