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
  getLeftEdge() { return { x: this.x, y: this.centerY }; }
  getRightEdge() { return { x: this.x + this.width, y: this.centerY }; }
}

export class RiverChartRenderer {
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

    // layout
    this.strategyWidth = 400;
    this.strategyHeight = 350;

    this.strategyMargin = 22;
    this.roundGapX = 120;
    this.canvasPad = 60;
    this.roundHeaderHeight = 44;

    // card internal
    this.cardPad = 12;
    this.cardTitleH = 44;
    this.cardFooterH = 22;

    // base map
    this.baseMapBg = "#FFFFFF";
    this.baseMapBorderOuter = "rgba(140,150,160,0.75)";
    this.baseMapBorderInner = "rgba(230,235,240,0.95)";
    this.baseDotColor = "rgba(0,0,0,0.35)";
    this.baseDotRadius = 1;
    this.baseDotMax = 200;

    this.contourStroke = "rgba(110,130,150,0.35)";
    this.contourStrokeWidth = 1.0;
    this.contourLevels = 16;
    this.contourBandwidthRatio = 0.070;

    // round/card style (tech paper)
    this.roundFill = "#FFFFFF";
    this.roundStrokeOuter = "rgba(145,155,165,0.80)";
    this.roundStrokeInner = "rgba(235,238,242,1.0)";
    this.headerFill = "rgba(246,248,251,1)";
    this.headerStroke = "rgba(205,212,220,0.90)";
    this.cardFill = "#FFFFFF";
    this.cardStrokeOuter = "rgba(150,160,170,0.85)";
    this.cardStrokeInner = "rgba(238,242,246,1.0)";

    this.showLabels = true;
    this.showConnections = true;

    // data
    this.roundsData = [];
    this.backgroundPoints = [];
    this.xExtent = [0, 1];
    this.yExtent = [0, 1];
    this.pointIndex = new Map();

    // internal
    this.svgWidth = 0;
    this.svgHeight = 0;
    this.containerG = null;
    this.connectionG = null;
    this.strategyCanvases = {};
    this._zoom = null;

    this._baseMapCache = new Map(); // `${w}x${h}` => {xScale,yScale,contours,dotSamplePx}
  }

  setLayoutConfig(cfg = {}) { Object.assign(this, cfg); }

  setFlags({ showLabels, showConnections }) {
    if (typeof showLabels === "boolean") this.showLabels = showLabels;
    if (typeof showConnections === "boolean") this.showConnections = showConnections;
  }

  /**
   * embeddingData 支持两种输入：
   * A) raw array: [{chunk_id, coordinates_2d:[x,y]}, ...]
   * B) backend obj: { points:[{id,x,y},...], extents:{x:[min,max],y:[min,max]} }
   */
  setEmbeddingData(embeddingData) {
    this.pointIndex = new Map();
    this.backgroundPoints = [];

    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;

    // B) backend object
    if (embeddingData && Array.isArray(embeddingData.points)) {
      const pts = embeddingData.points;
      pts.forEach((p) => {
        const id = p?.id;
        const x = Number(p?.x);
        const y = Number(p?.y);
        if (!id || !Number.isFinite(x) || !Number.isFinite(y)) return;

        const sid = String(id);
        this.pointIndex.set(sid, { x, y });
        this.backgroundPoints.push({ id: sid, x, y });

        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      });

      const ex = embeddingData.extents;
      if (ex?.x?.length === 2) this.xExtent = [Number(ex.x[0]), Number(ex.x[1])];
      else if (Number.isFinite(minX) && Number.isFinite(maxX)) this.xExtent = [minX, maxX];

      if (ex?.y?.length === 2) this.yExtent = [Number(ex.y[0]), Number(ex.y[1])];
      else if (Number.isFinite(minY) && Number.isFinite(maxY)) this.yExtent = [minY, maxY];

      this._baseMapCache.clear();
      return;
    }

    // A) raw array
    const arr = Array.isArray(embeddingData) ? embeddingData : [];
    arr.forEach((d) => {
      const id = d?.chunk_id ?? d?.id;
      const c = d?.coordinates_2d;
      if (!id || !Array.isArray(c) || c.length < 2) return;

      const x = Number(c[0]);
      const y = Number(c[1]);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;

      const sid = String(id);
      this.pointIndex.set(sid, { x, y });
      this.backgroundPoints.push({ id: sid, x, y });

      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    });

    if (Number.isFinite(minX) && Number.isFinite(maxX)) this.xExtent = [minX, maxX];
    if (Number.isFinite(minY) && Number.isFinite(maxY)) this.yExtent = [minY, maxY];

    this._baseMapCache.clear();
  }

  setExperimentResult(experimentObj) {
    const roundsData = experimentObj?.iterations ?? [];
    this.roundsData = Array.isArray(roundsData) ? roundsData : [];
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
    this._baseMapCache.clear();
  }

  destroy() {
    this.clear();
    d3.selectAll(".river-tooltip").remove();
  }

  render() {
    this.clear();
    this.svg.style("background", "#FFFFFF");

    if (!this.roundsData || this.roundsData.length === 0) {
      this.svg.append("text")
        .attr("x", "50%")
        .attr("y", "50%")
        .attr("text-anchor", "middle")
        .attr("font-size", "14px")
        .attr("fill", "rgba(120,130,140,0.8)")
        .text("没有可用的实验数据");
      return;
    }

    this.connectionG = this.svg.append("g").attr("class", "river-connections");
    this.containerG = this.svg.append("g").attr("class", "river-container");
    this._ensureArrowhead();

    const rect = this.svgEl.getBoundingClientRect();
    if (!this.svgWidth) this.svgWidth = rect.width;
    if (!this.svgHeight) this.svgHeight = rect.height;
    this.svg.attr("width", this.svgWidth).attr("height", this.svgHeight);

    this._drawRiverChart();
    this._addZoomBehavior();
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
      .attr("fill", "rgba(130,140,150,0.75)");
  }

  _safeId(s) {
    return String(s).replace(/[^a-zA-Z0-9_-]/g, "_");
  }

  _drawInsetRect(g, x, y, w, h, rx, fill, strokeOuter, strokeInner, outerW = 1.2, innerW = 1.0) {
    g.append("rect")
      .attr("x", x)
      .attr("y", y)
      .attr("width", w)
      .attr("height", h)
      .attr("rx", rx)
      .attr("fill", fill)
      .attr("stroke", strokeOuter)
      .attr("stroke-width", outerW);

    // inner stroke (slightly inset)
    const inset = 0.8;
    g.append("rect")
      .attr("x", x + inset)
      .attr("y", y + inset)
      .attr("width", Math.max(0, w - inset * 2))
      .attr("height", Math.max(0, h - inset * 2))
      .attr("rx", Math.max(0, rx - inset))
      .attr("fill", "none")
      .attr("stroke", strokeInner)
      .attr("stroke-width", innerW);
  }

  _drawRiverChart() {
    const allRounds = [...this.roundsData].filter(r => r && r.round_number !== undefined);
    allRounds.sort((a, b) => a.round_number - b.round_number);

    const roundHeights = {};
    allRounds.forEach((round) => {
      const queryCount = round.query_results?.length || 0;
      roundHeights[round.round_number] =
        this.roundHeaderHeight +
        this.strategyMargin +
        queryCount * (this.strategyHeight + this.strategyMargin);
    });

    this.strategyCanvases = {};
    let currentX = this.canvasPad;

    allRounds.forEach((round) => {
      const roundNum = round.round_number;
      const roundGroup = this.containerG.append("g").attr("class", `round-${roundNum}`);
      const roundHeight = roundHeights[roundNum];
      const roundY = this.canvasPad;

      // round panel (double stroke)
      this._drawInsetRect(
        roundGroup,
        currentX,
        roundY,
        this.strategyWidth,
        roundHeight,
        12,
        this.roundFill,
        this.roundStrokeOuter,
        this.roundStrokeInner,
        1.2,
        1.0
      );

      // header block
      const headerGroup = roundGroup.append("g").attr("class", "round-header");

      headerGroup.append("rect")
        .attr("x", currentX + 1)
        .attr("y", roundY + 1)
        .attr("width", this.strategyWidth - 2)
        .attr("height", this.roundHeaderHeight)
        .attr("fill", this.headerFill)
        .attr("stroke", this.headerStroke)
        .attr("stroke-width", 1)
        .attr("rx", 11);

      headerGroup.append("line")
        .attr("x1", currentX + 10)
        .attr("y1", roundY + this.roundHeaderHeight)
        .attr("x2", currentX + this.strategyWidth - 10)
        .attr("y2", roundY + this.roundHeaderHeight)
        .attr("stroke", "rgba(190,200,210,0.85)")
        .attr("stroke-width", 1);

      if (this.showLabels) {
        headerGroup.append("text")
          .attr("x", currentX + 14)
          .attr("y", roundY + 28)
          .attr("text-anchor", "start")
          .attr("font-size", "13px")
          .attr("font-weight", "800")
          .attr("fill", "rgba(55,65,75,0.95)")
          .text(`轮次 ${roundNum}`);

        if ((round.query_results || []).length > 0) {
          headerGroup.append("text")
            .attr("x", currentX + this.strategyWidth - 18)
            .attr("y", roundY + 28)
            .attr("text-anchor", "end")
            .attr("font-size", "13px")
            .attr("fill", "rgba(110,120,130,0.95)")
            .style("cursor", "pointer")
            .text("⧉")
            .on("click", () => this.opts.onRoundSummary(round));
        }
      }

      // strategies
      let currentY = roundY + this.roundHeaderHeight + this.strategyMargin;

      (round.query_results || []).forEach((query, queryIndex) => {
        const ragArr = query?.rag_results || [];
        const isEmptyQuery = ragArr.length === 0;

        const strategyGroup = roundGroup.append("g")
          .attr("class", `strategy-${roundNum}-${queryIndex}`)
          .attr("data-round", roundNum)
          .attr("data-query", queryIndex);

        const cardX = currentX + 12;
        const cardY = currentY;
        const cardW = this.strategyWidth - 24;
        const cardH = this.strategyHeight;

        // card frame (double stroke)
        const cardFrame = strategyGroup.append("g").attr("class", "card-frame");
        this._drawInsetRect(
          cardFrame,
          cardX,
          cardY,
          cardW,
          cardH,
          10,
          this.cardFill,
          this.cardStrokeOuter,
          this.cardStrokeInner,
          1.1,
          1.0
        );

        // click select all
        cardFrame.style("cursor", "pointer")
          .on("click", (event) => {
            event.stopPropagation();
            const arr = (query?.rag_results || [])
              .map(r => r?.retrieval_result)
              .filter(Boolean);
            this.opts.onSelectAllInStrategy(arr);
          })
          .on("dblclick", () => {
            const summary = query?.orchestrator_plan?.plansummary;
            if (summary) this.opts.onPlanSummary({ roundNumber: roundNum, queryIndex, summary });
          });

        // title
        if (this.showLabels) {
          const toolNameRaw = query?.orchestrator_plan?.tool_name;
          const args = query?.orchestrator_plan?.args || {};
          let argSummary = args.query_intent ? String(args.query_intent) : "";

          if (!argSummary) {
            const entries = Object.entries(args);
            if (entries.length > 0) {
              argSummary = entries
                .map(([k, v]) => `${k}=${typeof v === "object" ? JSON.stringify(v) : String(v)}`)
                .join(", ");
            }
          }
          if (argSummary.length > 58) argSummary = argSummary.slice(0, 55) + "...";

          let toolText = "";
          if (toolNameRaw) toolText = toolNameRaw.replace("strategy_", "").replace(/_/g, " ");
          else toolText = isEmptyQuery ? "空策略" : "策略";

          strategyGroup.append("text")
            .attr("x", cardX + 12)
            .attr("y", cardY + 18)
            .attr("text-anchor", "start")
            .attr("font-size", "11px")
            .attr("font-weight", "800")
            .attr("fill", "rgba(65,75,85,0.95)")
            .text(`策略 ${queryIndex + 1}`);

          strategyGroup.append("text")
            .attr("x", cardX + 12)
            .attr("y", cardY + 34)
            .attr("text-anchor", "start")
            .attr("font-size", "10px")
            .attr("fill", "rgba(95,105,115,0.95)")
            .text(argSummary ? `${toolText} | ${argSummary}` : toolText);

          strategyGroup.append("line")
            .attr("x1", cardX + 10)
            .attr("y1", cardY + this.cardTitleH)
            .attr("x2", cardX + cardW - 10)
            .attr("y2", cardY + this.cardTitleH)
            .attr("stroke", "rgba(205,215,225,0.85)")
            .attr("stroke-width", 1);
        }

        // ✅ map：始终画底图 + 等高线 + 黑点 + rag 高亮
        this._drawStrategyMap(strategyGroup, roundNum, queryIndex, query, cardX, cardY, cardW, cardH, isEmptyQuery);

        // save canvas for connections
        if (!this.strategyCanvases[roundNum]) this.strategyCanvases[roundNum] = {};
        const canvas = new StrategyCanvas(roundNum, queryIndex, cardX, cardY, cardW, cardH);
        canvas.parentNode = query?.orchestrator_plan?.ParentNode ?? null;
        canvas.isEmptyQuery = isEmptyQuery;
        this.strategyCanvases[roundNum][queryIndex] = canvas;

        currentY += this.strategyHeight + this.strategyMargin;
      });

      currentX += this.strategyWidth + this.roundGapX;
    });

    this._drawConnections(allRounds);
  }

  _normalizeKeyMaybe(key) {
    if (key === null || key === undefined) return null;
    const s = String(key);
    return s ? s : null;
  }

  _findPointByKey(rawKey) {
    const k0 = this._normalizeKeyMaybe(rawKey);
    if (!k0) return null;

    if (this.pointIndex.has(k0)) return this.pointIndex.get(k0);

    if (k0.startsWith("img_")) {
      const k1 = k0.slice(4);
      if (this.pointIndex.has(k1)) return this.pointIndex.get(k1);
    } else {
      const k2 = `img_${k0}`;
      if (this.pointIndex.has(k2)) return this.pointIndex.get(k2);
    }
    return null;
  }

  _getBaseMap(mapW, mapH) {
    const key = `${Math.round(mapW)}x${Math.round(mapH)}`;
    if (this._baseMapCache.has(key)) return this._baseMapCache.get(key);

    const pts = this.backgroundPoints || [];
    const pad = 6;

    // domain expansion
    const xRange = this.xExtent[1] - this.xExtent[0];
    const yRange = this.yExtent[1] - this.yExtent[0];
    const marginRatio = 0.12;
    const dx = xRange * marginRatio;
    const dy = yRange * marginRatio;

    const xScale = d3.scaleLinear()
      .domain([this.xExtent[0] - dx, this.xExtent[1] + dx])
      .range([pad, mapW - pad]);

    const yScale = d3.scaleLinear()
      .domain([this.yExtent[0] - dy, this.yExtent[1] + dy])
      .range([mapH - pad, pad]);

    // sample global dots
    let sample = pts;
    if (pts.length > this.baseDotMax) {
      const step = Math.ceil(pts.length / this.baseDotMax);
      sample = pts.filter((_, i) => i % step === 0);
    }
    const dotSamplePx = sample
      .map((p) => ({ x: xScale(p.x), y: yScale(p.y) }))
      .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));

    // contours (density uses all points)
    const densityPts = pts
      .map((p) => ({ x: xScale(p.x), y: yScale(p.y) }))
      .filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));

    let contours = [];
    if (densityPts.length >= 10) {
      const bw = Math.max(10, Math.min(mapW, mapH) * this.contourBandwidthRatio);
      contours = d3.contourDensity()
        .x(d => d.x)
        .y(d => d.y)
        .size([mapW, mapH])
        .bandwidth(bw)
        .thresholds(this.contourLevels)(densityPts);
    }

    const base = { xScale, yScale, contours, dotSamplePx };
    this._baseMapCache.set(key, base);
    return base;
  }

  _drawStrategyMap(strategyGroup, roundNum, queryIndex, query, rectX, rectY, rectW, rectH, isEmptyQuery) {
    const mapX = rectX + this.cardPad;
    const mapY = rectY + this.cardTitleH + this.cardPad;
    const mapW = rectW - this.cardPad * 2;
    const mapH = rectH - this.cardTitleH - this.cardFooterH - this.cardPad * 2;

    // ---- clip (FIX: use 0..w/h in local coords) ----
    const clipId = this._safeId(`clip-map-r${roundNum}-q${queryIndex}`);
    const defs = strategyGroup.append("defs");
    defs.append("clipPath")
      .attr("id", clipId)
      .attr("clipPathUnits", "userSpaceOnUse")
      .append("rect")
      .attr("x", 0)
      .attr("y", 0)
      .attr("width", mapW)
      .attr("height", mapH)
      .attr("rx", 8);

    // outer map group at (mapX,mapY)
    const mapOuter = strategyGroup.append("g")
      .attr("class", "strategy-map-outer")
      .attr("transform", `translate(${mapX}, ${mapY})`);

    // map frame (double stroke)
    this._drawInsetRect(
      mapOuter,
      0, 0, mapW, mapH,
      8,
      this.baseMapBg,
      this.baseMapBorderOuter,
      this.baseMapBorderInner,
      1.0,
      1.0
    );

    const contentG = mapOuter.append("g")
      .attr("class", "strategy-map-content")
      .attr("clip-path", `url(#${clipId})`);

    const base = this._getBaseMap(mapW, mapH);
    const { xScale, yScale, contours, dotSamplePx } = base;

    // --- density contours (fixed stroke style, thinner lines) ---
    if (contours && contours.length > 0) {
    const path = d3.geoPath();

    // low -> high so fills stack correctly
    const cs = [...contours].sort((a, b) => (a?.value ?? 0) - (b?.value ?? 0));

    // normalize value for fill only
    const vMin = d3.min(cs, d => d?.value) ?? 0;
    const vMax = d3.max(cs, d => d?.value) ?? 1;
    const denom = (vMax - vMin) || 1;
    const tOf = (d) => Math.max(0, Math.min(1, ((d?.value ?? vMin) - vMin) / denom));

    // fill layering (optional): denser => slightly darker + less transparent
    const gamma = 1.25; // <2 keeps layers visible
    const tAdj = (t) => Math.pow(t, gamma);

    // FIXED stroke style (does NOT vary by density)
    const STROKE_COLOR = "rgba(120,130,140,0.75)"; // 统一深浅：更明显一点
    const STROKE_W = 0.45;                         // 更细（0.45~0.65 建议区间）
    const STROKE_OP = 0.85;

    const g = contentG.append("g").attr("class", "density-contours");

    g.selectAll("path")
        .data(cs)
        .enter()
        .append("path")
        .attr("d", path)

        // Fill (layered). 如果你不想要填充层，把下面三行删掉即可
        .attr("fill", d => d3.interpolateGreys(0.02 + 0.28 * tAdj(tOf(d))))
        .attr("fill-opacity", d => 0.03 + 0.10 * tAdj(tOf(d))) // 控制别发黑

        // Fixed stroke
        .attr("stroke", STROKE_COLOR)
        .attr("stroke-opacity", STROKE_OP)
        .attr("stroke-width", STROKE_W)
        .attr("stroke-linejoin", "round")
        .attr("stroke-linecap", "round")
        // 让缩放时线宽不被放大/缩小（很像论文图）
        .attr("vector-effect", "non-scaling-stroke");
    }



    // global tiny white points
    if (dotSamplePx && dotSamplePx.length > 0) {
      contentG.append("g")
        .attr("class", "global-dots")
        .selectAll("circle")
        .data(dotSamplePx)
        .enter()
        .append("circle")
        .attr("cx", d => d.x)
        .attr("cy", d => d.y)
        .attr("r", this.baseDotRadius)
        .attr("fill", this.baseDotColor);
    }

    // overlay rag points (highlight)
    const ragResults = query?.rag_results || [];
    const ragPoints = [];

    ragResults.forEach((r) => {
      const rr = r?.retrieval_result || {};
      const md = rr?.metadata || {};
      const key = md.chunkid ?? md.chunk_id ?? rr.id;
      const p = this._findPointByKey(key);
      if (!p) return;
      ragPoints.push({ x: p.x, y: p.y, rag: r });
    });

    const colorOf = (action) => {
      if (action === "GROW") return "#28a745";
      if (action === "PRUNE") return "#dc3545";
      if (action === "KEEP") return "#ffc107";
      return "#9AA3AD";
    };

    const nodes = ragPoints.map((p) => {
      const rr = p.rag?.retrieval_result || {};
      const score = Number(rr.score || 0);
      const action = p.rag?.evaluation?.branch_action || "UNKNOWN";

      // radius only; no shadow
      const r0 = 3.0 + Math.max(0, Math.min(1, score)) * 2.0; // ~3-5
      const radius = action === "UNKNOWN" ? 2.6 : r0;

      return {
        x: xScale(p.x),
        y: yScale(p.y),
        radius,
        score,
        action,
        rag: p.rag,
      };
    });

    const ragG = contentG.append("g").attr("class", "rag-points");

    const dotGroups = ragG.selectAll(".rag-dot-group")
      .data(nodes)
      .enter()
      .append("g")
      .attr("class", "rag-dot-group")
      .style("cursor", "pointer");

    dotGroups.append("circle")
      .attr("cx", d => d.x)
      .attr("cy", d => d.y)
      .attr("r", d => d.radius)
      .attr("fill", d => colorOf(d.action))
      .attr("stroke", "rgba(40,50,60,0.35)")
      .attr("stroke-width", 0.8)
      .attr("opacity", d => (d.action === "UNKNOWN" ? 0.45 : 0.92));

    dotGroups
      .on("mouseover", function (event, d) {
        d3.select(this).select("circle")
          .attr("r", d.radius + 2)
          .attr("stroke-width", 1.2)
          .attr("opacity", 1);

        const rr = d.rag?.retrieval_result || {};
        const title = (rr.content?.title || rr.metadata?.title || "N/A");
        const typeLabel =
          rr?.metadata?.type === "picture" ? "图片" :
          (rr?.metadata?.type === "texture" ? "文本" : "未知");

        const tooltip = d3.select("body").append("div")
          .attr("class", "river-tooltip")
          .style("position", "absolute")
          .style("background", "rgba(20, 24, 28, 0.88)")
          .style("color", "white")
          .style("padding", "8px 10px")
          .style("border-radius", "6px")
          .style("z-index", "1000")
          .style("font-size", "12px")
          .style("pointer-events", "none")
          .style("left", `${event.pageX + 14}px`)
          .style("top", `${event.pageY - 10}px`);

        tooltip.html(`
          <div style="margin-bottom:4px;"><strong>ID:</strong> ${rr.id ?? ""}</div>
          <div style="margin-bottom:4px;"><strong>类型:</strong> ${typeLabel}</div>
          <div style="margin-bottom:4px;"><strong>Score:</strong> ${Number(d.score).toFixed(3)}</div>
          <div style="margin-bottom:4px;"><strong>Action:</strong> ${d.action}</div>
          <div><strong>Title:</strong> ${String(title).slice(0, 60)}${String(title).length > 60 ? "..." : ""}</div>
        `);
      })
      .on("mouseout", function () {
        const dd = d3.select(this).datum();
        d3.select(this).select("circle")
          .attr("r", dd.radius)
          .attr("stroke-width", 0.8)
          .attr("opacity", (dd.action === "UNKNOWN" ? 0.45 : 0.92));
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
    const { uniqueCount, duplicateCount } = this._countActions(ragResults);
    strategyGroup.append("text")
      .attr("x", rectX + 14)
      .attr("y", rectY + rectH - 10)
      .attr("text-anchor", "start")
      .attr("font-size", "11px")
      .attr("fill", "rgba(90,100,110,0.92)")
      .text(isEmptyQuery ? "空结果" : `新证据: ${uniqueCount}   重复: ${duplicateCount}`);
  }

  _countActions(ragResults) {
    let duplicateCount = 0;
    let uniqueCount = 0;
    (ragResults || []).forEach((p) => {
      const action = p?.evaluation?.branch_action || "UNKNOWN";
      if (action === "UNKNOWN") duplicateCount += 1;
      else uniqueCount += 1;
    });
    return { uniqueCount, duplicateCount };
  }

  _drawConnections(allRounds) {
    if (!this.showConnections) return;

    const roundByNum = new Map(allRounds.map(r => [r.round_number, r]));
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
            return sid === parentId ||
              sid === `img_${parentId}` ||
              (parentId.startsWith("img_") && sid === parentId.replace("img_", ""));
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

    const cpx = Math.min(dx * 0.5, 160);
    const cpy = Math.abs(dy) > 60 ? dy * 0.28 : 0;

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
      .attr("stroke", "rgba(140,150,160,0.55)")
      .attr("stroke-width", 1.8)
      .attr("marker-end", "url(#river-arrowhead)");

    p.on("mouseover", function () {
      d3.select(this).attr("stroke-width", 2.8).attr("stroke", "rgba(120,130,140,0.8)");
    }).on("mouseout", function () {
      d3.select(this).attr("stroke-width", 1.8).attr("stroke", "rgba(140,150,160,0.55)");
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
    const initialScale = 0.72;
    const initialX = (this.svgWidth - totalWidth * initialScale) / 2;
    const initialY = 40;

    this.svg.call(
      this._zoom.transform,
      d3.zoomIdentity.translate(initialX, initialY).scale(initialScale)
    );
  }

  _estimateTotalWidth() {
    const maxRound = Math.max(...this.roundsData.map(r => r.round_number), 0);
    return (maxRound + 1) * (this.strategyWidth + this.roundGapX) + this.canvasPad;
  }
}
