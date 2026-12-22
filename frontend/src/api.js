const API_BASE_URL =
  import.meta.env.VITE_API_URL ?? "http://localhost:8000";

export async function checkHealth() {
  const response = await fetch(`${API_BASE_URL}/api/health`);
  if (!response.ok) {
    throw new Error(`Health check failed with status ${response.status}`);
  }
  return response.json();
}

export async function uploadVideo(file) {
  const formData = new FormData();
  formData.append("file", file);

  const response = await fetch(`${API_BASE_URL}/api/upload`, {
    method: "POST",
    body: formData,
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.detail || `Upload failed with status ${response.status}`);
  }
  return data;
}

export async function processVideo({
  videoId,
  lineA,
  lineB,
  inDirection,
  tolerancePx,
  anchorMode,
}) {
  const response = await fetch(`${API_BASE_URL}/api/process`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      video_id: videoId,
      line_a: lineA,
      line_b: lineB,
      in_direction: inDirection,
      tolerance_px: tolerancePx,
      anchor_mode: anchorMode,
    }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.detail || `Processing failed with status ${response.status}`);
  }
  return data;
}

export function getResultVideoUrl(resultPath) {
  return `${API_BASE_URL}${resultPath}`;
}
