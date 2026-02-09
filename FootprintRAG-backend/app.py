from flask import Flask, jsonify, request
from flask_cors import CORS

app = Flask(__name__)
CORS(app)  # 开发期直接放开

@app.route("/health", methods=["GET"])
def health():
    return jsonify({"ok": True})

# ✅ 给前端测试用：GET /api/hello
@app.route("/api/hello", methods=["GET"])
def hello():
    return jsonify({"message": "hello from Flask backend"})

# ✅ 你的查询接口：POST /api/query
@app.route("/api/query", methods=["POST"])
def query():
    payload = request.get_json(silent=True) or {}
    question = (payload.get("question") or "").strip()
    parentNode = payload.get("parentNode", "0")
    strategy = payload.get("strategy", "strategy_semantic_search")

    return jsonify({
        "orchestrator_plan": {
            "action": "call_tool",
            "tool_name": strategy,
            "ParentNode": parentNode,
            "args": {"query_intent": question},
            "plansummary": f"Mock summary for: {question}",
        },
        "rag_results": []
    })

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5001, debug=True)
