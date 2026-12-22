import { useRef, useState } from "react";
import { uploadVideo } from "../api.js";

const MAX_SIZE_BYTES = 25 * 1024 * 1024;

export default function VideoUpload({ videoInfo, onUploaded, onReset }) {
  const inputRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  async function handleFileChange(event) {
    const file = event.target.files?.[0];
    if (!file) return;

    setError("");

    if (!file.name.toLowerCase().endsWith(".mp4")) {
      setError("Please select a valid MP4 (.mp4) video file.");
      event.target.value = "";
      return;
    }

    if (file.size > MAX_SIZE_BYTES) {
      setError("File size exceeds the 25 MB limit.");
      event.target.value = "";
      return;
    }

    setUploading(true);
    try {
      const data = await uploadVideo(file);
      onUploaded(data);
    } catch (err) {
      setError(err.message || "Failed to upload video.");
    } finally {
      setUploading(false);
    }
  }

  function handleClear() {
    if (inputRef.current) {
      inputRef.current.value = "";
    }
    setError("");
    onReset();
  }

  return (
    <section className="card">
      <div className="section-header">
        <span className="step-badge">1</span>
        <h2 className="section-title">Upload Video</h2>
      </div>
      <p className="section-desc">
        Select a short <strong>MP4</strong> clip (max <strong>15 seconds</strong>, max{" "}
        <strong>25 MB</strong>). Uploading a new video automatically resets any previous lines and counts.
      </p>

      <div className="file-drop-row">
        <input
          ref={inputRef}
          type="file"
          accept=".mp4,video/mp4"
          disabled={uploading}
          onChange={handleFileChange}
        />
        {videoInfo && (
          <button
            type="button"
            className="btn"
            onClick={handleClear}
            disabled={uploading}
          >
            Reset / New Video
          </button>
        )}
      </div>

      {uploading && (
        <p style={{ color: "#1d4ed8", marginBottom: 0 }}>
          Uploading and validating video...
        </p>
      )}

      {error && (
        <p style={{ color: "#b91c1c", marginBottom: 0, fontWeight: 500 }}>
          Error: {error}
        </p>
      )}

      {videoInfo && !uploading && (
        <div className="meta-banner">
          <strong>Loaded:</strong> {videoInfo.filename} —{" "}
          {videoInfo.width}x{videoInfo.height}, {videoInfo.fps} FPS,{" "}
          {videoInfo.duration_sec}s ({videoInfo.frame_count} frames)
        </div>
      )}
    </section>
  );
}
