# Failure reproduction matrix

| Checkout | Historical routing | Release orchestration | A2 source and replay |
| --- | --- | --- | --- |
| Reviewed E.1 `fe31ee52` | Hosted 110 paths, four unresolved, all 16 validators passed, final `UNVERIFIED` | Fresh remote depth-50 reproduced 14/15 and the missing selected commit | Current-tree assertion failed in the original feature job |
| Clean current main `e582eb02` | Historical routing regression tests passed | Fresh depth-50 passed 25/25 | Four pinned objects authenticated and focused assertions passed. Retained assessors rejected original producer ancestry |
| Main-integrated feature `fe587dc5` | The same four original route gaps reproduced | Fresh depth-50 passed 25/25 without new acquisition | Four objects authenticated. Current-tree assertion failed. Retained replay rejected producer ancestry. Both current browser producers ran |
| Reviewed A2 integration `7d781fc9` | Used for original capture replay | Outside the A2 replay check | Retained Reset and tilted assessments accepted using their reviewed ancestor and exact diff |
| Combined diagnostic `0798baf2` | Zero unresolved. Historical lane `QUALIFIED`, 16 validators and 24 source checks. Cumulative release planning retained legacy archival dispositions | Focused release suite passed | Same A2 assertion remains the only focused failure |

The original feature branch validation reported 5,269 passed and two failed. The integrated local affected run reported 5,280 passed and one failed. The former Git object failure and the separate A2 gate are reproducible independently. The isolated Track A success applies to that diagnostic source only.

[Original hosted feature job](https://github.com/chau-hm/view-camera-simulator/actions/runs/48357316955/job/148494919370) · [Original hosted historical job](https://github.com/chau-hm/view-camera-simulator/actions/runs/48357349637/job/148494206595) · [Complete validation index](validation-index.json)
