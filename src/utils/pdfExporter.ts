import { jsPDF } from 'jspdf';
import { formatARS, formatDateAR } from '../../shared/calculator';
import type {
  AppSettings,
  Brand,
  CommercialModality,
  DocumentRecord,
  PlateTemplate,
  Vehicle,
} from '../types';

async function loadImageAsDataUrl(url: string | null | undefined): Promise<string | null> {
  if (!url) return null;
  if (url.startsWith('data:image/')) return url;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [30, 41, 59];
  return [
    parseInt(clean.slice(0, 2), 16) || 30,
    parseInt(clean.slice(2, 4), 16) || 41,
    parseInt(clean.slice(4, 6), 16) || 59,
  ];
}

function drawPlatePage(
  doc: jsPDF,
  params: {
    vehicle: Vehicle;
    modality: CommercialModality;
    brand: Brand;
    template: PlateTemplate;
    settings: AppSettings;
    vehicleImgData: string | null;
    brandLogoData: string | null;
    naveLogoData: string | null;
    sourceDocs: DocumentRecord[];
  }
) {
  const { vehicle, modality, brand, template, settings, vehicleImgData, brandLogoData, naveLogoData, sourceDocs } = params;
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentW = pageW - margin * 2;
  const [pr, pg, pb] = hexToRgb(template.config.primaryColor || brand.primary_color || '#1E293B');
  const isPublic = template.scope === 'publico';

  // Encabezado institucional
  doc.setFillColor(pr, pg, pb);
  doc.rect(0, 0, pageW, 24, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(`${brand.name.toUpperCase()} · ${vehicle.model}`, margin, 11);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`${vehicle.version} · ${modality.modality_name}${modality.plan_name ? ` (${modality.plan_name})` : ''}`, margin, 18);

  if (template.config.showNaveLogo) {
    if (naveLogoData) {
      try {
        doc.addImage(naveLogoData, 'PNG', pageW - margin - 26, 4, 24, 15, undefined, 'FAST');
      } catch {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.text(settings.company_name || 'NAVE.Plan', pageW - margin, 13, { align: 'right' });
      }
    } else {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text(settings.company_name || 'NAVE.Plan', pageW - margin, 13, { align: 'right' });
    }
  }

  let y = 30;

  // Bloque superior: Fotografía + KPIs principales
  const photoW = 78;
  const photoH = 48;
  if (vehicleImgData) {
    doc.setDrawColor(226, 232, 240);
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(margin, y, photoW, photoH, 2, 2, 'FD');
    try {
      doc.addImage(vehicleImgData, 'JPEG', margin + 2, y + 2, photoW - 4, photoH - 4, undefined, 'FAST');
    } catch {
      // Fallback silencioso
    }
  } else {
    doc.setDrawColor(203, 213, 225);
    doc.setFillColor(248, 250, 252);
    doc.roundedRect(margin, y, photoW, photoH, 2, 2, 'FD');
    doc.setTextColor(100, 116, 139);
    doc.setFontSize(8.5);
    doc.text('Fotografía oficial pendiente', margin + photoW / 2, y + photoH / 2, { align: 'center' });
  }

  if (brandLogoData && template.config.showBrandLogo) {
    try {
      doc.addImage(brandLogoData, 'PNG', margin + 2, y + 2, 14, 10, undefined, 'FAST');
    } catch {
      // ignorar
    }
  }

  // Caja resumen económico a la derecha de la foto
  const boxX = margin + photoW + 6;
  const boxW = contentW - photoW - 6;
  doc.setDrawColor(226, 232, 240);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(boxX, y, boxW, photoH, 2, 2, 'FD');

  const kpis: Array<[string, string]> = [
    ['Precio de lista / Valor móvil', formatARS(modality.list_price ?? modality.mobile_value)],
    ['Tipo de plan / Cuotas', `${modality.plan_type || 'Pendiente de completar'} · ${modality.total_installments ? `${modality.total_installments} cuotas` : 'Pendiente'}`],
    ['Cuota pura', formatARS(modality.pure_installment)],
    ['Primera cuota / Suscripción', formatARS(modality.first_installment)],
    ['Precio contado / Promocional', modality.promo_price ? formatARS(modality.promo_price) : modality.cash_price ? formatARS(modality.cash_price) : 'Pendiente de completar'],
  ];

  let ky = y + 8;
  for (const [kLabel, kVal] of kpis) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(kLabel, boxX + 4, ky);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text(kVal, boxX + boxW - 4, ky, { align: 'right' });
    ky += 8.8;
  }

  y += photoH + 8;

  // Bloque condiciones comerciales, adjudicación y ficha
  const sections: Array<{ title: string; rows: Array<[string, string]> }> = [
    {
      title: 'Condiciones de Adjudicación, Entrega y Financiación',
      rows: [
        ['Entrega pactada', modality.agreed_delivery || 'Pendiente de completar'],
        ['Condiciones de adjudicación', modality.adjudication_conditions || 'Pendiente de completar'],
        ['Licitación mínima', modality.min_bid || 'Pendiente de completar'],
        ['Anticipo / Integración mínima', modality.down_payment ? formatARS(modality.down_payment) : modality.min_integration || 'Pendiente de completar'],
        ['Derecho de suscripción / Adjudicación', `${modality.subscription_fee ? formatARS(modality.subscription_fee) : 'Pendiente'} / ${modality.adjudication_fee ? formatARS(modality.adjudication_fee) : 'Pendiente'}`],
        ['Requisitos de retiro', modality.withdrawal_requirements || 'Pendiente de completar'],
      ],
    },
    {
      title: 'Bonificaciones, Gastos y Ficha Técnica',
      rows: [
        ['Bonificaciones especiales', modality.special_bonuses || modality.discounts || 'Pendiente de completar'],
        ['Gastos administrativos / Entrega', `${modality.admin_fees ? formatARS(modality.admin_fees) : 'Pendiente'} / ${modality.delivery_fees ? formatARS(modality.delivery_fees) : 'Pendiente'}`],
        ['Patentamiento / Reserva', `${modality.registration_fees ? formatARS(modality.registration_fees) : 'Pendiente'} / ${modality.reservation_amount ? formatARS(modality.reservation_amount) : 'Pendiente'}`],
        ['Motor / Transmisión / Combustible', [vehicle.engine, vehicle.transmission, vehicle.fuel].filter(Boolean).join(' · ') || 'Pendiente de completar'],
        ['Equipamiento destacado', vehicle.highlights?.length ? vehicle.highlights.join(' · ') : 'Pendiente de completar'],
      ],
    },
  ];

  // Campos personalizados respetando scope público vs interno
  const customEntries = Object.entries(modality.custom_fields || {}).filter(
    ([, v]) => v && (isPublic ? v.scope === 'publico' : true)
  );
  if (customEntries.length > 0) {
    sections.push({
      title: 'Condiciones Adicionales',
      rows: customEntries.map(([k, v]) => [v.label || k, String(v.value ?? 'Pendiente de completar')]),
    });
  }

  for (const sec of sections) {
    if (y > pageH - 42) {
      doc.addPage();
      y = 18;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(pr, pg, pb);
    doc.text(sec.title, margin, y);
    y += 2;
    doc.setDrawColor(203, 213, 225);
    doc.line(margin, y, pageW - margin, y);
    y += 5;

    for (const [label, value] of sec.rows) {
      const wrapped = doc.splitTextToSize(value, contentW - 58);
      const rowH = Math.max(5.5, wrapped.length * 4.2 + 1.5);
      if (y + rowH > pageH - 28) {
        doc.addPage();
        y = 18;
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(71, 85, 105);
      doc.text(label, margin, y);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(15, 23, 42);
      doc.text(wrapped, margin + 56, y);
      y += rowH;
    }
    y += 4;
  }

  // Tabla de detalle de cuotas (paginación automática si es extensa)
  if (modality.installment_schedule && modality.installment_schedule.length > 0) {
    if (y > pageH - 45) {
      doc.addPage();
      y = 18;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(pr, pg, pb);
    doc.text('Detalle de Cuotas por Tramo', margin, y);
    y += 4;

    const cols = ['Tramo', 'Alícuota', 'Gs. Adm.', 'Der. Susc.', 'Seg. Vida', 'Diferim.', 'Total Cuota'];
    const colWidths = [24, 26, 24, 24, 24, 26, contentW - 148];

    const drawHeader = () => {
      doc.setFillColor(241, 245, 249);
      doc.rect(margin, y, contentW, 6.5, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(51, 65, 85);
      let cx = margin + 2;
      cols.forEach((c, idx) => {
        doc.text(c, cx, y + 4.3);
        cx += colWidths[idx];
      });
      y += 7;
    };

    drawHeader();

    for (const row of modality.installment_schedule) {
      if (y > pageH - 24) {
        doc.addPage();
        y = 18;
        drawHeader();
      }
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(15, 23, 42);
      const cells = [
        row.range_label,
        row.pure_installment ? formatARS(row.pure_installment) : '-',
        row.admin_fee ? formatARS(row.admin_fee) : '-',
        row.subscription_fee_prorated ? formatARS(row.subscription_fee_prorated) : '-',
        row.life_insurance ? formatARS(row.life_insurance) : '-',
        row.deferment_amount ? formatARS(row.deferment_amount) : row.recovery_amount ? formatARS(row.recovery_amount) : '-',
        row.total_installment ? formatARS(row.total_installment) : '-',
      ];
      let cx = margin + 2;
      cells.forEach((cell, idx) => {
        doc.text(String(cell).slice(0, 18), cx, y + 3.8);
        cx += colWidths[idx];
      });
      doc.setDrawColor(241, 245, 249);
      doc.line(margin, y + 5.2, pageW - margin, y + 5.2);
      y += 5.5;
    }
    y += 5;
  }

  // Vigencia, notas legales y pie
  if (y > pageH - 30) {
    doc.addPage();
    y = 18;
  }
  doc.setDrawColor(226, 232, 240);
  doc.line(margin, y, pageW - margin, y);
  y += 4.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(100, 116, 139);
  const legalParts = [
    `Vigencia: ${modality.valid_from ? formatDateAR(modality.valid_from) : 'Pendiente'} al ${modality.valid_until ? formatDateAR(modality.valid_until) : 'Sin vencimiento'}`,
    `Última actualización: ${formatDateAR(modality.updated_at)}`,
    modality.restrictions ? `Restricciones: ${modality.restrictions}` : null,
    modality.notes ? `Notas: ${modality.notes}` : null,
    template.config.footerText,
  ].filter(Boolean);

  if (!isPublic && template.config.showDocumentRefs && sourceDocs.length > 0) {
    legalParts.push(
      `Fuentes documentales: ${sourceDocs.map((d) => `${d.file_name}${d.circular_number ? ` (Circ. ${d.circular_number})` : ''}`).join(' · ')}`
    );
  }

  const legalLines = doc.splitTextToSize(legalParts.join(' | '), contentW);
  doc.text(legalLines, margin, y);
}

export async function exportSinglePlatePdf(params: {
  vehicle: Vehicle;
  modality: CommercialModality;
  brand: Brand;
  template: PlateTemplate;
  settings: AppSettings;
  sourceDocs?: DocumentRecord[];
}): Promise<void> {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const [vehicleImgData, brandLogoData, naveLogoData] = await Promise.all([
    loadImageAsDataUrl(params.vehicle.primary_image_url),
    loadImageAsDataUrl(params.brand.logo_url),
    loadImageAsDataUrl(params.settings.logo_url),
  ]);

  drawPlatePage(doc, {
    ...params,
    vehicleImgData,
    brandLogoData,
    naveLogoData,
    sourceDocs: params.sourceDocs || [],
  });

  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `NAVE.Plan · ${params.brand.name} · Página ${i} de ${totalPages}`,
      doc.internal.pageSize.getWidth() / 2,
      doc.internal.pageSize.getHeight() - 6,
      { align: 'center' }
    );
  }

  const fileName = `${params.brand.slug}_${params.vehicle.model}_${params.vehicle.version}_${params.modality.modality_name}.pdf`
    .replace(/\s+/g, '_')
    .toLowerCase();
  doc.save(fileName);
}

export async function generateBrandCatalogPdf(params: {
  brand: Brand;
  items: Array<{ vehicle: Vehicle; modality: CommercialModality }>;
  template: PlateTemplate;
  settings: AppSettings;
  orientation: 'portrait' | 'landscape';
  title: string;
  includeCover: boolean;
  includeIndex: boolean;
  includeGeneralConditions: boolean;
  includeDocRefs: boolean;
  sourceDocs: DocumentRecord[];
}): Promise<{ blob: Blob; pageCount: number }> {
  const doc = new jsPDF({ orientation: params.orientation, unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const [pr, pg, pb] = hexToRgb(params.brand.primary_color || params.settings.primary_color || '#1D4ED8');

  const [brandLogoData, naveLogoData] = await Promise.all([
    loadImageAsDataUrl(params.brand.logo_url),
    loadImageAsDataUrl(params.settings.logo_url),
  ]);

  let hasFirstPageBeenUsed = false;

  // 1. Portada institucional
  if (params.includeCover) {
    hasFirstPageBeenUsed = true;
    doc.setFillColor(pr, pg, pb);
    doc.rect(0, 0, pageW, pageH * 0.42, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text(params.settings.company_name || 'NAVE.Plan', 20, 22);

    doc.setFontSize(28);
    doc.text(params.brand.name.toUpperCase(), 20, 48);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(16);
    doc.text(params.title, 20, 62);

    if (brandLogoData) {
      try {
        doc.addImage(brandLogoData, 'PNG', pageW - 55, 20, 35, 25, undefined, 'FAST');
      } catch {
        // ignorar
      }
    }
    if (naveLogoData) {
      try {
        doc.addImage(naveLogoData, 'PNG', 20, pageH - 42, 34, 20, undefined, 'FAST');
      } catch {
        // ignorar
      }
    }

    doc.setTextColor(15, 23, 42);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text(`Fecha de actualización: ${formatDateAR(new Date())}`, 20, pageH * 0.54);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(71, 85, 105);
    doc.text(`Unidades y modalidades incluidas: ${params.items.length}`, 20, pageH * 0.59);
    doc.text(`Ámbito de plantilla: ${params.template.scope === 'publico' ? 'Publicidad Pública' : 'Uso Interno Comercial'}`, 20, pageH * 0.64);
  }

  // 2. Índice opcional (reservamos página y completamos luego con los números de página reales)
  let indexPageNumber: number | null = null;
  if (params.includeIndex) {
    if (hasFirstPageBeenUsed) doc.addPage();
    hasFirstPageBeenUsed = true;
    indexPageNumber = doc.getNumberOfPages();
  }

  // 3. Placas de vehículos
  const indexEntries: Array<{ label: string; price: string; page: number }> = [];
  for (const entry of params.items) {
    if (hasFirstPageBeenUsed) doc.addPage();
    hasFirstPageBeenUsed = true;
    const startPage = doc.getNumberOfPages();
    indexEntries.push({
      label: `${entry.vehicle.model} ${entry.vehicle.version} · ${entry.modality.modality_name}`,
      price: formatARS(entry.modality.list_price ?? entry.modality.mobile_value),
      page: startPage,
    });

    const vehicleImgData = await loadImageAsDataUrl(entry.vehicle.primary_image_url);
    drawPlatePage(doc, {
      vehicle: entry.vehicle,
      modality: entry.modality,
      brand: params.brand,
      template: params.template,
      settings: params.settings,
      vehicleImgData,
      brandLogoData,
      naveLogoData,
      sourceDocs: params.includeDocRefs ? params.sourceDocs : [],
    });
  }

  // Completar índice si fue solicitado
  if (indexPageNumber !== null) {
    doc.setPage(indexPageNumber);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.setTextColor(pr, pg, pb);
    doc.text('Índice de Vehículos y Planes', 16, 22);
    doc.setDrawColor(203, 213, 225);
    doc.line(16, 25, pageW - 16, 25);

    let iy = 34;
    for (const row of indexEntries) {
      if (iy > pageH - 22) break;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9.5);
      doc.setTextColor(15, 23, 42);
      doc.text(row.label.slice(0, 75), 16, iy);
      doc.setFont('helvetica', 'bold');
      doc.text(`${row.price}  ·  Pág. ${row.page}`, pageW - 16, iy, { align: 'right' });
      doc.setDrawColor(241, 245, 249);
      doc.line(16, iy + 2, pageW - 16, iy + 2);
      iy += 7;
    }
  }

  // 4. Condiciones generales y referencias documentales
  if (params.includeGeneralConditions) {
    doc.addPage();
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(pr, pg, pb);
    doc.text('Condiciones Generales y Respaldo Documental', 16, 22);
    doc.setDrawColor(203, 213, 225);
    doc.line(16, 25, pageW - 16, 25);

    let cy = 34;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(51, 65, 85);
    const generalNotes = [
      'Los valores informados corresponden a la documentación comercial vigente registrada en NAVE.Plan.',
      'La ausencia de un dato indica que se encuentra pendiente de completar o confirmación documental.',
      'Las cuotas y valores móviles se encuentran sujetos a las variaciones de lista oficial de cada terminal automotriz.',
    ];
    for (const n of generalNotes) {
      const wrapped = doc.splitTextToSize(`• ${n}`, pageW - 32);
      doc.text(wrapped, 16, cy);
      cy += wrapped.length * 5 + 3;
    }

    if (params.includeDocRefs && params.sourceDocs.length > 0 && params.template.scope !== 'publico') {
      cy += 6;
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(15, 23, 42);
      doc.text('Documentación de respaldo utilizada:', 16, cy);
      cy += 6;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      for (const d of params.sourceDocs) {
        doc.text(
          `- ${d.file_name} · Tipo: ${d.doc_type}${d.circular_number ? ` · Circular ${d.circular_number}` : ''}${d.issue_date ? ` · Fecha: ${formatDateAR(d.issue_date)}` : ''}`,
          16,
          cy
        );
        cy += 5.5;
      }
    }
  }

  // Numeración de páginas
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    if (params.includeCover && i === 1) continue;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `${params.settings.company_name || 'NAVE.Plan'} · ${params.brand.name} · Catálogo Comercial`,
      14,
      pageH - 7
    );
    doc.text(`Página ${i} de ${totalPages}`, pageW - 14, pageH - 7, { align: 'right' });
  }

  const blob = doc.output('blob');
  return { blob, pageCount: totalPages };
}
