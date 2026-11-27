import { GoogleGenAI, Type } from '@google/genai';
import fs from 'node:fs';
import { parseDocumentStructure } from './parser';

export interface ExtractedFieldWithProvenance {
  value: string | number | null;
  unit_or_format: string | null;
  page_or_sheet: string | null;
  text_snippet: string | null;
  confidence_score: number;
}

export interface ExtractedModalityItem {
  brand_name: string;
  model: string;
  version: string;
  year_line: string | null;
  model_code: string | null;
  commercial_code: string | null;
  engine: string | null;
  transmission: string | null;
  fuel: string | null;
  segment: string | null;
  highlights: string[];
  modality_name: string;
  plan_name: string | null;
  plan_type: string | null;
  total_installments: number | null;
  visibility_scope: 'publico' | 'interno';
  list_price: number | null;
  mobile_value: number | null;
  cash_price: number | null;
  promo_price: number | null;
  discounts: string | null;
  admin_fees: number | null;
  delivery_fees: number | null;
  registration_fees: number | null;
  reservation_amount: number | null;
  down_payment: number | null;
  min_integration: string | null;
  financed_amount: number | null;
  financed_pct: number | null;
  pure_installment: number | null;
  first_installment: number | null;
  promo_installments: string | null;
  later_installments: string | null;
  extraordinary_installments: string | null;
  subscription_fee: number | null;
  adjudication_fee: number | null;
  min_bid: string | null;
  agreed_delivery: string | null;
  delivery_installment: string | null;
  adjudication_conditions: string | null;
  withdrawal_requirements: string | null;
  model_change_rules: string | null;
  version_differences: string | null;
  special_bonuses: string | null;
  restrictions: string | null;
  particular_conditions: string | null;
  valid_from: string | null;
  valid_until: string | null;
  notes: string | null;
  is_explicit_discontinuation: boolean;
  discontinuation_reason: string | null;
  page_or_sheet: string;
  supporting_snippet: string;
  confidence_score: number;
  installment_schedule: Array<{
    range_label: string;
    pure_installment: number | null;
    admin_fee: number | null;
    subscription_fee_prorated: number | null;
    life_insurance: number | null;
    iva: number | null;
    deferment_pct: number | null;
    deferment_amount: number | null;
    recovery_amount: number | null;
    bonus_amount: number | null;
    delivery_fee: number | null;
    bank_taxes: number | null;
    total_installment: number | null;
    total_without_taxes: number | null;
  }>;
  discovered_custom_fields: Array<{
    key: string;
    label: string;
    value: string;
    scope: 'publico' | 'interno';
  }>;
}

export interface DocumentExtractionResult {
  document_meta: {
    detected_brands: string[];
    detected_doc_type: string;
    circular_number: string | null;
    issue_date: string | null;
    valid_from: string | null;
    valid_until: string | null;
    prior_circular_references: string[];
    general_footnotes: string[];
    explicit_discontinuations: string[];
    summary: string;
  };
  items: ExtractedModalityItem[];
  tokens_used: number;
  estimated_cost_usd: number;
}

const EXTRACTION_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    document_meta: {
      type: Type.OBJECT,
      properties: {
        detected_brands: { type: Type.ARRAY, items: { type: Type.STRING } },
        detected_doc_type: { type: Type.STRING },
        circular_number: { type: Type.STRING, nullable: true },
        issue_date: { type: Type.STRING, nullable: true, description: 'Formato YYYY-MM-DD si existe' },
        valid_from: { type: Type.STRING, nullable: true, description: 'Formato YYYY-MM-DD si existe' },
        valid_until: { type: Type.STRING, nullable: true, description: 'Formato YYYY-MM-DD si existe' },
        prior_circular_references: { type: Type.ARRAY, items: { type: Type.STRING } },
        general_footnotes: { type: Type.ARRAY, items: { type: Type.STRING } },
        explicit_discontinuations: { type: Type.ARRAY, items: { type: Type.STRING } },
        summary: { type: Type.STRING },
      },
      required: ['detected_brands', 'detected_doc_type', 'prior_circular_references', 'general_footnotes', 'explicit_discontinuations', 'summary'],
    },
    items: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          brand_name: { type: Type.STRING },
          model: { type: Type.STRING },
          version: { type: Type.STRING },
          year_line: { type: Type.STRING, nullable: true },
          model_code: { type: Type.STRING, nullable: true },
          commercial_code: { type: Type.STRING, nullable: true },
          engine: { type: Type.STRING, nullable: true },
          transmission: { type: Type.STRING, nullable: true },
          fuel: { type: Type.STRING, nullable: true },
          segment: { type: Type.STRING, nullable: true },
          highlights: { type: Type.ARRAY, items: { type: Type.STRING } },
          modality_name: { type: Type.STRING },
          plan_name: { type: Type.STRING, nullable: true },
          plan_type: { type: Type.STRING, nullable: true },
          total_installments: { type: Type.INTEGER, nullable: true },
          visibility_scope: { type: Type.STRING, description: "'publico' o 'interno'" },
          list_price: { type: Type.NUMBER, nullable: true },
          mobile_value: { type: Type.NUMBER, nullable: true },
          cash_price: { type: Type.NUMBER, nullable: true },
          promo_price: { type: Type.NUMBER, nullable: true },
          discounts: { type: Type.STRING, nullable: true },
          admin_fees: { type: Type.NUMBER, nullable: true },
          delivery_fees: { type: Type.NUMBER, nullable: true },
          registration_fees: { type: Type.NUMBER, nullable: true },
          reservation_amount: { type: Type.NUMBER, nullable: true },
          down_payment: { type: Type.NUMBER, nullable: true },
          min_integration: { type: Type.STRING, nullable: true },
          financed_amount: { type: Type.NUMBER, nullable: true },
          financed_pct: { type: Type.NUMBER, nullable: true },
          pure_installment: { type: Type.NUMBER, nullable: true },
          first_installment: { type: Type.NUMBER, nullable: true },
          promo_installments: { type: Type.STRING, nullable: true },
          later_installments: { type: Type.STRING, nullable: true },
          extraordinary_installments: { type: Type.STRING, nullable: true },
          subscription_fee: { type: Type.NUMBER, nullable: true },
          adjudication_fee: { type: Type.NUMBER, nullable: true },
          min_bid: { type: Type.STRING, nullable: true },
          agreed_delivery: { type: Type.STRING, nullable: true },
          delivery_installment: { type: Type.STRING, nullable: true },
          adjudication_conditions: { type: Type.STRING, nullable: true },
          withdrawal_requirements: { type: Type.STRING, nullable: true },
          model_change_rules: { type: Type.STRING, nullable: true },
          version_differences: { type: Type.STRING, nullable: true },
          special_bonuses: { type: Type.STRING, nullable: true },
          restrictions: { type: Type.STRING, nullable: true },
          particular_conditions: { type: Type.STRING, nullable: true },
          valid_from: { type: Type.STRING, nullable: true },
          valid_until: { type: Type.STRING, nullable: true },
          notes: { type: Type.STRING, nullable: true },
          is_explicit_discontinuation: { type: Type.BOOLEAN },
          discontinuation_reason: { type: Type.STRING, nullable: true },
          page_or_sheet: { type: Type.STRING },
          supporting_snippet: { type: Type.STRING },
          confidence_score: { type: Type.NUMBER },
          installment_schedule: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                range_label: { type: Type.STRING },
                pure_installment: { type: Type.NUMBER, nullable: true },
                admin_fee: { type: Type.NUMBER, nullable: true },
                subscription_fee_prorated: { type: Type.NUMBER, nullable: true },
                life_insurance: { type: Type.NUMBER, nullable: true },
                iva: { type: Type.NUMBER, nullable: true },
                deferment_pct: { type: Type.NUMBER, nullable: true },
                deferment_amount: { type: Type.NUMBER, nullable: true },
                recovery_amount: { type: Type.NUMBER, nullable: true },
                bonus_amount: { type: Type.NUMBER, nullable: true },
                delivery_fee: { type: Type.NUMBER, nullable: true },
                bank_taxes: { type: Type.NUMBER, nullable: true },
                total_installment: { type: Type.NUMBER, nullable: true },
                total_without_taxes: { type: Type.NUMBER, nullable: true },
              },
              required: ['range_label'],
            },
          },
          discovered_custom_fields: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                key: { type: Type.STRING },
                label: { type: Type.STRING },
                value: { type: Type.STRING },
                scope: { type: Type.STRING },
              },
              required: ['key', 'label', 'value', 'scope'],
            },
          },
        },
        required: [
          'brand_name',
          'model',
          'version',
          'modality_name',
          'visibility_scope',
          'is_explicit_discontinuation',
          'page_or_sheet',
          'supporting_snippet',
          'confidence_score',
          'installment_schedule',
          'discovered_custom_fields',
        ],
      },
    },
  },
  required: ['document_meta', 'items'],
};

const SYSTEM_PROMPT = `Eres un motor experto de extracción documental comercial automotriz para NAVE.Plan (Argentina).
REGLAS ESTRICTAS E INQUEBRANTABLES:
1. Extrae ÚNICAMENTE información explícita y comprobable en el documento adjunto. NUNCA inventes precios, cuotas, versiones, motorizaciones ni condiciones faltantes.
2. Si un dato no aparece en el documento, devuelve null.
3. Conserva cifras numéricas en ARS exactamente como figuran (sin puntos de miles en los campos numéricos JSON, usando punto decimal si hay centavos).
4. Convierte las fechas detectadas a formato ISO YYYY-MM-DD cuando sea posible (ej: 04/11/2026 -> 2026-11-04).
5. Un mismo documento puede contener múltiples marcas, modelos, versiones y planes/modalidades comerciales (ej: Plan Easy 70/30, Plan Plus 80/20, Contado, Crédito). No mezcles datos de planes distintos.
6. Detecta columnas o condiciones de uso interno comercial (ej: suscripción normal/ultra, comisiones, topes internos) y colócalas en discovered_custom_fields con scope='interno'. Los planes públicos usan scope='publico'.
7. Detecta avisos explícitos de discontinuación o anulación de condiciones anteriores (ej: "se discontinuarán", "deja sin efecto") y márcalos en explicit_discontinuations o is_explicit_discontinuation=true.
8. Para cada ítem indica page_or_sheet (ej: "Página 2" o "Hoja1!B12:H25"), supporting_snippet (fragmento literal breve) y confidence_score entre 0 y 1.
9. Extrae tablas completas de detalle de cuotas por tramos en installment_schedule.`;

async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 3): Promise<T> {
  let lastError: any;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err: any) {
      lastError = err;
      const msg = String(err?.message || '');
      // No reintentar errores de autenticación o clave inválida
      if (msg.includes('403') || msg.includes('401') || msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED')) {
        throw err;
      }
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, 1000 * Math.pow(2, attempt - 1)));
      }
    }
  }
  throw lastError;
}

export async function analyzeDocumentWithGemini(params: {
  filePath: string;
  fileName: string;
  mimeType: string;
  brandHint?: string | null;
  docTypeHint?: string | null;
}): Promise<DocumentExtractionResult> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY no está configurada en el servidor. Configurala en Settings > Secrets.');
  }

  const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const buffer = fs.readFileSync(params.filePath);
  const parsed = await parseDocumentStructure(buffer, params.mimeType, params.fileName);

  const parts: any[] = [];
  const hintPrompt = `Archivo: ${params.fileName}
Marca sugerida por el usuario: ${params.brandHint || 'Detectar automáticamente del documento'}
Tipo sugerido por el usuario: ${params.docTypeHint || 'Detectar automáticamente'}
Analiza todo el documento de principio a fin y extrae la totalidad de modelos, versiones, planes, tablas de cuotas, notas al pie y vigencias.`;

  if (parsed.extractedTextForAi) {
    parts.push({
      text: `${hintPrompt}\n\nContenido estructurado extraído con coordenadas:\n${parsed.extractedTextForAi.slice(0, 120000)}`,
    });
  } else {
    parts.push({
      inlineData: {
        mimeType: params.mimeType || 'application/pdf',
        data: buffer.toString('base64'),
      },
    });
    parts.push({ text: hintPrompt });
  }

  const response = await withRetry(() =>
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: { parts },
      config: {
        systemInstruction: SYSTEM_PROMPT,
        responseMimeType: 'application/json',
        responseSchema: EXTRACTION_SCHEMA,
      },
    })
  );

  const rawText = (response.text ?? '{}').trim();
  const parsedJson = JSON.parse(rawText);
  const tokensUsed = response.usageMetadata?.totalTokenCount ?? 0;
  // Estimación referencial de costo por token (~$0.0000005/token promedio)
  const estimatedCost = tokensUsed * 0.0000005;

  return {
    document_meta: parsedJson.document_meta,
    items: parsedJson.items || [],
    tokens_used: tokensUsed,
    estimated_cost_usd: estimatedCost,
  };
}
