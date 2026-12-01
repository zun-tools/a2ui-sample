import {defineConfig} from 'vite';
import react from '@vitejs/plugin-react';

// 画面は 5173 番。/api はバックエンド（8787 番）へ回す
export default defineConfig({
  plugins: [react()],
  server: {host: '127.0.0.1', port: 5173, strictPort: true, proxy: {'/api': 'http://127.0.0.1:8787'}},
});
