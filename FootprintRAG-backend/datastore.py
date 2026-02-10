# FootprintRAG-backend/datastore.py
from __future__ import annotations
from pathlib import Path
import json
from typing import Any, Dict, List, Optional, Tuple


def _safe_json_load(x: Any) -> Any:
    if isinstance(x, str):
        try:
            return json.loads(x)
        except Exception:
            return x
    return x


class DataStore:
    def __init__(self, data_dir: str | Path):
        self.data_dir = Path(data_dir)
        self.points: List[Dict[str, Any]] = []
        self.id_index: Dict[str, Dict[str, Any]] = {}
        self.x_extent: Tuple[float, float] = (0.0, 0.0)
        self.y_extent: Tuple[float, float] = (0.0, 0.0)

    def load_embeddings(self, filename: str) -> None:
        path = self.data_dir / filename
        data = json.loads(path.read_text(encoding="utf-8"))

        points = []
        id_index: Dict[str, Dict[str, Any]] = {}

        xs, ys = [], []

        for item in data:
            coords = item.get("coordinates_2d") or [0, 0]
            x, y = float(coords[0]), float(coords[1])
            xs.append(x); ys.append(y)

            md = _safe_json_load(item.get("metadata"))
            # 有些数据是 dict，有些可能嵌套字符串 json
            if isinstance(md, dict):
                inner = md.get("metadata")
                inner = _safe_json_load(inner)
                # inner 可能是 dict
            else:
                inner = None

            point = {
                "id": item.get("id"),
                "chunk_id": item.get("chunk_id"),
                "paper_id": item.get("paper_id"),
                "x": x,
                "y": y,
                # 保留 metadata 以便按需详情查询（也可以删掉减小内存）
                "metadata": md,
            }
            points.append(point)

            # 1) id
            if point["id"]:
                id_index[str(point["id"])] = point
            # 2) chunk_id
            if point["chunk_id"]:
                id_index[str(point["chunk_id"])] = point
            # 3) figure_id (img_*)
            if isinstance(md, dict) and md.get("figure_id"):
                id_index[str(md["figure_id"])] = point
            if isinstance(inner, dict) and inner.get("figure_id"):
                id_index[str(inner["figure_id"])] = point

        self.points = points
        self.id_index = id_index
        self.x_extent = (min(xs), max(xs)) if xs else (0.0, 0.0)
        self.y_extent = (min(ys), max(ys)) if ys else (0.0, 0.0)

    def get_point(self, any_id: Any) -> Optional[Dict[str, Any]]:
        if any_id is None:
            return None
        key = str(any_id)

        # 直接命中
        if key in self.id_index:
            return self.id_index[key]

        # img_ 前缀互转
        if not key.startswith("img_"):
            alt = f"img_{key}"
            if alt in self.id_index:
                return self.id_index[alt]
        if key.startswith("img_"):
            alt = key.replace("img_", "")
            if alt in self.id_index:
                return self.id_index[alt]

        return None

    def list_experiment_files(self) -> List[str]:
        return sorted([p.name for p in self.data_dir.glob("experiment_results_*.json")])

    def load_experiment(self, filename: str, enrich: bool = True) -> Dict[str, Any]:
        path = self.data_dir / filename
        exp = json.loads(path.read_text(encoding="utf-8"))
        if enrich:
            self.enrich_experiment(exp)
        return exp

    def enrich_experiment(self, exp: Dict[str, Any]) -> None:
        iterations = exp.get("iterations") or []
        for it in iterations:
            qrs = it.get("query_results") or []
            for q in qrs:
                rag_results = q.get("rag_results") or []
                missing = []
                for r in rag_results:
                    rr = r.get("retrieval_result") or {}
                    rid = rr.get("id")
                    p = self.get_point(rid)
                    if p is None:
                        missing.append(rid)
                        r["viz"] = None
                    else:
                        r["viz"] = {
                            "x": p["x"],
                            "y": p["y"],
                            "embed_id": p["id"],
                        }
                q["missing_ids"] = missing

    def background_points(self, every: int = 3) -> Dict[str, Any]:
        # 只给前端画灰点的最小信息
        pts = []
        for i, p in enumerate(self.points):
            if every <= 1 or (i % every == 0):
                pts.append({"id": p["id"], "x": p["x"], "y": p["y"]})

        return {
            "extents": {"x": list(self.x_extent), "y": list(self.y_extent)},
            "points": pts,
            "total": len(self.points),
            "sampled": len(pts),
            "every": every,
        }
