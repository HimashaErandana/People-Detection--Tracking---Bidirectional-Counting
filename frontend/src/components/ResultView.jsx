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
      <div className="section-header">
        <span className="step-badge">3</span>
        <h2 className="section-title">Process &amp; Results</h2>
      </div>
      <p className="section-desc">
        Run detection, ByteTrack, and two-line zone counting, then play the annotated video to inspect results.
        Because inference runs frame-by-frame on CPU, processing can take <strong>1–3 minutes</strong> depending on video length.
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
        <div className="notice-info">
          <strong>Processing video — please wait...</strong> Running YOLO26s person detection,
          ByteTrack tracking, and H.264 video encoding on CPU. This is a heavy task and may take{" "}
          <strong>1–3 minutes</strong> (or slightly longer on the first run while loading the model).
          Please keep this tab open.
        </div>
      )}

      {processError && (
        <p style={{ color: "#b91c1c", fontWeight: 500, marginBottom: 0 }}>
          Error: {processError}
        </p>
      )}

      {processResult && (
        <div style={{ marginTop: "1.1rem" }}>
          <div className="stats-grid">
            <div className="stat-card" style={{ background: "#ecfdf5", color: "#15803d" }}>
              <div style={{ fontSize: "0.82rem", fontWeight: 500 }}>
                Timeline IN (at {currentTime.toFixed(1)}s)
              </div>
              <div style={{ fontSize: "1.7rem", fontWeight: 700 }}>{timelineCounts.inCount}</div>
              <div style={{ fontSize: "0.8rem", color: "#374151" }}>
                Final Total: {processResult.in_count}
              </div>
            </div>

            <div className="stat-card" style={{ background: "#fef2f2", color: "#b91c1c" }}>
              <div style={{ fontSize: "0.82rem", fontWeight: 500 }}>
                Timeline OUT (at {currentTime.toFixed(1)}s)
              </div>
              <div style={{ fontSize: "1.7rem", fontWeight: 700 }}>{timelineCounts.outCount}</div>
              <div style={{ fontSize: "0.8rem", color: "#374151" }}>
                Final Total: {processResult.out_count}
              </div>
            </div>

            <div className="stat-card" style={{ background: "#f8fafc", color: "#0f172a" }}>
              <div style={{ fontSize: "0.82rem", fontWeight: 500 }}>Processing Time</div>
              <div style={{ fontSize: "1.7rem", fontWeight: 700 }}>
                {processResult.processing_time_sec}s
              </div>
              <div style={{ fontSize: "0.8rem", color: "#475569" }}>
                {processResult.frame_count} frames @ {processResult.fps} FPS
              </div>
            </div>

            <div className="stat-card" style={{ background: "#eff6ff", color: "#1d4ed8" }}>
              <div style={{ fontSize: "0.82rem", fontWeight: 500 }}>Diagnostics</div>
              <div style={{ fontSize: "1.1rem", fontWeight: 700, marginTop: "0.25rem" }}>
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
            className="video-player"
          />

          {processResult.events?.length > 0 && (
            <details className="details-box">
              <summary style={{ cursor: "pointer", fontWeight: 600, fontSize: "0.9rem" }}>
                Crossing Events ({processResult.events.length})
              </summary>
              <ul style={{ fontSize: "0.86rem", paddingLeft: "1.25rem", marginBottom: 0 }}>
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
            <details className="details-box">
              <summary style={{ cursor: "pointer", fontWeight: 600, fontSize: "0.9rem" }}>
                Debug Log ({processResult.debug_logs.length})
              </summary>
              <ul style={{ fontSize: "0.84rem", paddingLeft: "1.25rem", color: "#475569", marginBottom: 0 }}>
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
