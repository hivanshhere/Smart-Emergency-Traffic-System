import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv, searchForWorkspaceRoot } from 'vite';

const reports = fileURLToPath(new URL('../docs/', import.meta.url));

export default defineConfig(({ mode }) => {
  const { TRAFFIC_API_TARGET } = loadEnv(mode, process.cwd(), 'TRAFFIC_API_');
  const proxy = { '/api': TRAFFIC_API_TARGET || 'http://127.0.0.1:3001' };

  return {
    plugins: [react(), tailwindcss()],
    server: {
      host: '127.0.0.1', port: 5173, strictPort: true, proxy,
      fs: { allow: [searchForWorkspaceRoot(process.cwd()), reports] },
    },
    preview: { host: '127.0.0.1', proxy },
  };
});
