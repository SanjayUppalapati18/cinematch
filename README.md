# CineMatch

CineMatch is a React and Vite movie discovery app powered by TMDB. Supabase Auth protects each user's watchlist.

Movie requests use the same-origin `/api/tmdb` endpoint. Netlify routes it and `/api/delete-account` to the Functions in [`netlify/functions/`](./netlify/functions/) using [`netlify.toml`](./netlify.toml). Shared server-side logic is in [`server/`](./server/).

TMDB attribution details are available in [TMDB's terms of use](https://www.themoviedb.org/terms-of-use).
