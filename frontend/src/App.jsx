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
      <header className="app-header">
        <div>
          <h1 className="app-title">
            People Detection, Tracking &amp; Bidirectional Counting
          </h1>
          <p className="app-subtitle">
            <strong>1. Upload MP4</strong> &rarr;{" "}
            <strong>2. Draw Line A &amp; Line B</strong> &rarr;{" "}
            <strong>3. Process &amp; Review Counts</strong>
          </p>
        </div>

        <div className="status-pill">
          <span
            className="status-dot"
            style={{
              background: healthError ? "#dc2626" : health ? "#16a34a" : "#94a3b8",
            }}
          />
          {healthError ? (
            <span style={{ color: "#b91c1c" }}>Backend Disconnected</span>
          ) : health ? (
            <span style={{ color: "#15803d" }}>
              API Ready · {health.model_path}{" "}
              {health.model_exists ? "(loaded)" : "(auto-download)"}
            </span>
          ) : (
            <span style={{ color: "#475569" }}>Checking backend...</span>
          )}
        </div>
      </header>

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
