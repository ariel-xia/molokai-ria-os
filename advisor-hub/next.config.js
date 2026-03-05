/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  images: {
    domains: ['graph.microsoft.com', 'ui-avatars.com'],
  },
  env: {
    NEXT_PUBLIC_AZURE_CLIENT_ID: process.env.NEXT_PUBLIC_AZURE_CLIENT_ID || 'your-client-id',
    NEXT_PUBLIC_AZURE_TENANT_ID: process.env.NEXT_PUBLIC_AZURE_TENANT_ID || 'your-tenant-id',
    NEXT_PUBLIC_API_BASE_URL: process.env.NEXT_PUBLIC_API_BASE_URL || 'https://api.molokai-ria.com/v1',
    NEXT_PUBLIC_AI_COST_LIMIT: process.env.NEXT_PUBLIC_AI_COST_LIMIT || '80',
  },
}

module.exports = nextConfig
