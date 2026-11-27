import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Clock,
  FileWarning,
  Globe,
  Loader2,
  XCircle,
} from 'lucide-react';
import React from 'react';

const STATUS_MAP: Record<
  string,
  { label: string; colorClass: string; icon: React.ComponentType<{ className?: string }> }
> = {
  borrador: { label: 'Borrador', colorClass: 'text-slate-600', icon: Clock },
  informacion_incompleta: { label: 'Información incompleta', colorClass: 'text-amber-700', icon: FileWarning },
  pendiente_revision: { label: 'Pendiente de revisión', colorClass: 'text-amber-700', icon: Clock },
  conflicto_documental: { label: 'Conflicto documental', colorClass: 'text-red-700', icon: AlertTriangle },
  validado: { label: 'Validado', colorClass: 'text-emerald-700', icon: CheckCircle2 },
  publicado: { label: 'Publicado', colorClass: 'text-blue-700', icon: Globe },
  desactualizado: { label: 'Desactualizado', colorClass: 'text-amber-700', icon: AlertTriangle },
  vencido: { label: 'Vencido', colorClass: 'text-red-700', icon: XCircle },
  archivado: { label: 'Archivado', colorClass: 'text-slate-500', icon: Archive },
  pendiente: { label: 'Pendiente', colorClass: 'text-amber-700', icon: Clock },
  procesando: { label: 'Procesando', colorClass: 'text-blue-700', icon: Loader2 },
  procesado: { label: 'Procesado', colorClass: 'text-emerald-700', icon: CheckCircle2 },
  error: { label: 'Error', colorClass: 'text-red-700', icon: XCircle },
  revision_requerida: { label: 'Revisión requerida', colorClass: 'text-amber-700', icon: AlertTriangle },
  aprobado: { label: 'Aprobado', colorClass: 'text-emerald-700', icon: CheckCircle2 },
  rechazado: { label: 'Rechazado', colorClass: 'text-red-700', icon: XCircle },
  editado: { label: 'Editado y aprobado', colorClass: 'text-blue-700', icon: CheckCircle2 },
  parcial: { label: 'Aprobación parcial', colorClass: 'text-amber-700', icon: Clock },
};

export function StatusLabel({ status }: { status: string }) {
  const cfg = STATUS_MAP[status] || { label: status, colorClass: 'text-slate-600', icon: Clock };
  const Icon = cfg.icon;
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap ${cfg.colorClass}`}>
      <Icon className={`w-3.5 h-3.5 shrink-0 ${status === 'procesando' ? 'animate-spin' : ''}`} />
      <span>{cfg.label}</span>
    </span>
  );
}
