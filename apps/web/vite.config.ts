// SPDX-License-Identifier: MIT OR Apache-2.0
import {defineConfig} from 'vite';
import {fileURLToPath} from 'node:url';
export default defineConfig({root:'product',base:'./',publicDir:false,oxc:{jsx:{runtime:'automatic'}},build:{target:'es2022',outDir:'../dist',emptyOutDir:false},server:{host:'127.0.0.1',fs:{allow:[fileURLToPath(new URL('../..',import.meta.url))]}},resolve:{dedupe:['react','react-dom']}});
