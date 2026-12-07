# PALGHAR 2040

District Economic and Human Capital Intelligence for Palghar, Maharashtra. A research and proposal application prepared by Softlink Academy for submission to Jawaharlal Nehru Port Authority (JNPA). It is not an official or endorsed JNPA publication.

Version 1.0 (Core build), data verified 7 December 2026.

## What it contains

`public/index.html` is a single self-contained file (charts library, data and code inlined). It works offline: open it in any modern browser.

Sections: Executive Briefing, Palghar at a Glance, Taluka Intelligence (schematic map, Skill Readiness Index and Intervention Priority Index with adjustable weights), Vadhvan Port Tracker, Existing Skilling Landscape, Industrial Atlas, Employment Forecast simulator, Education and Training, Skill Gap and Career Pathways, Tribal, Rural and Coastal Inclusion, Stakeholders, Schemes, CSR and Funding, Softlink Academy, Partnership and Pilot, Financial Model calculator, Implementation Roadmap, Risks and Critical Assessment, Primary Research Plan, Lessons from Other Ports, Formal Proposal (print-ready), and Sources, Gaps and Data.

Functions: global search, sortable and filterable tables with CSV and JSON export, scenario simulator, budget calculator, presentation mode (arrow keys, Esc to exit), print mode, dataset import with a session change log.

## Repository layout

```
data/            Source of truth: one JSON file per dataset
  sources.json          Source register (id, organisation, URL, dates, confidence)
  talukas.json          Census 2011 taluka indicators and industry figures
  port_milestones.json  Vadhvan Port approvals, contracts, legal, skilling, community events
  stakeholders.json     Officeholders (official channels only, verification date)
  schemes.json          Government schemes and funding routes
  institutions.json     Partner-screening list of institutions
  establishments.json   Seed establishment directory
  occupations.json      Occupation-to-skill matrix
  risks.json            Risk register
  comparators.json      Comparative port case notes
  assumptions.json      All model assumptions (demography, employment, finance)
  changelog.json        Data change log
src/app.html     Page shell and styles
src/app.js       Application code
vendor/          Chart.js (MIT licence), bundled locally
build.js         Inlines everything into public/index.html and writes public/data/*.json and *.csv
public/          Deployable output (served by Cloudflare)
wrangler.jsonc   Cloudflare Workers static-assets configuration
```

## How to update data

1. Edit the relevant file in `data/`. Keep the field names. Every record that states a fact should carry a `source` id that exists in `sources.json`.
2. Add a row to `data/changelog.json`: date, dataset, field, previous value, revised value, source, reason.
3. Run `node build.js`. The build stops if a record cites a source id that does not exist or if source ids are duplicated.
4. Commit and push. Cloudflare redeploys automatically if the Worker is connected to this repository.

For a quick look at revised data without editing files, use Sources, Gaps and Data, then Update data, in the app. Imports apply to the current browser session only.

## Model assumptions

All employment and financial outputs are illustrative planning estimates, labelled "Model estimate" in the app. Change defaults in `data/assumptions.json`. Replace them with the VPPL Manpower Study Projections Report and employer survey results when available.

## Data principles

Census 2011 figures are never presented as current population. Projections, judgements and gaps are labelled. No personal contact details are stored. "Data unavailable: primary research required" marks items not verified.

## Deploying on Cloudflare

Cloudflare dashboard: Workers and Pages, Create, Import a repository, select `arunashan-coder/palghar-2040`. Build command: `node build.js` (or leave empty, as `public/` is committed). Deploy command: `npx wrangler deploy`. To keep it private, add a Cloudflare Access policy to the Worker's domain.
