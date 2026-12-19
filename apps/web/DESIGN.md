---
name: AquiFair
description: Declared and estimated groundwater use, read like a station sign.
colors:
  navy-900: "#0b1f4b"
  navy-800: "#17326e"
  blue-50: "#e9f1fb"
  blue-100: "#d3e3f6"
  blue-200: "#aecbec"
  blue-400: "#5f97d8"
  blue-500: "#2b70c4"
  blue-700: "#1450a0"
  primary-hover: "#0e3d7d"
  gap: "#ee7a1b"
  gap-ink: "#9c4300"
  gap-tint: "#fde8d5"
  ramp-amber-3: "#f5a055"
  amber-50: "#fffbe8"
  amber-100: "#fcf0b9"
  amber-200: "#efd874"
  amber-800: "#5e4800"
  green-100: "#d8efe2"
  green-700: "#1c6341"
  red-100: "#fbdfdc"
  red-700: "#a32a20"
  purple-100: "#e9e2f7"
  purple-700: "#553a91"
  bg: "#eef2f7"
  surface: "#ffffff"
  subtle: "#e1e8f1"
  line: "#d2dbe7"
  line-strong: "#93a3b8"
  ink: "#0f1c33"
  ink-2: "#3a485f"
  ink-3: "#56647a"
  sea: "#cfe0f0"
typography:
  display:
    fontFamily: "Barlow, Plus Jakarta Sans, system-ui, sans-serif"
    fontSize: "clamp(48px, 5.4vw, 88px)"
    fontWeight: 700
    lineHeight: 1.02
    letterSpacing: "-0.025em"
  figure:
    fontFamily: "Barlow, Plus Jakarta Sans, system-ui, sans-serif"
    fontSize: "clamp(64px, 6vw, 96px)"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "Barlow, Plus Jakarta Sans, system-ui, sans-serif"
    fontSize: "clamp(36px, 3.4vw, 52px)"
    fontWeight: 700
    lineHeight: 1.08
    letterSpacing: "-0.015em"
  page-title:
    fontFamily: "Barlow, Plus Jakarta Sans, system-ui, sans-serif"
    fontSize: "32px"
    fontWeight: 600
    lineHeight: "40px"
  title:
    fontFamily: "Barlow, Plus Jakarta Sans, system-ui, sans-serif"
    fontSize: "20px"
    fontWeight: 600
    lineHeight: "24px"
  body:
    fontFamily: "Barlow, Plus Jakarta Sans, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: "22px"
    fontFeature: "tnum"
  caption:
    fontFamily: "Barlow, Plus Jakarta Sans, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: "20px"
  label:
    fontFamily: "Barlow Semi Condensed, Barlow, system-ui, sans-serif"
    fontSize: "13px"
    fontWeight: 600
    lineHeight: "16px"
rounded:
  sm: "2px"
  md: "4px"
  lg: "6px"
  xl: "8px"
spacing:
  tight: "6px"
  sm: "8px"
  md: "12px"
  gutter: "16px"
  panel: "20px"
  page: "32px"
components:
  button-primary:
    backgroundColor: "{colors.blue-700}"
    textColor: "{colors.surface}"
    rounded: "{rounded.md}"
    padding: "0 16px"
    height: "44px"
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "0 16px"
    height: "44px"
  button-secondary-hover:
    backgroundColor: "{colors.bg}"
  button-on-navy:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.navy-900}"
    rounded: "{rounded.md}"
    padding: "0 24px"
    height: "52px"
  button-on-navy-hover:
    backgroundColor: "{colors.blue-100}"
  badge-official:
    backgroundColor: "{colors.green-100}"
    textColor: "{colors.green-700}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "0 8px"
    height: "24px"
  badge-validated:
    backgroundColor: "{colors.blue-100}"
    textColor: "{colors.blue-700}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "0 8px"
    height: "24px"
  badge-calculated:
    backgroundColor: "{colors.subtle}"
    textColor: "{colors.ink-2}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "0 8px"
    height: "24px"
  badge-weak:
    backgroundColor: "{colors.amber-100}"
    textColor: "{colors.amber-800}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "0 8px"
    height: "24px"
  badge-scenario:
    backgroundColor: "{colors.purple-100}"
    textColor: "{colors.purple-700}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "0 8px"
    height: "24px"
  badge-missing:
    backgroundColor: "{colors.red-100}"
    textColor: "{colors.red-700}"
    typography: "{typography.label}"
    rounded: "{rounded.sm}"
    padding: "0 8px"
    height: "24px"
  choice:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    height: "36px"
  choice-selected:
    backgroundColor: "{colors.blue-100}"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "0 12px"
    height: "44px"
  card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.xl}"
    padding: "20px"
  top-bar:
    backgroundColor: "{colors.navy-900}"
    textColor: "{colors.surface}"
    height: "60px"
  top-bar-tab-active:
    backgroundColor: "{colors.blue-700}"
    textColor: "{colors.surface}"
---

# Design System: AquiFair

## Overview

**Creative North Star: "The Station Sign"**

AquiFair reads like station signage and a timetable. Navy sign panels carry the few things that must be seen first, on a cool, light ground. A groundwater account is one line with named stops: declared use is a stop, estimated use is a stretch between two stops, and the distance nobody declared stays visibly dashed.

The type is one plain signage family, set large where a figure is the message and compact where a list is being read. Surfaces are flat and divided by hairlines. Colour is assigned by meaning, so a reader who has learned one screen can read the others.

The map screens are dense work tools with three panes. The detail pages are narrower documents. The landing page tells the same story over a 3D model of the real city.

**Key Characteristics:**
- Navy panels, with the logo always on its own white plate.
- One route line for declared against estimated use, at every size.
- Orange reserved for undeclared use and the tax on it.
- Square-cornered evidence tags beside the figures they qualify.
- Flat panes and ruled rows; shadow only on things that float over a map or page.

## Colors

A cool navy and blue world, with orange and yellow held back for meaning.

### Primary
- **Sign Navy** (`navy-900`): sign panels, the app bar, the declared stop and bars of declared volume. `navy-800` is its hover.
- **Line Blue** (`blue-700`): estimated ranges, primary actions, text links, the active tab and selected controls. `primary-hover` is the pressed-in shade for buttons. `blue-500` fills estimate bars.
- **Pale Line** (`blue-50`, `blue-100`, `blue-200`, `blue-400`): `blue-50` marks the current row, `blue-100` a selected choice. On navy, `blue-100` and `blue-200` are secondary text and `blue-200` is the estimated stretch. `blue-400` is the focus ring.

### Secondary
- **Undeclared Orange** (`gap`): the dashed distance and tax bars. It is a graphic colour, too light for small text on white.
- **Orange Ink** (`gap-ink`): gap and tax figures set as text on a light surface. On navy the same figures use `ramp-amber-3`. `gap-tint` is the tag background.

### Tertiary
- **Caution Yellow** (`amber-50` to `amber-800`): weak evidence, leads, proxies and inconclusive checks. Text on yellow is always `amber-800`.
- **Status pairs**: green (`green-100` / `green-700`) for official data and a passed check; red (`red-100` / `red-700`) for missing data, a failed check and errors; purple (`purple-100` / `purple-700`) for scenarios.

### Neutral
- **Cool Ground** (`bg`): page background and the hover fill of rows and secondary buttons.
- **Surface** (`surface`): panes, cards and the logo plate.
- **Subtle** (`subtle`): empty bar tracks and neutral tags.
- **Lines** (`line`, `line-strong`): `line` separates rows and panes; `line-strong` outlines controls and rules off table heads.
- **Ink** (`ink`, `ink-2`, `ink-3`): figures and headings, then prose, then units, sources and captions.
- **Sea** (`sea`): water on the maps and the ground while a map loads.

### Map and data palettes
- **Account ramps**, five steps from pale to full: navy for declared volume, blue for estimates, orange for the tax gap. Regions without a value are neutral grey (#d6d6d6).
- **Conservation zones** at 42% opacity: Safe #3f93e6, Vulnerable #f6eb8c, Critical #f4a3a3, Damaged #e0393e, Recharge #9be27a. The key shows the colour as blended on the map, and each zone is named on the map.
- **Sinking**, five steps of plum: #f3e4ec (under 5 mm a year, or rising), #d48db8, #b35a93, #8a3570, #561747. Plum because orange, yellow, blue and green already carry a meaning. No radar reading is #d6d6d6.
- **Soft clay**, five steps of taupe: #efe9e3, #c3b2a1, #9d8873, #75604e, #4b3a2e. It is an estimate, so in the section it is hatched with a dashed base; only the solid borehole posts are readings.
- **Water-use classes**: Factory #7c3aed, Hotel #0e7490, Mall #be185d, Hospital #15803d, Warehouse #a16207, Unknown #9ca3af. In controls and the list, the colour sits on an icon with the class name beside it.

### Named Rules
**The Orange Means Undeclared Rule.** Orange marks use that was not declared, or the tax on it, and nothing else. The logo's sun band is the only exception.

**The Three Quantities Rule.** Declared is navy, estimated is blue, the gap between them is orange. On a navy ground declared turns white and the estimate turns pale blue; orange stays orange.

**The One Owner Rule.** Evidence labels take their colour and wording from `LabelBadge`, and check results from `checkTone`. A page does not choose its own.

## Typography

**Display Font:** Barlow (with Plus Jakarta Sans, system-ui)
**Body Font:** Barlow (with Plus Jakarta Sans, system-ui)
**Label Font:** Barlow Semi Condensed (with Barlow)

**Character:** A plain road-and-rail sans at every level. Hierarchy comes from size and weight, and the condensed cut is kept for tags.

### Hierarchy
- **Display** (700, clamp(48px, 5.4vw, 88px), 1.02): the landing headline; 38px on phones, 32px on short ones.
- **Figure** (700, clamp(64px, 6vw, 96px), 1): the running date on the landing page; 44px on phones. Figures beside the water column are 40px, 26px on phones. In the app, hero stops are 44px at weight 600 and summary totals are 30px.
- **Headline** (700, clamp(36px, 3.4vw, 52px), 1.08): landing chapters and sections; 30px on phones.
- **Page title** (600, 32px, 40px): detail pages; 28px on phones. Map screens use 24px / 28px so the title fits the control pane.
- **Title** (600, 20px, 24px): section, card and list headings. Row names are 16px and control group headings 15px, both at 600.
- **Body** (400, 15px, 22px): the app default. Reading text on detail pages is 16px / 24–25px, held to 62–75ch or 560px. On the landing page it is 19px / 29px, 16px / 24px on phones.
- **Caption** (400, 14px, 20px): notes, units and table heads (600). 13px / 18px is the smallest size, for sources and scale ticks.
- **Label** (600, 13px, 16px, sentence case): evidence tags. Code tags use 500.

### Named Rules
**The Tabular Figures Rule.** Numbers are tabular everywhere, so ranges and columns line up.

**The Sentence Case Rule.** Labels, tabs, tags and table heads are sentence case, without added tracking. Nothing is set below 13px.

## Layout

**Map screens** (Accounts, Leads, Pipes) share one frame. From 1280px it is three panes that scroll on their own: controls 320px, map fluid, list 400px. From 768px it is map plus a 340px list, with the controls in a 360px drawer from the left. On phones it is one scrolling column in the order title, map (52svh, at least 300px), notice, legend, list, with the controls in a bottom sheet up to 85dvh.

**Detail pages** are a centred 1200px column. **The landing page** is a 1600px wrap. Its chapters hold the text on the left 40% with the 3D city on the right; on phones the text is at the bottom and the city above it. A phone held sideways (`lying:`) uses the wide arrangement. Plain full-width bands follow. Page gutters are 16px, then 32px from 768px. Breakpoints are 640, 768, 1024 and 1280px.

Spacing follows a 4px grid with 6px and 10px half-steps inside controls. Panes use 16–20px sides, list rows 12px top and bottom, and landing sections 56px of vertical space on phones and 80–96px on desktop.

On phones, controls are 44px high and tighten to 36px where there is room. Tables become stacked rows below 768px or 1024px, with each cell carrying its column name.

## Elevation & Depth

Flat by default. Panes, cards and rows are separated by 1px lines and by white against the cool ground. Shadow is tinted with navy and means that something floats.

### Shadow Vocabulary
- **Pop** (`box-shadow: 0 8px 24px rgba(11, 31, 75, 0.18)`): menus, map legends and notices, tooltips, the drawer and sheet, and the controls button over the map on phones.
- **Card** (`box-shadow: 0 1px 3px rgba(11, 31, 75, 0.12)`): the map zoom control only.

The drawer and sheet sit over a navy scrim at 50% opacity.

### Named Rules
**The Floating Only Rule.** A shadow means the element covers something. On phones the legend and notice move under the map and lose their shadow.

## Shapes

Corners are nearly square and grow with the object: tags and bars 2px, buttons and inputs 4px, menus and map panels 6px, cards and the navy account panel 8px. Full-width bands and the app bar are square.

Circles are for stops, map points, slider thumbs, radio buttons and the role avatar. Borders are 1px; a dashed border marks an empty state. On maps, a dashed outline marks blocks served by new supply.

## Components

### Buttons
Plain and solid, with no shadow in the page.
- **Shape:** gently squared (4px), 15px at weight 600, 44px high. The small size drops to 36px from 768px.
- **Primary:** white on Line Blue, for the one main action of a page or form.
- **Secondary:** white with a `line-strong` outline; the default.
- **On navy:** white with navy text, 52px high, 17px.
- **States:** colour changes on hover, a 1px drop when pressed, 50% opacity when disabled. Focus is a 3px `blue-400` outline with a 2px offset.
- **Text links:** Line Blue at weight 600, underlined on hover, often with a trailing arrow.

### Chips
- **Evidence tags:** 24px high, 2px corners, condensed 13px text, tinted ground with dark text of the same hue. Official is green, Measured and Validated blue, Calculated grey, Weak source yellow, Scenario purple, Missing red. Not validated is yellow. Tapping a tag explains it, which the dotted underline announces; long lists of tags use the plain version.
- **Check results:** pass is green, fail red, inconclusive yellow, anything else grey.
- **Code tags:** same size, outlined in `line-strong` with no fill, for area codes, sources and IDs.
- **Choice buttons:** 4px corners with a `line-strong` outline; selected is `blue-100` with a Line Blue outline and `aria-pressed`.

### Cards / Containers
- **Corner Style:** 8px.
- **Background:** white on the cool ground.
- **Shadow Strategy:** none; see Elevation & Depth.
- **Border:** 1px `line`.
- **Internal Padding:** 16px on phones, 20px from 768px.

Related facts inside a card are ruled rows or split panes. Notes use the 6px corner, a tinted ground and a border of the same hue.

### Inputs / Fields
- **Style:** white, 1px `line-strong` outline, 4px corners, 16px text, 44px high (48px below 1024px), with the label above at 15px / 600.
- **Focus:** the shared 3px `blue-400` ring.
- **Checkboxes and radios:** native, tinted Line Blue, 18–20px.
- **Slider:** a 6px `blue-200` line with a 22px ring stop in Line Blue, the same ring as the route line.
- **Error:** red text in an alert under the fields.

### Navigation
- **App bar:** navy, 60px (52px on phones), sticky, with the logo on a full-height white plate, then the area menu, tabs and role menu.
- **Tabs:** 16px / 600 with an 18px outline icon from 1024px. The active tab is a full-height Line Blue block, hover is `navy-800`.
- **Phones:** tabs move to a fixed white bar at the bottom, 60px plus the safe area, with 22px icons and 13px names. The active tab keeps its blue block.
- **Menus:** white, 6px corners, pop shadow, rows at least 44px high, current row in `blue-50`.

### Explaining Without Text
The app screens show controls and figures; explanations wait until asked for. `components/neraca/help.tsx` and `tour.tsx` own this.
- **First choice, show it:** a key, an icon, a bar, a grip on something that drags, or a control that appears only when it has an effect.
- **Tip:** an 18px "?" beside a heading, or an evidence tag, opens a white panel (6px corners, pop shadow, up to 320px) on tap. It never depends on hover.
- **Fold:** a ruled row with a chevron. Sources, limits and method sit in one called "About this data" at the end of a page or pane. Export opens them before printing.
- **Stays visible:** units, evidence tags, "still needs a visit" and a failed or inconclusive test.
- **Tour:** two to four steps per page, started once on a first visit and replayed from the quiet "Page tour" button in the app bar (a "?" below 1280px, hidden on pages without a tour). The target is ringed in `blue-400` on a navy shade, progress is drawn as stops on a line, and the page stays usable so a step ticks off when its control is used. One skip silences it everywhere.

### Route Line
The signature component: declared against estimated use on one scale.
- **Parts:** a solid stop for declared, a dashed orange distance, and a thick stretch between two ring stops for the estimated range. The dashes appear only when the low estimate is above the declared value.
- **Sizes:** small for list rows and map notices (12px stops, 3px line); large for hero panels (24px stops, 16px on phones).
- **Grounds:** navy and Line Blue on white; white and pale blue on navy.
- **Access:** it is one image with a full-sentence label; the figures also appear as text nearby.
- **Motion:** none. On the landing page the water column takes its place.

### Landing City
One 3D scene behind the landing page, moved only by scrolling: a night city (headline, gap, sinking), then by day the province, the leads and the pipe blocks. Code is in `components/landing`; the data comes from `apps/backend/scripts/build_landing_scene.py`.
- **Real data only:** terrain, lights (one per built-up hectare), radar sinking, conservation zones, declared volumes and pipe blocks are the app's own data. Anything stretched says by how much.
- **Water column:** the route line stood upright. Solid is declared (white at night, navy by day), orange rings are undeclared, and pale glass between two rings is the estimated range.
- **Sinking ramp at night:** navy, plum, pink, near white for the most. Grey means no radar reading. Clay is taupe with hatching because it is an estimate.
- **Leads:** one count per district. Addresses stay with the inspectors.
- **Motion:** the column rises once on load; after that the scene follows the scroll. Reduced motion shows every chapter finished and cuts between them.
- **Fallback:** without WebGL a still picture stands behind the headline, and the chapters read as plain sections.

### Illustrations
The cutaway ground pictures are the only generated images. They explain how clay shuts, never show a place or a figure, and their caption says they are AI-made and not to scale. The before and after pictures are compared with a native slider.

### Range Bar
A 6px magnitude bar in list rows. A single value fills from zero; a range fills only its own stretch. Navy, blue and orange follow the Three Quantities Rule.

### Maps
- **Basemap:** a light, recoloured OpenStreetMap style with `sea` water. Accounts uses plain region shapes with white 0.8px borders and a navy 1.8px outline on the selected one.
- **Conservation zones:** outlined with a thin grey hairline (0.4px, #64748b).
- **Points:** leads are 6px-radius dots with a white edge in their use-class colour; drilled wells are 2.2px-radius dark red dots.
- **Gestures:** on phones one finger scrolls the page and two move the map. Zoom buttons are 44px there, 40px on desktop.

### Empty, Loading and Error
Empty states have a dashed outline, a short title and the reason. Loading uses a small ring with a named label. Errors are red-tinted, say what failed and offer a retry.

## Do's and Don'ts

### Do:
- **Do** show an estimate as a range, with its unit, year and evidence tag close by.
- **Do** use the route line when declared and estimated use appear together, and the range bar for a single quantity in a list.
- **Do** use `gap-ink` for orange text on light surfaces and `ramp-amber-3` on navy.
- **Do** show a dash, "not estimated" or the given reason when a value is missing, and keep its map area grey.
- **Do** pair every status, class and zone colour with a word or icon.
- **Do** keep touch targets at 44px on phones and put anything shown on hover somewhere a tap can reach.
- **Do** keep the conservation zone outline at the 0.4px grey hairline.
- **Do** keep the logo on its white plate wherever the bar or panel is navy.

### Don't:
- **Don't** use orange for a button, a highlight, a warning or a category.
- **Don't** use yellow for decoration; it says the evidence is weak or care is needed.
- **Don't** show a weighted score or rank for leads. Leads pass the same four filters and are listed by district.
- **Don't** add a paragraph to an app screen before trying a key, a tip or a fold, and don't print internal codes (V5, R7, file numbers) outside one.
- **Don't** fill a missing value with a guess, a zero or a pale ramp colour.
- **Don't** add a shadow to a card or pane that sits in the page.
- **Don't** take tokens or type from the old Groundtrace routes. They are out of scope and keep their own values under `body:has(.legacy)`, including the serif, the monospaced face and the uppercase label.
