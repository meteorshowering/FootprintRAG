# FootprintRAG-backend/app.py
from flask import Flask, jsonify, request
from flask_cors import CORS
from datastore import DataStore

app = Flask(__name__)
CORS(app, resources={r"/api/*": {"origins": "*"}})  # 你也可以收紧到 http://localhost:5173

store = DataStore("./data")
store.load_embeddings("multimodal2text_embeddings_2d.json")


@app.get("/health")
def health():
    return jsonify({"ok": True})


@app.get("/api/experiments")
def experiments():
    return jsonify({"files": store.list_experiment_files()})


@app.get("/api/embeddings/background")
def embeddings_background():
    every = int(request.args.get("every", 3))
    return jsonify(store.background_points(every=every))


@app.get("/api/experiment/<name>")
def get_experiment(name: str):
    exp = store.load_experiment(name, enrich=True)
    # 只返回前端需要的核心字段也行；先不裁剪，确保你功能跑通
    return jsonify(exp)


@app.get("/api/embedding/<rid>")
def get_embedding_detail(rid: str):
    p = store.get_point(rid)
    if not p:
        return jsonify({"ok": False, "error": "not_found"}), 404
    return jsonify({"ok": True, "point": p})


if __name__ == "__main__":
    # 你现在用 5001
    app.run(host="0.0.0.0", port=5001, debug=True)
