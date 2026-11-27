import {
  Archive,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  FileDown,
  Layers,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { apiFetch, downloadAuthenticatedFile } from '../api';
import { formatARS, formatDateAR } from '../../shared/calculator';
import type {
  AppSettings,
  Brand,
  CatalogVersion,
  DocumentRecord,
  PlateTemplate,
  Vehicle,
} from '../types';
import { createZipFromEntries } from '../utils/imageExporter';
import { generateBrandCatalogPdf } from '../utils/pdfExporter';

interface CatalogsViewProps {
  brands: Brand[];
  vehicles: Vehicle[];
  templates: PlateTemplate[];
  documents: DocumentRecord[];
  catalogs: CatalogVersion[];
  settings: AppSettings;
  initialBrandId?: string;
  onRefresh: () => void;
}

export function CatalogsView({
  brands,
  vehicles,
  templates,
  documents,
  catalogs,
  settings,
  initialBrandId,
  onRefresh,
}: CatalogsViewProps) {
  const [selectedBrandId, setSelectedBrandId] = useState(initialBrandId || brands[0]?.id || '');
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>(settings.default_pdf_orientation || 'portrait');
  const [title, setTitle] = useState('Catálogo Comercial Vigente');
  const [includeCover, setIncludeCover] = useState(true);
  const [includeIndex, setIncludeIndex] = useState(true);
  const [includeGeneralConditions, setIncludeGeneralConditions] = useState(true);
  const [includeDocRefs, setIncludeDocRefs] = useState(true);
  const [sortMode, setSortMode] = useState<'manual' | 'model' | 'segment' | 'price' | 'version'>('model');
  const [manualOrderIds, setManualOrderIds] = useState<string[]>([]);
  const [selectedModalityKeys, setSelectedModalityKeys] = useState<string[] | null>(null);
  const [templateId, setTemplateId] = useState('');
  const [generating, setGenerating] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const activeBrand = brands.find((b) => b.id === selectedBrandId) || brands[0];
  const brandTemplates = templates.filter(
    (t) => t.brand_id === selectedBrandId || t.brand_id === null
  );
  const activeTemplate = brandTemplates.find((t) => t.id === templateId) || brandTemplates[0];

  const flattenedItems = useMemo(() => {
    const list: Array<{ key: string; vehicle: Vehicle; modality: NonNullable<Vehicle['modalities']>[number] }> = [];
    for (const v of vehicles.filter((x) => x.brand_id === selectedBrandId)) {
      for (const m of v.modalities || []) {
        if (activeTemplate?.scope === 'publico' && m.visibility_scope === 'interno') continue;
        list.push({ key: `${v.id}::${m.id}`, vehicle: v, modality: m });
      }
    }

    if (sortMode === 'manual' && manualOrderIds.length > 0) {
      return [...list].sort((a, b) => {
        const ia = manualOrderIds.indexOf(a.key);
        const ib = manualOrderIds.indexOf(b.key);
        return (ia === -1 ? 9999 : ia) - (ib === -1 ? 9999 : ib);
      });
    }
    if (sortMode === 'price') {
      return [...list].sort(
        (a, b) =>
          (b.modality.list_price ?? b.modality.mobile_value ?? 0) -
          (a.modality.list_price ?? a.modality.mobile_value ?? 0)
      );
    }
    if (sortMode === 'segment') {
      return [...list].sort((a, b) => (a.vehicle.segment || '').localeCompare(b.vehicle.segment || ''));
    }
    if (sortMode === 'version') {
      return [...list].sort((a, b) => a.vehicle.version.localeCompare(b.vehicle.version));
    }
    return [...list].sort((a, b) =>
      `${a.vehicle.model} ${a.vehicle.version}`.localeCompare(`${b.vehicle.model} ${b.vehicle.version}`)
    );
  }, [vehicles, selectedBrandId, sortMode, manualOrderIds, activeTemplate]);

  const effectiveSelectedKeys =
    selectedModalityKeys === null ? flattenedItems.map((i) => i.key) : selectedModalityKeys;

  function toggleItem(key: string) {
    const cur = effectiveSelectedKeys;
    if (cur.includes(key)) {
      setSelectedModalityKeys(cur.filter((k) => k !== key));
    } else {
      setSelectedModalityKeys([...cur, key]);
    }
  }

  function moveManual(idx: number, dir: -1 | 1) {
    setSortMode('manual');
    const keys = flattenedItems.map((i) => i.key);
    const target = idx + dir;
    if (target < 0 || target >= keys.length) return;
    const [moved] = keys.splice(idx, 1);
    keys.splice(target, 0, moved);
    setManualOrderIds(keys);
  }

  async function handleGenerateBrandCatalog() {
    if (!activeBrand || !activeTemplate) return;
    const chosen = flattenedItems.filter((i) => effectiveSelectedKeys.includes(i.key));
    if (chosen.length === 0) {
      setError('Seleccioná al menos un vehículo/modalidad para generar el catálogo PDF.');
      return;
    }

    setGenerating(true);
    setError(null);
    setFeedback(null);

    try {
      const brandDocs = documents.filter((d) => d.brand_id === activeBrand.id);
      const { blob, pageCount } = await generateBrandCatalogPdf({
        brand: activeBrand,
        items: chosen.map((c) => ({ vehicle: c.vehicle, modality: c.modality })),
        template: activeTemplate,
        settings,
        orientation,
        title: `${title} · ${activeBrand.name}`,
        includeCover,
        includeIndex,
        includeGeneralConditions,
        includeDocRefs,
        sourceDocs: brandDocs,
      });

      const fd = new FormData();
      fd.append('pdf', blob, `${activeBrand.slug}_catalogo.pdf`);
      fd.append('brand_id', activeBrand.id);
      fd.append('title', `${title} · ${activeBrand.name}`);
      fd.append('orientation', orientation);
      fd.append('page_count', String(pageCount));
      fd.append('vehicle_count', String(chosen.length));
      fd.append('status', 'publicado');
      fd.append(
        'source_documents',
        JSON.stringify(
          brandDocs.map((d) => ({
            id: d.id,
            file_name: d.file_name,
            circular_number: d.circular_number,
            issue_date: d.issue_date,
          }))
        )
      );
      fd.append(
        'snapshot_plates',
        JSON.stringify(
          chosen.map((c) => ({
            model: c.vehicle.model,
            version: c.vehicle.version,
            modality_name: c.modality.modality_name,
            list_price: c.modality.list_price ?? c.modality.mobile_value,
            first_installment: c.modality.first_installment,
          }))
        )
      );

      const saved = await apiFetch<CatalogVersion>('/api/catalogs', { method: 'POST', body: fd });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${activeBrand.slug}_catalogo_${saved.version_label}.pdf`;
      a.click();
      URL.revokeObjectURL(url);

      setFeedback(`Catálogo ${saved.version_label} generado (${pageCount} páginas) y archivado en el historial.`);
      onRefresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setGenerating(false);
    }
  }

  async function handleExportAllBrandsZip() {
    setGenerating(true);
    setError(null);
    try {
      const entries: Array<{ filename: string; blob: Blob }> = [];
      for (const b of brands.filter((x) => x.active)) {
        const bItems: Array<{ vehicle: Vehicle; modality: NonNullable<Vehicle['modalities']>[number] }> = [];
        for (const v of vehicles.filter((x) => x.brand_id === b.id)) {
          for (const m of v.modalities || []) {
            if (activeTemplate?.scope === 'publico' && m.visibility_scope === 'interno') continue;
            bItems.push({ vehicle: v, modality: m });
          }
        }
        if (bItems.length === 0) continue;
        const tpl = templates.find((t) => t.brand_id === b.id) || activeTemplate;
        if (!tpl) continue;
        const { blob } = await generateBrandCatalogPdf({
          brand: b,
          items: bItems,
          template: tpl,
          settings,
          orientation,
          title: `${title} · ${b.name}`,
          includeCover,
          includeIndex,
          includeGeneralConditions,
          includeDocRefs,
          sourceDocs: documents.filter((d) => d.brand_id === b.id),
        });
        entries.push({ filename: `${b.slug}_catalogo_vigente.pdf`, blob });
      }
      if (entries.length === 0) {
        setError('No hay vehículos cargados en ninguna marca para generar el paquete ZIP.');
        return;
      }
      await createZipFromEntries(entries, `NAVEPlan_Catalogos_${new Date().toISOString().slice(0, 10)}.zip`);
      setFeedback(`Se exportaron ${entries.length} catálogos en un archivo ZIP.`);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setGenerating(false);
    }
  }

  const publishedCatalogs = catalogs.filter((c) => c.status === 'publicado');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Exportación de Catálogos Comerciales PDF</h1>
          <p className="text-sm text-slate-600 mt-1">
            Generá archivos PDF A4 de alta calidad gráfica, texto seleccionable, paginación controlada y respaldo inmutable por marca.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={generating}
            onClick={handleExportAllBrandsZip}
            className="px-3.5 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5"
          >
            <Archive className="w-4 h-4" />
            <span>Descargar Todos (ZIP)</span>
          </button>
          <button
            type="button"
            disabled={generating || flattenedItems.length === 0}
            onClick={handleGenerateBrandCatalog}
            className="px-4 py-2 bg-blue-700 hover:bg-blue-800 disabled:opacity-40 text-white text-xs font-semibold rounded-lg inline-flex items-center gap-1.5"
          >
            <FileDown className="w-4 h-4" />
            <span>{generating ? 'Generando PDF...' : 'Generar y Publicar Catálogo PDF'}</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-lg border border-emerald-200 bg-emerald-50 text-xs text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}
      {error && <div className="p-3.5 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">{error}</div>}

      {/* Configurador de catálogo */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Marca</label>
              <select
                value={selectedBrandId}
                onChange={(e) => {
                  setSelectedBrandId(e.target.value);
                  setSelectedModalityKeys(null);
                  setManualOrderIds([]);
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
              <label className="block text-xs font-medium text-slate-700 mb-1">Plantilla</label>
              <select
                value={activeTemplate?.id || ''}
                onChange={(e) => setTemplateId(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                {brandTemplates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name} ({t.scope === 'publico' ? 'Pública' : 'Uso Interno'})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Título de portada</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Orientación A4</label>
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
              <label className="block text-xs font-medium text-slate-700 mb-1">Orden de vehículos</label>
              <select
                value={sortMode}
                onChange={(e) => setSortMode(e.target.value as any)}
                className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
              >
                <option value="model">Por Modelo</option>
                <option value="price">Por Precio</option>
                <option value="segment">Por Segmento</option>
                <option value="version">Por Versión</option>
                <option value="manual">Orden Manual</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-5 text-xs text-slate-700 pt-2 border-t border-slate-100">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={includeCover} onChange={(e) => setIncludeCover(e.target.checked)} />
              <span>Portada institucional</span>
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={includeIndex} onChange={(e) => setIncludeIndex(e.target.checked)} />
              <span>Índice automático</span>
            </label>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={includeGeneralConditions}
                onChange={(e) => setIncludeGeneralConditions(e.target.checked)}
              />
              <span>Página de condiciones generales</span>
            </label>
            {activeTemplate?.scope !== 'publico' && (
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={includeDocRefs}
                  onChange={(e) => setIncludeDocRefs(e.target.checked)}
                />
                <span>Incluir referencias documentales (Uso Interno)</span>
              </label>
            )}
          </div>

          {/* Selección y ordenamiento de vehículos */}
          <div className="border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs font-semibold text-slate-700">
              <span>Unidades incluidas ({effectiveSelectedKeys.length} de {flattenedItems.length})</span>
              <button
                type="button"
                onClick={() =>
                  setSelectedModalityKeys(
                    effectiveSelectedKeys.length === flattenedItems.length ? [] : flattenedItems.map((i) => i.key)
                  )
                }
                className="text-blue-700 hover:underline font-medium"
              >
                {effectiveSelectedKeys.length === flattenedItems.length ? 'Deseleccionar todos' : 'Seleccionar todos'}
              </button>
            </div>

            {flattenedItems.length === 0 ? (
              <div className="p-6 text-center text-xs text-slate-500">
                No hay vehículos disponibles para {activeBrand?.name} bajo este ámbito.
              </div>
            ) : (
              <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                {flattenedItems.map((item, idx) => (
                  <div key={item.key} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs hover:bg-slate-50">
                    <label className="flex items-center gap-3 min-w-0 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={effectiveSelectedKeys.includes(item.key)}
                        onChange={() => toggleItem(item.key)}
                      />
                      <span className="font-semibold text-slate-900 truncate">
                        {item.vehicle.model} · {item.vehicle.version}
                      </span>
                      <span className="text-slate-500 truncate">{item.modality.modality_name}</span>
                    </label>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono tabular-nums text-slate-700">
                        {formatARS(item.modality.list_price ?? item.modality.mobile_value)}
                      </span>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => moveManual(idx, -1)}
                          disabled={idx === 0}
                          className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveManual(idx, 1)}
                          disabled={idx === flattenedItems.length - 1}
                          className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
      </div>

      {/* Catálogos vigentes listos para descargar */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Layers className="w-4 h-4 text-blue-700" />
          <h2 className="text-base font-bold text-slate-900">Catálogos Vigentes Publicados</h2>
        </div>

        {publishedCatalogs.length === 0 ? (
          <p className="text-xs text-slate-500">Todavía no hay catálogos PDF publicados.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {publishedCatalogs.map((cat) => (
              <div key={cat.id} className="p-4 border border-slate-200 rounded-lg flex flex-col justify-between gap-3">
                <div>
                  <div className="text-xs font-mono text-blue-700 font-semibold">{cat.version_label} · {cat.brand_name}</div>
                  <div className="text-sm font-bold text-slate-900 mt-0.5">{cat.title}</div>
                  <div className="text-xs text-slate-500 mt-1">
                    {cat.vehicle_count} unidades · {cat.page_count} páginas · {formatDateAR(cat.created_at)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => downloadAuthenticatedFile(`/api/catalogs/${cat.id}/download`, `${cat.title}_${cat.version_label}.pdf`)}
                  className="w-full py-2 px-3 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-lg inline-flex items-center justify-center gap-1.5"
                >
                  <FileDown className="w-3.5 h-3.5" />
                  <span>Descargar PDF</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
