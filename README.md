# COD Template Builder

Mobile-first landing page template library for Bangladesh COD sellers.

## Run locally
1. Node.js 20+
2. `npm install`
3. Copy `.env.example` to `.env.local` and add Supabase URL and publishable key.
4. `npm run dev`

Never expose a Supabase secret or service-role key in a `NEXT_PUBLIC_` variable.

## Routes
- `/` template selector, search and category filters
- `/templates/[slug]` responsive template preview

## Status
The selector, 50 catalogue records, responsive preview and Supabase read are included. Drag-and-drop editing, COD form configuration, saving, publishing and order submission remain future development work.
