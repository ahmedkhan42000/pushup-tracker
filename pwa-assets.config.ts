import { defineConfig, minimal2023Preset } from '@vite-pwa/assets-generator/config'

export default defineConfig({
  headLinkOptions: { preset: '2023' },
  preset: {
    ...minimal2023Preset,
    maskable: { ...minimal2023Preset.maskable, padding: 0, resizeOptions: { background: '#f2540c' } },
    apple: { ...minimal2023Preset.apple, padding: 0, resizeOptions: { background: '#f2540c' } },
  },
  images: ['public/icon.svg'],
})
