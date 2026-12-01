# Table Tilt wall height follow-up

The rear and window-side wall panels now extend 5,000 mm above the floor, up from 4,000 mm. The panel bases and window opening are unchanged.

The Observer images use the same seed, reset view, expanded canvas and upward pan. The before capture uses the merged source with the wall-height constant restored to 4,000 mm; the after capture uses the 5,000 mm change. The upward pan exposes the wall termination; the standard reset view crops the top edge.

- [Before](before-observer.png)
- [After](after-observer.png)

Validation: 65 focused Table Tilt and seeded-material tests passed; typecheck, lint and production build passed. The build reported its existing large-chunk warning. `git diff --check` passed.
