import { AlertTriangle, Car } from 'lucide-react';
import React from 'react';
import { formatARS, formatDateAR } from '../../shared/calculator';
import type {
  AppSettings,
  Brand,
  CommercialModality,
  DocumentRecord,
  PlateBlockConfig,
  PlateTemplate,
  Vehicle,
} from '../types';

interface PlateRendererProps {
  vehicle: Vehicle;
  modality: CommercialModality;
  brand: Brand;
  template: PlateTemplate;
  settings: AppSettings;
  sourceDocs?: DocumentRecord[];
}

export const PlateRenderer = React.forwardRef<HTMLDivElement, PlateRendererProps>(
  ({ vehicle, modality, brand, template, settings, sourceDocs = [] }, ref) => {
    const cfg = template.config;
    const isPublic = template.scope === 'publico';
    const orderedBlocks = [...(template.blocks || [])]
      .filter((b) => b.visible)
      .sort((a, b) => a.order - b.order);

    const customEntries = Object.entries(modality.custom_fields || {}).filter(
      ([, v]) => v && (isPublic ? v.scope === 'publico' : true)
    );

    const renderBlock = (blk: PlateBlockConfig) => {
      switch (blk.type) {
        case 'header':
          return (
            <div
              key={blk.id}
              className="px-6 py-4 flex items-center justify-between gap-4"
              style={{ backgroundColor: cfg.primaryColor, color: cfg.accentTextColor }}
            >
              <div className="min-w-0">
                <div className="text-[11px] opacity-85 font-medium">{cfg.headerText || settings.company_name}</div>
                <h2 className="text-xl font-bold leading-tight truncate">
                  {brand.name} · {vehicle.model}
                </h2>
                <div className="text-xs opacity-90 truncate">
                  {vehicle.version} · {modality.modality_name}
                  {modality.plan_name ? ` (${modality.plan_name})` : ''}
                </div>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                {cfg.showBrandLogo && brand.logo_url && (
                  <img
                    src={brand.logo_url}
                    alt={brand.name}
                    className="h-10 w-auto object-contain bg-white/95 rounded p-1"
                  />
                )}
                {cfg.showNaveLogo && (
                  settings.logo_url ? (
                    <img
                      src={settings.logo_url}
                      alt={settings.company_name}
                      className="h-10 w-auto object-contain bg-white/95 rounded p-1"
                    />
                  ) : (
                    <span className="text-sm font-bold tracking-tight">{settings.company_name}</span>
                  )
                )}
              </div>
            </div>
          );

        case 'hero_photo': {
          const isSide = cfg.photoPosition === 'left' || cfg.photoPosition === 'right';
          return (
            <div
              key={blk.id}
              className={`flex gap-4 items-center ${
                cfg.photoPosition === 'right' ? 'flex-row-reverse' : isSide ? 'flex-row' : 'flex-col'
              }`}
            >
              <div
                className={`${isSide ? 'w-1/2' : 'w-full'} bg-slate-50 border border-slate-200 rounded-lg flex items-center justify-center overflow-hidden p-3`}
                style={{ height: `${cfg.photoHeightPx || 200}px` }}
              >
                {vehicle.primary_image_url ? (
                  <img
                    src={vehicle.primary_image_url}
                    alt={`${vehicle.model} ${vehicle.version}`}
                    referrerPolicy="no-referrer"
                    className="max-h-full max-w-full object-contain"
                  />
                ) : (
                  <div className="text-center text-amber-700 space-y-1">
                    <Car className="w-8 h-8 mx-auto opacity-50" />
                    <div className="text-xs font-medium flex items-center gap-1 justify-center">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>Sin fotografía oficial asociada</span>
                    </div>
                  </div>
                )}
              </div>

              {isSide && (
                <div className="w-1/2 space-y-2 text-xs">
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                    <div className="text-slate-500">Valor del vehículo</div>
                    <div className="text-lg font-bold font-mono tabular-nums text-slate-900">
                      {formatARS(modality.list_price ?? modality.mobile_value)}
                    </div>
                  </div>
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg">
                    <div className="text-slate-500">Primera cuota / Suscripción</div>
                    <div className="text-lg font-bold font-mono tabular-nums" style={{ color: cfg.primaryColor }}>
                      {formatARS(modality.first_installment)}
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        }

        case 'price_summary':
          return (
            <div key={blk.id} className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-[11px] text-slate-500">Precio lista / Valor móvil</div>
                <div className="text-sm font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                  {formatARS(modality.list_price ?? modality.mobile_value)}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-[11px] text-slate-500">Modalidad / Cuotas</div>
                <div className="text-sm font-bold text-slate-900 mt-0.5">
                  {modality.plan_type || 'Pendiente'} · {modality.total_installments ? `${modality.total_installments}c` : '-'}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                <div className="text-[11px] text-slate-500">Cuota pura</div>
                <div className="text-sm font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                  {formatARS(modality.pure_installment)}
                </div>
              </div>
              <div className="p-3 rounded-lg border border-slate-200" style={{ backgroundColor: `${cfg.primaryColor}10` }}>
                <div className="text-[11px] text-slate-600">Cuota 1 / Suscripción</div>
                <div className="text-sm font-bold font-mono tabular-nums mt-0.5" style={{ color: cfg.primaryColor }}>
                  {formatARS(modality.first_installment)}
                </div>
              </div>
            </div>
          );

        case 'installment_schedule':
          if (!modality.installment_schedule || modality.installment_schedule.length === 0) {
            return (
              <div key={blk.id} className="p-3 rounded-lg border border-slate-200 text-xs text-slate-500">
                Detalle de cuotas por tramo: Pendiente de completar
              </div>
            );
          }
          return (
            <div key={blk.id} className="border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-3 py-2 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-800">
                Detalle de Cuotas por Tramo
              </div>
              <table className="w-full text-left text-[11px]">
                <thead className="bg-slate-50/60 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th className="py-1.5 px-2.5">Tramo</th>
                    <th className="py-1.5 px-2.5 text-right">Alícuota</th>
                    <th className="py-1.5 px-2.5 text-right">Gastos Adm.</th>
                    <th className="py-1.5 px-2.5 text-right">Der. Susc.</th>
                    <th className="py-1.5 px-2.5 text-right">Total Cuota</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                  {modality.installment_schedule.slice(0, 8).map((row, idx) => (
                    <tr key={idx}>
                      <td className="py-1.5 px-2.5 font-sans font-medium text-slate-800">{row.range_label}</td>
                      <td className="py-1.5 px-2.5 text-right">{row.pure_installment ? formatARS(row.pure_installment) : '-'}</td>
                      <td className="py-1.5 px-2.5 text-right">{row.admin_fee ? formatARS(row.admin_fee) : '-'}</td>
                      <td className="py-1.5 px-2.5 text-right">{row.subscription_fee_prorated ? formatARS(row.subscription_fee_prorated) : '-'}</td>
                      <td className="py-1.5 px-2.5 text-right font-semibold text-slate-900">
                        {row.total_installment ? formatARS(row.total_installment) : '-'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );

        case 'adjudication_delivery':
          return (
            <div key={blk.id} className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs p-3.5 rounded-lg bg-slate-50 border border-slate-200">
              <div>
                <span className="text-slate-500 block">Entrega pactada</span>
                <span className="font-semibold text-slate-900">{modality.agreed_delivery || 'Pendiente de completar'}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Licitación mínima</span>
                <span className="font-semibold text-slate-900">{modality.min_bid || 'Pendiente de completar'}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Condiciones de adjudicación</span>
                <span className="text-slate-800">{modality.adjudication_conditions || 'Pendiente de completar'}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Requisitos de retiro / Anticipo</span>
                <span className="text-slate-800">
                  {modality.withdrawal_requirements || (modality.down_payment ? formatARS(modality.down_payment) : 'Pendiente de completar')}
                </span>
              </div>
            </div>
          );

        case 'highlights_specs':
          return (
            <div key={blk.id} className="p-3.5 rounded-lg border border-slate-200 text-xs space-y-1.5">
              <div className="font-semibold text-slate-900">Ficha y Equipamiento Destacado</div>
              <div className="text-slate-600">
                {[vehicle.engine, vehicle.transmission, vehicle.fuel, vehicle.segment].filter(Boolean).join(' · ') ||
                  'Especificaciones técnicas pendientes de completar'}
              </div>
              {vehicle.highlights && vehicle.highlights.length > 0 && (
                <div className="text-slate-700 pt-1">{vehicle.highlights.join(' · ')}</div>
              )}
              {customEntries.length > 0 && (
                <div className="pt-2 mt-2 border-t border-slate-100 grid grid-cols-2 gap-2">
                  {customEntries.map(([k, v]) => (
                    <div key={k}>
                      <span className="text-slate-500">{v.label || k}: </span>
                      <span className="font-medium text-slate-900">{String(v.value ?? 'Pendiente')}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );

        case 'bonuses_fees':
          return (
            <div key={blk.id} className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs p-3.5 rounded-lg border border-slate-200">
              <div>
                <span className="text-slate-500 block">Bonificaciones</span>
                <span className="font-medium text-slate-900">{modality.special_bonuses || modality.discounts || 'Sin bonificaciones registradas'}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Gastos adm. / Entrega</span>
                <span className="font-mono tabular-nums text-slate-900">
                  {modality.admin_fees ? formatARS(modality.admin_fees) : '-'} / {modality.delivery_fees ? formatARS(modality.delivery_fees) : '-'}
                </span>
              </div>
              <div>
                <span className="text-slate-500 block">Derecho suscripción</span>
                <span className="font-mono tabular-nums text-slate-900">
                  {modality.subscription_fee ? formatARS(modality.subscription_fee) : 'Pendiente'}
                </span>
              </div>
            </div>
          );

        case 'legal_validity':
          return (
            <div key={blk.id} className="pt-3 border-t border-slate-200 text-[11px] text-slate-500 space-y-1">
              <div className="flex flex-wrap justify-between gap-2">
                <span>
                  Vigencia: {modality.valid_from ? formatDateAR(modality.valid_from) : 'Pendiente'} al{' '}
                  {modality.valid_until ? formatDateAR(modality.valid_until) : 'Sin vencimiento'}
                </span>
                <span className="font-mono">Actualización: {formatDateAR(modality.updated_at)}</span>
              </div>
              {modality.restrictions && <div>Restricciones: {modality.restrictions}</div>}
              {modality.notes && <div>Notas: {modality.notes}</div>}
              <div>{cfg.footerText}</div>
            </div>
          );

        case 'document_refs':
          if (isPublic || !cfg.showDocumentRefs) return null;
          return (
            <div key={blk.id} className="p-2.5 rounded bg-slate-100 text-[10px] text-slate-600 font-mono">
              Respaldo interno:{' '}
              {sourceDocs.length > 0
                ? sourceDocs.map((d) => `${d.file_name}${d.circular_number ? ` (${d.circular_number})` : ''}`).join(' · ')
                : 'Registro validado'}
            </div>
          );

        default:
          return null;
      }
    };

    return (
      <div
        ref={ref}
        className="border border-slate-200 rounded-xl overflow-hidden shadow-sm"
        style={{
          backgroundColor: cfg.backgroundColor || '#FFFFFF',
          color: cfg.textColor || '#0F172A',
          fontFamily: cfg.fontFamily || 'Plus Jakarta Sans',
          fontSize: `${cfg.baseFontSize || 12}px`,
        }}
      >
        {orderedBlocks.filter((b) => b.type === 'header').map(renderBlock)}
        <div className="space-y-4" style={{ padding: `${cfg.paddingPx || 24}px` }}>
          {orderedBlocks.filter((b) => b.type !== 'header').map(renderBlock)}
        </div>
      </div>
    );
  }
);
