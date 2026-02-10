// src/api/ragService.js
const API_BASE = import.meta.env.VITE_API_BASE || "http://localhost:5001";

async function _post(url, body) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`POST ${url} failed: ${res.status} ${text}`);
  }
  return res.json();
}

export async function submitUserQuery(question, { parentNode = "0", strategy = "strategy_semantic_search" } = {}) {
  return _post(`${API_BASE}/api/query`, { question, parentNode, strategy });
}

export default { submitUserQuery };
