# COMMONLY

Solutions built for everyone. Made for everyday life.

COMMONLY is a privacy-first web app for everyday forms, student calculators, documents, browser file tools, and plain-language guidance.

## Features
- **Browser-first Problem Finder**: Instant keyword routing works with **no backend and no API key**, with optional AI upgrade (6-second timeout and quiet fallback).
- **Student Calculators Hub**: SGPA calculator, CGPA calculator (with SVG trend line chart), Target CGPA planner (with live what-if slider), CGPA to percentage converter, Attendance calculator (75% tracker), Exam countdown & study planner, Grade converter, Unit/Age/Date calculators, Word counter, and Document checklist builder.
- **Smart Form Assistant**: 10-step Scholarship application letter builder (A4 PDF export) and browser-side fillable PDF reader/filler.
- **Browser File Tools**: Image to PDF, PDF Merge, PDF Compress, and Image Resize — processed locally with zero file uploads.
- **Documents & Everyday Help**: Application letters, Cover letters, Resume builder, Complaint/Refund/Warranty drafts, and Bill/Notice explainer.

## Local Development

```bash
npm install
npm run dev
```

Runs the Express + Vite server on `http://localhost:3000`.

## Deploy

### Static Hosting (Vercel, Netlify, Cloudflare Pages, GitHub Pages)
Everything — including Problem Finder routing, all calculators, documents, and PDF/image tools — runs in the browser with no backend required.

- **Build command:** `npm run build`
- **Output folder:** `dist`
- **Routing:** Hash-based routing (`#/forms`, `#/calculators`, etc.) works automatically on every static host, even in subpaths.
- **SPA rewrite config (included):**
  - **Vercel:** `vercel.json` rewrites non-`/api/` paths to `/index.html`.
  - **Netlify:** `public/_redirects` maps `/* /index.html 200`.

### Environment Variables
- `GEMINI_API_KEY` *(server-only, optional)*: Enables AI-enhanced classification on `/api/problem-finder`, PDF field help on `/api/explain-pdf-fields`, and bill explanations on `/api/explain-bill`. Never expose this in `VITE_` client variables.
- `VITE_AI_API_BASE` *(client, optional)*: Optional base URL (e.g. `https://your-api.example.com`) if your static frontend points to a separate serverless backend exposing `/api/problem-finder`. Leave unset for same-origin or pure static hosting.

### Full-Stack Node Deployment
```bash
npm run build
NODE_ENV=production npm start
```
Serves `dist/` and `/api/*` routes on port `3000`.
