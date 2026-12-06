import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

/** Preload the 3D chunk with the HTML so it downloads in parallel with the main bundle */
function preload3D(): Plugin {
  return {
    name: 'rushd-preload-3d',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        const chunk = Object.values(ctx.bundle ?? {}).find((c) => c.type === 'chunk' && c.name === 'Experience')
        if (!chunk) return html
        return html.replace('</head>', `  <link rel="modulepreload" crossorigin href="/${chunk.fileName}">
  </head>`)
      },
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), preload3D()],
  build: { chunkSizeWarningLimit: 1200 },
  // production hosts serve the build with `npm start` under their own domain
  preview: process.env.PORT ? { host: '0.0.0.0', port: Number(process.env.PORT), strictPort: true, allowedHosts: true } : { allowedHosts: true },
})
