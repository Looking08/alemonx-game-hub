import { defineConfig } from 'lvyjs'

export default defineConfig({
  build: {
    tsdown: {
      entry: ['src/**/*.{js,mjs,ts}', '!src/game/menu/render.mjs']
    }
  }
})
