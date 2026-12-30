import { loadEnv } from 'vite';

// Search engines and link previews need full addresses. Set SITE_URL (in .env or the shell) to the
// public address and the build adds them, plus sitemap.xml. Without it these are left out.
export default ({ mode }) => {
  const raw = loadEnv(mode, process.cwd(), 'SITE_').SITE_URL;
  const site = raw ? raw.replace(/\/+$/, '') : '';
  return {
    base: site ? new URL(site + '/').pathname : '/',
    plugins: [{
      name: 'seo',
      apply: 'build',
      transformIndexHtml(html) {
        if (!site) return html;
        return html
          .replace(/content="[^"]*\/og\.jpg"/g, `content="${site}/og.jpg"`)
          .replace('"image":"/og.jpg"', `"url":"${site}/","image":"${site}/og.jpg"`)
          .replace('</title>', `</title>\n<link rel="canonical" href="${site}/">\n<meta property="og:url" content="${site}/">`);
      },
      generateBundle() {
        const file = (fileName, source) => this.emitFile({ type: 'asset', fileName, source });
        file('robots.txt', `User-agent: *\nAllow: /\n${site ? `\nSitemap: ${site}/sitemap.xml\n` : ''}`);
        if (site) file('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${site}/</loc></url></urlset>\n`);
        else this.warn('SITE_URL is not set: no canonical address, sitemap or full preview-image address in this build.');
      },
    }],
  };
};
