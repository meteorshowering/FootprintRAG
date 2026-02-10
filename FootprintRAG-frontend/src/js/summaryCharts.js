// src/js/summaryCharts.js
import * as d3 from "d3";

export function extractKeywordsFromRound(round) {
  const wordFreq = {};
  const stopWords = new Set([
    "的","是","在","了","和","与","及","等",
    "the","a","an","and","or","but","in","on","at","to","for","of","with","by","from","as","this","that","these","those",
  ]);

  const addText = (text) => {
    if (!text) return;
    const words = text.match(/[\u4e00-\u9fa5]+|[a-zA-Z]{2,}/g) || [];
    words.forEach((w) => {
      const lw = w.toLowerCase();
      if (w.length > 1 && !stopWords.has(lw)) {
        wordFreq[w] = (wordFreq[w] || 0) + 1;
      }
    });
  };

  (round?.query_results || []).forEach((q) => {
    addText(q?.orchestrator_plan?.plansummary);
    addText(q?.orchestrator_plan?.args?.query_intent);
  });

  return wordFreq;
}

export function renderWordFreqChart(containerEl, round) {
  const container = d3.select(containerEl);
  container.selectAll("*").remove();

  const wordFreq = extractKeywordsFromRound(round);
  const data = Object.entries(wordFreq)
    .map(([word, freq]) => ({ word, freq }))
    .sort((a, b) => b.freq - a.freq)
    .slice(0, 20);

  if (data.length === 0) {
    container.append("p").text("暂无关键词数据");
    return;
  }

  const width = 420;
  const height = 300;
  const margin = { top: 20, right: 20, bottom: 70, left: 60 };

  const svg = container.append("svg").attr("width", width).attr("height", height);

  const x = d3.scaleBand()
    .domain(data.map((d) => d.word))
    .range([margin.left, width - margin.right])
    .padding(0.2);

  const y = d3.scaleLinear()
    .domain([0, d3.max(data, (d) => d.freq)])
    .nice()
    .range([height - margin.bottom, margin.top]);

  svg.selectAll("rect")
    .data(data)
    .enter()
    .append("rect")
    .attr("x", (d) => x(d.word))
    .attr("y", (d) => y(d.freq))
    .attr("width", x.bandwidth())
    .attr("height", (d) => height - margin.bottom - y(d.freq))
    .attr("rx", 3);

  svg.append("g")
    .attr("transform", `translate(0, ${height - margin.bottom})`)
    .call(d3.axisBottom(x))
    .selectAll("text")
    .attr("transform", "rotate(-45)")
    .attr("text-anchor", "end")
    .attr("dx", "-0.5em")
    .attr("dy", "0.5em");

  svg.append("g")
    .attr("transform", `translate(${margin.left}, 0)`)
    .call(d3.axisLeft(y));
}

export function renderWordCloud(containerEl, round) {
  const container = d3.select(containerEl);
  container.selectAll("*").remove();

  const wordFreq = extractKeywordsFromRound(round);
  const data = Object.entries(wordFreq)
    .map(([word, freq]) => ({ text: word, freq }))
    .sort((a, b) => b.freq - a.freq)
    .slice(0, 30);

  if (data.length === 0) {
    container.append("p").text("暂无关键词数据");
    return;
  }

  const width = 420;
  const height = 300;

  const svg = container.append("svg").attr("width", width).attr("height", height);

  const maxFreq = d3.max(data, (d) => d.freq);
  const size = d3.scaleLinear().domain([0, maxFreq]).range([12, 40]);

  const cx = width / 2;
  const cy = height / 2;
  const maxR = Math.min(width, height) / 2.4;

  data.forEach((d, i) => {
    const t = i / Math.max(1, data.length - 1);
    const angle = t * Math.PI * 2;
    const r = t * maxR;

    const x = cx + Math.cos(angle) * r;
    const y = cy + Math.sin(angle) * r;

    svg.append("text")
      .attr("x", x)
      .attr("y", y)
      .attr("font-size", size(d.freq))
      .attr("text-anchor", "middle")
      .attr("dominant-baseline", "middle")
      .attr("font-weight", d.freq > maxFreq * 0.55 ? "700" : "400")
      .text(d.text);
  });
}
