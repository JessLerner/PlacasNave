import { AlertTriangle, Download, KeyRound } from 'lucide-react';
import React, { useState } from 'react';
import { apiFetch, setAuthToken } from '../api';
import { getBrowserSupabaseClient } from '../supabaseClient';
import type { AuthUser } from '../types';

interface AuthGateProps {
  companyName: string;
  supabaseConfig: {
    configured: boolean;
    hasUrl: boolean;
    hasAnonKey: boolean;
    url: string | null;
    anonKey: string | null;
  };
  onAuthenticated: (user: AuthUser) => void;
}

export function AuthGate({ companyName, supabaseConfig, onAuthenticated }: AuthGateProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const supabase = getBrowserSupabaseClient(supabaseConfig.url, supabaseConfig.anonKey);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase) {
      setError('Faltan configurar SUPABASE_URL y SUPABASE_ANON_KEY en Secrets.');
      return;
    }

    setError(null);
    setLoading(true);
    try {
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (signInError || !data.session || !data.user) {
        throw new Error(signInError?.message || 'Credenciales inválidas.');
      }

      setAuthToken(data.session.access_token);
      onAuthenticated({
        id: data.user.id,
        email: data.user.email || email.trim(),
        full_name:
          (typeof data.user.user_metadata?.full_name === 'string' && data.user.user_metadata.full_name) ||
          data.user.email ||
          'Marketing NAVE.Plan',
      });
    } catch (err: any) {
      setError(err?.message || 'No se pudo iniciar sesión.');
    } finally {
      setLoading(false);
    }
  }

  async function handleDownloadSql() {
    try {
      const sql = await apiFetch<string>('/api/system/migration-sql');
      const blob = new Blob([sql], { type: 'text/sql;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = '001_initial_schema.sql';
      a.click();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      setError(err?.message || 'No se pudo descargar el archivo SQL.');
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="w-full max-w-md bg-white border border-slate-200 rounded-xl p-8">
        <div className="mb-6">
          <p className="text-xs font-medium text-slate-500">Uso interno · Departamento de Marketing</p>
          <h1 className="text-2xl font-bold text-slate-900 mt-1">{companyName}</h1>
          <p className="text-sm text-slate-600 mt-2">
            Ingresá con tu cuenta autorizada de Supabase para administrar documentación, placas y catálogos comerciales.
          </p>
        </div>

        {!supabaseConfig.configured && (
          <div className="mb-5 p-4 rounded-lg border border-amber-200 bg-amber-50 text-xs text-amber-900 space-y-2.5">
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
              <div>
                <p className="font-semibold">Configuración de Supabase requerida</p>
                <p className="mt-1 leading-relaxed">
                  Cargá <span className="font-mono">SUPABASE_URL</span> y{' '}
                  <span className="font-mono">SUPABASE_ANON_KEY</span> en <strong>Settings &gt; Secrets</strong>, ejecutá el esquema SQL en Supabase y creá tu cuenta autorizada en{' '}
                  <strong>Authentication &gt; Users</strong> (con registro público desactivado).
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleDownloadSql}
              className="px-3 py-1.5 bg-white border border-amber-300 text-amber-900 font-medium rounded-lg hover:bg-amber-100/60 inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Descargar 001_initial_schema.sql</span>
            </button>
          </div>
        )}

        {error && (
          <div className="mb-4 p-3 rounded-lg border border-red-200 bg-red-50 text-xs text-red-700">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Correo electrónico autorizado</label>
            <input
              type="email"
              required
              disabled={!supabaseConfig.configured}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="marketing@naveplan.com.ar"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-100"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">Contraseña</label>
            <input
              type="password"
              required
              disabled={!supabaseConfig.configured}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Contraseña de acceso"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 disabled:bg-slate-100"
            />
          </div>

          <button
            type="submit"
            disabled={loading || !supabaseConfig.configured}
            className="w-full py-2.5 px-4 bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-sm font-semibold rounded-lg transition-colors flex items-center justify-center gap-2 whitespace-nowrap"
          >
            <KeyRound className="w-4 h-4" />
            <span>{loading ? 'Verificando acceso...' : 'Iniciar Sesión'}</span>
          </button>
        </form>

        <div className="mt-6 pt-5 border-t border-slate-100 text-xs text-slate-500">
          Acceso privado protegido por Supabase Auth. El registro público de usuarios se encuentra deshabilitado.
        </div>
      </div>
    </div>
  );
}
