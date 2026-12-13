export default ({ isSsrBuild }: { isSsrBuild?: boolean }) => ({
  server: {
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.tmp/**'] },
    proxy: { '/api/profile': 'http://127.0.0.1:18642' }
  },
  build: {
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
