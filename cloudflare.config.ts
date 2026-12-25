import type { CloudflareConfig } from 'cf/config';

/** Situs statis tanpa server: `npm run deploy` mengirim isi `dist` ke Cloudflare Workers. */
export default {
  worker: {
    name: 'chesscraft',
    compatibilityDate: '2026-12-17',
    // Catatan DNS dan sertifikatnya dibuat Cloudflare saat diterbitkan. Alamat workers.dev tidak dipakai,
    // supaya progres pemain tidak terpecah di dua alamat.
    domains: ['chesscraft.elwinlabs.dev'],
    workersDev: false,
    // Setiap alamat halaman dijawab dengan index.html, lalu React Router yang memilih halamannya.
    assets: { notFoundHandling: 'single-page-application' },
  },
} satisfies CloudflareConfig;
