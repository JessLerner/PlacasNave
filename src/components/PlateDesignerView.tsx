import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Download,
  Eye,
  EyeOff,
  FileDown,
  GripVertical,
  Plus,
  Save,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { apiFetch } from '../api';
import type {
  AppSettings,
  Brand,
  DocumentRecord,
  PlateBlockConfig,
  PlateTemplate,
  Vehicle,
} from '../types';
import {
  renderElementToImageBlob,
  SOCIAL_DIMENSIONS,
  triggerBlobDownload,
  type SocialDimensionKey,
} from '../utils/imageExporter';
import { exportSinglePlatePdf } from '../utils/pdfExporter';
import { PlateRenderer } from './PlateRenderer';

interface PlateDesignerViewProps {
  brands: Brand[];
  vehicles: Vehicle[];
  templates: PlateTemplate[];
  documents: DocumentRecord[];
  settings: AppSettings;
  initialBrandId?: string;
  initialVehicleId?: string;
  initialModalityId?: string;
  onRefresh: () => void;
}

export function PlateDesignerView({
  brands,
  vehicles,
  templates,
  documents,
  settings,
  initialBrandId,
  initialVehicleId,
  initialModalityId,
  onRefresh,
}: PlateDesignerViewProps) {
  const [selectedBrandId, setSelectedBrandId] = useState(
    initialBrandId || brands[0]?.id || ''
  );
  const brandVehicles = vehicles.filter((v) => v.brand_id === selectedBrandId);
  const [selectedVehicleId, setSelectedVehicleId] = useState(
    initialVehicleId || brandVehicles[0]?.id || ''
  );
  const activeVehicle = brandVehicles.find((v) => v.id === selectedVehicleId) || brandVehicles[0] || null;
  const [selectedModalityId, setSelectedModalityId] = useState(
    initialModalityId || activeVehicle?.modalities?.[0]?.id || ''
  );
  const activeModality =
    activeVehicle?.modalities?.find((m) => m.id === selectedModalityId) ||
    activeVehicle?.modalities?.[0] ||
    null;

  const brandTemplates = templates.filter(
    (t) => t.brand_id === selectedBrandId || t.brand_id === null
  );
  const [activeTemplateId, setActiveTemplateId] = useState(brandTemplates[0]?.id || '');
  const [draftTemplate, setDraftTemplate] = useState<PlateTemplate | null>(
    brandTemplates[0] ? structuredClone(brandTemplates[0]) : null
  );

  const [exportDimension, setExportDimension] = useState<SocialDimensionKey>('1080x1080');
  const [exporting, setExporting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dragBlockId, setDragBlockId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const platePreviewRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (initialVehicleId) {
      const v = vehicles.find((x) => x.id === initialVehicleId);
      if (v) {
        setSelectedBrandId(v.brand_id);
        setSelectedVehicleId(v.id);
        if (initialModalityId) setSelectedModalityId(initialModalityId);
      }
    }
  }, [initialVehicleId, initialModalityId, vehicles]);

  useEffect(() => {
    const firstTpl =
      templates.find((t) => t.brand_id === selectedBrandId) || templates[0] || null;
    if (firstTpl) {
      setActiveTemplateId(firstTpl.id);
      setDraftTemplate(structuredClone(firstTpl));
    }
  }, [selectedBrandId, templates]);

  function handleSelectTemplate(id: string) {
    setActiveTemplateId(id);
    const found = templates.find((t) => t.id === id);
    if (found) setDraftTemplate(structuredClone(found));
  }

  function updateConfig(patch: Partial<PlateTemplate['config']>) {
    if (!draftTemplate) return;
    setDraftTemplate({
      ...draftTemplate,
      config: { ...draftTemplate.config, ...patch },
    });
  }

  function moveBlock(index: number, direction: -1 | 1) {
    if (!draftTemplate) return;
    const sorted = [...draftTemplate.blocks].sort((a, b) => a.order - b.order);
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= sorted.length) return;
    const [removed] = sorted.splice(index, 1);
    sorted.splice(targetIdx, 0, removed);
    const reordered = sorted.map((b, i) => ({ ...b, order: i + 1 }));
    setDraftTemplate({ ...draftTemplate, blocks: reordered });
  }

  function handleDropBlock(targetId: string) {
    if (!draftTemplate || !dragBlockId || dragBlockId === targetId) return;
    const sorted = [...draftTemplate.blocks].sort((a, b) => a.order - b.order);
    const fromIdx = sorted.findIndex((b) => b.id === dragBlockId);
    const toIdx = sorted.findIndex((b) => b.id === targetId);
    if (fromIdx === -1 || toIdx === -1) return;
    const [moved] = sorted.splice(fromIdx, 1);
    sorted.splice(toIdx, 0, moved);
    setDraftTemplate({
      ...draftTemplate,
      blocks: sorted.map((b, i) => ({ ...b, order: i + 1 })),
    });
    setDragBlockId(null);
  }

  function toggleBlockVisible(id: string) {
    if (!draftTemplate) return;
    setDraftTemplate({
      ...draftTemplate,
      blocks: draftTemplate.blocks.map((b) => (b.id === id ? { ...b, visible: !b.visible } : b)),
    });
  }

  async function handleSaveTemplate(asNew = false) {
    if (!draftTemplate) return;
    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      const payload = asNew
        ? {
            ...draftTemplate,
            id: undefined,
            brand_id: selectedBrandId,
            name: `${draftTemplate.name} (Copia)`,
          }
        : draftTemplate;
      const saved = await apiFetch<PlateTemplate>('/api/templates', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setDraftTemplate(structuredClone(saved));
      setActiveTemplateId(saved.id);
      setFeedback('Plantilla guardada correctamente.');
      onRefresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function handleRegisterPlate() {
    if (!activeVehicle || !activeModality || !draftTemplate) return;
    try {
      await apiFetch('/api/plates', {
        method: 'POST',
        body: JSON.stringify({
          vehicle_id: activeVehicle.id,
          modality_id: activeModality.id,
          brand_id: activeVehicle.brand_id,
          template_id: draftTemplate.id,
          status: activeModality.validation_status,
          snapshot_data: {
            vehicle: activeVehicle,
            modality: activeModality,
            template_name: draftTemplate.name,
          },
        }),
      });
      setFeedback('Placa registrada en el historial de versiones.');
      onRefresh();
    } catch (err: any) {
      setError(err.message);
    }
  }

  async function handleExportPdf() {
    if (!activeVehicle || !activeModality || !draftTemplate) return;
    const brand = brands.find((b) => b.id === activeVehicle.brand_id);
    if (!brand) return;
    setExporting(true);
    try {
      await exportSinglePlatePdf({
        vehicle: activeVehicle,
        modality: activeModality,
        brand,
        template: draftTemplate,
        settings,
        sourceDocs: documents.filter((d) => d.brand_id === brand.id),
      });
      await handleRegisterPlate();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setExporting(false);
    }
  }

  async function handleExportImage(format: 'png' | 'jpg') {
    if (!platePreviewRef.current || !activeVehicle || !activeModality) return;
    setExporting(true);
    setError(null);
    try {
      const blob = await renderElementToImageBlob(platePreviewRef.current, format, exportDimension);
      const name = `${activeVehicle.brand_name}_${activeVehicle.model}_${activeVehicle.version}_${exportDimension}.${format}`
        .replace(/\s+/g, '_')
        .toLowerCase();
      triggerBlobDownload(blob, name);
      await handleRegisterPlate();
    } catch (err: any) {
      setError(err?.message || 'No se pudo exportar la imagen.');
    } finally {
      setExporting(false);
    }
  }

  const activeBrand = brands.find((b) => b.id === selectedBrandId) || brands[0];
  const sortedBlocks: PlateBlockConfig[] = draftTemplate
    ? [...draftTemplate.blocks].sort((a, b) => a.order - b.order)
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Diseñador Visual de Placas Comerciales</h1>
          <p className="text-sm text-slate-600 mt-1">
            Plantillas vinculadas dinámicamente a la base de datos. Separá diseños de uso interno comercial de piezas para publicidad pública.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={exportDimension}
            onChange={(e) => setExportDimension(e.target.value as SocialDimensionKey)}
            className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
          >
            {Object.entries(SOCIAL_DIMENSIONS).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={!activeVehicle || !activeModality || exporting}
            onClick={() => handleExportImage('png')}
            className="px-3 py-2 text-xs font-semibold bg-white border border-slate-300 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1.5 disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" />
            <span>PNG</span>
          </button>
          <button
            type="button"
            disabled={!activeVehicle || !activeModality || exporting}
            onClick={() => handleExportImage('jpg')}
            className="px-3 py-2 text-xs font-semibold bg-white border border-slate-300 hover:bg-slate-50 rounded-lg inline-flex items-center gap-1.5 disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" />
            <span>JPG</span>
          </button>
          <button
            type="button"
            disabled={!activeVehicle || !activeModality || exporting}
            onClick={handleExportPdf}
            className="px-4 py-2 text-xs font-semibold bg-blue-700 hover:bg-blue-800 text-white rounded-lg inline-flex items-center gap-1.5 disabled:opacity-40"
          >
            <FileDown className="w-3.5 h-3.5" />
            <span>{exporting ? 'Exportando...' : 'Exportar PDF'}</span>
          </button>
        </div>
      </div>

      {/* Selectores de contexto */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label className="block text-[11px] font-medium text-slate-600 mb-1">Marca</label>
          <select
            value={selectedBrandId}
            onChange={(e) => {
              setSelectedBrandId(e.target.value);
              const firstV = vehicles.find((v) => v.brand_id === e.target.value);
              setSelectedVehicleId(firstV?.id || '');
              setSelectedModalityId(firstV?.modalities?.[0]?.id || '');
            }}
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
          <label className="block text-[11px] font-medium text-slate-600 mb-1">Vehículo</label>
          <select
            value={activeVehicle?.id || ''}
            onChange={(e) => {
              setSelectedVehicleId(e.target.value);
              const v = vehicles.find((x) => x.id === e.target.value);
              setSelectedModalityId(v?.modalities?.[0]?.id || '');
            }}
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
          >
            {brandVehicles.length === 0 && <option value="">Sin vehículos registrados</option>}
            {brandVehicles.map((v) => (
              <option key={v.id} value={v.id}>
                {v.model} · {v.version}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-600 mb-1">Modalidad comercial</label>
          <select
            value={activeModality?.id || ''}
            onChange={(e) => setSelectedModalityId(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
          >
            {(!activeVehicle || !activeVehicle.modalities?.length) && <option value="">Sin modalidades</option>}
            {(activeVehicle?.modalities || []).map((m) => (
              <option key={m.id} value={m.id}>
                {m.modality_name} {m.plan_type ? `(${m.plan_type})` : ''}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-[11px] font-medium text-slate-600 mb-1">Plantilla gráfica</label>
          <select
            value={activeTemplateId}
            onChange={(e) => handleSelectTemplate(e.target.value)}
            className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
          >
            {brandTemplates.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({t.scope === 'publico' ? 'Pública' : 'Uso Interno'})
              </option>
            ))}
          </select>
        </div>
      </div>

      {feedback && <div className="p-3 rounded-lg border border-emerald-200 bg-emerald-50 text-xs text-emerald-900">{feedback}</div>}
      {error && <div className="p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">{error}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Panel lateral de edición visual */}
        {draftTemplate && (
          <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h2 className="text-sm font-bold text-slate-900">Configuración de Plantilla</h2>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => handleSaveTemplate(true)}
                  disabled={saving}
                  title="Guardar como nueva plantilla"
                  className="p-1.5 text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleSaveTemplate(false)}
                  disabled={saving}
                  className="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Guardar</span>
                </button>
              </div>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-medium text-slate-700 mb-1">Nombre de plantilla</label>
                <input
                  type="text"
                  value={draftTemplate.name}
                  onChange={(e) => setDraftTemplate({ ...draftTemplate, name: e.target.value })}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Ámbito</label>
                  <select
                    value={draftTemplate.scope}
                    onChange={(e) =>
                      setDraftTemplate({ ...draftTemplate, scope: e.target.value as 'interno' | 'publico' })
                    }
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="publico">Publicidad Pública</option>
                    <option value="interno">Uso Interno Comercial</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Tipografía</label>
                  <select
                    value={draftTemplate.config.fontFamily}
                    onChange={(e) => updateConfig({ fontFamily: e.target.value })}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="Plus Jakarta Sans">Plus Jakarta Sans</option>
                    <option value="Manrope">Manrope</option>
                    <option value="Outfit">Outfit</option>
                    <option value="Oswald">Oswald</option>
                    <option value="DM Sans">DM Sans</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Color Marca</label>
                  <input
                    type="color"
                    value={draftTemplate.config.primaryColor}
                    onChange={(e) => updateConfig({ primaryColor: e.target.value })}
                    className="w-full h-8 rounded border border-slate-300 cursor-pointer"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Fondo</label>
                  <input
                    type="color"
                    value={draftTemplate.config.backgroundColor}
                    onChange={(e) => updateConfig({ backgroundColor: e.target.value })}
                    className="w-full h-8 rounded border border-slate-300 cursor-pointer"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Texto</label>
                  <input
                    type="color"
                    value={draftTemplate.config.textColor}
                    onChange={(e) => updateConfig({ textColor: e.target.value })}
                    className="w-full h-8 rounded border border-slate-300 cursor-pointer"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">Posición de foto</label>
                  <select
                    value={draftTemplate.config.photoPosition}
                    onChange={(e) => updateConfig({ photoPosition: e.target.value as any })}
                    className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
                  >
                    <option value="top">Superior (Ancho completo)</option>
                    <option value="left">Izquierda + KPIs</option>
                    <option value="right">Derecha + KPIs</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Alto foto ({draftTemplate.config.photoHeightPx}px)
                  </label>
                  <input
                    type="range"
                    min="120"
                    max="320"
                    step="10"
                    value={draftTemplate.config.photoHeightPx}
                    onChange={(e) => updateConfig({ photoHeightPx: Number(e.target.value) })}
                    className="w-full mt-2"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Márgenes ({draftTemplate.config.paddingPx}px)
                  </label>
                  <input
                    type="range"
                    min="12"
                    max="40"
                    step="2"
                    value={draftTemplate.config.paddingPx}
                    onChange={(e) => updateConfig({ paddingPx: Number(e.target.value) })}
                    className="w-full"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Fuente ({draftTemplate.config.baseFontSize}px)
                  </label>
                  <input
                    type="range"
                    min="10"
                    max="16"
                    step="1"
                    value={draftTemplate.config.baseFontSize}
                    onChange={(e) => updateConfig({ baseFontSize: Number(e.target.value) })}
                    className="w-full"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Encabezado superior</label>
                <input
                  type="text"
                  value={draftTemplate.config.headerText}
                  onChange={(e) => updateConfig({ headerText: e.target.value })}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">Pie legal</label>
                <input
                  type="text"
                  value={draftTemplate.config.footerText}
                  onChange={(e) => updateConfig({ footerText: e.target.value })}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg"
                />
              </div>

              <div className="flex flex-wrap gap-4 pt-1">
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={draftTemplate.config.showNaveLogo}
                    onChange={(e) => updateConfig({ showNaveLogo: e.target.checked })}
                  />
                  <span>Logo NAVE.Plan</span>
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={draftTemplate.config.showBrandLogo}
                    onChange={(e) => updateConfig({ showBrandLogo: e.target.checked })}
                  />
                  <span>Logo Marca</span>
                </label>
                {draftTemplate.scope === 'interno' && (
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={draftTemplate.config.showDocumentRefs}
                      onChange={(e) => updateConfig({ showDocumentRefs: e.target.checked })}
                    />
                    <span>Refs. documentales</span>
                  </label>
                )}
              </div>
            </div>

            {/* Bloques arrastrables */}
            <div className="pt-3 border-t border-slate-200 space-y-2">
              <div className="text-xs font-bold text-slate-900">Bloques de la placa (arrastrá para reordenar)</div>
              <div className="space-y-1.5">
                {sortedBlocks.map((blk, idx) => (
                  <div
                    key={blk.id}
                    draggable
                    onDragStart={() => setDragBlockId(blk.id)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => handleDropBlock(blk.id)}
                    className="flex items-center justify-between gap-2 px-2.5 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs cursor-move"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <GripVertical className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span className={`truncate ${blk.visible ? 'text-slate-900 font-medium' : 'text-slate-400 line-through'}`}>
                        {blk.label}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => moveBlock(idx, -1)}
                        disabled={idx === 0}
                        className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30"
                      >
                        <ArrowUp className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveBlock(idx, 1)}
                        disabled={idx === sortedBlocks.length - 1}
                        className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30"
                      >
                        <ArrowDown className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleBlockVisible(blk.id)}
                        className="p-1 text-slate-600 hover:text-slate-900"
                      >
                        {blk.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5 text-slate-400" />}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Vista previa en tiempo real */}
        <div className="lg:col-span-8 space-y-3">
          {activeVehicle && !activeVehicle.primary_image_url && (
            <div className="p-3 rounded-lg border border-amber-200 bg-amber-50 text-xs text-amber-900 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
              <span>
                Este vehículo aún no tiene fotografía oficial asociada. Completala en la Biblioteca de Imágenes antes de publicar.
              </span>
            </div>
          )}

          {activeVehicle && activeModality && draftTemplate && activeBrand ? (
            <div className="max-w-2xl mx-auto">
              <PlateRenderer
                ref={platePreviewRef}
                vehicle={activeVehicle}
                modality={activeModality}
                brand={activeBrand}
                template={draftTemplate}
                settings={settings}
                sourceDocs={documents.filter((d) => d.brand_id === activeBrand.id)}
              />
            </div>
          ) : (
            <div className="bg-white border border-slate-200 rounded-xl p-12 text-center text-sm text-slate-500">
              Seleccioná una marca con vehículos y modalidades cargadas para previsualizar y diseñar su placa comercial.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
