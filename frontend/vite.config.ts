import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, import.meta.dirname, 'VITE_');
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY;

  if (!env.VITE_SUPABASE_URL || !key) {
    throw new Error('Configure VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY.');
  }
  if (isSecretKey(key)) {
    throw new Error(
      'VITE_SUPABASE_PUBLISHABLE_KEY contém uma chave secreta. Ela ignora o RLS e ficaria pública no site; use a chave "publishable" (ou "anon").',
    );
  }

  return {
    // O GitHub Pages publica o site em /<nome-do-repositorio>/.
    base: process.env.BASE_PATH ?? '/',
    plugins: [react(), tailwindcss()],
    server: { port: 5173 },
  };
});

function isSecretKey(key: string): boolean {
  if (key.startsWith('sb_secret_')) return true;
  const payload = key.split('.')[1];
  if (!payload) return false;
  return Buffer.from(payload, 'base64url').toString().includes('service_role');
}
