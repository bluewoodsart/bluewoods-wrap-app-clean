# BWB Midnight Blue
First rollout: Owner Command Center → Momentum, including its Calendar, Daily Victory Report, Goals, and Skill Forest. Other routes retain their original styling.
- The shared palette lives in `src/styles/bwb-theme.css`. Opt in with `data-bwb-theme="midnight"` at a workspace boundary, use the existing Button and Card components, and add the shared surface, status, and field classes where classic utilities are still present.
- Use cyan for navigation and primary actions, green for completion or progress, and gold only for real accomplishments. Do not use color without status text.
- `BwbThemeToggle` keeps Classic available on the same records and respects the appearance choice in that browser. No auth, routing, database, or workflow behavior should depend on theme selection.
- Roll into the remaining owner screens one at a time after reviewing each route with both themes and at phone and desktop widths. Do not apply a blanket global dark override to legacy screens.
