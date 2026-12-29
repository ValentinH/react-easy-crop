const path = require('node:path')

// Compile the copyable TSX with the local cropper so the browser exercises
// the snippet itself. The docs site and its dependencies aren't needed in CI.
module.exports = async function bundleOutputExample(source) {
  const { build } = await import('vite')
  const entry = path.resolve('output-example.tsx')
  const result = await build({
    configFile: false,
    define: { 'process.env.NODE_ENV': JSON.stringify('production') },
    logLevel: 'error',
    resolve: { alias: { 'react-easy-crop': path.resolve('src/index.ts') } },
    plugins: [
      {
        name: 'output-example',
        resolveId: (id) => (id === entry ? entry : null),
        load(id) {
          if (id !== entry) return
          return `
            import * as React from 'react'
            import { createRoot } from 'react-dom/client'
            ${source}
            const root = createRoot(document.getElementById('root'))
            window.showImage = (image) => root.render(<OutputExample image={image} />)
          `
        },
      },
    ],
    build: {
      write: false,
      lib: { entry, name: 'OutputExample', formats: ['iife'] },
    },
  })
  return result[0].output[0].code
}
