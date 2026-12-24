import globals from 'globals'
export default [
 {ignores:['dist/**','**/node_modules/**','test-output/**']},
 {files:['src/**/*.js','native/client.js'],languageOptions:{globals:{...globals.browser,LUCIDE:'readonly'}},rules:{'no-undef':'error','no-dupe-keys':'error','no-unreachable':'error','no-func-assign':'error','no-const-assign':'error','no-duplicate-case':'error','no-self-assign':'error','no-import-assign':'error','no-unsafe-optional-chaining':'error'}},
 {files:['*.mjs','tests/*.mjs','native/*.mjs'],languageOptions:{globals:{...globals.node,...globals.browser,SWARMFX_PACKS:'readonly',GPUBufferUsage:'readonly',GPUMapMode:'readonly',GPUTextureUsage:'readonly'}},rules:{'no-undef':'error','no-dupe-keys':'error','no-unreachable':'error'}}
]
