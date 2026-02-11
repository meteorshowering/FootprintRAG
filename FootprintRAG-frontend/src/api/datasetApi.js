// src/api/datasetApi.js
const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:5001";

async function _get(url) {
  const res = await fetch(url, { cache: "no-store" });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`GET ${url} failed: ${res.status} ${text}`);
  }

  // 防止拿到 HTML（<!doctype ...）还去 json()
  const ct = res.headers.get("content-type") || "";
  if (!ct.includes("application/json")) {
    const text = await res.text().catch(() => "");
    throw new Error(`GET ${url} expected JSON but got: ${ct}\n${text.slice(0, 200)}`);
  }

  return res.json();
}

/**
 * 从后端拿 embedding 背景点（而不是 /public/data）
 * 后端应返回：
 * { points: [{id,x,y}, ...], extents: {x:[min,max], y:[min,max]} }
 */
export async function fetchEmbedding2D(every = 1) {
  return _get(`${API_BASE}/api/embeddings/background?every=${every}`);
}

export async function fetchExperiment(name) {
  return _get(`${API_BASE}/api/experiment/${encodeURIComponent(name)}`);
}

export async function listExperiments() {
  return _get(`${API_BASE}/api/experiments`);
}
