// Only the search-only key is exposed to the browser; write/admin keys stay server-side.
// The page reads the product feed POC index ("My First Application" > algolia_feed_poc).
/** @type {import('next').NextConfig} */
const nextConfig = {
  env: {
    NEXT_PUBLIC_ALGOLIA_APP_ID: process.env.FEED_APP_ID,
    NEXT_PUBLIC_ALGOLIA_SEARCH_API_KEY: process.env.FEED_SEARCH_API_KEY,
    NEXT_PUBLIC_ALGOLIA_INDEX_NAME: process.env.FEED_POC_INDEX_NAME,
  },
};

export default nextConfig;
