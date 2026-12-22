import { useEffect, useRef } from "react";

function clamp01(val) {
  return Math.max(0, Math.min(1, val));
}

export default function LineCanvas({ videoInfo, zoneConfig, onChange }) {
  const canvasRef = useRef(null);
  const imageRef = useRef(null);

  useEffect(() => {
    if (!videoInfo?.preview_image) {
      imageRef.current = null;
      return;
    }
    const img = new Image();
    img.onload = () => {
      imageRef.current = img;
      drawCanvas();
    };
    img.src = videoInfo.preview_image;
  }, [videoInfo]);

  useEffect(() => {
    drawCanvas();
  }, [zoneConfig]);

  function toPx(normPt, width, height) {
    return { x: normPt.x * width, y: normPt.y * height };
  }

  function drawCanvas() {
    const canvas = canvasRef.current;
    const img = imageRef.current;
    if (!canvas || !img || !videoInfo) return;

    const w = canvas.width;
    const h = canvas.height;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);

    const { lineA, lineB, inDirection, tolerancePx } = zoneConfig;
    drawLineGroup(ctx, lineA, "A", "#facc15", tolerancePx, w, h);
    drawLineGroup(ctx, lineB, "B", "#f97316", tolerancePx, w, h);

    if (lineA.p1 && lineA.p2 && lineB.p1 && lineB.p2) {
      const aMid = toPx(
        { x: (lineA.p1.x + lineA.p2.x) / 2, y: (lineA.p1.y + lineA.p2.y) / 2 },
        w,
        h
      );
      const bMid = toPx(
        { x: (lineB.p1.x + lineB.p2.x) / 2, y: (lineB.p1.y + lineB.p2.y) / 2 },
        w,
        h
      );
      const start = inDirection === "A_TO_B" ? aMid : bMid;
      const end = inDirection === "A_TO_B" ? bMid : aMid;
      drawZoneArrow(ctx, start, end);
    }
  }

  function drawLineGroup(ctx, line, name, color, tolerancePx, w, h) {
    if (line.p1) {
      const p1 = toPx(line.p1, w, h);
      drawPoint(ctx, p1.x, p1.y, `${name}1`, color);
    }
    if (line.p1 && line.p2) {
      const p1 = toPx(line.p1, w, h);
      const p2 = toPx(line.p2, w, h);
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const len = Math.hypot(dx, dy);

      ctx.save();
      if (tolerancePx > 0 && len >= 1) {
        const nx = -dy / len;
        const ny = dx / len;
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([6, 6]);
        for (const sign of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(p1.x + nx * tolerancePx * sign, p1.y + ny * tolerancePx * sign);
          ctx.lineTo(p2.x + nx * tolerancePx * sign, p2.y + ny * tolerancePx * sign);
          ctx.stroke();
        }
        ctx.setLineDash([]);
      }

      ctx.strokeStyle = color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
      ctx.restore();

      drawPoint(ctx, p2.x, p2.y, `${name}2`, color);
    }
  }

  function drawPoint(ctx, x, y, label, color) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.strokeStyle = "#000000";
    ctx.lineWidth = 3;
    ctx.font = "bold 15px sans-serif";
    ctx.strokeText(label, x + 9, y - 8);
    ctx.fillText(label, x + 9, y - 8);
    ctx.restore();
  }

  function drawZoneArrow(ctx, start, end) {
    ctx.save();
    ctx.strokeStyle = "#22c55e";
    ctx.fillStyle = "#22c55e";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(end.x, end.y);
    ctx.stroke();

    const angle = Math.atan2(end.y - start.y, end.x - start.x);
    const headLen = 14;
    ctx.beginPath();
    ctx.moveTo(end.x, end.y);
    ctx.lineTo(
      end.x - headLen * Math.cos(angle - Math.PI / 6),
      end.y - headLen * Math.sin(angle - Math.PI / 6)
    );
    ctx.lineTo(
      end.x - headLen * Math.cos(angle + Math.PI / 6),
      end.y - headLen * Math.sin(angle + Math.PI / 6)
    );
    ctx.closePath();
    ctx.fill();

    const midX = (start.x + end.x) / 2;
    const midY = (start.y + end.y) / 2;
    ctx.font = "bold 18px sans-serif";
    ctx.strokeStyle = "#000000";
    ctx.lineWidth = 4;
    ctx.strokeText("IN", midX + 8, midY - 8);
    ctx.fillText("IN", midX + 8, midY - 8);
    ctx.restore();
  }

  function handleCanvasClick(event) {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const nx = clamp01((event.clientX - rect.left) / rect.width);
    const ny = clamp01((event.clientY - rect.top) / rect.height);
    const pt = { x: Number(nx.toFixed(5)), y: Number(ny.toFixed(5)) };

    const key = zoneConfig.activeLine === "A" ? "lineA" : "lineB";
    const current = zoneConfig[key];

    if (!current.p1 || (current.p1 && current.p2)) {
      onChange({ ...zoneConfig, [key]: { p1: pt, p2: null } });
    } else {
      const updated = { ...zoneConfig, [key]: { ...current, p2: pt } };
      if (key === "lineA" && (!zoneConfig.lineB.p1 || !zoneConfig.lineB.p2)) {
        updated.activeLine = "B";
      }
      onChange(updated);
    }
  }

  if (!videoInfo) {
    return (
      <section className="card">
        <h2 style={{ marginTop: 0, marginBottom: "0.35rem", fontSize: "1.2rem" }}>
          2. Configure Two-Line Counting Zone
        </h2>
        <p style={{ color: "#6b7280", marginBottom: 0 }}>
          Upload a video first to preview a frame and draw Line A and Line B.
        </p>
      </section>
    );
  }

  const lineAReady = Boolean(zoneConfig.lineA.p1 && zoneConfig.lineA.p2);
  const lineBReady = Boolean(zoneConfig.lineB.p1 && zoneConfig.lineB.p2);
  const zoneReady = lineAReady && lineBReady;

  let stepPrompt = "Click 2 points on the image below to draw Line A (yellow).";
  if (zoneReady) {
    stepPrompt = "Both lines set. Verify the green IN arrow points in the true entry direction.";
  } else if (zoneConfig.activeLine === "B" || lineAReady) {
    stepPrompt = "Click 2 points on the image below to draw Line B (orange).";
  }

  return (
    <section className="card">
      <h2 style={{ marginTop: 0, marginBottom: "0.35rem", fontSize: "1.2rem" }}>
        2. Configure Two-Line Counting Zone
      </h2>
      <p style={{ color: "#374151", fontSize: "0.9rem", marginTop: 0, marginBottom: "0.65rem" }}>
        <strong>{stepPrompt}</strong> A person is counted only after crossing{" "}
        <strong>both</strong> lines in sequence.
      </p>

      <div className="notice-warning">
        <strong>Important — Draw Counting Lines Carefully:</strong> Line placement directly
        controls detection and counting accuracy.
        <ul style={{ margin: "0.35rem 0 0", paddingLeft: "1.2rem" }}>
          <li>
            Place both lines across the path where each person&apos;s{" "}
            <strong>
              {zoneConfig.anchorMode === "center" ? "body center" : "feet (bottom-center)"}
            </strong>{" "}
            clearly crosses <strong>both</strong> lines before disappearing.
          </li>
          <li>
            Extend each line slightly past the doorway/path edges so people walking near the
            frame edge are not missed, and leave a clear gap between Line A and Line B.
          </li>
        </ul>
      </div>

      <div style={{ display: "flex", gap: "0.6rem", marginBottom: "0.75rem", flexWrap: "wrap", alignItems: "center" }}>
        <button
          type="button"
          className="btn"
          onClick={() => onChange({ ...zoneConfig, activeLine: "A" })}
          style={{
            fontWeight: zoneConfig.activeLine === "A" ? 700 : 500,
            borderColor: zoneConfig.activeLine === "A" ? "#ca8a04" : undefined,
            background: zoneConfig.activeLine === "A" ? "#fef9c3" : undefined,
          }}
        >
          Draw Line A {lineAReady ? "✓" : ""}
        </button>

        <button
          type="button"
          className="btn"
          onClick={() => onChange({ ...zoneConfig, activeLine: "B" })}
          style={{
            fontWeight: zoneConfig.activeLine === "B" ? 700 : 500,
            borderColor: zoneConfig.activeLine === "B" ? "#ea580c" : undefined,
            background: zoneConfig.activeLine === "B" ? "#ffedd5" : undefined,
          }}
        >
          Draw Line B {lineBReady ? "✓" : ""}
        </button>

        <button
          type="button"
          className="btn"
          onClick={() => onChange({ ...zoneConfig, lineA: { p1: null, p2: null }, activeLine: "A" })}
          disabled={!zoneConfig.lineA.p1}
        >
          Clear A
        </button>

        <button
          type="button"
          className="btn"
          onClick={() => onChange({ ...zoneConfig, lineB: { p1: null, p2: null }, activeLine: "B" })}
          disabled={!zoneConfig.lineB.p1}
        >
          Clear B
        </button>

        <button
          type="button"
          className="btn"
          onClick={() =>
            onChange({
              ...zoneConfig,
              inDirection: zoneConfig.inDirection === "A_TO_B" ? "B_TO_A" : "A_TO_B",
            })
          }
          disabled={!zoneReady}
        >
          IN: {zoneConfig.inDirection === "A_TO_B" ? "Line A → Line B" : "Line B → Line A"} (Flip)
        </button>
      </div>

      <div style={{ display: "flex", gap: "1rem", marginBottom: "0.75rem", flexWrap: "wrap", fontSize: "0.88rem" }}>
        <label>
          Tolerance (px):{" "}
          <input
            type="number"
            min={0}
            max={100}
            value={zoneConfig.tolerancePx}
            onChange={(e) =>
              onChange({ ...zoneConfig, tolerancePx: Math.max(0, Number(e.target.value) || 0) })
            }
            style={{ width: 64, padding: "0.2rem 0.35rem" }}
          />
        </label>

        <label>
          Tracking Anchor:{" "}
          <select
            value={zoneConfig.anchorMode}
            onChange={(e) => onChange({ ...zoneConfig, anchorMode: e.target.value })}
            style={{ padding: "0.2rem 0.35rem" }}
          >
            <option value="center">Bounding-Box Center</option>
            <option value="bottom_center">Bottom-Center (Feet)</option>
          </select>
        </label>
      </div>

      <canvas
        ref={canvasRef}
        width={videoInfo.width}
        height={videoInfo.height}
        onClick={handleCanvasClick}
        style={{
          width: "100%",
          maxWidth: 800,
          aspectRatio: `${videoInfo.width} / ${videoInfo.height}`,
          border: "1px solid #d1d5db",
          borderRadius: 6,
          cursor: "crosshair",
          display: "block",
        }}
      />
    </section>
  );
}
