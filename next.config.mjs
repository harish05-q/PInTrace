const config = {
  poweredByHeader: false,
  output: 'standalone',
  experimental: { cpus: 2 },
  async rewrites() {
    return [{source: '/api/:path*', destination: (process.env.PINTRACE_API_URL || 'http://127.0.0.1:8000') + '/api/:path*'}];
  },
};
export default config;
