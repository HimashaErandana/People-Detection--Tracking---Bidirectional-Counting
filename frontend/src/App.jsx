import { useEffect, useState } from "react";
import { checkHealth, processVideo } from "./api.js";
import VideoUpload from "./components/VideoUpload.jsx";
import LineCanvas from "./components/LineCanvas.jsx";
import ResultView from "./components/ResultView.jsx";

const INITIAL_ZONE = {
  lineA: { p1: null, p2: null },
  lineB: { p1: null, p2: null },
  activeLine: "A",
  inDirection: "A_TO_B",
  tolerancePx: 10,
  anchorMode: "center",
};

export default function App() {
  const [health, setHealth] = useState(null);
  const [healthError, setHealthError] = useState("");
  const [videoInfo, setVideoInfo] = useState(null);
  const [zoneConfig, setZoneConfig] = useState(INITIAL_ZONE);
  const [processResult, setProcessResult] = useState(null);
  const [processing, setProcessing] = useState(false);
  const [processError, setProcessError] = useState("");

  useEffect(() => {
    checkHealth()
      .then((data) => setHealth(data))
      .catch((err) => setHealthError(err.message));
  }, []);

  function handleVideoUploaded(info) {
    setVideoInfo(info);
    setZoneConfig(INITIAL_ZONE);
    setProcessResult(null);
    setProcessError("");
  }

  function handleReset() {
    setVideoInfo(null);
    setZoneConfig(INITIAL_ZONE);
    setProcessResult(null);
    setProcessError("");
  }

  async function handleProcess() {
    const { lineA, lineB, inDirection, tolerancePx, anchorMode } = zoneConfig;
    if (!videoInfo || !lineA.p1 || !lineA.p2 || !lineB.p1 || !lineB.p2) return;

    setProcessing(true);
    setProcessError("");
    setProcessResult(null);

    try {
      const result = await processVideo({
        videoId: videoInfo.video_id,
        lineA,
        lineB,
        inDirection,
        tolerancePx,
        anchorMode,
      });
      setProcessResult(result);
    } catch (err) {
      setProcessError(err.message || "Failed to process video.");
    } finally {
      setProcessing(false);
    }
  }

  return (
    <main className="app-container">
      <header style={{ marginBottom: "1.25rem" }}>
        <h1 style={{ margin: "0 0 0.35rem", fontSize: "1.65rem" }}>
          People Detection, Tracking &amp; Bidirectional Counting
        </h1>
        <p style={{ margin: 0, color: "#4b5563", fontSize: "0.95rem" }}>
          Follow the 3 steps below: <strong>1. Upload MP4</strong> &rarr;{" "}
          <strong>2. Draw Line A &amp; Line B</strong> &rarr;{" "}
          <strong>3. Process &amp; Review Counts</strong>.
        </p>
      </header>

      <section
        className="card"
        style={{ padding: "0.75rem 1rem", background: "#f9fafb", fontSize: "0.92rem" }}
      >
        <strong>Backend Status: </strong>
        {healthError ? (
          <span style={{ color: "#b91c1c" }}>Disconnected ({healthError})</span>
        ) : health ? (
          <span style={{ color: "#15803d" }}>
            Connected ({health.status}) — Model: {health.model_path}{" "}
            {health.model_exists ? "(ready)" : "(will download on first run)"}
          </span>
        ) : (
          <span>Checking...</span>
        )}
      </section>

      <VideoUpload
        videoInfo={videoInfo}
        onUploaded={handleVideoUploaded}
        onReset={handleReset}
      />

      <LineCanvas
        videoInfo={videoInfo}
        zoneConfig={zoneConfig}
        onChange={setZoneConfig}
      />

      <ResultView
        videoInfo={videoInfo}
        zoneConfig={zoneConfig}
        processing={processing}
        processError={processError}
        processResult={processResult}
        onProcess={handleProcess}
      />
    </main>
  );
}
