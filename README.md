# People Detection, Tracking & Bidirectional Counting

A web application that detects people in MP4 video footage, tracks them across frames, and counts completed bidirectional crossings (**IN** and **OUT**) through a user-configured two-line virtual zone.

---

## 1. Architecture & Tech Stack

- **Frontend:** React 19 + Vite 6 (served via Vite in local dev, Nginx in production)
- **Backend:** Python + FastAPI + Uvicorn
- **Computer Vision:** OpenCV, `YOLO26s` (pretrained on COCO, `person` class only), `ByteTrack`
- **Communication:** REST API (`GET /api/health`, `POST /api/upload`, `POST /api/process`, `GET /api/videos/{video_id}/result`)

---

## 2. Dependencies

### Backend (`backend/requirements.txt`)
- `fastapi>=0.115.0`
- `uvicorn[standard]>=0.30.0`
- `python-dotenv>=1.0.1`
- `python-multipart>=0.0.9`
- `opencv-python-headless>=4.10.0`
- `ultralytics>=8.3.0`
- `numpy>=1.26.0`

*(Production Docker builds install CPU-only PyTorch wheels before `requirements.txt`.)*

### Frontend (`frontend/package.json`)
- `react` (`^19.0.0`)
- `react-dom` (`^19.0.0`)
- `vite` (`^6.0.0`), `@vitejs/plugin-react` (`^4.3.4`)

---

## 3. Setup Instructions

### Option A: Local Development (`venv` + `npm`)

1. **Backend (`http://localhost:8000`):**
   ```powershell
   cd backend
   python -m venv .venv
   .\.venv\Scripts\python.exe -m pip install -r requirements.txt
   copy .env.example .env   # if .env does not exist yet
   .\.venv\Scripts\python.exe -m uvicorn main:app --host 0.0.0.0 --port 8000 --reload
   ```

2. **Frontend (`http://localhost:5173`):**
   ```powershell
   cd frontend
   npm install
   npm run dev
   ```

3. Open **http://localhost:5173** in your browser. On the first video run, `yolo26s.pt` is automatically downloaded to `backend/models/yolo26s.pt` if not already present.

### Option B: Production Docker (`http://localhost:8080`)

1. Ensure `backend/.env` exists (e.g., `cp backend/.env.example backend/.env`).
2. Build and start the production stack (Nginx on port `8080`, internal-only FastAPI on port `8000`, persistent `./data/storage` and `./data/models` mounts):
   ```bash
   docker compose -f docker-compose.prod.yml up -d --build
   ```
3. Open **http://localhost:8080**.

---

## 4. Model & Tracker Details

- **Person Detector (`backend/cv/detector_tracker.py`):**
  - Uses pretrained **`YOLO26s`** (`backend/models/yolo26s.pt`), filtered strictly to COCO class `0` (`person`) with `conf_threshold = 0.35`.
  - **Tracking Anchor:** Defaults to the bounding-box center `((x1 + x2) / 2, (y1 + y2) / 2)`, with `"bottom_center"` (`((x1 + x2) / 2, y2)`) also selectable in the UI for floor-level line placement.
- **Object Tracker:**
  - Uses **`ByteTrack`** (`tracker="bytetrack.yaml"`, `persist=True`) via Ultralytics to maintain persistent integer `track_id`s across frames.
  - `PersonDetectorTracker.reset()` clears predictor/tracker state before every video so track IDs never leak between uploads.

---

## 5. Counting Logic (`backend/cv/counter.py`)

Counting uses a **two-line virtual zone (`Line A` and `Line B`)** with a per-`track_id` state machine (`ZoneCounter`):

1. **Normalized Coordinate Mapping:** The React canvas records `Line A` and `Line B` in normalized `[0.0, 1.0]` coordinates, which the backend scales to the video's native `(width, height)`.
2. **Signed Distance & Tolerance Buffer (`tolerance_px = 10.0`):**
   - `LineSegment.signed_distance()` computes perpendicular distance to each directed line (supporting horizontal, vertical, and diagonal lines).
   - While `abs(dist) < tolerance_px`, a track's confirmed side is **not** updated—preventing jitter/loitering near a line from causing false counts.
3. **Finite Segment Intersection:** When a track's confirmed side flips outside the tolerance band, `_segment_intersection_t()` verifies that the movement path intersects the finite segment `P1–P2` (ignoring people walking past the ends, while still catching fast single-frame crossings).
4. **Per-ID State Machine (`OUTSIDE` / `CROSSED_A` / `CROSSED_B`):**
   - With `in_direction = "A_TO_B"`:
     - `OUTSIDE` $\rightarrow$ crosses `Line A` $\rightarrow$ `CROSSED_A` $\rightarrow$ crosses `Line B` $\rightarrow$ **1 IN** (resets to `OUTSIDE`).
     - `OUTSIDE` $\rightarrow$ crosses `Line B` $\rightarrow$ `CROSSED_B` $\rightarrow$ crosses `Line A` $\rightarrow$ **1 OUT** (resets to `OUTSIDE`).
   - Reversing `in_direction` to `"B_TO_A"` flips which sequence is **IN** vs. **OUT**.
   - **Turn-backs:** Crossing the same line again while in `CROSSED_A` or `CROSSED_B` resets the track to `OUTSIDE`, increments `turnback_count`, and does **not** emit a count.
   - **Simultaneous & Opposite Crossings:** Evaluated independently per `track_id` on every frame.
   - **Brief Occlusion:** Track state is preserved for `max_missing_frames = 30` frames before stale tracks are pruned.

---

## 6. Known Limitations

- **Line Placement Sensitivity:** Both `Line A` and `Line B` must be placed where the selected anchor (`center` or `bottom_center`) clearly crosses both lines before the person disappears behind a doorframe or exits the frame.
- **Backlit / Occluded Entrances:** Strong backlighting or heavy occlusion inside a doorway can delay initial YOLO detection until after a person has already passed the first line, causing missed crossings.
- **Static Camera Assumption:** Counting lines are defined in fixed 2D frame coordinates; camera panning or scene cuts (such as multi-clip compilations) shift the doorway relative to the configured zone.
- **ByteTrack ID Switches:** Prolonged full occlusion or crowded overlaps can cause ByteTrack to assign a new `track_id`, resetting that person's zone state.
- **Windows Local Video Codec:** On Windows without `openh264-2.7.0-win64.dll`, OpenCV falls back from `avc1` to `mp4v` when writing annotated MP4 files.

---

## 7. Reference Footage Challenges

During testing on the supplied reference videos, the following footage-specific challenges were observed (see also [reference_footage_observations.md](reference_footage_observations.md) and [bugs.md](bugs.md)):

- **Video 1 (Phone Camera — Eye-Level Corner View of Two Doors):**
  - **Strong Doorway Backlighting & Delayed Entry Detection:** Bright exterior light behind the doorways silhouettes incoming people until they step into the lobby, which can delay initial detection until after they have already passed the first line.
  - **Anchor Placement vs. Doorway Perspective:** When lines are drawn across the doorway opening rather than the floor, a person's feet (`bottom_center`) can remain below the upper line until they disappear behind the frame, whereas the bounding-box `center` anchor crosses both lines cleanly.
  - **Handheld Camera Pan:** Sharp camera movement near the end of the clip shifts the doorways away from the fixed 2D counting-zone coordinates.
- **Video 2 (CCTV Camera — Upper-Corner Pavement View):**
  - **Partially Visible Entrance:** The entrance at the lower-right corner is only partially visible, making it harder to confirm whether a person walking near the corner actually entered or merely passed along the pavement.
- **Video 3 (Stock Footage — Multi-Clip Compilation):**
  - **Multiple Clips & Multiple Entrances:** Combining multiple camera angles and different shop entrances in a single clip means one static counting zone cannot fit every scene/entrance without per-scene reconfiguration.

---

## 8. Unit Tests

Run the `ZoneCounter` unit test suite:

```powershell
python -m unittest backend/tests/test_counter.py -v
```
