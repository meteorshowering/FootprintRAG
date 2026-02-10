<!-- src/components/EnhancedRiverChart.vue -->
<template>
  <div id="enhanced-river-chart">
    <!-- 用户输入 -->
    <div class="user-input-section">
      <div class="input-container">
        <input
          v-model="userQuestion"
          @keyup.enter="submitUserQuery"
          placeholder="输入您的问题..."
          class="question-input"
          :disabled="isSubmitting"
        />
        <button
          @click="submitUserQuery"
          class="btn btn-submit"
          :disabled="isSubmitting || !userQuestion.trim()"
        >
          {{ isSubmitting ? "提交中..." : "提交查询" }}
        </button>
      </div>
    </div>

    <!-- 控制按钮 -->
    <div class="controls">
      <button @click="loadAllRounds" class="btn btn-primary">加载所有轮次</button>
      <button @click="clearChart" class="btn btn-secondary">清除图表</button>
      <button @click="toggleLabels" class="btn btn-tertiary">
        {{ showLabels ? "隐藏标签" : "显示标签" }}
      </button>
      <button @click="toggleConnections" class="btn btn-quaternary">
        {{ showConnections ? "隐藏连线" : "显示连线" }}
      </button>

      <select v-model="selectedDataFile" class="file-selector" @change="loadAllRounds">
        <option value="experiment_results_20260206_154928.json">最新数据 (20260206 154928)</option>
        <option value="experiment_results_20260204_181124.json">历史数据 (20260204 181124)</option>
        <option value="experiment_results_20260204_122406.json">历史数据 (20260204 122406)</option>
        <option value="experiment_results_20260203_173057.json">历史数据 (20260203)</option>
      </select>
    </div>

    <!-- SVG -->
    <svg ref="svg"></svg>

    <!-- PlanSummary 弹窗 -->
    <div v-if="showPlanSummaryModal" class="modal" @click.self="closePlanSummaryModal">
      <div class="modal-content plan-summary-modal">
        <div class="modal-header">
          <h2>策略总结 - 轮次 {{ selectedPlanSummary?.roundNumber }} 查询 {{ (selectedPlanSummary?.queryIndex ?? 0) + 1 }}</h2>
          <button @click="closePlanSummaryModal" class="close-btn">×</button>
        </div>
        <div class="modal-body">
          <div class="summary-content" v-html="formatSummary(selectedPlanSummary?.summary)"></div>
        </div>
      </div>
    </div>

    <!-- 轮次总结弹窗 -->
    <div v-if="showRoundSummaryModal" class="modal" @click.self="closeRoundSummaryModal">
      <div class="modal-content round-summary-modal">
        <div class="modal-header">
          <h2>轮次 {{ selectedRoundSummary?.round_number }} 总结</h2>
          <button @click="closeRoundSummaryModal" class="close-btn">×</button>
        </div>
        <div class="modal-body">
          <div class="summary-charts">
            <div class="chart-container">
              <h3>词频图</h3>
              <div ref="wordFreqChart" class="chart"></div>
            </div>
            <div class="chart-container">
              <h3>词云图</h3>
              <div ref="wordCloudChart" class="chart"></div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 你原来“详情在侧边栏显示”的逻辑：这里不新增 modal -->
  </div>
</template>

<script>
import { RiverChartRenderer } from "../js/riverChartRenderer";
import { fetchBackgroundPoints, fetchExperiment } from "../api/datasetApi";
import ragService from "../api/ragService";
import { renderWordFreqChart, renderWordCloud } from "../js/summaryCharts";

export default {
  name: "EnhancedRiverChart",
  data() {
    return {
      // data
      roundsData: [],
      background: { points: [], extents: { x: [0, 1], y: [0, 1] } },

      // ui states
      showLabels: true,
      showConnections: true,
      selectedDataFile: "experiment_results_20260206_154928.json",

      // user query
      userQuestion: "",
      isSubmitting: false,

      // modals
      showPlanSummaryModal: false,
      selectedPlanSummary: null,
      showRoundSummaryModal: false,
      selectedRoundSummary: null,

      // renderer
      renderer: null,
      resizeObserver: null,
    };
  },
  methods: {
    async loadAllRounds() {
      try {
        // 1) backend: background points + extents
        const bg = await fetchBackgroundPoints(3);
        this.background = bg;

        // 2) backend: experiment (already enriched rag_results[*].viz = {x,y})
        const exp = await fetchExperiment(this.selectedDataFile);
        this.roundsData = (exp.iterations || []).filter((r) => r && r.round_number !== undefined);
        this.roundsData.sort((a, b) => a.round_number - b.round_number);

        // 3) render
        this.renderChart();
      } catch (e) {
        console.error(e);
        alert(`加载失败: ${e.message || e}`);
      }
    },

    renderChart() {
      if (!this.renderer) return;

      const svgRect = this.$refs.svg.getBoundingClientRect();
      this.renderer.setSize(svgRect.width, svgRect.height);

      this.renderer.setFlags({
        showLabels: this.showLabels,
        showConnections: this.showConnections,
      });

      this.renderer.setData({
        roundsData: this.roundsData,
        backgroundPoints: this.background.points || [],
        xExtent: this.background.extents?.x || [0, 1],
        yExtent: this.background.extents?.y || [0, 1],
      });

      this.renderer.render();
    },

    clearChart() {
      this.roundsData = [];
      if (this.renderer) this.renderer.clear();
    },

    toggleLabels() {
      this.showLabels = !this.showLabels;
      this.renderChart();
    },

    toggleConnections() {
      this.showConnections = !this.showConnections;
      this.renderChart();
    },

    // renderer callbacks
    onPlanSummary(payload) {
      this.selectedPlanSummary = payload;
      this.showPlanSummaryModal = true;
    },

    closePlanSummaryModal() {
      this.showPlanSummaryModal = false;
      this.selectedPlanSummary = null;
    },

    onRoundSummary(roundObj) {
      this.selectedRoundSummary = roundObj;
      this.showRoundSummaryModal = true;

      this.$nextTick(() => {
        if (this.$refs.wordFreqChart) renderWordFreqChart(this.$refs.wordFreqChart, roundObj);
        if (this.$refs.wordCloudChart) renderWordCloud(this.$refs.wordCloudChart, roundObj);
      });
    },

    closeRoundSummaryModal() {
      this.showRoundSummaryModal = false;
      this.selectedRoundSummary = null;
    },

    // dot click => detail
    onDetail(retrievalResult) {
      // 如果你有 Vuex：保持你原逻辑
      if (this.$store && this.$store.dispatch) {
        this.$store.dispatch("selectRiverResult", retrievalResult);
      } else {
        console.log("detail:", retrievalResult);
      }
    },

    // ctrl/meta click => pending
    onAddToPending(retrievalResult) {
      if (this.$store && this.$store.dispatch) {
        this.$store.dispatch("addToPending", retrievalResult);
      } else {
        console.log("pending add:", retrievalResult);
      }
    },

    // card click => select all
    onSelectAllInStrategy(retrievalResultsArray) {
      if (!retrievalResultsArray || retrievalResultsArray.length === 0) return;

      if (this.$store && this.$store.dispatch) {
        this.$store.dispatch("addMultipleToPending", retrievalResultsArray);
      } else {
        console.log("select all:", retrievalResultsArray.length);
      }
    },

    // submit query (append as a new round)
    async submitUserQuery() {
      if (!this.userQuestion.trim() || this.isSubmitting) return;
      this.isSubmitting = true;

      const question = this.userQuestion.trim();
      try {
        const queryResult = await ragService.submitUserQuery(question, {
          parentNode: "0",
          strategy: "strategy_semantic_search",
        });

        // 将用户 query 作为新轮次追加到 roundsData（后端返回的 rag_results 也应带 viz，若没有，你需要后端 enrich query）
        const maxRound = this.roundsData.length > 0 ? Math.max(...this.roundsData.map(r => r.round_number)) : -1;
        const newRound = {
          round_number: maxRound + 1,
          query_results: [queryResult],
        };

        this.roundsData.push(newRound);
        this.roundsData.sort((a, b) => a.round_number - b.round_number);

        this.userQuestion = "";
        this.renderChart();
      } catch (e) {
        console.error(e);
        alert(`提交失败: ${e.message || e}`);
      } finally {
        this.isSubmitting = false;
      }
    },

    formatSummary(summary) {
      if (!summary) return "";
      return String(summary)
        .replace(/\n/g, "<br>")
        .replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>")
        .replace(/#{3}\s+(.*?)(<br>|$)/g, "<h3>$1</h3>")
        .replace(/#{2}\s+(.*?)(<br>|$)/g, "<h2>$1</h2>")
        .replace(/```json\n([\s\S]*?)```/g, "<pre><code>$1</code></pre>");
    },
  },

  mounted() {
    // init renderer
    this.renderer = new RiverChartRenderer(this.$refs.svg, {
      onPlanSummary: this.onPlanSummary,
      onRoundSummary: this.onRoundSummary,
      onDetail: this.onDetail,
      onAddToPending: this.onAddToPending,
      onSelectAllInStrategy: this.onSelectAllInStrategy,
    });

    // ResizeObserver: 保证 svg 永远 match 容器
    this.resizeObserver = new ResizeObserver(() => {
      this.renderChart();
    });
    this.resizeObserver.observe(this.$el);

    // initial load
    this.loadAllRounds();
  },

  beforeUnmount() {
    if (this.resizeObserver) this.resizeObserver.disconnect();
    if (this.renderer) this.renderer.destroy();
  },
};
</script>

<style scoped>
#enhanced-river-chart {
  position: relative;
  width: 100%;
  height: 100%;
  height: 100%;
  overflow: hidden;
  background: linear-gradient(135deg, #f5f7fa 0%, #c3cfe2 100%);
}

svg {
  width: 100%;
  height: 100%;
  display: block;
}

.user-input-section {
  position: absolute;
  top: 20px;
  right: 20px;
  z-index: 1000;
  background: rgba(255, 255, 255, 0.95);
  padding: 15px 20px;
  border-radius: 12px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
  backdrop-filter: blur(10px);
  min-width: 400px;
}

.input-container {
  display: flex;
  gap: 10px;
  align-items: center;
}

.question-input {
  flex: 1;
  padding: 10px 15px;
  border: 2px solid #e0e0e0;
  border-radius: 8px;
  font-size: 14px;
  transition: all 0.3s;
}

.question-input:focus {
  outline: none;
  border-color: #4A90E2;
  box-shadow: 0 0 0 3px rgba(74, 144, 226, 0.1);
}

.btn-submit {
  padding: 10px 20px;
  border: none;
  border-radius: 8px;
  font-size: 14px;
  font-weight: 500;
  cursor: pointer;
  transition: all 0.3s;
  white-space: nowrap;
}

.controls {
  position: absolute;
  top: 20px;
  left: 20px;
  z-index: 1000;
  display: flex;
  gap: 12px;
  background: rgba(255, 255, 255, 0.95);
  padding: 15px 20px;
  border-radius: 12px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
  backdrop-filter: blur(10px);
}

.btn {
  padding: 10px 20px;
  border: none;
  border-radius: 8px;
  cursor: pointer;
  font-size: 14px;
  font-weight: 500;
  transition: all 0.3s ease;
  box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
}

.btn:hover {
  transform: translateY(-2px);
}

.btn-primary { color: white; }
.btn-secondary { color: white; }
.btn-tertiary { color: white; }
.btn-quaternary { color: white; }

.file-selector {
  padding: 10px 15px;
  border: 2px solid #e0e0e0;
  border-radius: 8px;
  font-size: 14px;
  background: white;
  cursor: pointer;
}

.modal {
  position: fixed;
  inset: 0;
  background: rgba(0, 0, 0, 0.6);
  display: flex;
  justify-content: center;
  align-items: center;
  z-index: 2000;
  backdrop-filter: blur(4px);
}

.modal-content {
  background: white;
  border-radius: 16px;
  max-width: 90%;
  max-height: 90vh;
  display: flex;
  flex-direction: column;
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.3);
}

.plan-summary-modal { width: 850px; }
.round-summary-modal { width: 950px; }

.modal-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 25px 30px;
  border-bottom: 2px solid #e9ecef;
  color: white;
  border-radius: 16px 16px 0 0;
}

.close-btn {
  background: rgba(255, 255, 255, 0.2);
  border: none;
  font-size: 28px;
  cursor: pointer;
  color: white;
  line-height: 1;
  padding: 5px 10px;
  border-radius: 6px;
}

.modal-body {
  padding: 30px;
  overflow-y: auto;
}

.summary-charts {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 25px;
}

.chart-container {
  background: #f8f9fa;
  padding: 20px;
  border-radius: 12px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
}

.chart {
  width: 100%;
  height: 300px;
}
</style>
