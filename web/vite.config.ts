import {defineConfig} from 'vite'
import {fileURLToPath} from 'node:url'
export default defineConfig({
 root:fileURLToPath(new URL('.',import.meta.url)),
 build:{outDir:'../dist/web',emptyOutDir:true},
 server:{proxy:{'/api':'http://localhost:3000'}}
})
