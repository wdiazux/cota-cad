import { defineConfig } from 'astro/config';
import react from '@astrojs/react';
import { loadEnv } from 'vite';

const env = loadEnv(process.env.NODE_ENV ?? 'production', process.cwd(), 'PUBLIC_');
const site = process.env.PUBLIC_SITE_URL ?? env.PUBLIC_SITE_URL ?? 'http://localhost:4331';

const appFallback = {
  name: 'app-deep-links',
  configureServer(server) {
    server.middlewares.use((req, _res, next) => {
      const url = req.url ?? '';
      if (url.startsWith('/app/') && !url.startsWith('/app/@') && !/\.[a-z0-9]+(\?|$)/i.test(url.split('?')[0])) {
        req.url = '/app/';
      }
      next();
    });
  },
};

export default defineConfig({
  site,
  integrations: [react()],
  devToolbar: { enabled: false },
  vite: { plugins: [appFallback] },
});
