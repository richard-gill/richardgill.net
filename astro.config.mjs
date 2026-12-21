import { defineConfig } from 'astro/config';
import tailwind from '@astrojs/tailwind';
import sitemap from '@astrojs/sitemap';

export default defineConfig({
  // Full site address: used for canonical URLs, share previews and the sitemap.
  // www is the live address (richardgill.net redirects to it), so canonicals must match.
  site: 'https://www.richardgill.net',
  integrations: [
    tailwind(),
    sitemap({
      // admin is private; aboutmeold is superseded by /aboutme.
      filter: (page) => !/\/(admin|aboutmeold)\/?$/.test(new URL(page).pathname),
      // Match the canonical URLs: no trailing slash except the home page.
      serialize: (item) => ({ ...item, url: item.url.replace(/([^/])\/+$/, '$1') }),
    }),
  ],
  output: 'static',
});
