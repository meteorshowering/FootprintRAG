# FootprintRAG-backend/app.py
import os, json
from datetime import datetime
from flask import Flask, jsonify, request
from flask_cors import CORS

app = Flask(__name__)
CORS(app, resources={r"/api/*": {"origins": "*"}})

DATA_DIR = os.path.join(os.path.dirname(__file__), "data")
EMB_FILE = os.path.join(DATA_DIR, "multimodal2text_embeddings_2d.json")


# ----------------------------
# helpers
# ----------------------------
def _json_error(message: str, status: int = 400, **extra):
    payload = {"ok": False, "error": message}
    payload.update(extra)
    return jsonify(payload), status


def _safe_load_json(path: str):
    try:
        with open(path, "r", encoding="utf-8") as f:
            return json.load(f)
    except FileNotFoundError:
        raise
    except Exception as e:
        raise RuntimeError(f"JSON parse failed: {e}")


def load_embeddings_2d(every: int = 1):
    every = max(int(every), 1)

    if not os.path.exists(EMB_FILE):
        return {"points": [], "extents": {"x": [0, 1], "y": [0, 1]}, "total": 0}

    raw = _safe_load_json(EMB_FILE)  # List[dict]

    pts = []
    xs, ys = [], []

    for i, it in enumerate(raw):
        if i % every != 0:
            continue
        c = it.get("coordinates_2d", None)
        if not c or len(c) != 2:
            continue

        x, y = float(c[0]), float(c[1])

        # 关键：给一个稳定主键，优先 chunk_id，其次 id
        sid = it.get("chunk_id") or it.get("id")
        if sid is None:
            continue

        pts.append({
            "id": str(sid),
            "x": x,
            "y": y,
            "chunk_id": it.get("chunk_id"),
            "paper_id": it.get("paper_id"),
        })
        xs.append(x)
        ys.append(y)

    extents = {"x": [min(xs), max(xs)], "y": [min(ys), max(ys)]} if xs else {"x": [0, 1], "y": [0, 1]}
    return {"points": pts, "extents": extents, "total": len(pts)}


# ----------------------------
# routes
# ----------------------------
@app.get("/api/health")
def api_health():
    return jsonify({"ok": True, "service": "FootprintRAG-backend"})


@app.get("/api/embeddings/2d")
def api_embeddings_2d():
    every = request.args.get("every", "1")
    return jsonify(load_embeddings_2d(every=every))


@app.get("/api/embeddings/background")
def api_embeddings_background():
    every = request.args.get("every", "3")
    return jsonify(load_embeddings_2d(every=every))


@app.get("/api/experiments")
def api_list_experiments():
    if not os.path.isdir(DATA_DIR):
        return jsonify({"ok": True, "experiments": []})

    files = []
    for fn in os.listdir(DATA_DIR):
        if fn.startswith("experiment_results_") and fn.endswith(".json"):
            p = os.path.join(DATA_DIR, fn)
            try:
                st = os.stat(p)
                files.append({
                    "name": fn,
                    "size": st.st_size,
                    "mtime": datetime.fromtimestamp(st.st_mtime).isoformat(timespec="seconds"),
                })
            except Exception:
                files.append({"name": fn})

    files.sort(key=lambda x: x.get("mtime", ""), reverse=True)
    return jsonify({"ok": True, "experiments": files})


@app.get("/api/experiment/<path:name>")
def api_get_experiment(name):
    # 防目录穿越
    if ".." in name or name.startswith("/"):
        return _json_error("Invalid experiment name", 400)

    path = os.path.join(DATA_DIR, name)
    if not os.path.exists(path):
        return _json_error("Experiment file not found", 404, name=name)

    try:
        obj = _safe_load_json(path)
    except RuntimeError as e:
        return _json_error(str(e), 500, name=name)

    return jsonify(obj)


# ----------------------------
# main
# ----------------------------
if __name__ == "__main__":
    port = int(os.environ.get("PORT", "5001"))
    app.run(host="0.0.0.0", port=port, debug=True)
