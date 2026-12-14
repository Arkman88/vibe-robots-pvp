import { type ViteDevServer } from 'vite'
import { attachRooms } from './server/pvp/attachRooms'

export default ({ isSsrBuild }: { isSsrBuild?: boolean }) => ({
  plugins: [{
    name: 'pvp-rooms',
    configureServer({ httpServer }: ViteDevServer) {
      if (httpServer) {
        attachRooms(httpServer)
      }
    }
  }],
  server: {
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.tmp/**'] },
    proxy: { '/api/profile': 'http://127.0.0.1:18642' }
  },
  build: {
    copyPublicDir: !isSsrBuild,
    rollupOptions: {
      output: {
        manualChunks: isSsrBuild ? undefined : {
          three: ['three'],
          react: ['react', 'react-dom/client']
        }
      }
    }
  }
})
