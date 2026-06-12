import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, type Plugin} from 'vite';

// Custom Vite plugin to proxy Google OAuth token exchange (bypasses CORS)
function gdriveTokenProxy(): Plugin {
  return {
    name: 'gdrive-token-proxy',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url === '/api/exchange-oauth-code' && req.method === 'POST') {
          let body = '';
          req.on('data', (chunk: string) => { body += chunk; });
          req.on('end', async () => {
            try {
              const { code, clientId, clientSecret, redirectUri } = JSON.parse(body);
              const response = await fetch("https://oauth2.googleapis.com/token", {
                method: "POST",
                headers: {
                  "Content-Type": "application/x-www-form-urlencoded"
                },
                body: new URLSearchParams({
                  grant_type: "authorization_code",
                  code: code,
                  client_id: clientId,
                  client_secret: clientSecret,
                  redirect_uri: redirectUri
                })
              });
              
              const data = await response.json();
              res.writeHead(response.status, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify(data));
            } catch (err: any) {
              res.writeHead(500, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ error: err.message || err }));
            }
          });
          return;
        }

        if (req.url === '/api/refresh-gdrive-token' && req.method === 'POST') {
          let body = '';
          req.on('data', (chunk: string) => { body += chunk; });
          req.on('end', async () => {
            try {
              const { refreshToken, clientId, clientSecret } = JSON.parse(body);
              const response = await fetch("https://oauth2.googleapis.com/token", {
                method: "POST",
                headers: {
                  "Content-Type": "application/x-www-form-urlencoded"
                },
                body: new URLSearchParams({
                  grant_type: "refresh_token",
                  refresh_token: refreshToken,
                  client_id: clientId,
                  client_secret: clientSecret
                })
              });
              
              const data = await response.json();
              res.writeHead(response.status, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify(data));
            } catch (err: any) {
              res.writeHead(500, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ error: err.message || err }));
            }
          });
          return;
        }

        if (req.url === '/api/get-gdrive-token' && req.method === 'POST') {
          let body = '';
          req.on('data', (chunk: string) => { body += chunk; });
          req.on('end', async () => {
            try {
              const { assertion } = JSON.parse(body);
              
              const response = await fetch("https://oauth2.googleapis.com/token", {
                method: "POST",
                headers: {
                  "Content-Type": "application/x-www-form-urlencoded"
                },
                body: new URLSearchParams({
                  grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
                  assertion: assertion
                })
              });
              
              const data = await response.json();
              res.writeHead(response.status, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify(data));
            } catch (err: any) {
              res.writeHead(500, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ error: err.message || err }));
            }
          });
          return;
        }
        next();
      });
    }
  };
}

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(), gdriveTokenProxy()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    optimizeDeps: {
      exclude: [
        '@google/genai',
        'express',
        'node-fetch',
        'gaxios',
        'gcp-metadata',
        'google-auth-library',
        'dotenv'
      ],
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
