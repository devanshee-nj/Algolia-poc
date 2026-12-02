// The browser only gets the index name. Searches go through /api/search (server), which uses
// FEED_APP_ID / FEED_SEARCH_API_KEY from .env and adds live prices from the pricing API.
// Index: "My First Application" > ALLPRODUCTS_PIM_INDEX_V2 (read-only).
/** @type {import('next').NextConfig} */
const nextConfig = {
  env: {
    NEXT_PUBLIC_ALGOLIA_INDEX_NAME: process.env.PIM_INDEX_NAME,
  },
};

export default nextConfig;
