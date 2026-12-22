# Architecture & Engineering Decisions (`decisions.md`)

This document explains the key technical decisions made during implementation, why each approach was chosen, and how the counting logic works in detail.

---

## 1. Why a Two-Line Virtual Zone (`Line A` + `Line B`) Instead of a Single Line

### Problem with a Single Line
- **Turn-backs & Boundary Jitter:** With a single line, anyone who steps slightly across the boundary and immediately turns back is counted unless a large dead-zone is used.
- **Ambiguous Contact vs. Completed Crossing:** A single line cannot reliably distinguish between someone briefly leaning/stepping over a threshold and someone actually completing an entry or exit through a doorway.
- **Why Not "Bounding Box Touches the Line"?**
  - A box touching a line only detects *contact*, not direction (`IN` vs. `OUT`).
  - Bounding-box edges touch the line well before a person actually crosses, causing false counts on turn-backs and from tall foreground passersby whose upper box clips a doorway line.

### Two-Line Zone Solution (`backend/cv/counter.py`)
Users draw **Line A** and **Line B** across the pedestrian path to form a virtual counting zone, and choose `in_direction` (`"A_TO_B"` or `"B_TO_A"`):
- **IN** requires crossing `Line A` $\rightarrow$ `Line B` (when `A_TO_B`), or `Line B` $\rightarrow$ `Line A` (when `B_TO_A`).
- **OUT** requires the reverse sequence.
- **Result:** Incomplete crossings (crossing one line and turning back) are explicitly detected and rejected (`turnback_count += 1`) without affecting `IN`/`OUT` totals.

---

## 2. Exact Counting Logic (`ZoneCounter` in `backend/cv/counter.py`)

For every frame `frame_idx`, `ZoneCounter.update(detections, frame_idx, fps)` processes each tracked person independently by `track_id`:

### Step 1: Signed Perpendicular Distance (`LineSegment.signed_distance`)
For a directed line segment $P_1(x_1, y_1) \rightarrow P_2(x_2, y_2)$ and anchor $P(p_x, p_y)$:
$$\text{dist} = \frac{(x_2 - x_1)(p_y - y_1) - (y_2 - y_1)(p_x - x_1)}{\sqrt{(x_2 - x_1)^2 + (y_2 - y_1)^2}}$$
- Using perpendicular distance works identically for **horizontal, vertical, and diagonal** lines.
- `dist > 0` is side `+1`; `dist < 0` is side `-1`.

### Step 2: Tolerance Buffer (`tolerance_px = 10.0`)
In `_check_line_crossing()`:
- If $|\text{dist}| < \text{tolerance\_px}$, the anchor is inside the buffer around that line.
- Its `confirmed_side` and `confirmed_pos` are **not** updated. Small bounding-box jitter while loitering near a line never triggers a side flip.
- A side change is only confirmed once the anchor moves past `±tolerance_px` on the opposite side.

### Step 3: Finite Segment Intersection (`_segment_intersection_t`)
When `confirmed_side` flips from `+1` to `-1` (or vice versa):
- `_segment_intersection_t(prev_pos, curr_pos, line.p1, line.p2)` checks whether the movement vector intersects the **finite** segment `P1–P2` (not its infinite extension).
- People walking past the ends of the line are ignored (and logged as `outside segment` in `debug_logs`).
- Returning the normalized parameter $t \in [0, 1]$ allows `ZoneCounter.update()` to sort crossings chronologically if a fast-moving person crosses both `Line A` and `Line B` within a single frame.

### Step 4: Per-ID Crossing State Machine (`_apply_crossing`)
Each `track_id` maintains an independent state: `OUTSIDE`, `CROSSED_A`, or `CROSSED_B`:
- `OUTSIDE` $\xrightarrow{\text{cross A}}$ `CROSSED_A` (entered zone via A; no count yet)
- `OUTSIDE` $\xrightarrow{\text{cross B}}$ `CROSSED_B` (entered zone via B; no count yet)
- `CROSSED_A` $\xrightarrow{\text{cross A}}$ `OUTSIDE` (**Turn-back** at A; `turnback_count += 1`, no count)
- `CROSSED_B` $\xrightarrow{\text{cross B}}$ `OUTSIDE` (**Turn-back** at B; `turnback_count += 1`, no count)
- `CROSSED_A` $\xrightarrow{\text{cross B}}$ `OUTSIDE` (**Completed A $\rightarrow$ B**: `IN` if `A_TO_B`, else `OUT`)
- `CROSSED_B` $\xrightarrow{\text{cross A}}$ `OUTSIDE` (**Completed B $\rightarrow$ A**: `OUT` if `A_TO_B`, else `IN`)

### Step 5: Occlusion Grace Window & Stale Cleanup
- Track state (`zone_state`, `line_a`, `line_b`, `last_seen_frame`) is retained for `max_missing_frames = 30` frames so brief detector dropouts or partial occlusions do not reset state.
- Tracks missing for more than 30 frames are pruned from memory.

---

## 3. Why Bounding-Box Center Is the Default Anchor (`backend/cv/detector_tracker.py`)

- Initially, the bottom-center (`y2`, feet) was tested because feet represent floor contact.
- Diagnostic testing on Reference Video 1 (eye-level camera looking at doorways) showed that when users draw counting lines across the **doorway opening**, a person's upper body crosses both lines while their feet (`y2`) remain below the upper line until they disappear behind the doorframe—causing missed counts (`IN=0, OUT=0`).
- Switching the default anchor to **bounding-box center** `((x1 + x2)/2, (y1 + y2)/2)` resolved this (`OUT=4` on the same clip), while `compute_anchor()` keeps `"bottom_center"` selectable in the UI for floor-level camera angles.

---

## 4. Why Normalized `[0, 1]` Coordinates (`LineCanvas.jsx` + `video_processor.py`)

- The React preview `<canvas>` is CSS-scaled to fit the browser viewport.
- Sending raw CSS pixel coordinates can mismatch the original video resolution.
- `LineCanvas.jsx` locks `aspectRatio: "${width} / ${height}"` (no cropping or letterboxing) and normalizes clicks into `[0.0, 1.0]`, which `_scale_line()` in `video_processor.py` scales back to the video's native `(width, height)`.

---

## 5. Why `YOLO26s` (`classes=[0]`) + `ByteTrack`

- `YOLO26s` pretrained on COCO provides fast, accurate person detection on CPU without custom training (`classes=[0]` filters to `person` only).
- `ByteTrack` (`tracker="bytetrack.yaml"`, `persist=True`) associates both high- and low-confidence boxes across frames, keeping IDs stable during brief occlusions.
- `PersonDetectorTracker.reset()` clears predictor/tracker state before each video so IDs never leak across uploads.

---

## 6. Why FFmpeg H.264 Conversion & Isolated Nginx Deployment

- **Browser Video Playback:** OpenCV's `mp4v` fallback is not reliably decoded by HTML5 `<video>` tags in all browsers. Re-encoding with `ffmpeg` (`libx264`, `yuv420p`, `+faststart`, `-an`) after `writer.release()` guarantees smooth playback and seeking (`206 Partial Content`).
- **AWS EC2 Coexistence:** Because an existing churn-prediction app already uses port `80`, `docker-compose.prod.yml` runs Nginx on port `8080:80`, keeps FastAPI internal-only (`expose: ["8000"]`), proxies `/api/` through Nginx, and persists `data/storage` and `data/models` on the host.
