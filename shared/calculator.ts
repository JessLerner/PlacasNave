/**
 * Motor determinista de cálculos comerciales y formateo argentino (ARS / DD/MM/AAAA).
 * No utiliza IA ni eval() inseguro. Soporta aritmética pura (+, -, *, /, paréntesis)
 * y funciones seguras: round(), floor(), ceil(), min(), max().
 */

export function formatARS(value: number | string | null | undefined, decimals = 0): string {
  if (value === null || value === undefined || value === '') return 'Pendiente de completar';
  const num = typeof value === 'string' ? parseFloat(value) : value;
  if (Number.isNaN(num)) return 'Pendiente de completar';
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(num);
}

export function formatDateAR(dateInput: string | Date | null | undefined): string {
  if (!dateInput) return 'Pendiente de completar';
  if (typeof dateInput === 'string') {
    const isoMatch = dateInput.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (isoMatch) {
      return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
    }
    const arMatch = dateInput.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (arMatch) return dateInput;
  }
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return 'Pendiente de completar';
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
}

export function formatNumberAR(value: number | null | undefined, decimals = 2): string {
  if (value === null || value === undefined || Number.isNaN(value)) return 'Pendiente de completar';
  return new Intl.NumberFormat('es-AR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

type Token =
  | { type: 'num'; value: number }
  | { type: 'ident'; value: string }
  | { type: 'op'; value: string }
  | { type: 'paren'; value: '(' | ')' }
  | { type: 'comma' };

function tokenize(expr: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      while (i < expr.length && /[0-9.]/.test(expr[i])) {
        numStr += expr[i++];
      }
      const val = Number(numStr);
      if (Number.isNaN(val)) throw new Error(`Número inválido en fórmula: ${numStr}`);
      tokens.push({ type: 'num', value: val });
      continue;
    }
    if (/[a-zA-Z_]/.test(ch)) {
      let ident = '';
      while (i < expr.length && /[a-zA-Z0-9_]/.test(expr[i])) {
        ident += expr[i++];
      }
      tokens.push({ type: 'ident', value: ident });
      continue;
    }
    if (ch === '+' || ch === '-' || ch === '*' || ch === '/') {
      tokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }
    if (ch === '(' || ch === ')') {
      tokens.push({ type: 'paren', value: ch });
      i++;
      continue;
    }
    if (ch === ',') {
      tokens.push({ type: 'comma' });
      i++;
      continue;
    }
    throw new Error(`Carácter no permitido en fórmula: "${ch}"`);
  }
  return tokens;
}

export function evaluateFormula(
  expression: string,
  variables: Record<string, number | null | undefined>
): { ok: true; value: number } | { ok: false; error: string; missingVars: string[] } {
  const missingVars: string[] = [];
  try {
    const tokens = tokenize(expression);
    let pos = 0;

    const peek = () => tokens[pos];
    const consume = () => tokens[pos++];

    function parseExpression(): number {
      let left = parseTerm();
      while (peek()?.type === 'op' && (peek() as any).value in { '+': 1, '-': 1 }) {
        const op = (consume() as { type: 'op'; value: string }).value;
        const right = parseTerm();
        left = op === '+' ? left + right : left - right;
      }
      return left;
    }

    function parseTerm(): number {
      let left = parseFactor();
      while (peek()?.type === 'op' && (peek() as any).value in { '*': 1, '/': 1 }) {
        const op = (consume() as { type: 'op'; value: string }).value;
        const right = parseFactor();
        if (op === '/') {
          if (right === 0) throw new Error('División por cero en fórmula');
          left = left / right;
        } else {
          left = left * right;
        }
      }
      return left;
    }

    function parseFactor(): number {
      const tok = peek();
      if (!tok) throw new Error('Expresión incompleta');
      if (tok.type === 'op' && (tok.value === '+' || tok.value === '-')) {
        consume();
        const val = parseFactor();
        return tok.value === '-' ? -val : val;
      }
      if (tok.type === 'num') {
        consume();
        return tok.value;
      }
      if (tok.type === 'paren' && tok.value === '(') {
        consume();
        const val = parseExpression();
        const closing = consume();
        if (!closing || closing.type !== 'paren' || closing.value !== ')') {
          throw new Error('Falta paréntesis de cierre');
        }
        return val;
      }
      if (tok.type === 'ident') {
        consume();
        const next = peek();
        if (next && next.type === 'paren' && next.value === '(') {
          consume();
          const args: number[] = [];
          if (!(peek()?.type === 'paren' && (peek() as any).value === ')')) {
            args.push(parseExpression());
            while (peek()?.type === 'comma') {
              consume();
              args.push(parseExpression());
            }
          }
          const closing = consume();
          if (!closing || closing.type !== 'paren' || closing.value !== ')') {
            throw new Error(`Falta paréntesis de cierre en ${tok.value}()`);
          }
          switch (tok.value.toLowerCase()) {
            case 'round':
              return Math.round(args[0] ?? 0);
            case 'floor':
              return Math.floor(args[0] ?? 0);
            case 'ceil':
              return Math.ceil(args[0] ?? 0);
            case 'min':
              return Math.min(...args);
            case 'max':
              return Math.max(...args);
            default:
              throw new Error(`Función desconocida: ${tok.value}`);
          }
        }
        const varVal = variables[tok.value];
        if (varVal === null || varVal === undefined || Number.isNaN(Number(varVal))) {
          missingVars.push(tok.value);
          return NaN;
        }
        return Number(varVal);
      }
      throw new Error('Token inesperado en fórmula');
    }

    const result = parseExpression();
    if (pos < tokens.length) {
      throw new Error('Tokens sobrantes al final de la fórmula');
    }
    if (missingVars.length > 0 || Number.isNaN(result) || !Number.isFinite(result)) {
      return {
        ok: false,
        error:
          missingVars.length > 0
            ? `Faltan variables base: ${[...new Set(missingVars)].join(', ')}`
            : 'Resultado numérico inválido',
        missingVars: [...new Set(missingVars)],
      };
    }
    return { ok: true, value: Math.round(result * 100) / 100 };
  } catch (err: any) {
    return { ok: false, error: err?.message ?? 'Error evaluando fórmula', missingVars };
  }
}

export const CALCULATOR_VARIABLES_CATALOG = [
  { key: 'list_price', label: 'Precio de lista' },
  { key: 'mobile_value', label: 'Valor móvil' },
  { key: 'cash_price', label: 'Precio de contado' },
  { key: 'promo_price', label: 'Precio promocional' },
  { key: 'total_installments', label: 'Cantidad total de cuotas' },
  { key: 'financed_pct', label: 'Porcentaje financiado' },
  { key: 'financed_amount', label: 'Monto financiado' },
  { key: 'down_payment', label: 'Anticipo' },
  { key: 'reservation_amount', label: 'Reserva' },
  { key: 'pure_installment', label: 'Cuota pura' },
  { key: 'first_installment', label: 'Primera cuota' },
  { key: 'admin_fees', label: 'Gastos administrativos' },
  { key: 'delivery_fees', label: 'Gastos de entrega' },
  { key: 'registration_fees', label: 'Gastos de patentamiento' },
  { key: 'subscription_fee', label: 'Derecho de suscripción' },
  { key: 'adjudication_fee', label: 'Derecho de adjudicación' },
];
