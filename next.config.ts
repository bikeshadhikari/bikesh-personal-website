import type { NextConfig } from 'next';

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // The thumbnail route reads the bundled typeface from disk at run time.
  outputFileTracingIncludes: {
    '/thumb/[kind]/[slug]': ['./src/fonts/og/**'],
  },
  // Forms post only text now — files go straight from the browser to Blob —
  // but a generous limit keeps a long article body from being rejected.
  experimental: {
    serverActions: { bodySizeLimit: '4mb' },
  },
  images: {
    // Uploaded media lives on Vercel Blob; anything else can be pasted as a URL.
    remotePatterns: [{ protocol: 'https', hostname: '**.public.blob.vercel-storage.com' }],
  },
  async redirects() {
    // The social media automation dashboard used to be at /automation.
    return [
      { source: '/automation', destination: '/social-automation', permanent: true },
      { source: '/automation/:path*', destination: '/social-automation/:path*', permanent: true },
    ];
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'geolocation=(), microphone=(), camera=()' },
        ],
      },
    ];
  },
};

export default config;
