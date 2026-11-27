import 'dotenv/config';
import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import { evaluateFormula } from './shared/calculator';
import { analyzeDocumentWithGemini } from './server/ai';
import { requireAuth, type AuthenticatedRequest } from './server/auth';
import {
  addAuditLog,
  addProvenance,
  createBrand,
  createCatalogVersion,
  createDocument,
  createFormula,
  createGeneratedPlate,
  createImage,
  deleteBrand,
  deleteDocument,
  deleteFormula,
  deleteImage,
  deleteModality,
  deleteTemplate,
  deleteVehicle,
  findDocumentByHash,
  getAppSettings,
  getBrandById,
  getCatalogById,
  getDashboardMetrics,
  getDocumentById,
  getModalityById,
  getProposalById,
  getSupabaseStatus,
  getVehicleById,
  listAuditLogs,
  listBrands,
  listCatalogs,
  listDocuments,
  listFormulas,
  listGeneratedPlates,
  listImages,
  listProposals,
  listProvenance,
  listTemplates,
  listVehicles,
  saveTemplate,
  STORAGE_PATHS,
  testSupabaseConnection,
  updateAppSettings,
  updateBrand,
  updateChangeItemStatus,
  updateDocument,
  updateImage,
  upsertModality,
  upsertVehicle,
} from './server/db';
import {
  applyApprovedChangeItem,
  buildChangeProposalFromExtraction,
  recalculateModalityFormulas,
  syncProposalStatusAfterReview,
} from './server/diffEngine';
import { parseDocumentStructure } from './server/parser';

const PORT = Number(process.env.PORT || 3000);

const docUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 30 * 1024 * 1024 },
});

const imgUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
});

const pdfUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 60 * 1024 * 1024 },
});

function isSafeExternalHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host === '0.0.0.0' ||
      host === '169.254.169.254' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      host.endsWith('.local') ||
      host.endsWith('.internal')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  // Servir imágenes de vehículos y logotipos subidos al servidor
  app.use('/uploads/images', express.static(STORAGE_PATHS.IMAGES_DIR));

  // --- SYSTEM & SETUP ---
  app.get('/api/system/status', (_req, res) => {
    const settings = getAppSettings();
    const supabase = getSupabaseStatus();
    res.json({
      settings,
      supabase,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  app.post('/api/system/test-supabase', requireAuth, async (req: AuthenticatedRequest, res) => {
    const result = await testSupabaseConnection(req.accessToken);
    res.json(result);
  });

  app.get('/api/system/migration-sql', (_req, res) => {
    const sqlPath = path.resolve(process.cwd(), 'supabase/migrations/001_initial_schema.sql');
    if (!fs.existsSync(sqlPath)) {
      res.status(404).json({ error: 'Archivo de migración no encontrado.' });
      return;
    }
    res.type('text/plain').send(fs.readFileSync(sqlPath, 'utf8'));
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: req.user });
  });

  // --- SETTINGS ---
  app.get('/api/settings', requireAuth, (_req, res) => {
    res.json(getAppSettings());
  });

  app.patch('/api/settings', requireAuth, (req: AuthenticatedRequest, res) => {
    const allowed = [
      'company_name',
      'logo_url',
      'primary_color',
      'secondary_color',
      'font_family',
      'default_pdf_orientation',
      'setup_completed',
      'storage_mode',
    ];
    const patch: any = {};
    for (const key of allowed) {
      if (req.body[key] !== undefined) patch[key] = req.body[key];
    }
    const updated = updateAppSettings(patch);
    addAuditLog({
      user_email: req.user!.email,
      action: 'actualizar_configuracion',
      entity_type: 'app_settings',
      entity_id: 'default',
      details: patch,
    });
    res.json(updated);
  });

  // --- DASHBOARD ---
  app.get('/api/dashboard', requireAuth, (_req, res) => {
    const metrics = getDashboardMetrics();
    const brands = listBrands(true);
    res.json({ metrics, brands });
  });

  // --- BRANDS ---
  app.get('/api/brands', requireAuth, (_req, res) => {
    res.json(listBrands(true));
  });

  app.post('/api/brands', requireAuth, (req: AuthenticatedRequest, res) => {
    const { name, primary_color, secondary_color, font_family, logo_url } = req.body || {};
    if (!name || !String(name).trim()) {
      res.status(400).json({ error: 'El nombre de la marca es obligatorio.' });
      return;
    }
    try {
      const brand = createBrand({ name: String(name), primary_color, secondary_color, font_family, logo_url });
      addAuditLog({
        user_email: req.user!.email,
        action: 'crear_marca',
        entity_type: 'brand',
        entity_id: brand.id,
        details: { name: brand.name },
      });
      res.status(201).json(brand);
    } catch {
      res.status(409).json({ error: 'Ya existe una marca con ese nombre.' });
    }
  });

  app.patch('/api/brands/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const updated = updateBrand(String(req.params.id), req.body || {});
    if (!updated) {
      res.status(404).json({ error: 'Marca no encontrada.' });
      return;
    }
    addAuditLog({
      user_email: req.user!.email,
      action: 'modificar_marca',
      entity_type: 'brand',
      entity_id: updated.id,
    });
    res.json(updated);
  });

  app.delete('/api/brands/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const ok = deleteBrand(String(req.params.id));
    if (!ok) {
      res.status(404).json({ error: 'Marca no encontrada.' });
      return;
    }
    addAuditLog({
      user_email: req.user!.email,
      action: 'eliminar_marca',
      entity_type: 'brand',
      entity_id: String(req.params.id),
    });
    res.json({ ok: true });
  });

  // --- DOCUMENTS CENTER ---
  app.get('/api/documents', requireAuth, (req, res) => {
    const brandId = req.query.brandId ? String(req.query.brandId) : undefined;
    res.json(listDocuments(brandId));
  });

  app.post(
    '/api/documents/upload',
    requireAuth,
    docUpload.array('files', 20),
    async (req: AuthenticatedRequest, res) => {
      const files = (req.files as Express.Multer.File[]) || [];
      if (files.length === 0) {
        res.status(400).json({ error: 'No se recibieron archivos para cargar.' });
        return;
      }

      const brandId = req.body.brand_id ? String(req.body.brand_id) : null;
      const docType = (req.body.doc_type ? String(req.body.doc_type) : 'otro') as any;
      const issueDate = req.body.issue_date ? String(req.body.issue_date) : null;
      const validFrom = req.body.valid_from ? String(req.body.valid_from) : null;
      const validUntil = req.body.valid_until ? String(req.body.valid_until) : null;
      const circularNumber = req.body.circular_number ? String(req.body.circular_number) : null;

      const created: any[] = [];
      const duplicates: any[] = [];

      for (const file of files) {
        const hash = crypto.createHash('sha256').update(file.buffer).digest('hex');
        const existing = findDocumentByHash(hash);
        if (existing) {
          duplicates.push({
            file_name: file.originalname,
            existing_document: existing,
            message: `Archivo duplicado: coincide exactamente (SHA-256) con "${existing.file_name}" (v${existing.version}).`,
          });
          continue;
        }

        const safeFileName = path.basename(file.originalname).replace(/[^a-zA-Z0-9._-]/g, '_');
        const storedName = `${Date.now()}_${crypto.randomBytes(4).toString('hex')}_${safeFileName}`;
        const destPath = path.resolve(STORAGE_PATHS.DOCS_DIR, storedName);
        if (!destPath.startsWith(STORAGE_PATHS.DOCS_DIR + path.sep)) {
          continue;
        }
        fs.writeFileSync(destPath, file.buffer);

        const parsed = await parseDocumentStructure(file.buffer, file.mimetype, file.originalname);
        const existingSameName = listDocuments(brandId || undefined).filter((d) => d.file_name === file.originalname);
        const version = existingSameName.length + 1;

        const doc = createDocument({
          brand_id: brandId,
          file_name: file.originalname,
          original_path: destPath,
          storage_url: null,
          mime_type: file.mimetype || 'application/octet-stream',
          file_size: file.size,
          sha256_hash: hash,
          doc_type: docType,
          issue_date: issueDate,
          valid_from: validFrom,
          valid_until: validUntil,
          circular_number: circularNumber,
          uploaded_by: req.user!.email,
          processing_status: 'pendiente',
          version,
          page_count: parsed.pageCount,
          raw_extracted_json: null,
          ai_tokens_used: 0,
          ai_cost_estimate: 0,
          error_message: null,
        });

        created.push(doc);
        addAuditLog({
          user_email: req.user!.email,
          action: 'cargar_documento',
          entity_type: 'document',
          entity_id: doc.id,
          details: { file_name: doc.file_name, hash: doc.sha256_hash },
        });
      }

      res.status(201).json({ created, duplicates });
    }
  );

  app.get('/api/documents/:id/download', requireAuth, (req, res) => {
    const doc = getDocumentById(String(req.params.id));
    if (!doc || !fs.existsSync(doc.original_path)) {
      res.status(404).json({ error: 'Archivo original no encontrado.' });
      return;
    }
    res.download(doc.original_path, doc.file_name);
  });

  app.delete('/api/documents/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const ok = deleteDocument(String(req.params.id));
    if (!ok) {
      res.status(404).json({ error: 'Documento no encontrado.' });
      return;
    }
    addAuditLog({
      user_email: req.user!.email,
      action: 'eliminar_documento',
      entity_type: 'document',
      entity_id: String(req.params.id),
    });
    res.json({ ok: true });
  });

  // --- AI EXTRACTION & PROPOSAL GENERATION ---
  app.post('/api/documents/:id/process', requireAuth, async (req: AuthenticatedRequest, res) => {
    const doc = getDocumentById(String(req.params.id));
    if (!doc) {
      res.status(404).json({ error: 'Documento no encontrado.' });
      return;
    }
    const force = Boolean(req.body?.force);

    if (!force && doc.raw_extracted_json && doc.processing_status === 'procesado') {
      const proposal = buildChangeProposalFromExtraction(doc, doc.raw_extracted_json);
      res.json({ document: doc, proposal, cached: true });
      return;
    }

    updateDocument(doc.id, { processing_status: 'procesando', error_message: null });
    try {
      const brand = doc.brand_id ? getBrandById(doc.brand_id) : null;
      const extraction = await analyzeDocumentWithGemini({
        filePath: doc.original_path,
        fileName: doc.file_name,
        mimeType: doc.mime_type,
        brandHint: brand?.name || null,
        docTypeHint: doc.doc_type,
      });

      const updatedDoc = updateDocument(doc.id, {
        processing_status: 'procesado',
        issue_date: doc.issue_date || extraction.document_meta.issue_date,
        valid_from: doc.valid_from || extraction.document_meta.valid_from,
        valid_until: doc.valid_until || extraction.document_meta.valid_until,
        circular_number: doc.circular_number || extraction.document_meta.circular_number,
        raw_extracted_json: extraction,
        ai_tokens_used: (doc.ai_tokens_used || 0) + extraction.tokens_used,
        ai_cost_estimate: (doc.ai_cost_estimate || 0) + extraction.estimated_cost_usd,
        error_message: null,
      })!;

      const proposal = buildChangeProposalFromExtraction(updatedDoc, extraction);

      addAuditLog({
        user_email: req.user!.email,
        action: 'procesar_documento_ia',
        entity_type: 'document',
        entity_id: doc.id,
        details: { tokens: extraction.tokens_used, items_detected: extraction.items.length, proposal_id: proposal.id },
      });

      res.json({ document: updatedDoc, proposal, cached: false });
    } catch (err: any) {
      const errorMsg = err?.message || 'Error al analizar el documento con Gemini.';
      updateDocument(doc.id, { processing_status: 'error', error_message: errorMsg });
      res.status(500).json({ error: errorMsg });
    }
  });

  // --- CHANGE PROPOSALS ---
  app.get('/api/proposals', requireAuth, (_req, res) => {
    res.json(listProposals());
  });

  app.post('/api/proposals/items/:itemId/review', requireAuth, (req: AuthenticatedRequest, res) => {
    const { action, edited_value, proposal_id } = req.body || {};
    const proposal = getProposalById(String(proposal_id));
    if (!proposal) {
      res.status(404).json({ error: 'Propuesta no encontrada.' });
      return;
    }
    const item = proposal.items?.find((it) => it.id === req.params.itemId);
    if (!item) {
      res.status(404).json({ error: 'Ítem de cambio no encontrado.' });
      return;
    }

    if (action === 'rechazar') {
      updateChangeItemStatus(item.id, 'rechazado', null);
    } else if (action === 'aprobar' || action === 'editar') {
      const result = applyApprovedChangeItem(
        item,
        req.user!.email,
        action === 'editar' ? String(edited_value ?? '') : null
      );
      if (!result.ok) {
        res.status(400).json({ error: result.message });
        return;
      }
    } else {
      res.status(400).json({ error: 'Acción inválida.' });
      return;
    }

    const updatedProposal = getProposalById(proposal.id)!;
    syncProposalStatusAfterReview(updatedProposal, req.user!.email);
    res.json(getProposalById(proposal.id));
  });

  app.post('/api/proposals/:id/approve-all', requireAuth, (req: AuthenticatedRequest, res) => {
    const proposal = getProposalById(String(req.params.id));
    if (!proposal) {
      res.status(404).json({ error: 'Propuesta no encontrada.' });
      return;
    }
    const items = (proposal.items || []).filter(
      (it) => it.action_status === 'pendiente' && !it.is_contradiction && !it.is_deactivation
    );
    let appliedCount = 0;
    for (const it of items) {
      const result = applyApprovedChangeItem(it, req.user!.email);
      if (result.ok) appliedCount++;
    }
    const updatedProposal = getProposalById(proposal.id)!;
    syncProposalStatusAfterReview(updatedProposal, req.user!.email);
    res.json({ appliedCount, proposal: getProposalById(proposal.id) });
  });

  app.post('/api/proposals/:id/approve-field-schema', requireAuth, (req, res) => {
    const { brand_id, field } = req.body || {};
    const brand = getBrandById(String(brand_id));
    if (!brand || !field?.key) {
      res.status(400).json({ error: 'Marca o campo inválido.' });
      return;
    }
    const exists = brand.custom_schema_fields.some((f) => f.key === field.key);
    if (!exists) {
      updateBrand(brand.id, {
        custom_schema_fields: [
          ...brand.custom_schema_fields,
          { key: field.key, label: field.label || field.key, type: 'text', scope: field.scope || 'publico', approved: true },
        ],
      });
    }
    res.json(getBrandById(brand.id));
  });

  // --- VEHICLES & MODALITIES ---
  app.get('/api/vehicles', requireAuth, (req, res) => {
    const brandId = req.query.brandId ? String(req.query.brandId) : undefined;
    res.json(listVehicles({ brandId }));
  });

  app.get('/api/vehicles/:id', requireAuth, (req, res) => {
    const v = getVehicleById(String(req.params.id));
    if (!v) {
      res.status(404).json({ error: 'Vehículo no encontrado.' });
      return;
    }
    res.json({
      ...v,
      provenance: listProvenance(v.id),
    });
  });

  app.post('/api/vehicles', requireAuth, (req: AuthenticatedRequest, res) => {
    const { brand_id, model, version } = req.body || {};
    if (!brand_id || !model || !version) {
      res.status(400).json({ error: 'Marca, modelo y versión son obligatorios.' });
      return;
    }
    const vehicle = upsertVehicle(req.body);
    addAuditLog({
      user_email: req.user!.email,
      action: 'guardar_vehiculo',
      entity_type: 'vehicle',
      entity_id: vehicle.id,
    });
    res.status(201).json(vehicle);
  });

  app.patch('/api/vehicles/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const current = getVehicleById(String(req.params.id));
    if (!current) {
      res.status(404).json({ error: 'Vehículo no encontrado.' });
      return;
    }
    if (req.body.status === 'publicado' && !current.primary_image_url) {
      res.status(400).json({ error: 'No se puede publicar un vehículo sin fotografía oficial asociada.' });
      return;
    }
    const updated = upsertVehicle({ ...current, ...req.body, id: current.id });
    addAuditLog({
      user_email: req.user!.email,
      action: 'editar_vehiculo',
      entity_type: 'vehicle',
      entity_id: updated.id,
      details: { reason: req.body.update_reason || 'Edición manual' },
    });
    res.json(updated);
  });

  app.delete('/api/vehicles/:id', requireAuth, (req, res) => {
    const ok = deleteVehicle(String(req.params.id));
    if (!ok) {
      res.status(404).json({ error: 'Vehículo no encontrado.' });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/modalities', requireAuth, (req: AuthenticatedRequest, res) => {
    const { vehicle_id, brand_id, modality_name, update_reason } = req.body || {};
    if (!vehicle_id || !brand_id || !modality_name) {
      res.status(400).json({ error: 'Vehículo, marca y nombre de modalidad son obligatorios.' });
      return;
    }
    const vehicle = getVehicleById(String(vehicle_id));
    if (req.body.published && !vehicle?.primary_image_url) {
      res.status(400).json({ error: 'No se puede publicar sin fotografía oficial del vehículo.' });
      return;
    }
    const mod = upsertModality(req.body);
    addProvenance({
      entity_type: 'commercial_modality',
      entity_id: mod.id,
      field_key: 'edicion_manual',
      raw_value: modality_name,
      unit_or_format: 'Registro',
      source_type: 'manual',
      document_id: null,
      document_name: null,
      page_or_sheet: null,
      text_snippet: null,
      formula_used: null,
      valid_from: mod.valid_from,
      valid_until: mod.valid_until,
      validation_status: mod.validation_status,
      confidence_score: 1,
      updated_by: req.user!.email,
      update_reason: update_reason || 'Ingreso o corrección manual autorizada',
    });
    const recalculated = recalculateModalityFormulas(mod.id, req.user!.email) || mod;
    res.status(201).json(recalculated);
  });

  app.delete('/api/modalities/:id', requireAuth, (req, res) => {
    const ok = deleteModality(String(req.params.id));
    res.json({ ok });
  });

  app.get('/api/provenance', requireAuth, (req, res) => {
    const entityId = req.query.entityId ? String(req.query.entityId) : undefined;
    res.json(listProvenance(entityId));
  });

  // --- DETERMINISTIC FORMULAS ---
  app.get('/api/formulas', requireAuth, (req, res) => {
    const brandId = req.query.brandId ? String(req.query.brandId) : undefined;
    res.json(listFormulas(brandId));
  });

  app.post('/api/formulas', requireAuth, (req: AuthenticatedRequest, res) => {
    const { brand_id, modality_type, target_field, formula_expression, description, source_document_id } = req.body || {};
    if (!target_field || !formula_expression) {
      res.status(400).json({ error: 'Campo destino y expresión de fórmula son obligatorios.' });
      return;
    }
    const syntaxCheck = evaluateFormula(String(formula_expression), {
      list_price: 100,
      mobile_value: 100,
      cash_price: 100,
      promo_price: 100,
      total_installments: 84,
      financed_pct: 80,
      financed_amount: 100,
      down_payment: 100,
      reservation_amount: 100,
      pure_installment: 100,
      first_installment: 100,
      admin_fees: 10,
      delivery_fees: 10,
      registration_fees: 10,
      subscription_fee: 10,
      adjudication_fee: 10,
    });
    if (!syntaxCheck.ok && syntaxCheck.missingVars.length === 0) {
      res.status(400).json({ error: `Fórmula inválida: ${syntaxCheck.error}` });
      return;
    }

    const formula = createFormula({
      brand_id: brand_id || null,
      modality_type: modality_type || '*',
      target_field: String(target_field),
      formula_expression: String(formula_expression),
      description: description || null,
      active: true,
      source_document_id: source_document_id || null,
    });
    addAuditLog({
      user_email: req.user!.email,
      action: 'crear_formula',
      entity_type: 'formula',
      entity_id: formula.id,
      details: { target_field, formula_expression },
    });
    res.status(201).json(formula);
  });

  app.delete('/api/formulas/:id', requireAuth, (req, res) => {
    res.json({ ok: deleteFormula(String(req.params.id)) });
  });

  app.post('/api/modalities/:id/recalculate', requireAuth, (req: AuthenticatedRequest, res) => {
    const mod = getModalityById(String(req.params.id));
    if (!mod) {
      res.status(404).json({ error: 'Modalidad no encontrada.' });
      return;
    }
    const updated = recalculateModalityFormulas(mod.id, req.user!.email);
    res.json(updated);
  });

  // --- IMAGE LIBRARY ---
  app.get('/api/images', requireAuth, (req, res) => {
    const brandId = req.query.brandId ? String(req.query.brandId) : undefined;
    const vehicleId = req.query.vehicleId ? String(req.query.vehicleId) : undefined;
    res.json(listImages(brandId, vehicleId));
  });

  app.post(
    '/api/images/upload',
    requireAuth,
    imgUpload.single('image'),
    (req, res) => {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'No se recibió ninguna imagen.' });
        return;
      }
      const ext = path.extname(file.originalname) || '.png';
      const fileName = `${Date.now()}_${crypto.randomBytes(4).toString('hex')}${ext.replace(/[^a-zA-Z0-9.]/g, '')}`;
      const destPath = path.resolve(STORAGE_PATHS.IMAGES_DIR, fileName);
      if (!destPath.startsWith(STORAGE_PATHS.IMAGES_DIR + path.sep)) {
        res.status(400).json({ error: 'Ruta de imagen inválida.' });
        return;
      }
      fs.writeFileSync(destPath, file.buffer);

      const imageUrl = `/uploads/images/${fileName}`;
      const created = createImage({
        vehicle_id: req.body.vehicle_id ? String(req.body.vehicle_id) : null,
        brand_id: req.body.brand_id ? String(req.body.brand_id) : null,
        version_filter: req.body.version_filter ? String(req.body.version_filter) : null,
        title: req.body.title ? String(req.body.title) : file.originalname,
        image_url: imageUrl,
        is_primary: req.body.is_primary === 'true' || req.body.is_primary === true,
        is_official: req.body.is_official !== 'false',
        crop_data: null,
        bg_removed: req.body.bg_removed === 'true',
      });
      res.status(201).json(created);
    }
  );

  app.post('/api/images/from-url', requireAuth, (req, res) => {
    const { image_url, title, brand_id, vehicle_id, version_filter, is_primary } = req.body || {};
    if (!image_url || !isSafeExternalHttpUrl(String(image_url))) {
      res.status(400).json({ error: 'La URL debe comenzar con http:// o https:// y apuntar a un dominio público válido.' });
      return;
    }
    const created = createImage({
      vehicle_id: vehicle_id || null,
      brand_id: brand_id || null,
      version_filter: version_filter || null,
      title: title || 'Imagen desde URL',
      image_url: String(image_url),
      is_primary: Boolean(is_primary),
      is_official: true,
      crop_data: null,
      bg_removed: false,
    });
    res.status(201).json(created);
  });

  app.patch('/api/images/:id', requireAuth, (req, res) => {
    const updated = updateImage(String(req.params.id), req.body || {});
    if (!updated) {
      res.status(404).json({ error: 'Imagen no encontrada.' });
      return;
    }
    res.json(updated);
  });

  app.delete('/api/images/:id', requireAuth, (req, res) => {
    res.json({ ok: deleteImage(String(req.params.id)) });
  });

  // --- TEMPLATES & PLATES ---
  app.get('/api/templates', requireAuth, (req, res) => {
    const brandId = req.query.brandId ? String(req.query.brandId) : undefined;
    res.json(listTemplates(brandId));
  });

  app.post('/api/templates', requireAuth, (req, res) => {
    const saved = saveTemplate(req.body);
    res.status(201).json(saved);
  });

  app.delete('/api/templates/:id', requireAuth, (req, res) => {
    res.json({ ok: deleteTemplate(String(req.params.id)) });
  });

  app.get('/api/plates', requireAuth, (req, res) => {
    const brandId = req.query.brandId ? String(req.query.brandId) : undefined;
    res.json(listGeneratedPlates(brandId));
  });

  app.post('/api/plates', requireAuth, (req: AuthenticatedRequest, res) => {
    const { vehicle_id, modality_id, brand_id, template_id, status, snapshot_data } = req.body || {};
    const existing = listGeneratedPlates(brand_id).filter(
      (p) => p.vehicle_id === vehicle_id && p.modality_id === modality_id
    );
    const created = createGeneratedPlate({
      vehicle_id,
      modality_id,
      brand_id,
      template_id: template_id || null,
      version_number: existing.length + 1,
      status: status || 'validado',
      snapshot_data: snapshot_data || {},
      generated_by: req.user!.email,
    });
    res.status(201).json(created);
  });

  // --- CATALOGS & HISTORY ---
  app.get('/api/catalogs', requireAuth, (req, res) => {
    const brandId = req.query.brandId ? String(req.query.brandId) : undefined;
    res.json(listCatalogs(brandId, false));
  });

  app.post(
    '/api/catalogs',
    requireAuth,
    pdfUpload.single('pdf'),
    (req: AuthenticatedRequest, res) => {
      const { brand_id, title, orientation, page_count, vehicle_count, status } = req.body || {};
      if (!brand_id || !title) {
        res.status(400).json({ error: 'Marca y título del catálogo son obligatorios.' });
        return;
      }
      const existing = listCatalogs(String(brand_id), false);
      const versionLabel = `v${existing.length + 1}.0`;
      let pdfPath: string | null = null;

      if (req.file) {
        const safeName = `${Date.now()}_${crypto.randomBytes(4).toString('hex')}_catalogo.pdf`;
        const dest = path.resolve(STORAGE_PATHS.CATALOGS_DIR, safeName);
        if (dest.startsWith(STORAGE_PATHS.CATALOGS_DIR + path.sep)) {
          fs.writeFileSync(dest, req.file.buffer);
          pdfPath = dest;
        }
      }

      const sourceDocs = req.body.source_documents ? JSON.parse(req.body.source_documents) : [];
      const snapshotPlates = req.body.snapshot_plates ? JSON.parse(req.body.snapshot_plates) : [];

      const created = createCatalogVersion({
        brand_id: String(brand_id),
        version_label: versionLabel,
        title: String(title),
        status: (status as any) || 'publicado',
        orientation: orientation === 'landscape' ? 'landscape' : 'portrait',
        page_count: Number(page_count || 1),
        vehicle_count: Number(vehicle_count || 0),
        source_documents: sourceDocs,
        snapshot_plates: snapshotPlates,
        pdf_storage_path: pdfPath,
        created_by: req.user!.email,
      });

      addAuditLog({
        user_email: req.user!.email,
        action: 'generar_catalogo_pdf',
        entity_type: 'catalog',
        entity_id: created.id,
        details: { version: versionLabel, brand_id, vehicle_count },
      });

      res.status(201).json(created);
    }
  );

  app.get('/api/catalogs/:id/download', requireAuth, (req, res) => {
    const cat = getCatalogById(String(req.params.id));
    if (!cat) {
      res.status(404).json({ error: 'Catálogo no encontrado.' });
      return;
    }
    if (!cat.pdf_storage_path || !fs.existsSync(cat.pdf_storage_path)) {
      res.status(404).json({ error: 'El archivo PDF histórico no se encuentra en almacenamiento.' });
      return;
    }
    const cleanTitle = cat.title.replace(/[^a-zA-Z0-9_-]/g, '_');
    res.download(cat.pdf_storage_path, `${cleanTitle}_${cat.version_label}.pdf`);
  });

  app.get('/api/audit-logs', requireAuth, (_req, res) => {
    res.json(listAuditLogs(200));
  });

  // --- VITE / STATIC FRONTEND ---
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NAVE.Plan servidor activo en http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Error iniciando NAVE.Plan:', err);
  process.exit(1);
});
