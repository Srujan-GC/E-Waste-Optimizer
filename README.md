# E-Waste Finder — Bengaluru

**Find. Recycle. Make a Difference.**

Discover nearby e-waste recycling centres, report electronic waste, schedule pickups, and contribute to a cleaner Bengaluru.

## Included
- Responsive landing page and navigation
- Explore page with OpenStreetMap / Leaflet map
- Ward directory with search and corporation filter
- Community bin report form
- Pickup request form
- Rewards leaderboard prototype
- Resident dashboard and admin overview prototypes
- Supabase client integration (optional) and starter SQL schema

## Important data notice
This project deliberately labels its ward, bin, collection-centre, rewards and dashboard figures as **sample/demo data**. The 12 ward records are not the complete official ward list. The map pins are illustrative and unverified. Do not present them as certified recyclers or direct residents to them until you replace them with verified current records from official sources. The `369` headline is a dataset planning figure, not a count verified by this application.

## Requirements
- Node.js 20.9 or newer (recommended)
- npm

## Run locally
1. Extract the zip.
2. Open the extracted `e-waste-finder` folder in VS Code.
3. In terminal run:
   ```bash
   npm install
   ```
4. Copy `.env.example` to `.env.local`.
5. For demo mode, leave Supabase variables blank.
6. Run:
   ```bash
   npm run dev
   ```
7. Open http://localhost:3000

## Connect Supabase
1. Create a Supabase project.
2. Copy Project URL and anon/public key into `.env.local`:
   ```
   NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_PUBLIC_ANON_KEY
   ```
3. In Supabase SQL Editor, run `supabase/schema.sql`.
4. Create a Storage bucket named `bin-reports`.
5. Configure restrictive Row Level Security (RLS) policies and storage policies before accepting public submissions. The example app is a prototype and does not yet implement authentication or admin authorization.

The report and pickup forms insert records only when Supabase credentials are configured. Without credentials, they display a demo-mode message and do not persist data.

## What still needs implementing for production
- Import the current official GBA ward names, codes and polygon boundaries (GeoJSON).
- Import current KSPCB-authorized e-waste recycler/collection-centre records and verify authorization validity, address, coordinates and service scope.
- Replace all demo pins and sample statistics.
- Supabase Auth, resident profiles, admin role checks and RLS policies.
- Private photo storage, moderation and abuse prevention.
- AI photo classifier and independently validated fill-level estimation. Current report form uses manual fill selection; it does not run MobileNet.
- Real pickup provider/operations workflow and notification delivery.
- Server-side validation, rate limiting, privacy notice, retention policy and security review.
- Reward points should be issued only after a verified event, not merely a submitted form.

## Suggested official data sources
- Greater Bengaluru Authority / Karnataka government ward delimitation publications.
- Karnataka State Pollution Control Board (KSPCB) current authorized e-waste recycler list.
- CPCB e-waste management information and current rules.
