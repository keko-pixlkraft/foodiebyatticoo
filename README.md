# Foodie by Atticoo · MIZORA

Interactive restaurant presentation with a mobile guest menu, responsive Owner Control and a selection page. Includes the approved MIZORA photographs and branding; Aurel House remains a separate restaurant profile.

## Open the presentation

- Entry: https://foodiebyatticoo.vercel.app
- Guest View: https://foodiebyatticoo.vercel.app/guest?restaurant=mizora
- Owner Control: https://foodiebyatticoo.vercel.app/owner?restaurant=mizora
- Interactive Sales Demo: https://foodiebyatticoo.vercel.app/sales-demo

## Moments, drinks and cinematic Explore

Foodie Moments adds compact Happy Hour and Chef’s Pick previews to the normal MIZORA menu and the isolated Sales Studio. Owner Control includes Offers & Specials with schedules, timezones, selected items and optional promotional prices, plus curated dish/drink pairings.

The supplied drink inventory has 24 published presentation entries and two serving-format drafts. Explore uses full-scene drink photography with localized descriptions and approximate nutrition based on stated serving assumptions. House recipes, servings and allergen declarations require restaurant review; source status remains separate from verified data.

Yuzu Cheesecake, Champagne, Wagyu Skirt Steak and Miso Black Cod use supplied videos exclusively in Explore. The active clip plays silently inline and loops; Overview retains still photos. Reduced-motion/data-saving settings and playback failures use the existing photographs. Video assets are optimized H.264 playback derivatives; original source footage remains in the private local workspace.

The menu, media, campaign, pairing and event structures include stable IDs and provider boundaries for future backend integration. Supabase, authentication and shared server persistence are not connected.

## Owner Control 2026

The current presentation includes the shared espresso/ivory/copper design system, bundled serif typography and refreshed entry page. All six Owner Control areas are interactive: Menu Editing, Media Requests, Events, QR & Tables, Analytics and Settings. Guest View retains its approved photography and interactions.

Media requests are structured local records, event timing and publication are distinct, and analytics exports identify local or illustrative traffic. QR destinations remain clearly labeled placeholders. No backend or real orders are enabled.

Focused owner workflow checks: npm.cmd --prefix product run test:owner-2026.

## Development

Node.js 24, no dependencies or environment secrets required.

~~~powershell
npm.cmd --prefix product run dev
npm.cmd --prefix product run check
npm.cmd --prefix product test
npm.cmd --prefix product run build
npm.cmd --prefix product run test:presentation
~~~

The local editor is at http://127.0.0.1:3000. The static build writes product/dist. Vercel uses the root vercel.json; production builds follow pushes to main. /guest and /owner open the existing application directly. Add restaurant=aurel-house to either route for the reference restaurant. Browser smoke scripts require Chrome on Windows; core tests and the static build use Node.js only.

For online verification, set FOODIE_BASE_URL to the deployment URL before running test:presentation. Other available suites: test:browser, test:owner, test:information.

## Prototype scope

Public, unauthenticated presentation; each browser stores its own edits and cart. No shared backend, real orders, payments or customer accounts. Existing QR destinations are labeled placeholders. Nutrition and possible allergens are illustrative estimates and require restaurant confirmation. Analytics label sample data separately from locally captured interactions. Changes previously made on localhost do not transfer to the public URL automatically.

## Publication boundary

This repository starts from the reviewed current application snapshot. Historical internal documents, customer originals and archival Git history are retained locally. reference/ contains only public image/QR fixtures used for parity checks. Bundled font, flag and QR library licenses are retained beside the assets and vendor files. No open-source license is granted for restaurant photography or branding.
