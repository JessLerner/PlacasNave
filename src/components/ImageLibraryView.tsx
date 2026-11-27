import {
  Check,
  Crop,
  Eraser,
  ImagePlus,
  Link2,
  Star,
  Trash2,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { apiFetch } from '../api';
import type { Brand, Vehicle, VehicleImage } from '../types';

interface ImageLibraryViewProps {
  images: VehicleImage[];
  brands: Brand[];
  vehicles: Vehicle[];
  onRefresh: () => void;
}

export function ImageLibraryView({ images, brands, vehicles, onRefresh }: ImageLibraryViewProps) {
  const [brandId, setBrandId] = useState('');
  const [vehicleId, setVehicleId] = useState('');
  const [versionFilter, setVersionFilter] = useState('');
  const [title, setTitle] = useState('');
  const [urlInput, setUrlInput] = useState('');
  const [isPrimary, setIsPrimary] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Editor de recorte y eliminación de fondo
  const [editingImage, setEditingImage] = useState<VehicleImage | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [brightness, setBrightness] = useState(100);
  const [removeBgTolerance, setRemoveBgTolerance] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const brandVehicles = vehicles.filter((v) => (!brandId ? true : v.brand_id === brandId));

  useEffect(() => {
    if (!editingImage || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      canvas.width = 720;
      canvas.height = 480;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.filter = `brightness(${brightness}%)`;

      const scale = Math.min(canvas.width / img.width, canvas.height / img.height) * zoom;
      const drawW = img.width * scale;
      const drawH = img.height * scale;
      const dx = (canvas.width - drawW) / 2 + offsetX;
      const dy = (canvas.height - drawH) / 2 + offsetY;
      ctx.drawImage(img, dx, dy, drawW, drawH);
      ctx.filter = 'none';

      if (removeBgTolerance > 0) {
        try {
          const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const d = imgData.data;
          const threshold = 255 - removeBgTolerance;
          for (let i = 0; i < d.length; i += 4) {
            const r = d[i];
            const g = d[i + 1];
            const b = d[i + 2];
            if (r >= threshold && g >= threshold && b >= threshold) {
              d[i + 3] = 0;
            }
          }
          ctx.putImageData(imgData, 0, 0);
        } catch {
          // Imagen externa sin CORS: avisar si falla manipulación de píxeles
        }
      }
    };
    img.src = editingImage.image_url;
  }, [editingImage, zoom, offsetX, offsetY, brightness, removeBgTolerance]);

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    setFeedback(null);
    const fd = new FormData();
    fd.append('image', file);
    fd.append('title', title || file.name);
    if (brandId) fd.append('brand_id', brandId);
    if (vehicleId) fd.append('vehicle_id', vehicleId);
    if (versionFilter) fd.append('version_filter', versionFilter);
    fd.append('is_primary', String(isPrimary));
    try {
      await apiFetch('/api/images/upload', { method: 'POST', body: fd });
      setTitle('');
      setFeedback('Fotografía cargada en la biblioteca persistente.');
      onRefresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  }

  async function handleUrlAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!urlInput.trim()) return;
    setError(null);
    try {
      await apiFetch('/api/images/from-url', {
        method: 'POST',
        body: JSON.stringify({
          image_url: urlInput.trim(),
          title: title || 'Fotografía oficial',
          brand_id: brandId || null,
          vehicle_id: vehicleId || null,
          version_filter: versionFilter || null,
          is_primary: isPrimary,
        }),
      });
      setUrlInput('');
      setTitle('');
      setFeedback('Imagen asociada desde URL.');
      onRefresh();
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function handleSaveEditedCanvas() {
    if (!editingImage || !canvasRef.current) return;
    setUploading(true);
    setError(null);
    try {
      const blob: Blob = await new Promise((resolve, reject) => {
        canvasRef.current!.toBlob((b) => (b ? resolve(b) : reject(new Error('No se pudo exportar imagen'))), 'image/png');
      });
      const fd = new FormData();
      fd.append('image', blob, `edit_${editingImage.title.replace(/\s+/g, '_')}.png`);
      fd.append('title', `${editingImage.title} (Editada)`);
      if (editingImage.brand_id) fd.append('brand_id', editingImage.brand_id);
      if (editingImage.vehicle_id) fd.append('vehicle_id', editingImage.vehicle_id);
      if (editingImage.version_filter) fd.append('version_filter', editingImage.version_filter);
      fd.append('is_primary', String(editingImage.is_primary));
      fd.append('bg_removed', String(removeBgTolerance > 0));
      await apiFetch('/api/images/upload', { method: 'POST', body: fd });
      setEditingImage(null);
      setFeedback('Versión recortada / sin fondo guardada correctamente.');
      onRefresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  }

  async function assignToVehicle(img: VehicleImage, targetVehicleId: string, makePrimary: boolean) {
    try {
      await apiFetch(`/api/images/${img.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ vehicle_id: targetVehicleId || null, is_primary: makePrimary }),
      });
      onRefresh();
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function handleDelete(id: string) {
    try {
      await apiFetch(`/api/images/${id}`, { method: 'DELETE' });
      onRefresh();
    } catch (err: any) {
      setError(err.message);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Biblioteca de Imágenes y Logotipos</h1>
        <p className="text-sm text-slate-600 mt-1">
          Cargá fotografías oficiales de vehículos o logotipos de marcas. No se generan vehículos ficticios con IA. Las fotos se conservan al actualizar precios.
        </p>
      </div>

      {/* Formulario carga manual o URL */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Marca</label>
            <select
              value={brandId}
              onChange={(e) => {
                setBrandId(e.target.value);
                setVehicleId('');
              }}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="">General / Todas</option>
              {brands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Vehículo asociado</label>
            <select
              value={vehicleId}
              onChange={(e) => setVehicleId(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="">Sin asociar todavía</option>
              {brandVehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.brand_name} · {v.model} ({v.version})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Título / Referencia</label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ej: Vista 3/4 perfil"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Versión específica (opcional)</label>
            <input
              type="text"
              value={versionFilter}
              onChange={(e) => setVersionFilter(e.target.value)}
              placeholder="Ej: Allure MT"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
          </div>
          <div className="flex items-end pb-2">
            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={isPrimary}
                onChange={(e) => setIsPrimary(e.target.checked)}
              />
              <span>Definir como foto principal</span>
            </label>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-slate-100">
          <label className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold rounded-lg cursor-pointer inline-flex items-center gap-2 whitespace-nowrap">
            <ImagePlus className="w-4 h-4" />
            <span>{uploading ? 'Subiendo...' : 'Subir archivo (PNG/JPG/WEBP)'}</span>
            <input type="file" accept="image/*" onChange={handleFileUpload} className="hidden" />
          </label>

          <form onSubmit={handleUrlAdd} className="flex flex-1 min-w-[260px] gap-2">
            <div className="relative flex-1">
              <Link2 className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="url"
                value={urlInput}
                onChange={(e) => setUrlInput(e.target.value)}
                placeholder="O pegar URL oficial de imagen (https://...)"
                className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg whitespace-nowrap"
            >
              Incorporar URL
            </button>
          </form>
        </div>
      </div>

      {error && <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">{error}</div>}
      {feedback && <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50 text-xs text-emerald-900">{feedback}</div>}

      {/* Grilla de imágenes */}
      {images.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
          Todavía no hay fotografías en la biblioteca. Subí imágenes oficiales de los vehículos o logotipos.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {images.map((img) => {
            const linkedVehicle = vehicles.find((v) => v.id === img.vehicle_id);
            return (
              <div key={img.id} className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
                <div className="h-40 bg-slate-100 flex items-center justify-center p-3 border-b border-slate-200 relative">
                  <img
                    src={img.image_url}
                    alt={img.title}
                    referrerPolicy="no-referrer"
                    className="max-h-full max-w-full object-contain"
                  />
                </div>
                <div className="p-3.5 space-y-2.5 flex-1 flex flex-col justify-between text-xs">
                  <div>
                    <div className="font-semibold text-slate-900 truncate">{img.title}</div>
                    <div className="text-[11px] text-slate-500 mt-0.5 truncate">
                      {linkedVehicle ? `${linkedVehicle.brand_name} ${linkedVehicle.model} (${linkedVehicle.version})` : 'Sin vehículo asignado'}
                      {img.is_primary ? ' · Principal' : ''}
                      {img.bg_removed ? ' · Sin fondo' : ''}
                    </div>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-slate-100">
                    <select
                      value={img.vehicle_id || ''}
                      onChange={(e) => assignToVehicle(img, e.target.value, img.is_primary)}
                      className="w-full px-2 py-1 text-[11px] border border-slate-300 rounded bg-white"
                    >
                      <option value="">Asignar a vehículo...</option>
                      {vehicles.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.brand_name} · {v.model} ({v.version})
                        </option>
                      ))}
                    </select>

                    <div className="flex items-center justify-between gap-1">
                      <button
                        type="button"
                        onClick={() => assignToVehicle(img, img.vehicle_id || '', true)}
                        disabled={!img.vehicle_id}
                        className={`px-2 py-1 rounded text-[11px] inline-flex items-center gap-1 ${
                          img.is_primary
                            ? 'bg-amber-50 text-amber-800 border border-amber-200'
                            : 'bg-slate-50 text-slate-700 border border-slate-200 hover:bg-slate-100 disabled:opacity-40'
                        }`}
                      >
                        <Star className="w-3 h-3" />
                        <span>Principal</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setEditingImage(img);
                          setZoom(1);
                          setOffsetX(0);
                          setOffsetY(0);
                          setBrightness(100);
                          setRemoveBgTolerance(0);
                        }}
                        className="px-2 py-1 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded text-[11px] inline-flex items-center gap-1"
                      >
                        <Crop className="w-3 h-3" />
                        <span>Ajustar</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleDelete(img.id)}
                        className="p-1 text-red-600 hover:bg-red-50 rounded"
                        title="Eliminar imagen"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal de recorte y eliminación de fondo */}
      {editingImage && (
        <div className="fixed inset-0 bg-slate-900/60 z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-3xl w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">Recorte, Ajuste y Eliminación de Fondo: {editingImage.title}</h3>
              <button
                type="button"
                onClick={() => setEditingImage(null)}
                className="text-xs text-slate-500 hover:text-slate-900"
              >
                Cancelar
              </button>
            </div>

            <div className="bg-slate-100 border border-slate-200 rounded-lg overflow-hidden flex items-center justify-center p-2">
              <canvas ref={canvasRef} className="max-w-full max-h-[340px] bg-white" />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Zoom ({zoom.toFixed(1)}x)</label>
                <input
                  type="range"
                  min="0.5"
                  max="2.5"
                  step="0.1"
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                  className="w-full"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Brillo ({brightness}%)</label>
                <input
                  type="range"
                  min="70"
                  max="130"
                  step="5"
                  value={brightness}
                  onChange={(e) => setBrightness(Number(e.target.value))}
                  className="w-full"
                />
              </div>
              <div>
                <label className="block font-medium text-slate-700 mb-1">Posición X ({offsetX}px)</label>
                <input
                  type="range"
                  min="-160"
                  max="160"
                  step="5"
                  value={offsetX}
                  onChange={(e) => setOffsetX(Number(e.target.value))}
                  className="w-full"
                />
              </div>
              <div>
                <label className="flex items-center gap-1 font-medium text-slate-700 mb-1">
                  <Eraser className="w-3.5 h-3.5" />
                  <span>Quitar fondo blanco ({removeBgTolerance})</span>
                </label>
                <input
                  type="range"
                  min="0"
                  max="60"
                  step="5"
                  value={removeBgTolerance}
                  onChange={(e) => setRemoveBgTolerance(Number(e.target.value))}
                  className="w-full"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={handleSaveEditedCanvas}
                disabled={uploading}
                className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5"
              >
                <Check className="w-4 h-4" />
                <span>{uploading ? 'Guardando...' : 'Guardar como nueva imagen PNG'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
