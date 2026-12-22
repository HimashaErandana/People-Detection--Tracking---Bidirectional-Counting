import { useState } from "react";
import { getResultVideoUrl } from "../api.js";

export default function ResultView({
  videoInfo,
  zoneConfig,
  processing,
  processError,
  processResult,
  onProcess,
}) {
  const [currentTime, setCurrentTime] = useState(0);

  const zoneReady = Boolean(
    zoneConfig.lineA.p1 &&
      zoneConfig.lineA.p2 &&
      zoneConfig.lineB.p1 &&
      zoneConfig.lineB.p2
  );
  const canProcess = Boolean(videoInfo && zoneReady && !processing);

  const timelineCounts = (processResult?.events || []).reduce(
    (acc, ev) => {
      if (ev.timestamp_sec <= currentTime) {
        if (ev.direction === "IN") acc.inCount += 1;
        else if (ev.direction === "OUT") acc.outCount += 1;
      }
      return acc;
    },
    { inCount: 0, outCount: 0 }
  );

  return (
    <section className="card">
      <h2 style={{ marginTop: 0, marginBottom: "0.35rem", fontSize: "1.2rem" }}>
        3. Process &amp; Results
      </h2>
      <p style={{ color: "#4b5563", fontSize: "0.9rem", marginTop: 0 }}>
        Run detection, ByteTrack, and two-line zone counting, then play the annotated video to inspect results.
      </p>

      <button
        type="button"
        className="btn btn-primary"
        onClick={onProcess}
        disabled={!canProcess}
      >
        {processing ? "Processing Video..." : "Process Video"}
      </button>

      {!videoInfo && (
        <p style={{ color: "#6b7280", marginBottom: 0 }}>
          Upload a video and draw Line A and Line B to run detection and tracking.
        </p>
      )}

      {videoInfo && !zoneReady && (
        <p style={{ color: "#6b7280", marginBottom: 0 }}>
          Draw both Line A and Line B on the preview frame above to define the counting zone.
        </p>
      )}

      {processing && (
        <p style={{ color: "#1d4ed8", marginBottom: 0 }}>
          Running YOLO26s + ByteTrack and rendering annotated video...
        </p>
      )}

      {processError && (
        <p style={{ color: "#b91c1c", fontWeight: 500, marginBottom: 0 }}>
          Error: {processError}
        </p>
      )}

      {processResult && (
        <div style={{ marginTop: "1rem" }}>
          <div
            style={{
              display: "flex",
              gap: "1rem",
              flexWrap: "wrap",
              marginBottom: "1rem",
            }}
          >
            <div style={cardStyle("#ecfdf5", "#15803d")}>
              <div style={{ fontSize: "0.85rem" }}>Timeline IN (at {currentTime.toFixed(1)}s)</div>
              <div style={{ fontSize: "1.6rem", fontWeight: 700 }}>{timelineCounts.inCount}</div>
              <div style={{ fontSize: "0.8rem", color: "#374151" }}>
                Final Total: {processResult.in_count}
              </div>
            </div>

            <div style={cardStyle("#fef2f2", "#b91c1c")}>
              <div style={{ fontSize: "0.85rem" }}>Timeline OUT (at {currentTime.toFixed(1)}s)</div>
              <div style={{ fontSize: "1.6rem", fontWeight: 700 }}>{timelineCounts.outCount}</div>
              <div style={{ fontSize: "0.8rem", color: "#374151" }}>
                Final Total: {processResult.out_count}
              </div>
            </div>

            <div style={cardStyle("#f3f4f6", "#111827")}>
              <div style={{ fontSize: "0.85rem" }}>Processing Time</div>
              <div style={{ fontSize: "1.6rem", fontWeight: 700 }}>
                {processResult.processing_time_sec}s
              </div>
              <div style={{ fontSize: "0.8rem", color: "#374151" }}>
                {processResult.frame_count} frames @ {processResult.fps} FPS
              </div>
            </div>

            <div style={cardStyle("#eff6ff", "#1d4ed8")}>
              <div style={{ fontSize: "0.85rem" }}>Diagnostics</div>
              <div style={{ fontSize: "1.05rem", fontWeight: 700, marginTop: "0.2rem" }}>
                Turnbacks: {processResult.turnback_count}
              </div>
              <div style={{ fontSize: "0.8rem", color: "#374151" }}>
                anchor={processResult.anchor_mode}, tol={processResult.tolerance_px}px
              </div>
            </div>
          </div>

          <video
            key={processResult.result_url}
            controls
            src={getResultVideoUrl(processResult.result_url)}
            onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
            onEnded={() => setCurrentTime(Number.POSITIVE_INFINITY)}
            style={{
              width: "100%",
              maxWidth: 800,
              borderRadius: 6,
              border: "1px solid #d1d5db",
              display: "block",
            }}
          />

          {processResult.events?.length > 0 && (
            <details style={{ marginTop: "0.85rem" }}>
              <summary style={{ cursor: "pointer", fontWeight: 500 }}>
                Crossing Events ({processResult.events.length})
              </summary>
              <ul style={{ fontSize: "0.88rem", paddingLeft: "1.25rem" }}>
                {processResult.events.map((ev, idx) => (
                  <li key={`${ev.frame_idx}-${ev.track_id}-${idx}`}>
                    {ev.timestamp_sec}s (frame {ev.frame_idx}) — ID {ev.track_id}:{" "}
                    <strong>{ev.direction}</strong>
                  </li>
                ))}
              </ul>
            </details>
          )}

          {processResult.debug_logs?.length > 0 && (
            <details style={{ marginTop: "0.5rem" }}>
              <summary style={{ cursor: "pointer", fontWeight: 500 }}>
                Debug Log ({processResult.debug_logs.length})
              </summary>
              <ul style={{ fontSize: "0.85rem", paddingLeft: "1.25rem", color: "#374151" }}>
                {processResult.debug_logs.map((entry, idx) => (
                  <li key={idx}>{entry}</li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
    </section>
  );
}

function cardStyle(bg, color) {
  return {
    padding: "0.75rem 1rem",
    borderRadius: 8,
    background: bg,
    color,
    minWidth: 165,
    border: "1px solid #e5e7eb",
  };
}
