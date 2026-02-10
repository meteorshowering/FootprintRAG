// src/api/datasetApi.js
const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:5001";

async function _get(url) {
  const res = await fetch(url);
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`GET ${url} failed: ${res.status} ${text}`);
  }
  return res.json();
}

export async function fetchBackgroundPoints(every = 3) {
  return _get(`${API_BASE}/api/embeddings/background?every=${every}`);
}

export async function fetchExperiment(name) {
  return _get(`${API_BASE}/api/experiment/${encodeURIComponent(name)}`);
}

export async function listExperiments() {
  return _get(`${API_BASE}/api/experiments`);
}
