import mammoth from 'mammoth';
import { PDFDocument } from 'pdf-lib';
import * as XLSX from 'xlsx';

export interface ParsedDocumentPreview {
  pageCount: number | null;
  extractedTextForAi: string | null;
  sheetNames: string[];
}

export async function parseDocumentStructure(buffer: Buffer, mimeType: string, fileName: string): Promise<ParsedDocumentPreview> {
  const lower = fileName.toLowerCase();

  if (mimeType === 'application/pdf' || lower.endsWith('.pdf')) {
    try {
      const pdfDoc = await PDFDocument.load(buffer, { ignoreEncryption: true });
      return {
        pageCount: pdfDoc.getPageCount(),
        extractedTextForAi: null, // Se envía como binario multimodal directo a Gemini
        sheetNames: [],
      };
    } catch {
      return { pageCount: null, extractedTextForAi: null, sheetNames: [] };
    }
  }

  if (
    lower.endsWith('.xlsx') ||
    lower.endsWith('.xls') ||
    lower.endsWith('.csv') ||
    mimeType.includes('spreadsheet') ||
    mimeType.includes('excel') ||
    mimeType === 'text/csv'
  ) {
    const workbook = XLSX.read(buffer, { type: 'buffer', cellDates: true });
    const lines: string[] = [];
    for (const sheetName of workbook.SheetNames) {
      const sheet = workbook.Sheets[sheetName];
      lines.push(`=== HOJA: ${sheetName} ===`);
      const range = XLSX.utils.decode_range(sheet['!ref'] || 'A1:A1');
      const maxRow = Math.min(range.e.r, 400);
      const maxCol = Math.min(range.e.c, 35);
      for (let r = range.s.r; r <= maxRow; r++) {
        const rowCells: string[] = [];
        for (let c = range.s.c; c <= maxCol; c++) {
          const addr = XLSX.utils.encode_cell({ r, c });
          const cell = sheet[addr];
          if (cell && cell.v !== undefined && cell.v !== null && String(cell.v).trim() !== '') {
            rowCells.push(`${addr}: ${cell.w || cell.v}`);
          }
        }
        if (rowCells.length > 0) {
          lines.push(`Fila ${r + 1} -> ${rowCells.join(' | ')}`);
        }
      }
    }
    return {
      pageCount: workbook.SheetNames.length,
      extractedTextForAi: lines.join('\n'),
      sheetNames: workbook.SheetNames,
    };
  }

  if (
    lower.endsWith('.docx') ||
    mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    const result = await mammoth.extractRawText({ buffer });
    return {
      pageCount: 1,
      extractedTextForAi: result.value,
      sheetNames: [],
    };
  }

  // Imágenes (PNG, JPG, WEBP) se envían directamente a Gemini como inlineData
  return {
    pageCount: 1,
    extractedTextForAi: null,
    sheetNames: [],
  };
}
