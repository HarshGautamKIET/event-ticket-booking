GATE: OPEN 18 (rounds used up)

# Interface notes

Software: an authenticated event-ticket application for attendees and administrators. The primary action is Book tickets.

The interface uses a warm neutral background, dark green actions, serif page headings, and compact event cards. Category colors and date artwork are generated from actual event records. No stock photographs, invented testimonials, or external font requests are used. The app name comes directly from the assessment category.

The frontend skill's accessibility, alignment, readable copy, reduced-motion, and interaction guidance informed the interface. Its marketing-site requirements for full-screen sections, shader scenes, randomized palettes, and product mockups are not applied to this functional booking SPA.

Voice: practical and direct. Buttons name the action; errors retain entered values. Registration creates attendees only. Admin forms are behind authentication and an admin route guard, with independent API permission checks.

The seeded events, dates, venues, prices, and inventory are demonstration data, not actual events. INR is the display currency selected for this implementation. Times are rendered in the browser's local timezone.

## Visual verification

Desktop and mobile screenshots were reviewed. Browser tests exercised the live application at 1440, 1024, 768, 390, and 320 pixels, with no page-level horizontal overflow on event discovery. Keyboard navigation and reduced-motion rendering were checked on login. The muted welcome label was darkened after the first checker run flagged its contrast, and that contrast finding was absent on subsequent runs.

The marketing-page gate finished its three rounds with the following 18 open layout/copy findings. No waivers were applied. These are retained because the assessment calls for a working SPA with a readily accessible login form, rather than full-screen promotional chapters.

| Finding | Count | Location and decision |
| --- | --- | --- |
| hero-fill | 1 | Login form shares the first screen with introductory content. |
| no-visual | 2 | Introductory panel and account form do not use the skill's promotional visual wrappers. |
| cta | 1 | The primary login action belongs to the adjacent form. |
| copy-fact | 1 | The login heading does not advertise a numeric product claim. |
| moment-none | 1 | No decorative scene or scroll sequence is used in account access. |
| hero-screen | 1 | The account form remains visible beside the introductory panel. |
| one-section | 2 | The split login page shows two panels, and its keyboard skip link is a direct child of main. |
| container-edges | 6 | React's root, both login panels, and their text use the application's layout rather than the kit's fixed wrap grid. |
| text-only | 1 | The mobile form uses labelled controls without promotional artwork. |
| section-tile | 1 | The mobile introduction stays compact so the login form is reachable sooner. |
| container | 1 | The SPA uses its own consistent content container rather than the kit's wrap class. |

The checker also reports marketing copy, promotional spacing, and static-server link/form warnings. Live login, registration, and all application actions were verified separately with Playwright against Nginx and FastAPI. Full checker findings are included in [visual-check.json](visual-check.json). The checker is not represented as passing.

The production JavaScript bundle is approximately 101.8 KB gzipped and CSS 5.1 KB gzipped. No separate performance-score audit was run. No canonical deployment domain, stock image license, or client photograph is needed for this local SPA; no public deployment has been configured.
