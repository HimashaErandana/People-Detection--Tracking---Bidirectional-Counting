# Bugs & Fixes Log

This document records bugs discovered during testing, their root causes, and the fixes applied.

---

## Bug #1: Missed Crossings Due to `y2` (Feet) Anchor vs. Eye-Level Doorway Line

- **Observed Symptom:** On Reference Video 1 (`4c8d09570291428a91694ff5c71ff427.mp4`, `1280x720`, 310 frames) with counting line `(650, 296) -> (1275, 412)` and downward **IN** arrow, multiple people exited through the doorways (`ID 2`, `ID 4`, `ID 19`, `ID 58`), yet the system reported only `IN = 0, OUT = 1` (`ID 8`).
- **Root Cause:**
  - `backend/cv/detector_tracker.py` (`PersonDetectorTracker.track_frame`) used the **bottom-center (`y2`, feet)** of each bounding box as the tracked anchor point: `((x1 + x2) / 2.0, float(y2))`.
  - When a counting line is drawn across a doorway opening (at waist/chest height rather than the floor threshold), people walking away from the camera into the doorway have their upper bodies cross the line while their feet (`y2`) remain below the line until they disappear behind the doorframe.
- **Diagnostic Evidence (`4c8d09570291428a91694ff5c71ff427.mp4`):**
  - Foot anchor (`y2`): `IN = 0, OUT = 1` (`ID 8`).
  - Bounding-box center `(y1 + y2) / 2`: `IN = 0, OUT = 6` (`ID 2`, `ID 4`, `ID 19`, `ID 80`, `ID 58`, `ID 111`).
- **Status:** `Fixed`
- **Fix Applied:** Updated `PersonDetectorTracker.track_frame()` in `backend/cv/detector_tracker.py` to use the bounding-box center `((x1 + x2) / 2.0, (y1 + y2) / 2.0)` instead of `y2` (feet).
- **Verification:** Re-running `process_video` on `4c8d09570291428a91694ff5c71ff427.mp4` with line `(650, 296) -> (1275, 412)` produced `IN = 0, OUT = 6` (`ID 2`, `4`, `19`, `80`, `58`, `111`) in `30.78s`. All 7 `LineCounter` unit tests pass.

---

## Bug #2: Missed `IN` Crossings for People Emerging from Backlit Doorways

- **Observed Symptom:** People entering from outside through the bright/backlit `EXIT` doorways are often not counted as `IN`.
- **Root Cause:**
  - Strong backlighting and partial occlusion inside the doorway delay initial detection (`conf_threshold=0.35`) and ByteTrack ID assignment until the person has already stepped past the counting line into the lobby.
  - Because `LineCounter` initializes a track on whatever side it first appears on, no side-to-side transition is observed.
- **Status:** `Open` (Planned fix: lower `conf_threshold` from `0.35` to `0.25` and `deadzone_px` from `8.0` to `5.0`, and test earlier detection).

---

## Bug #3: Missed Crossing Near Line Endpoint (`ID 1`)

- **Observed Symptom:** `ID 1` (person in red coat) walked into the right doorway near the right endpoint of the counting line (`x ≈ 1200–1275`) and was not counted.
- **Root Cause:**
  - `ID 1` started very close to the line (`deadzone_px = 8.0`) and exited near the endpoint of the finite segment `P1–P2`, failing to establish a confirmed side transition before disappearing.
- **Status:** `Open` (Planned fix: reduce `deadzone_px` and add a small endpoint tolerance or UI guidance to extend lines slightly past doorframe edges).

---

## Bug #5: Two-Line Zone Reported `IN=0, OUT=0` When `bottom_center` Was Default

- **Observed Symptom:** On `a10ed85a229344aca854ed458fad758c.mp4` (`1280x720`, 310 frames) with Line A `(696, 308) -> (1277, 398)` and Line B `(650, 329) -> (1273, 458)`, `bottom_center` produced `IN = 0, OUT = 0, turnbacks = 1` even though people visibly crossed both doorway lines.
- **Root Cause:** With `bottom_center` (`y2`, feet), `ID 1` and `ID 2` crossed Line B into `CROSSED_B` but disappeared into the doorway before their feet reached Line A.
- **Status:** `Fixed`
- **Fix Applied:**
  - Changed default `anchor_mode` from `"bottom_center"` to `"center"` across `backend/cv/detector_tracker.py`, `backend/cv/video_processor.py`, `backend/main.py`, and `frontend/src/App.jsx` (keeping `"bottom_center"` selectable in the UI).
  - Added rejection logging in `ZoneCounter._check_line_crossing()` (`backend/cv/counter.py`) when a side flip is outside the finite segment `P1–P2`.
- **Verification:** With `center` on `a10ed85a229344aca854ed458fad758c.mp4`, the system produced `IN = 0, OUT = 4, turnbacks = 0` (`ID 2` @ 3.885s, `ID 4` @ 6.27s, `ID 19` @ 8.008s, `ID 58` @ 10.087s).

---

## Limitation #4: Handheld Camera Panning at End of Clip


- **Observed Symptom:** Near the end of Reference Video 1 (`frame_309.png`), the camera pans sharply, shifting the doorway away from the fixed pixel coordinates of the counting line.
- **Root Cause:** Static 2D pixel line coordinates assume a stationary camera.
- **Status:** `Known Limitation` (Documented for assessment reporting).
