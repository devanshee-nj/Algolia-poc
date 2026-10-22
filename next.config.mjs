// Only the search-only key is exposed to the browser; the admin key stays server-side.
/** @type {import('next').NextConfig} */
const nextConfig = {
  env: {
    NEXT_PUBLIC_ALGOLIA_APP_ID: process.env.ALGOLIA_APP_ID,
    NEXT_PUBLIC_ALGOLIA_SEARCH_API_KEY: process.env.ALGOLIA_SEARCH_API_KEY,
    NEXT_PUBLIC_ALGOLIA_INDEX_NAME: process.env.ALGOLIA_INDEX_NAME,
  },
  images: {
    remotePatterns: [{ protocol: 'https', hostname: 'static.diamondsfactory.com' }],
  },
};

export default nextConfig;
