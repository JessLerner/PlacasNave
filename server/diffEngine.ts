import { evaluateFormula } from '../shared/calculator';
import type { ChangeItem, ChangeProposal, CommercialModality, DocumentRecord, Vehicle } from '../src/types';
import type { DocumentExtractionResult, ExtractedModalityItem } from './ai';
import {
  addAuditLog,
  addProvenance,
  createBrand,
  createProposal,
  findBrandByName,
  getBrandById,
  getModalityById,
  getVehicleById,
  listFormulas,
  listVehicles,
  updateBrand,
  updateChangeItemStatus,
  updateProposalStatus,
  upsertModality,
  upsertVehicle,
} from './db';

const FIELD_LABELS: Record<string, string> = {
  model: 'Modelo',
  version: 'Versión',
  year_line: 'Año / Línea',
  model_code: 'Código de modelo',
  commercial_code: 'Código comercial',
  engine: 'Motorización',
  transmission: 'Transmisión',
  fuel: 'Combustible',
  segment: 'Segmento',
  modality_name: 'Modalidad comercial',
  plan_name: 'Nombre del plan',
  plan_type: 'Tipo de plan',
  total_installments: 'Cantidad total de cuotas',
  list_price: 'Precio de lista',
  mobile_value: 'Valor móvil',
  cash_price: 'Precio de contado',
  promo_price: 'Precio promocional',
  discounts: 'Bonificaciones / Descuentos',
  admin_fees: 'Gastos administrativos',
  delivery_fees: 'Gastos de entrega',
  registration_fees: 'Gastos de patentamiento',
  reservation_amount: 'Reserva',
  down_payment: 'Anticipo',
  min_integration: 'Integración mínima',
  financed_amount: 'Monto financiado',
  financed_pct: 'Porcentaje financiado',
  pure_installment: 'Cuota pura',
  first_installment: 'Primera cuota',
  promo_installments: 'Cuotas promocionales',
  later_installments: 'Cuotas posteriores',
  extraordinary_installments: 'Cuotas extraordinarias',
  subscription_fee: 'Derecho de suscripción',
  adjudication_fee: 'Derecho de adjudicación',
  min_bid: 'Licitación mínima',
  agreed_delivery: 'Entrega pactada',
  delivery_installment: 'Cuota de entrega',
  adjudication_conditions: 'Condiciones de adjudicación',
  withdrawal_requirements: 'Requisitos de retiro',
  model_change_rules: 'Cambio de modelo',
  version_differences: 'Diferencias de versión',
  special_bonuses: 'Bonificaciones especiales',
  restrictions: 'Restricciones',
  particular_conditions: 'Condiciones particulares',
  valid_from: 'Vigencia desde',
  valid_until: 'Vigencia hasta',
  notes: 'Observaciones / Notas al pie',
  installment_schedule: 'Tabla de detalle de cuotas',
};

const COMPARABLE_MODALITY_FIELDS: Array<keyof CommercialModality> = [
  'plan_name',
  'plan_type',
  'total_installments',
  'list_price',
  'mobile_value',
  'cash_price',
  'promo_price',
  'discounts',
  'admin_fees',
  'delivery_fees',
  'registration_fees',
  'reservation_amount',
  'down_payment',
  'min_integration',
  'financed_amount',
  'financed_pct',
  'pure_installment',
  'first_installment',
  'promo_installments',
  'later_installments',
  'extraordinary_installments',
  'subscription_fee',
  'adjudication_fee',
  'min_bid',
  'agreed_delivery',
  'delivery_installment',
  'adjudication_conditions',
  'withdrawal_requirements',
  'model_change_rules',
  'version_differences',
  'special_bonuses',
  'restrictions',
  'particular_conditions',
  'valid_from',
  'valid_until',
  'notes',
];

function isNumericField(key: string): boolean {
  return [
    'total_installments',
    'list_price',
    'mobile_value',
    'cash_price',
    'promo_price',
    'admin_fees',
    'delivery_fees',
    'registration_fees',
    'reservation_amount',
    'down_payment',
    'financed_amount',
    'financed_pct',
    'pure_installment',
    'first_installment',
    'subscription_fee',
    'adjudication_fee',
  ].includes(key);
}

export function buildChangeProposalFromExtraction(
  doc: DocumentRecord,
  extraction: DocumentExtractionResult
): ChangeProposal {
  const existingVehicles = listVehicles();
  const proposalItems: Array<Omit<ChangeItem, 'id' | 'proposal_id'>> = [];
  const contradictions: ChangeProposal['contradictions'] = [];
  const discoveredFieldsMap = new Map<string, { key: string; label: string; sample_value: string; scope: 'publico' | 'interno' }>();

  let resolvedBrandId: string | null = doc.brand_id;
  if (!resolvedBrandId && extraction.document_meta.detected_brands.length === 1) {
    const matched = findBrandByName(extraction.document_meta.detected_brands[0]);
    if (matched) resolvedBrandId = matched.id;
  }

  for (const item of extraction.items) {
    let brand = item.brand_name ? findBrandByName(item.brand_name) : null;
    if (!brand && resolvedBrandId) {
      brand = getBrandById(resolvedBrandId);
    }
    const brandNameDisplay = brand?.name || item.brand_name || 'Marca a asignar';

    // Buscar vehículo existente
    const matchedVehicle = existingVehicles.find(
      (v) =>
        (brand ? v.brand_id === brand.id : true) &&
        v.model.toLowerCase() === item.model.trim().toLowerCase() &&
        v.version.toLowerCase() === item.version.trim().toLowerCase()
    );

    const matchedModality = matchedVehicle?.modalities?.find(
      (m) => m.modality_name.toLowerCase() === item.modality_name.trim().toLowerCase()
    );

    // Registrar campos nuevos descubiertos
    for (const df of item.discovered_custom_fields || []) {
      if (!discoveredFieldsMap.has(df.key)) {
        discoveredFieldsMap.set(df.key, {
          key: df.key,
          label: df.label,
          sample_value: df.value,
          scope: df.scope === 'interno' ? 'interno' : 'publico',
        });
      }
    }

    // Caso 1: Discontinuación explícita
    if (item.is_explicit_discontinuation) {
      proposalItems.push({
        vehicle_id: matchedVehicle?.id ?? null,
        modality_id: matchedModality?.id ?? null,
        vehicle_label: `${brandNameDisplay} ${item.model}`,
        version_label: item.version,
        modality_label: item.modality_name,
        field_key: '__deactivation__',
        field_label: 'Desactivación explícita de condición/plan',
        old_value: matchedModality ? 'Vigente' : 'Sin registro previo',
        new_value: 'Discontinuar / Dar de baja',
        abs_diff: null,
        pct_diff: null,
        document_id: doc.id,
        document_name: doc.file_name,
        page_or_sheet: item.page_or_sheet,
        text_snippet: item.supporting_snippet,
        change_reason: item.discontinuation_reason || 'Discontinuación declarada explícitamente en circular.',
        validation_status: 'pendiente_revision',
        is_contradiction: false,
        is_deactivation: true,
        action_status: 'pendiente',
        edited_value: null,
      });
    }

    // Caso 2: Vehículo o modalidad nueva -> crear propuesta de alta de registro completo + campos
    if (!matchedVehicle || !matchedModality) {
      const payloadSummary = JSON.stringify({
        brand_name: brandNameDisplay,
        model: item.model,
        version: item.version,
        year_line: item.year_line,
        model_code: item.model_code,
        commercial_code: item.commercial_code,
        engine: item.engine,
        transmission: item.transmission,
        fuel: item.fuel,
        segment: item.segment,
        highlights: item.highlights,
        modality: item,
      });

      proposalItems.push({
        vehicle_id: matchedVehicle?.id ?? null,
        modality_id: null,
        vehicle_label: `${brandNameDisplay} ${item.model}`,
        version_label: item.version,
        modality_label: item.modality_name,
        field_key: matchedVehicle ? '__new_modality__' : '__new_vehicle_and_modality__',
        field_label: matchedVehicle ? 'Nueva modalidad comercial detectada' : 'Nuevo vehículo y modalidad detectados',
        old_value: 'Inexistente',
        new_value: payloadSummary,
        abs_diff: item.list_price ?? item.mobile_value ?? null,
        pct_diff: null,
        document_id: doc.id,
        document_name: doc.file_name,
        page_or_sheet: item.page_or_sheet,
        text_snippet: item.supporting_snippet,
        change_reason: matchedVehicle
          ? `Nueva modalidad "${item.modality_name}" detectada en ${doc.file_name}`
          : `Nuevo modelo/versión "${item.model} ${item.version}" detectado en ${doc.file_name}`,
        validation_status: item.list_price || item.mobile_value || item.first_installment ? 'pendiente_revision' : 'informacion_incompleta',
        is_contradiction: false,
        is_deactivation: false,
        action_status: 'pendiente',
        edited_value: null,
      });
      continue;
    }

    // Caso 3: Comparar campo por campo contra la modalidad vigente
    // REGLA FUNDAMENTAL: si un campo viene null en la nueva circular, NO se interpreta como eliminación ni borrado!
    for (const fieldKey of COMPARABLE_MODALITY_FIELDS) {
      const incomingRaw = (item as any)[fieldKey];
      if (incomingRaw === null || incomingRaw === undefined || incomingRaw === '') {
        continue;
      }

      const existingRaw = (matchedModality as any)[fieldKey];
      const existingStr = existingRaw !== null && existingRaw !== undefined ? String(existingRaw) : '';
      const incomingStr = String(incomingRaw);

      if (existingStr === incomingStr) continue;

      let absDiff: number | null = null;
      let pctDiff: number | null = null;
      if (isNumericField(fieldKey)) {
        const oldNum = Number(existingRaw);
        const newNum = Number(incomingRaw);
        if (!Number.isNaN(newNum) && existingRaw !== null && existingRaw !== undefined && !Number.isNaN(oldNum)) {
          absDiff = Math.round((newNum - oldNum) * 100) / 100;
          pctDiff = oldNum !== 0 ? Math.round(((newNum - oldNum) / oldNum) * 10000) / 100 : null;
        }
      }

      // Detectar posible contradicción si ya existía un valor validado distinto dentro de un período superpuesto
      const isContradiction =
        Boolean(existingStr) &&
        matchedModality.validation_status === 'publicado' &&
        Boolean(doc.issue_date && matchedModality.valid_from && doc.issue_date <= matchedModality.valid_from);

      if (isContradiction) {
        contradictions.push({
          field_key: fieldKey,
          vehicle_label: `${brandNameDisplay} ${item.model} ${item.version}`,
          existing_value: existingStr,
          incoming_value: incomingStr,
          reason: `La fecha de emisión (${doc.issue_date}) se superpone con vigencia ya publicada (${matchedModality.valid_from}). Requiere revisión humana.`,
        });
      }

      proposalItems.push({
        vehicle_id: matchedVehicle.id,
        modality_id: matchedModality.id,
        vehicle_label: `${brandNameDisplay} ${item.model}`,
        version_label: item.version,
        modality_label: item.modality_name,
        field_key: fieldKey,
        field_label: FIELD_LABELS[fieldKey] || fieldKey,
        old_value: existingStr || 'Pendiente de completar',
        new_value: incomingStr,
        abs_diff: absDiff,
        pct_diff: pctDiff,
        document_id: doc.id,
        document_name: doc.file_name,
        page_or_sheet: item.page_or_sheet,
        text_snippet: item.supporting_snippet,
        change_reason: existingStr ? 'Actualización detectada en documentación nueva' : 'Dato completado desde documentación',
        validation_status: isContradiction ? 'conflicto_documental' : 'pendiente_revision',
        is_contradiction: isContradiction,
        is_deactivation: false,
        action_status: 'pendiente',
        edited_value: null,
      });
    }

    // Comparar tabla de cuotas si fue extraída
    if (item.installment_schedule && item.installment_schedule.length > 0) {
      const oldScheduleJson = JSON.stringify(matchedModality.installment_schedule || []);
      const newScheduleJson = JSON.stringify(item.installment_schedule);
      if (oldScheduleJson !== newScheduleJson) {
        proposalItems.push({
          vehicle_id: matchedVehicle.id,
          modality_id: matchedModality.id,
          vehicle_label: `${brandNameDisplay} ${item.model}`,
          version_label: item.version,
          modality_label: item.modality_name,
          field_key: 'installment_schedule',
          field_label: 'Tabla de detalle de cuotas',
          old_value: `${matchedModality.installment_schedule?.length || 0} tramos`,
          new_value: newScheduleJson,
          abs_diff: null,
          pct_diff: null,
          document_id: doc.id,
          document_name: doc.file_name,
          page_or_sheet: item.page_or_sheet,
          text_snippet: item.supporting_snippet,
          change_reason: `Actualización de ${item.installment_schedule.length} tramos de cuota`,
          validation_status: 'pendiente_revision',
          is_contradiction: false,
          is_deactivation: false,
          action_status: 'pendiente',
          edited_value: null,
        });
      }
    }
  }

  return createProposal(
    {
      document_id: doc.id,
      brand_id: resolvedBrandId,
      status: 'pendiente',
      summary: extraction.document_meta.summary,
      contradictions,
      discovered_fields: Array.from(discoveredFieldsMap.values()),
      reviewed_by: null,
      reviewed_at: null,
    },
    proposalItems
  );
}

/**
 * Recalcula valores dependientes utilizando exclusivamente las fórmulas configuradas para la marca/modalidad.
 */
export function recalculateModalityFormulas(modalityId: string, updatedBy: string): CommercialModality | null {
  const modality = getModalityById(modalityId);
  if (!modality) return null;

  const formulas = listFormulas(modality.brand_id).filter(
    (f) => f.active && (f.modality_type === '*' || f.modality_type.toLowerCase() === (modality.plan_type || modality.modality_name).toLowerCase())
  );

  if (formulas.length === 0) return modality;

  const vars: Record<string, number | null | undefined> = {
    list_price: modality.list_price,
    mobile_value: modality.mobile_value,
    cash_price: modality.cash_price,
    promo_price: modality.promo_price,
    total_installments: modality.total_installments,
    financed_pct: modality.financed_pct,
    financed_amount: modality.financed_amount,
    down_payment: modality.down_payment,
    reservation_amount: modality.reservation_amount,
    pure_installment: modality.pure_installment,
    first_installment: modality.first_installment,
    admin_fees: modality.admin_fees,
    delivery_fees: modality.delivery_fees,
    registration_fees: modality.registration_fees,
    subscription_fee: modality.subscription_fee,
    adjudication_fee: modality.adjudication_fee,
  };

  const patch: Partial<CommercialModality> = {};
  for (const f of formulas) {
    const res = evaluateFormula(f.formula_expression, vars);
    if (res.ok) {
      (patch as any)[f.target_field] = res.value;
      vars[f.target_field] = res.value;
      addProvenance({
        entity_type: 'commercial_modality',
        entity_id: modality.id,
        field_key: f.target_field,
        raw_value: String(res.value),
        unit_or_format: 'ARS',
        source_type: 'calculado',
        document_id: f.source_document_id,
        document_name: null,
        page_or_sheet: null,
        text_snippet: null,
        formula_used: f.formula_expression,
        valid_from: modality.valid_from,
        valid_until: modality.valid_until,
        validation_status: 'validado',
        confidence_score: 1,
        updated_by: updatedBy,
        update_reason: `Recálculo determinista automático (${f.description || f.formula_expression})`,
      });
    }
  }

  return Object.keys(patch).length > 0
    ? upsertModality({ ...modality, ...patch })
    : modality;
}

export function applyApprovedChangeItem(
  item: ChangeItem,
  reviewerEmail: string,
  overrideValue?: string | null
): { ok: boolean; message: string } {
  const valueToApply = overrideValue !== undefined && overrideValue !== null ? overrideValue : item.new_value;

  if (item.is_deactivation) {
    if (item.modality_id) {
      const mod = getModalityById(item.modality_id);
      if (mod) {
        upsertModality({
          ...mod,
          validation_status: 'archivado',
          published: false,
          notes: `${mod.notes ? mod.notes + ' | ' : ''}Discontinuado según ${item.document_name}: ${item.change_reason}`,
        });
      }
    }
    updateChangeItemStatus(item.id, overrideValue ? 'editado' : 'aprobado', overrideValue ?? null);
    return { ok: true, message: 'Condición desactivada tras aprobación explícita.' };
  }

  if (item.field_key === '__new_vehicle_and_modality__' || item.field_key === '__new_modality__') {
    const parsed = JSON.parse(item.new_value || '{}');
    const modData: ExtractedModalityItem = parsed.modality || parsed;
    let brand = findBrandByName(parsed.brand_name || modData.brand_name);
    if (!brand) {
      brand = createBrand({ name: parsed.brand_name || modData.brand_name || 'Nueva Marca' });
    }

    const vehicle =
      (item.vehicle_id ? getVehicleById(item.vehicle_id) : null) ||
      upsertVehicle({
        brand_id: brand.id,
        model: parsed.model || modData.model,
        version: parsed.version || modData.version,
        year_line: parsed.year_line ?? modData.year_line,
        model_code: parsed.model_code ?? modData.model_code,
        commercial_code: parsed.commercial_code ?? modData.commercial_code,
        engine: parsed.engine ?? modData.engine,
        transmission: parsed.transmission ?? modData.transmission,
        fuel: parsed.fuel ?? modData.fuel,
        segment: parsed.segment ?? modData.segment,
        highlights: parsed.highlights ?? modData.highlights ?? [],
        status: 'validado',
      });

    const customFields: CommercialModality['custom_fields'] = {};
    for (const df of modData.discovered_custom_fields || []) {
      customFields[df.key] = { value: df.value, scope: df.scope === 'interno' ? 'interno' : 'publico', label: df.label };
    }

    const modality = upsertModality({
      vehicle_id: vehicle.id,
      brand_id: brand.id,
      modality_name: modData.modality_name,
      plan_name: modData.plan_name,
      plan_type: modData.plan_type,
      total_installments: modData.total_installments,
      list_price: modData.list_price,
      mobile_value: modData.mobile_value,
      cash_price: modData.cash_price,
      promo_price: modData.promo_price,
      discounts: modData.discounts,
      admin_fees: modData.admin_fees,
      delivery_fees: modData.delivery_fees,
      registration_fees: modData.registration_fees,
      reservation_amount: modData.reservation_amount,
      down_payment: modData.down_payment,
      min_integration: modData.min_integration,
      financed_amount: modData.financed_amount,
      financed_pct: modData.financed_pct,
      pure_installment: modData.pure_installment,
      first_installment: modData.first_installment,
      promo_installments: modData.promo_installments,
      later_installments: modData.later_installments,
      extraordinary_installments: modData.extraordinary_installments,
      subscription_fee: modData.subscription_fee,
      adjudication_fee: modData.adjudication_fee,
      min_bid: modData.min_bid,
      agreed_delivery: modData.agreed_delivery,
      delivery_installment: modData.delivery_installment,
      adjudication_conditions: modData.adjudication_conditions,
      withdrawal_requirements: modData.withdrawal_requirements,
      model_change_rules: modData.model_change_rules,
      version_differences: modData.version_differences,
      special_bonuses: modData.special_bonuses,
      restrictions: modData.restrictions,
      particular_conditions: modData.particular_conditions,
      valid_from: modData.valid_from,
      valid_until: modData.valid_until,
      notes: modData.notes,
      installment_schedule: modData.installment_schedule || [],
      custom_fields: customFields,
      visibility_scope: modData.visibility_scope === 'interno' ? 'interno' : 'publico',
      validation_status: 'validado',
      published: false,
    });

    addProvenance({
      entity_type: 'commercial_modality',
      entity_id: modality.id,
      field_key: 'alta_integral',
      raw_value: `${vehicle.model} ${vehicle.version} (${modality.modality_name})`,
      unit_or_format: 'Registro',
      source_type: 'extraido',
      document_id: item.document_id,
      document_name: item.document_name,
      page_or_sheet: item.page_or_sheet,
      text_snippet: item.text_snippet,
      formula_used: null,
      valid_from: modality.valid_from,
      valid_until: modality.valid_until,
      validation_status: 'validado',
      confidence_score: 0.95,
      updated_by: reviewerEmail,
      update_reason: 'Aprobación de alta desde propuesta documental',
    });

    recalculateModalityFormulas(modality.id, reviewerEmail);
    updateBrand(brand.id, { last_updated_at: new Date().toISOString(), validity_status: 'validado' });
    updateChangeItemStatus(item.id, 'aprobado', null);
    addAuditLog({
      user_email: reviewerEmail,
      action: 'aprobar_alta_comercial',
      entity_type: 'commercial_modality',
      entity_id: modality.id,
      details: { document_name: item.document_name, vehicle: vehicle.model, version: vehicle.version },
    });
    return { ok: true, message: 'Vehículo y modalidad incorporados y validados.' };
  }

  // Actualización de un campo puntual sobre modalidad existente
  if (item.modality_id) {
    const mod = getModalityById(item.modality_id);
    if (!mod) return { ok: false, message: 'No se encontró la modalidad comercial asociada.' };

    const patch: any = { ...mod };
    if (item.field_key === 'installment_schedule') {
      patch.installment_schedule = JSON.parse(valueToApply || '[]');
    } else if (isNumericField(item.field_key)) {
      const parsedNum = Number(valueToApply);
      if (Number.isNaN(parsedNum)) return { ok: false, message: 'El valor numérico editado no es válido.' };
      patch[item.field_key] = parsedNum;
    } else {
      patch[item.field_key] = valueToApply;
    }

    patch.validation_status = 'validado';
    const updated = upsertModality(patch);

    addProvenance({
      entity_type: 'commercial_modality',
      entity_id: updated.id,
      field_key: item.field_key,
      raw_value: valueToApply,
      unit_or_format: isNumericField(item.field_key) ? 'ARS' : 'Texto',
      source_type: overrideValue ? 'manual' : 'extraido',
      document_id: item.document_id,
      document_name: item.document_name,
      page_or_sheet: item.page_or_sheet,
      text_snippet: item.text_snippet,
      formula_used: null,
      valid_from: updated.valid_from,
      valid_until: updated.valid_until,
      validation_status: 'validado',
      confidence_score: 0.95,
      updated_by: reviewerEmail,
      update_reason: overrideValue ? 'Aprobado con edición manual' : 'Aprobado desde circular/lista',
    });

    recalculateModalityFormulas(updated.id, reviewerEmail);
    updateBrand(updated.brand_id, { last_updated_at: new Date().toISOString(), validity_status: 'validado' });
    updateChangeItemStatus(item.id, overrideValue ? 'editado' : 'aprobado', overrideValue ?? null);
    addAuditLog({
      user_email: reviewerEmail,
      action: 'aprobar_cambio_campo',
      entity_type: 'commercial_modality',
      entity_id: updated.id,
      details: { field: item.field_key, old: item.old_value, new: valueToApply },
    });
    return { ok: true, message: `Campo "${item.field_label}" actualizado.` };
  }

  return { ok: false, message: 'Ítem sin referencia válida.' };
}

export function syncProposalStatusAfterReview(proposal: ChangeProposal, reviewerEmail: string): void {
  const items = proposal.items || [];
  if (items.length === 0) {
    updateProposalStatus(proposal.id, 'aprobado', reviewerEmail);
    return;
  }
  const pending = items.filter((i) => i.action_status === 'pendiente').length;
  const approved = items.filter((i) => i.action_status === 'aprobado' || i.action_status === 'editado').length;
  const rejected = items.filter((i) => i.action_status === 'rechazado').length;

  if (pending === 0 && approved > 0 && rejected === 0) {
    updateProposalStatus(proposal.id, 'aprobado', reviewerEmail);
  } else if (pending === 0 && approved === 0 && rejected > 0) {
    updateProposalStatus(proposal.id, 'rechazado', reviewerEmail);
  } else if (approved > 0 || rejected > 0) {
    updateProposalStatus(proposal.id, 'parcial', reviewerEmail);
  }
}
