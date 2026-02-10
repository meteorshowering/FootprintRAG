// src/js/riverChartRenderer.js
import * as d3 from "d3";

class StrategyCanvas {
  constructor(roundNumber, queryIndex, x, y, width, height) {
    this.roundNumber = roundNumber;
    this.queryIndex = queryIndex;
    this.x = x;
    this.y = y;
    this.width = width;
    this.height = height;
    this.centerX = x + width / 2;
    this.centerY = y + height / 2;

    this.parentNode = null;
    this.isEmptyQuery = false;
  }
  getLeftEdge() {
    return { x: this.x, y: this.centerY };
  }
  getRightEdge() {
    return { x: this.x + this.width, y: this.centerY };
  }
}

export class RiverChartRenderer {
  /**
   * @param {SVGElement} svgEl
   * @param {Object} opts
   * @param {function} opts.onPlanSummary({roundNumber, queryIndex, summary})
   * @param {function} opts.onRoundSummary(roundObj)
   * @param {function} opts.onDetail(retrievalResult)
   * @param {function} opts.onAddToPending(retrievalResult)
   * @param {function} opts.onSelectAllInStrategy(retrievalResultsArray)
   */
  constructor(svgEl, opts = {}) {
    this.svgEl = svgEl;
    this.svg = d3.select(svgEl);

    this.opts = {
      onPlanSummary: opts.onPlanSummary || (() => {}),
      onRoundSummary: opts.onRoundSummary || (() => {}),
      onDetail: opts.onDetail || (() => {}),
      onAddToPending: opts.onAddToPending || (() => {}),
      onSelectAllInStrategy: opts.onSelectAllInStrategy || (() => {}),
    };

    // layout params
    this.strategyWidth = 400;
    this.strategyHeight = 350;
    this.strategyMargin = 20;
    this.roundMargin = 120;
    this.roundHeaderHeight = 50;

    this.showLabels = true;
    this.showConnections = true;

    // data
    this.roundsData = [];
    this.backgroundPoints = [];
    this.xExtent = [0, 1];
    this.yExtent = [0, 1];

    // internal
    this.svgWidth = 0;
    this.svgHeight = 0;
    this.containerG = null;
    this.connectionG = null;
    this.strategyCanvases = {}; // { roundNumber: { queryIndex: StrategyCanvas } }

    this._zoom = null;
  }

  setLayoutConfig(cfg = {}) {
    Object.assign(this, cfg);
  }

  setFlags({ showLabels, showConnections }) {
    if (typeof showLabels === "boolean") this.showLabels = showLabels;
    if (typeof showConnections === "boolean") this.showConnections = showConnections;
  }

  /**
   * @param {Object} payload
   * @param {Array} payload.roundsData  // experiment iterations (already enriched: rag_results[*].viz = {x,y})
   * @param {Array} payload.backgroundPoints // [{id,x,y}]
   * @param {Array} payload.xExtent // [min,max]
   * @param {Array} payload.yExtent // [min,max]
   */
  setData({ roundsData, backgroundPoints, xExtent, yExtent }) {
    this.roundsData = Array.isArray(roundsData) ? roundsData : [];
    this.backgroundPoints = Array.isArray(backgroundPoints) ? backgroundPoints : [];
    if (Array.isArray(xExtent) && xExtent.length === 2) this.xExtent = xExtent;
    if (Array.isArray(yExtent) && yExtent.length === 2) this.yExtent = yExtent;
  }

  setSize(width, height) {
    this.svgWidth = width;
    this.svgHeight = height;
    this.svg.attr("width", width).attr("height", height);
  }

  clear() {
    this.svg.selectAll("*").remove();
    this.containerG = null;
    this.connectionG = null;
    this.strategyCanvases = {};
  }

  destroy() {
    this.clear();
    // tooltip cleanup
    d3.selectAll(".river-tooltip").remove();
  }

  render() {
    this.clear();

    if (!this.roundsData || this.roundsData.length === 0) {
      this.svg.append("text")
        .attr("x", "50%")
        .attr("y", "50%")
        .attr("text-anchor", "middle")
        .attr("font-size", "16px")
        .attr("fill", "#999")
        .text("没有可用的实验数据");
      return;
    }

    // main groups
    this.containerG = this.svg.append("g").attr("class", "river-container");
    this.connectionG = this.svg.append("g").attr("class", "river-connections");

    // defs (arrow)
    this._ensureArrowhead();

    // compute canvas size from DOM if not set
    const rect = this.svgEl.getBoundingClientRect();
    if (!this.svgWidth) this.svgWidth = rect.width;
    if (!this.svgHeight) this.svgHeight = rect.height;
    this.svg.attr("width", this.svgWidth).attr("height", this.svgHeight);

    // draw
    this._drawRiverChart();

    // zoom
    this._addZoomBehavior();

    // initial zoom transform
    this._applyInitialTransform();
  }

  _ensureArrowhead() {
    const defs = this.svg.append("defs");
    const marker = defs.append("marker")
      .attr("id", "river-arrowhead")
      .attr("viewBox", "0 0 10 10")
      .attr("refX", 8)
      .attr("refY", 5)
      .attr("markerWidth", 6)
      .attr("markerHeight", 6)
      .attr("orient", "auto");

    marker.append("path")
      .attr("d", "M 0 0 L 10 5 L 0 10 z")
      .attr("opacity", 0.6);
  }

  _drawRiverChart() {
    const allRounds = [...this.roundsData].filter(r => r && r.round_number !== undefined);
    allRounds.sort((a, b) => a.round_number - b.round_number);

    // 计算每轮高度
    const roundHeights = {};
    allRounds.forEach((round) => {
      const queryCount = round.query_results?.length || 0;
      roundHeights[round.round_number] =
        this.roundHeaderHeight +
        queryCount * (this.strategyHeight + this.strategyMargin) -
        this.strategyMargin;
    });

    this.strategyCanvases = {};

    let currentX = this.roundMargin;

    allRounds.forEach((round) => {
      const roundNum = round.round_number;
      const roundGroup = this.containerG.append("g").attr("class", `round-${roundNum}`);
      const roundHeight = roundHeights[roundNum];

      // round background
      const gradId = `roundGradient-${roundNum}`;
      const defs = roundGroup.append("defs");
      const lg = defs.append("linearGradient")
        .attr("id", gradId)
        .attr("x1", "0%").attr("y1", "0%")
        .attr("x2", "0%").attr("y2", "100%");
      lg.append("stop").attr("offset", "0%").attr("stop-color", "rgba(240,248,255,0.3)");
      lg.append("stop").attr("offset", "100%").attr("stop-color", "rgba(230,240,250,0.1)");

      roundGroup.append("rect")
        .attr("x", currentX)
        .attr("y", this.roundMargin)
        .attr("width", this.strategyWidth)
        .attr("height", roundHeight)
        .attr("fill", `url(#${gradId})`)
        .attr("stroke-width", 2)
        .attr("rx", 12)
        .attr("opacity", 0.8);

      // header
      const headerGroup = roundGroup.append("g").attr("class", "round-header");
      headerGroup.append("rect")
        .attr("x", currentX)
        .attr("y", this.roundMargin)
        .attr("width", this.strategyWidth)
        .attr("height", this.roundHeaderHeight)
        .attr("fill", "rgba(74,144,226,0.15)")
        .attr("rx", 12)
        .attr("ry", 12);

      if (this.showLabels) {
        headerGroup.append("text")
          .attr("x", currentX + this.strategyWidth / 2)
          .attr("y", this.roundMargin + this.roundHeaderHeight / 2 + 5)
          .attr("text-anchor", "middle")
          .attr("font-size", "18px")
          .attr("font-weight", "700")
          .text(`轮次 ${roundNum}`);

        // summary button
        if ((round.query_results || []).length > 0) {
          const btn = headerGroup.append("circle")
            .attr("cx", currentX + this.strategyWidth - 30)
            .attr("cy", this.roundMargin + this.roundHeaderHeight / 2)
            .attr("r", 15)
            .attr("stroke-width", 2)
            .style("cursor", "pointer")
            .on("click", () => this.opts.onRoundSummary(round))
            .on("mouseover", function () { d3.select(this).attr("r", 18); })
            .on("mouseout", function () { d3.select(this).attr("r", 15); });

          headerGroup.append("text")
            .attr("x", currentX + this.strategyWidth - 30)
            .attr("y", this.roundMargin + this.roundHeaderHeight / 2 + 5)
            .attr("text-anchor", "middle")
            .attr("font-size", "12px")
            .attr("font-weight", "700")
            .text("📊")
            .style("pointer-events", "none");

          // keep reference to avoid eslint warnings (btn not used)
          void btn;
        }
      }

      // strategies
      let currentY = this.roundMargin + this.roundHeaderHeight + this.strategyMargin;
      (round.query_results || []).forEach((query, queryIndex) => {
        const isEmptyQuery = !query?.rag_results || query.rag_results.length === 0;

        const strategyGroup = roundGroup.append("g")
          .attr("class", `strategy-${roundNum}-${queryIndex}`)
          .attr("data-round", roundNum)
          .attr("data-query", queryIndex);

        // card
        const cardX = currentX + 10;
        const cardY = currentY;
        const cardW = this.strategyWidth - 20;
        const cardH = this.strategyHeight;

        const cardRect = strategyGroup.append("rect")
          .attr("x", cardX)
          .attr("y", cardY)
          .attr("width", cardW)
          .attr("height", cardH)
          .attr("fill", isEmptyQuery ? "rgba(248,249,250,0.8)" : "rgba(255,255,255,0.95)")
          .attr("stroke-width", isEmptyQuery ? 1 : 2)
          .attr("rx", 10)
          .attr("ry", 10)
          .style("cursor", "pointer")
          .style("filter", "drop-shadow(0 2px 8px rgba(0,0,0,0.1))");

        cardRect
          .on("mouseover", function () {
            if (!isEmptyQuery) d3.select(this).attr("stroke-width", 3).style("filter", "drop-shadow(0 4px 12px rgba(0,123,255,0.25))");
          })
          .on("mouseout", function () {
            if (!isEmptyQuery) d3.select(this).attr("stroke-width", 2).style("filter", "drop-shadow(0 2px 8px rgba(0,0,0,0.1))");
          })
          .on("click", (event) => {
            event.stopPropagation();
            const arr = (query.rag_results || []).map(r => r.retrieval_result).filter(Boolean);
            this.opts.onSelectAllInStrategy(arr);
          })
          .on("dblclick", () => {
            const summary = query?.orchestrator_plan?.plansummary;
            if (summary) {
              this.opts.onPlanSummary({ roundNumber: roundNum, queryIndex, summary });
            }
          });

        // label
        if (this.showLabels) {
          const labelG = strategyGroup.append("g").attr("class", "strategy-label");

          labelG.append("text")
            .attr("x", currentX + this.strategyWidth / 2)
            .attr("y", cardY + 20)
            .attr("text-anchor", "middle")
            .attr("font-size", "12px")
            .attr("font-weight", "600")
            .attr("fill", isEmptyQuery ? "#adb5bd" : "#495057")
            .text(`策略 ${queryIndex + 1}`);

          const toolNameRaw = query?.orchestrator_plan?.tool_name;
          const args = query?.orchestrator_plan?.args || {};
          let argSummary = args.query_intent ? String(args.query_intent) : "";

          if (!argSummary) {
            const entries = Object.entries(args);
            if (entries.length > 0) {
              argSummary = entries.map(([k, v]) => `${k}=${typeof v === "object" ? JSON.stringify(v) : String(v)}`).join(", ");
            }
          }

          if (argSummary.length > 70) argSummary = argSummary.slice(0, 67) + "...";

          let toolText = "";
          if (toolNameRaw) {
            toolText = toolNameRaw.replace("strategy_", "").replace(/_/g, " ");
          } else if (isEmptyQuery) {
            toolText = "空策略";
          }

          const labelText = argSummary ? `${toolText} | ${argSummary}` : toolText;

          labelG.append("text")
            .attr("x", currentX + this.strategyWidth / 2)
            .attr("y", cardY + 35)
            .attr("text-anchor", "middle")
            .attr("font-size", "10px")
            .attr("fill", isEmptyQuery ? "#adb5bd" : "#6c757d")
            .text(labelText);
        }

        // map
        if (!isEmptyQuery) {
          this._drawStrategyMap(strategyGroup, query, cardX, cardY, cardW, cardH);
        } else {
          strategyGroup.append("text")
            .attr("x", cardX + cardW / 2)
            .attr("y", cardY + cardH / 2)
            .attr("text-anchor", "middle")
            .attr("font-size", "12px")
            .attr("fill", "#adb5bd")
            .text("空结果");
        }

        // save canvas for connection
        if (!this.strategyCanvases[roundNum]) this.strategyCanvases[roundNum] = {};
        const canvas = new StrategyCanvas(roundNum, queryIndex, cardX, cardY, cardW, cardH);
        canvas.parentNode = query?.orchestrator_plan?.ParentNode ?? null;
        canvas.isEmptyQuery = isEmptyQuery;
        this.strategyCanvases[roundNum][queryIndex] = canvas;

        currentY += this.strategyHeight + this.strategyMargin;
      });

      currentX += this.strategyWidth + this.roundMargin;
    });

    // connections after all canvases exist
    this._drawConnections(allRounds);
  }

  _drawStrategyMap(strategyGroup, query, rectX, rectY, rectW, rectH) {
    const ragPoints = [];
    const ragResults = query?.rag_results || [];

    ragResults.forEach((r) => {
      if (r?.viz && typeof r.viz.x === "number" && typeof r.viz.y === "number") {
        ragPoints.push({ x: r.viz.x, y: r.viz.y, rag: r });
      }
    });

    if (ragPoints.length === 0) {
      strategyGroup.append("text")
        .attr("x", rectX + rectW / 2)
        .attr("y", rectY + rectH / 2)
        .attr("text-anchor", "middle")
        .attr("font-size", "12px")
        .attr("fill", "#999")
        .text("未找到匹配的点");
      return;
    }

    // stats
    let duplicateCount = 0;
    let uniqueCount = 0;
    ragPoints.forEach((p) => {
      const action = p.rag?.evaluation?.branch_action || "UNKNOWN";
      if (action === "UNKNOWN") duplicateCount += 1;
      else uniqueCount += 1;
    });

    const mapMargin = 15;
    const mapW = rectW - mapMargin * 2;
    const mapH = rectH - 60;

    const xRange = this.xExtent[1] - this.xExtent[0];
    const yRange = this.yExtent[1] - this.yExtent[0];
    const marginRatio = 0.15;

    const dx = xRange * marginRatio;
    const dy = yRange * marginRatio;

    const xScale = d3.scaleLinear()
      .domain([this.xExtent[0] - dx, this.xExtent[1] + dx])
      .range([mapMargin, mapW - mapMargin]);

    const yScale = d3.scaleLinear()
      .domain([this.yExtent[0] - dy, this.yExtent[1] + dy])
      .range([mapH - mapMargin, mapMargin]);

    const mapG = strategyGroup.append("g")
      .attr("class", "strategy-map")
      .attr("transform", `translate(${rectX}, ${rectY + 50})`);

    // background points (already downsampled by backend)
    const bgG = mapG.append("g").attr("class", "background-points");
    this.backgroundPoints.forEach((p) => {
      bgG.append("circle")
        .attr("cx", xScale(p.x))
        .attr("cy", yScale(p.y))
        .attr("r", 0.35)
        .attr("opacity", 0.25);
    });

    const ragG = mapG.append("g").attr("class", "rag-points");

    const nodeData = ragPoints.map((p) => {
      const rr = p.rag?.retrieval_result || {};
      const score = rr.score || 0;
      const action = p.rag?.evaluation?.branch_action || "UNKNOWN";
      const type = rr?.metadata?.type || "unknown";
      const isPicture = type === "picture";

      let opacity = 0.9;
      if (action === "UNKNOWN") opacity = 0.35;

      let r = 4 + score * 6;
      if (action === "UNKNOWN") r = 4;

      return {
        x: xScale(p.x),
        y: yScale(p.y),
        radius: r,
        score,
        action,
        isPicture,
        rag: p.rag,
      };
    });

    const dotGroups = ragG.selectAll(".rag-dot-group")
      .data(nodeData)
      .enter()
      .append("g")
      .attr("class", "rag-dot-group")
      .style("cursor", "pointer");

    const colorOf = (action) => {
      if (action === "GROW") return "#28a745";
      if (action === "PRUNE") return "#dc3545";
      if (action === "KEEP") return "#ffc107";
      return "#b0b0b0";
    };

    dotGroups.append("circle")
      .attr("class", "rag-dot")
      .attr("cx", (d) => d.x)
      .attr("cy", (d) => d.y)
      .attr("r", (d) => d.radius)
      .attr("stroke-width", 1.5)
      .style("opacity", (d) => (d.action === "UNKNOWN" ? 0.35 : 0.9))
      .attr("fill", (d) => colorOf(d.action));

    // picture icon (optional)
    const picG = dotGroups.filter((d) => d.isPicture)
      .append("g")
      .attr("class", "picture-icon")
      .attr("transform", (d) => `translate(${d.x + d.radius * 0.7}, ${d.y - d.radius * 0.7})`);

    picG.append("circle")
      .attr("r", (d) => d.radius * 0.5)
      .attr("stroke-width", 1.5)
      .style("opacity", 0.95);

    picG.append("path")
      .attr("d", (d) => {
        const s = d.radius * 0.35;
        return `M ${-s * 0.6} ${-s * 0.4} L ${s * 0.6} ${-s * 0.4} L ${s * 0.6} ${s * 0.4} L ${-s * 0.6} ${s * 0.4} Z
                M ${-s * 0.3} ${-s * 0.1} L ${s * 0.1} ${s * 0.2} L ${s * 0.3} ${-s * 0.1}`;
      })
      .attr("fill", "none")
      .attr("stroke-width", 1.2)
      .attr("stroke-linecap", "round")
      .attr("stroke-linejoin", "round");

    // hover tooltip
    dotGroups
      .on("mouseover", function (event, d) {
        const g = d3.select(this);
        g.select(".rag-dot")
          .attr("r", d.radius + 3)
          .style("opacity", 1)
          .style("filter", "drop-shadow(0 0 8px rgba(0,0,0,0.25))");

        const rr = d.rag?.retrieval_result || {};
        const title = (rr.content?.title || rr.metadata?.title || "N/A");
        const typeLabel = d.isPicture ? "📷 图片" : (rr?.metadata?.type === "texture" ? "📄 文本" : "未知");

        const tooltip = d3.select("body").append("div")
          .attr("class", "river-tooltip")
          .style("position", "absolute")
          .style("background", "rgba(0, 0, 0, 0.85)")
          .style("color", "white")
          .style("padding", "10px")
          .style("border-radius", "6px")
          .style("box-shadow", "0 4px 12px rgba(0,0,0,0.3)")
          .style("z-index", "1000")
          .style("font-size", "12px")
          .style("pointer-events", "none")
          .style("left", `${event.pageX + 15}px`)
          .style("top", `${event.pageY - 10}px`);

        tooltip.html(`
          <div style="margin-bottom:5px;"><strong>ID:</strong> ${rr.id ?? ""}</div>
          <div style="margin-bottom:5px;"><strong>类型:</strong> ${typeLabel}</div>
          <div style="margin-bottom:5px;"><strong>Score:</strong> ${Number(d.score).toFixed(3)}</div>
          <div style="margin-bottom:5px;"><strong>Action:</strong> <span>${d.action}</span></div>
          <div><strong>Title:</strong> ${String(title).slice(0, 60)}${String(title).length > 60 ? "..." : ""}</div>
        `);
      })
      .on("mouseout", function (event, d) {
        const g = d3.select(this);
        g.select(".rag-dot")
          .attr("r", d.radius)
          .style("opacity", d.action === "UNKNOWN" ? 0.35 : 0.9)
          .style("filter", "none");

        d3.selectAll(".river-tooltip").remove();
      })
      .on("click", (event, d) => {
        const rr = d.rag?.retrieval_result;
        if (!rr) return;

        if (event.ctrlKey || event.metaKey) {
          event.stopPropagation();
          this.opts.onAddToPending(rr);
        } else {
          this.opts.onDetail(rr);
        }
      });

    // footer stats
    strategyGroup.append("text")
      .attr("x", rectX + 16)
      .attr("y", rectY + rectH - 16)
      .attr("text-anchor", "start")
      .attr("font-size", "11px")
      .attr("fill", "#6c757d")
      .text(`新证据: ${uniqueCount}   重复: ${duplicateCount}`);
  }

  _drawConnections(allRounds) {
    if (!this.showConnections) return;

    // round map by number for access
    const roundByNum = new Map(allRounds.map(r => [r.round_number, r]));

    // clear
    this.connectionG.selectAll("*").remove();

    const maxRound = Math.max(...allRounds.map(r => r.round_number));
    for (let r = 1; r <= maxRound; r++) {
      const cur = this.strategyCanvases[r];
      const prev = this.strategyCanvases[r - 1];
      if (!cur || !prev) continue;

      Object.values(cur).forEach((curCanvas) => {
        const parent = curCanvas.parentNode;
        if (parent === null || parent === undefined) return;
        const parentId = String(parent);

        Object.values(prev).forEach((prevCanvas) => {
          const prevRound = roundByNum.get(prevCanvas.roundNumber);
          if (!prevRound) return;
          const prevQuery = prevRound.query_results?.[prevCanvas.queryIndex];
          if (!prevQuery?.rag_results) return;

          const hit = prevQuery.rag_results.some((rag) => {
            const id = rag?.retrieval_result?.id;
            if (id === undefined || id === null) return false;
            const sid = String(id);
            return sid === parentId || sid === `img_${parentId}` || (parentId.startsWith("img_") && sid === parentId.replace("img_", ""));
          });

          if (hit) this._drawSmoothConnection(prevCanvas, curCanvas);
        });
      });
    }
  }

  _drawSmoothConnection(sourceCanvas, targetCanvas) {
    const s = sourceCanvas.getRightEdge();
    const t = targetCanvas.getLeftEdge();

    const dx = t.x - s.x;
    const dy = t.y - s.y;

    const cpx = Math.min(dx * 0.5, 150);
    const cpy = Math.abs(dy) > 50 ? dy * 0.3 : 0;

    const path = d3.path();
    path.moveTo(s.x, s.y);
    path.bezierCurveTo(
      s.x + cpx, s.y + cpy,
      t.x - cpx, t.y - cpy,
      t.x, t.y
    );

    const p = this.connectionG.append("path")
      .attr("d", path.toString())
      .attr("fill", "none")
      .attr("stroke-width", 2.5)
      .attr("stroke-opacity", 0.6)
      .attr("marker-end", "url(#river-arrowhead)")
      .style("filter", "drop-shadow(0 1px 2px rgba(0,0,0,0.1))");

    p.on("mouseover", function () {
      d3.select(this).attr("stroke-width", 4).attr("stroke-opacity", 0.9);
    }).on("mouseout", function () {
      d3.select(this).attr("stroke-width", 2.5).attr("stroke-opacity", 0.6);
    });
  }

  _addZoomBehavior() {
    if (!this.containerG) return;

    const zoom = d3.zoom()
      .scaleExtent([0.3, 4])
      .on("zoom", (event) => {
        this.containerG.attr("transform", event.transform);
        if (this.connectionG) this.connectionG.attr("transform", event.transform);
      });

    this._zoom = zoom;
    this.svg.call(zoom);
  }

  _applyInitialTransform() {
    if (!this._zoom) return;

    const totalWidth = this._estimateTotalWidth();
    const initialScale = 0.7;
    const initialX = (this.svgWidth - totalWidth * initialScale) / 2;
    const initialY = 80;

    this.svg.call(this._zoom.transform, d3.zoomIdentity.translate(initialX, initialY).scale(initialScale));
  }

  _estimateTotalWidth() {
    const maxRound = Math.max(...this.roundsData.map(r => r.round_number), 0);
    return (maxRound + 1) * (this.strategyWidth + this.roundMargin) + this.roundMargin;
  }
}
