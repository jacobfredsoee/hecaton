import { defineConfig } from 'electron-vite'
import type { Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { contentSecurityPolicy } from './src/main/security'

/**
 * Puts the Content Security Policy into the window's HTML as a meta tag. The
 * built app gets the strict policy. The dev server gets a looser one, because
 * hot reload needs inline scripts and styles and a WebSocket to the dev server.
 */
function cspMetaTag(): Plugin {
  return {
    name: 'hecaton-csp',
    transformIndexHtml(_html, ctx) {
      const mode = ctx.server ? 'development' : 'production'
      return [
        {
          tag: 'meta',
          attrs: { 'http-equiv': 'Content-Security-Policy', content: contentSecurityPolicy(mode) },
          injectTo: 'head-prepend'
        }
      ]
    }
  }
}

export default defineConfig({
  main: {},
  preload: {},
  renderer: {
    plugins: [react(), cspMetaTag()]
  }
})
