import { createClient } from '@supabase/supabase-js';
import type { NextFunction, Request, Response } from 'express';
import type { AuthUser } from '../src/types';

export interface AuthenticatedRequest extends Request {
  user?: AuthUser;
  accessToken?: string;
}

export async function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const url = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
  const anonKey = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    res.status(503).json({
      error: 'Configurá SUPABASE_URL y SUPABASE_ANON_KEY en Secrets para habilitar la autenticación.',
    });
    return;
  }

  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sesión requerida. Iniciá sesión con tu cuenta autorizada.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Token de acceso inválido.' });
    return;
  }

  try {
    const supabase = createClient(url, anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data, error } = await supabase.auth.getUser(token);
    if (error || !data.user) {
      res.status(401).json({ error: 'Tu sesión expiró o no es válida.' });
      return;
    }

    req.user = {
      id: data.user.id,
      email: data.user.email || '',
      full_name:
        (typeof data.user.user_metadata?.full_name === 'string' && data.user.user_metadata.full_name) ||
        data.user.email ||
        'Marketing NAVE.Plan',
    };
    req.accessToken = token;
    next();
  } catch {
    res.status(401).json({ error: 'No se pudo validar la sesión con Supabase.' });
  }
}
