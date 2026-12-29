# CineMatch

CineMatch is a responsive movie discovery app built with React and Vite. It uses TMDB for movie information and artwork, and keeps a personal watchlist in the browser.

## Run locally

1. Install Node.js and npm if they are not already installed.
2. Install project dependencies with `npm install`.
3. Keep the existing TMDB key in the root `.env` as `VITE_TMDB_API_KEY=...` (or use `TMDB_API_KEY=...`). `.env` is ignored by Git.
4. Start the development server with `npm run dev`.

The Vite development middleware forwards supported movie requests through `/api/tmdb`, so the key is not part of the browser bundle.

## Build

Run `npm run build`. Vite writes the production site to `dist/`. Run `npm run preview` to preview that static build locally. A deployed build must also provide the serverless endpoint in `api/tmdb.js`.

## Deploy to Vercel

1. Import this project into Vercel and keep the Vite framework preset, build command `npm run build`, and output directory `dist`.
2. In **Project Settings → Environment Variables**, add `TMDB_API_KEY` with the TMDB API key. Do not use the `VITE_` prefix for the production variable.
3. Redeploy after adding the environment variable. Vercel deploys `api/tmdb.js` as a serverless function; the client calls it at `/api/tmdb`.
4. Set the same variable for Preview and Development environments if those deployments need movie data.

The endpoint only forwards a small allowlist of TMDB movie endpoints and query parameters. For TMDB attribution details, see [TMDB's terms of use](https://www.themoviedb.org/terms-of-use).
