import { defineConfig } from 'astro/config';
import tailwind from '@astrojs/tailwind';

export default defineConfig({
  // Full site address: used for share previews (og:image / og:url need absolute URLs).
  site: 'https://richardgill.net',
  integrations: [tailwind()],
  output: 'static',
});
