import type { NextConfig } from 'next';
const config: NextConfig = {
  output: 'standalone',
  // Private local references and study outputs are never runtime assets.
  outputFileTracingExcludes: {
    '/*': [
      './picture/**/*',
      './.local/**/*',
      './poster-lab/**/*',
      './design-references/**/*',
      './example/**/*',
      './.env',
      './.env.*',
    ],
  },
  serverExternalPackages: ['@prisma/client', 'sharp'],
  devIndicators: false,
  async headers() {
    return [
      {
        source: '/fonts/:family(invitation-song|poster-wenkai|poster)/:path*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
    ];
  },
};
export default config;
