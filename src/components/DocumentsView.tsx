import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  Download,
  FileUp,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import React, { useMemo, useState } from 'react';
import { apiFetch, downloadAuthenticatedFile } from '../api';
import { formatDateAR } from '../../shared/calculator';
import type { Brand, DocType, DocumentRecord } from '../types';
import { StatusLabel } from './StatusLabel';

interface DocumentsViewProps {
  documents: DocumentRecord[];
  brands: Brand[];
  initialBrandFilter?: string;
  initialDocTypeFilter?: string;
  onRefresh: () => void;
  onProposalCreated: () => void;
}

const DOC_TYPE_LABELS: Record<DocType, string> = {
  lista_precios: 'Lista de precios',
  circular_comercial: 'Circular comercial',
  circular_adjudicacion: 'Circular de adjudicación',
  circular_financiacion: 'Circular de financiación',
  bonificaciones: 'Bonificaciones',
  ficha_tecnica: 'Ficha técnica',
  fotografias: 'Fotografías',
  otro: 'Otro',
};

export function DocumentsView({
  documents,
  brands,
  initialBrandFilter,
  initialDocTypeFilter,
  onRefresh,
  onProposalCreated,
}: DocumentsViewProps) {
  const [selectedBrandId, setSelectedBrandId] = useState(initialBrandFilter || '');
  const [docType, setDocType] = useState<DocType>((initialDocTypeFilter as DocType) || 'lista_precios');
  const [issueDate, setIssueDate] = useState('');
  const [validFrom, setValidFrom] = useState('');
  const [validUntil, setValidUntil] = useState('');
  const [circularNumber, setCircularNumber] = useState('');
  const [queuedFiles, setQueuedFiles] = useState<File[]>([]);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [filterBrand, setFilterBrand] = useState(initialBrandFilter || '');
  const [filterType, setFilterType] = useState(initialDocTypeFilter || '');
  const [duplicateAlert, setDuplicateAlert] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [previewDoc, setPreviewDoc] = useState<DocumentRecord | null>(null);

  const filteredDocs = useMemo(() => {
    return documents.filter((d) => {
      if (filterBrand && d.brand_id !== filterBrand) return false;
      if (filterType && d.doc_type !== filterType) return false;
      if (search) {
        const q = search.toLowerCase();
        const hay = `${d.file_name} ${d.circular_number || ''} ${d.brand_name || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [documents, filterBrand, filterType, search]);

  function handleFilesSelected(list: FileList | null) {
    if (!list) return;
    setQueuedFiles((prev) => [...prev, ...Array.from(list)]);
  }

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (queuedFiles.length === 0) return;
    setUploading(true);
    setError(null);
    setDuplicateAlert(null);
    setFeedback(null);

    const fd = new FormData();
    for (const f of queuedFiles) fd.append('files', f);
    if (selectedBrandId) fd.append('brand_id', selectedBrandId);
    fd.append('doc_type', docType);
    if (issueDate) fd.append('issue_date', issueDate);
    if (validFrom) fd.append('valid_from', validFrom);
    if (validUntil) fd.append('valid_until', validUntil);
    if (circularNumber) fd.append('circular_number', circularNumber);

    try {
      const res = await apiFetch<{ created: DocumentRecord[]; duplicates: any[] }>('/api/documents/upload', {
        method: 'POST',
        body: fd,
      });
      if (res.duplicates.length > 0) {
        setDuplicateAlert(res.duplicates.map((d) => d.message).join(' '));
      }
      if (res.created.length > 0) {
        setFeedback(`Se cargaron ${res.created.length} documento(s) correctamente. Presioná "Analizar con IA" para extraer la información.`);
      }
      setQueuedFiles([]);
      setCircularNumber('');
      onRefresh();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  }

  async function handleProcessAi(doc: DocumentRecord, force = false) {
    setProcessingId(doc.id);
    setError(null);
    setFeedback(null);
    try {
      const res = await apiFetch<{ document: DocumentRecord; proposal: any; cached: boolean }>(
        `/api/documents/${doc.id}/process`,
        { method: 'POST', body: JSON.stringify({ force }) }
      );
      onRefresh();
      setFeedback(
        res.cached
          ? `Resultado reutilizado sin consumo adicional de IA para "${doc.file_name}". Propuesta generada con ${res.proposal?.items?.length || 0} registro(s).`
          : `Análisis completado (${res.document.ai_tokens_used} tokens). Se generó la propuesta de actualización con ${res.proposal?.items?.length || 0} registro(s).`
      );
      onProposalCreated();
    } catch (err: any) {
      setError(err.message);
      onRefresh();
    } finally {
      setProcessingId(null);
    }
  }

  async function handleDelete(id: string) {
    try {
      await apiFetch(`/api/documents/${id}`, { method: 'DELETE' });
      setConfirmDeleteId(null);
      onRefresh();
    } catch (err: any) {
      setError(err.message);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Centro de Documentación</h1>
        <p className="text-sm text-slate-600 mt-1">
          Cargá listas de precios, circulares y fichas en PDF, Excel, CSV, Word o imagen. Detección automática de duplicados por hash SHA-256.
        </p>
      </div>

      {/* Formulario de carga múltiple */}
      <form onSubmit={handleUpload} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Marca (opcional)</label>
            <select
              value={selectedBrandId}
              onChange={(e) => setSelectedBrandId(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            >
              <option value="">Detectar automáticamente / Multimarca</option>
              {brands.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Tipo de documento</label>
            <select
              value={docType}
              onChange={(e) => setDocType(e.target.value as DocType)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg bg-white"
            >
              {Object.entries(DOC_TYPE_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Nro. de Circular</label>
            <input
              type="text"
              value={circularNumber}
              onChange={(e) => setCircularNumber(e.target.value)}
              placeholder="Ej: CIRC-11/2026"
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Fecha de emisión</label>
            <input
              type="date"
              value={issueDate}
              onChange={(e) => setIssueDate(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Vigencia desde</label>
            <input
              type="date"
              value={validFrom}
              onChange={(e) => setValidFrom(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">Vencimiento</label>
            <input
              type="date"
              value={validUntil}
              onChange={(e) => setValidUntil(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
            />
          </div>
        </div>

        {/* Zona Drag & Drop */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            handleFilesSelected(e.dataTransfer.files);
          }}
          className={`border-2 border-dashed rounded-xl p-6 text-center transition-colors ${
            dragging ? 'border-blue-600 bg-blue-50/50' : 'border-slate-300 bg-slate-50/60'
          }`}
        >
          <FileUp className="w-7 h-7 text-slate-400 mx-auto mb-2" />
          <p className="text-sm font-medium text-slate-800">
            Arrastrá uno o varios archivos aquí, o{' '}
            <label className="text-blue-700 hover:underline cursor-pointer">
              seleccionalos desde tu equipo
              <input
                type="file"
                multiple
                accept=".pdf,.xlsx,.xls,.csv,.docx,.png,.jpg,.jpeg,.webp"
                onChange={(e) => handleFilesSelected(e.target.files)}
                className="hidden"
              />
            </label>
          </p>
          <p className="text-xs text-slate-500 mt-1">
            Formatos admitidos: PDF, XLSX, XLS, CSV, DOCX, PNG, JPG, WEBP (hasta 30 MB por archivo)
          </p>

          {queuedFiles.length > 0 && (
            <div className="mt-4 pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 text-left">
              <div className="text-xs text-slate-700 space-y-1">
                {queuedFiles.map((f, idx) => (
                  <div key={`${f.name}-${idx}`} className="flex items-center gap-2">
                    <span className="font-medium">{f.name}</span>
                    <span className="text-slate-400 font-mono">({Math.round(f.size / 1024)} KB)</span>
                    <button
                      type="button"
                      onClick={() => setQueuedFiles((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-red-600 hover:underline"
                    >
                      Quitar
                    </button>
                  </div>
                ))}
              </div>
              <button
                type="submit"
                disabled={uploading}
                className="px-4 py-2 bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold rounded-lg whitespace-nowrap"
              >
                {uploading ? 'Subiendo...' : `Subir ${queuedFiles.length} archivo(s)`}
              </button>
            </div>
          )}
        </div>
      </form>

      {duplicateAlert && (
        <div className="p-3.5 rounded-lg border border-amber-200 bg-amber-50 text-xs text-amber-900 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
          <span>{duplicateAlert}</span>
        </div>
      )}

      {feedback && (
        <div className="p-3.5 rounded-lg border border-emerald-200 bg-emerald-50 text-xs text-emerald-900 flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-700" />
          <span>{feedback}</span>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">{error}</div>
      )}

      {/* Filtros de tabla */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nombre de archivo o circular..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
          />
        </div>
        <select
          value={filterBrand}
          onChange={(e) => setFilterBrand(e.target.value)}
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
          value={filterType}
          onChange={(e) => setFilterType(e.target.value)}
          className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
        >
          <option value="">Todos los tipos</option>
          {Object.entries(DOC_TYPE_LABELS).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
      </div>

      {/* Tabla de documentos */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-x-auto">
        {filteredDocs.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No hay documentos cargados que coincidan con el filtro actual. Subí un archivo arriba para comenzar.
          </div>
        ) : (
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-600 bg-slate-50">
                <th className="py-3 px-4">Archivo / Versión</th>
                <th className="py-3 px-4">Marca</th>
                <th className="py-3 px-4">Tipo / Circular</th>
                <th className="py-3 px-4">Emisión / Vigencia</th>
                <th className="py-3 px-4">Estado IA</th>
                <th className="py-3 px-4 text-right">Tokens IA</th>
                <th className="py-3 px-4 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredDocs.map((d) => (
                <tr key={d.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4">
                    <div className="font-semibold text-slate-900">{d.file_name}</div>
                    <div className="text-[11px] text-slate-500 font-mono mt-0.5">
                      v{d.version} · {d.page_count ? `${d.page_count} pág/hojas · ` : ''}
                      SHA {d.sha256_hash.slice(0, 10)} · {d.uploaded_by}
                    </div>
                  </td>
                  <td className="py-3 px-4 text-slate-700">{d.brand_name || 'Multimarca / Auto'}</td>
                  <td className="py-3 px-4">
                    <div className="text-slate-800">{DOC_TYPE_LABELS[d.doc_type] || d.doc_type}</div>
                    {d.circular_number && <div className="text-[11px] text-slate-500 font-mono">Circ. {d.circular_number}</div>}
                  </td>
                  <td className="py-3 px-4 font-mono tabular-nums text-slate-600">
                    <div>Emisión: {d.issue_date ? formatDateAR(d.issue_date) : 'Pendiente'}</div>
                    <div>
                      Vig.: {d.valid_from ? formatDateAR(d.valid_from) : '-'} / {d.valid_until ? formatDateAR(d.valid_until) : '-'}
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <StatusLabel status={d.processing_status} />
                    {d.error_message && <div className="text-[11px] text-red-600 mt-1 max-w-[200px] truncate">{d.error_message}</div>}
                  </td>
                  <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                    {new Intl.NumberFormat('es-AR').format(d.ai_tokens_used || 0)}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={processingId === d.id}
                        onClick={() => handleProcessAi(d, false)}
                        className="px-2.5 py-1.5 bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-[11px] font-semibold rounded-md inline-flex items-center gap-1 whitespace-nowrap"
                      >
                        <Cpu className={`w-3.5 h-3.5 ${processingId === d.id ? 'animate-spin' : ''}`} />
                        <span>{processingId === d.id ? 'Analizando...' : d.processing_status === 'procesado' ? 'Generar propuesta' : 'Analizar con IA'}</span>
                      </button>
                      {d.processing_status === 'procesado' && (
                        <>
                          <button
                            type="button"
                            onClick={() => setPreviewDoc(d)}
                            className="px-2 py-1.5 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-[11px] rounded-md"
                          >
                            Ver JSON
                          </button>
                          <button
                            type="button"
                            disabled={processingId === d.id}
                            onClick={() => handleProcessAi(d, true)}
                            title="Reprocesar con Gemini"
                            className="p-1.5 text-slate-600 hover:bg-slate-100 rounded"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => downloadAuthenticatedFile(`/api/documents/${d.id}/download`, d.file_name)}
                        title="Descargar archivo original"
                        className="p-1.5 text-slate-600 hover:bg-slate-100 rounded"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      {confirmDeleteId === d.id ? (
                        <button
                          type="button"
                          onClick={() => handleDelete(d.id)}
                          className="px-2 py-1 text-[11px] font-semibold bg-red-600 text-white rounded"
                        >
                          Confirmar
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(d.id)}
                          title="Eliminar documento"
                          className="p-1.5 text-red-600 hover:bg-red-50 rounded"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Modal de inspección de extracción cruda */}
      {previewDoc && (
        <div className="fixed inset-0 bg-slate-900/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-3xl w-full max-h-[85vh] flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Resultado estructurado IA: {previewDoc.file_name}</h3>
                <p className="text-xs text-slate-500">
                  {previewDoc.raw_extracted_json?.document_meta?.summary || 'Extracción JSON validada'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                className="px-3 py-1.5 text-xs font-medium border border-slate-300 rounded-lg hover:bg-slate-50"
              >
                Cerrar
              </button>
            </div>
            <pre className="p-5 text-xs font-mono overflow-auto bg-slate-950 text-slate-100 rounded-b-xl">
              {JSON.stringify(previewDoc.raw_extracted_json, null, 2)}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
