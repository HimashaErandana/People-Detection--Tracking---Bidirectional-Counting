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
      <h2 style={{ marginTop: 0, marginBottom: "0.35rem", fontSize: "1.2rem" }}>
        1. Upload Video
      </h2>
      <p style={{ color: "#4b5563", fontSize: "0.9rem", marginTop: 0 }}>
        Select a short <strong>MP4</strong> clip (max <strong>15 seconds</strong>, max{" "}
        <strong>25 MB</strong>). Uploading a new video automatically resets any previous lines and counts.
      </p>

      <div style={{ display: "flex", gap: "0.75rem", alignItems: "center", flexWrap: "wrap" }}>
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
        <div
          style={{
            marginTop: "0.85rem",
            padding: "0.6rem 0.85rem",
            background: "#f3f4f6",
            borderRadius: 6,
            fontSize: "0.9rem",
          }}
        >
          <strong>Loaded:</strong> {videoInfo.filename} —{" "}
          {videoInfo.width}x{videoInfo.height}, {videoInfo.fps} FPS,{" "}
          {videoInfo.duration_sec}s ({videoInfo.frame_count} frames)
        </div>
      )}
    </section>
  );
}
