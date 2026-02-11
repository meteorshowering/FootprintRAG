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
import { fetchEmbedding2D, fetchExperiment } from "../api/datasetApi";
import ragService from "../api/ragService";
import { renderWordFreqChart, renderWordCloud } from "../js/summaryCharts";

export default {
  name: "EnhancedRiverChart",
  data() {
    return {
      roundsData: [],
      embeddingData: null, // 现在允许是 {points, extents} 结构
      experimentObj: null,

      showLabels: true,
      showConnections: true,
      selectedDataFile: "experiment_results_20260206_154928.json",

      userQuestion: "",
      isSubmitting: false,

      showPlanSummaryModal: false,
      selectedPlanSummary: null,
      showRoundSummaryModal: false,
      selectedRoundSummary: null,

      renderer: null,
      resizeObserver: null,
    };
  },
  methods: {
    async loadAllRounds() {
      try {
        // 1) embedding 背景点：从后端拿（修复你现在的 HTML/JSON 报错）
        this.embeddingData = await fetchEmbedding2D(1);

        // 2) experiment result
        const exp = await fetchExperiment(this.selectedDataFile);
        this.experimentObj = exp;

        this.roundsData = (exp.iterations || []).filter((r) => r && r.round_number !== undefined);
        this.roundsData.sort((a, b) => a.round_number - b.round_number);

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

      // renderer 现在支持 embeddingData = {points, extents} 或 raw array
      this.renderer.setEmbeddingData(this.embeddingData);

      // ✅ 关键修复：永远用 roundsData 渲染（这样 submitUserQuery 新增轮次立刻可见）
      this.renderer.setExperimentResult({ iterations: this.roundsData });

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

    onDetail(retrievalResult) {
      if (this.$store && this.$store.dispatch) {
        this.$store.dispatch("selectRiverResult", retrievalResult);
      } else {
        console.log("detail:", retrievalResult);
      }
    },

    onAddToPending(retrievalResult) {
      if (this.$store && this.$store.dispatch) {
        this.$store.dispatch("addToPending", retrievalResult);
      } else {
        console.log("pending add:", retrievalResult);
      }
    },

    onSelectAllInStrategy(retrievalResultsArray) {
      if (!retrievalResultsArray || retrievalResultsArray.length === 0) return;

      if (this.$store && this.$store.dispatch) {
        this.$store.dispatch("addMultipleToPending", retrievalResultsArray);
      } else {
        console.log("select all:", retrievalResultsArray.length);
      }
    },

    async submitUserQuery() {
      if (!this.userQuestion.trim() || this.isSubmitting) return;
      this.isSubmitting = true;

      const question = this.userQuestion.trim();
      try {
        const queryResult = await ragService.submitUserQuery(question, {
          parentNode: "0",
          strategy: "strategy_semantic_search",
        });

        const maxRound =
          this.roundsData.length > 0 ? Math.max(...this.roundsData.map((r) => r.round_number)) : -1;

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
    this.renderer = new RiverChartRenderer(this.$refs.svg, {
      onPlanSummary: this.onPlanSummary,
      onRoundSummary: this.onRoundSummary,
      onDetail: this.onDetail,
      onAddToPending: this.onAddToPending,
      onSelectAllInStrategy: this.onSelectAllInStrategy,
    });

    this.resizeObserver = new ResizeObserver(() => {
      this.renderChart();
    });
    this.resizeObserver.observe(this.$el);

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
  overflow: hidden;

  /* paper-like + subtle grid */
  background: #f6f8fb;
  background-image:
    linear-gradient(rgba(160,170,180,0.10) 1px, transparent 1px),
    linear-gradient(90deg, rgba(160,170,180,0.10) 1px, transparent 1px);
  background-size: 28px 28px;
}

svg { width: 100%; height: 100%; display: block; }

.user-input-section,
.controls{
  position: absolute;
  z-index: 1000;
  background: rgba(255,255,255,0.92);
  border: 1px solid rgba(180,190,200,0.65);
  border-radius: 12px;
  box-shadow: 0 10px 22px rgba(20,24,28,0.10);
  backdrop-filter: blur(10px);
}

.user-input-section { top: 20px; right: 20px; padding: 14px 18px; min-width: 420px; }
.controls { top: 20px; left: 20px; padding: 14px 18px; display: flex; gap: 10px; }

.input-container { display: flex; gap: 10px; align-items: center; }

.question-input{
  flex: 1;
  padding: 10px 14px;
  border: 1px solid rgba(180,190,200,0.9);
  border-radius: 10px;
  font-size: 14px;
}
.question-input:focus{
  outline: none;
  border-color: rgba(80,120,200,0.9);
  box-shadow: 0 0 0 3px rgba(80,120,200,0.12);
}

.file-selector{
  padding: 10px 12px;
  border: 1px solid rgba(180,190,200,0.9);
  border-radius: 10px;
  font-size: 14px;
  background: white;
  cursor: pointer;
}

.btn{
  padding: 10px 14px;
  border: 1px solid rgba(160,170,180,0.8);
  border-radius: 10px;
  cursor: pointer;
  font-size: 14px;
  font-weight: 600;
  transition: transform .12s ease, box-shadow .12s ease;
}
.btn:hover{ transform: translateY(-1px); box-shadow: 0 6px 14px rgba(20,24,28,0.10); }
.btn:disabled{ opacity: 0.55; cursor: not-allowed; transform: none; box-shadow: none; }

.btn-primary{ background: rgba(55,95,160,0.95); color: white; }
.btn-secondary{ background: rgba(120,130,140,0.95); color: white; }
.btn-tertiary{ background: rgba(85,130,95,0.95); color: white; }
.btn-quaternary{ background: rgba(160,110,70,0.95); color: white; }
.btn-submit{ background: rgba(55,95,160,0.95); color: white; border: none; }

.modal{
  position: fixed;
  inset: 0;
  background: rgba(0,0,0,0.6);
  display: flex;
  justify-content: center;
  align-items: center;
  z-index: 2000;
  backdrop-filter: blur(4px);
}

.modal-content{
  background: white;
  border-radius: 16px;
  max-width: 90%;
  max-height: 90vh;
  display: flex;
  flex-direction: column;
  border: 1px solid rgba(180,190,200,0.7);
  box-shadow: 0 28px 70px rgba(0,0,0,0.25);
}

.modal-header{
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 18px 22px;
  border-bottom: 1px solid rgba(200,210,220,0.9);
  background: rgba(40,46,54,0.95);
  color: white;
  border-radius: 16px 16px 0 0;
}

.close-btn{
  background: rgba(255,255,255,0.15);
  border: none;
  font-size: 26px;
  cursor: pointer;
  color: white;
  line-height: 1;
  padding: 4px 10px;
  border-radius: 8px;
}

.modal-body{ padding: 22px; overflow-y: auto; }

.summary-charts{
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 18px;
}
.chart-container{
  background: #f8f9fa;
  padding: 16px;
  border-radius: 12px;
  border: 1px solid rgba(190,200,210,0.8);
}
.chart{ width: 100%; height: 300px; }
</style>
