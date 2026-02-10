<template>
  <div class="center-panel">
    <!-- Top 70%: EnhancedRiverChart -->
    <section class="top-pane">
      <div class="pane-header">
        <div class="title">
          <span class="dot dot-blue"></span>
          <span>RAG Trace View</span>
        </div>

        <div class="actions">
          <button class="btn" @click="toggleBottom">
            {{ bottomCollapsed ? "展开日志" : "收起日志" }}
          </button>
        </div>
      </div>

      <div class="pane-body">
        <EnhancedRiverChart />
      </div>
    </section>

    <!-- Splitter (optional draggable placeholder) -->
    <div
      class="splitter"
      :class="{ collapsed: bottomCollapsed }"
      @dblclick="toggleBottom"
      title="双击收起/展开日志区域"
    ></div>

    <!-- Bottom 30%: Logs/List -->
    <section class="bottom-pane" :class="{ collapsed: bottomCollapsed }">
      <div class="pane-header">
        <div class="title">
          <span class="dot dot-green"></span>
          <span>Log / List Panel</span>
        </div>

        <div class="actions">
          <button class="btn btn-secondary" @click="clearLogs">清空</button>
          <button class="btn" @click="mockAppendLog">追加一条</button>
        </div>
      </div>

      <div class="pane-body">
        <!-- 你未来替换为真实组件，比如：<TraceLogPanel /> 或 <ResultListPanel /> -->
        <LogListPanel :items="logItems" />
      </div>
    </section>
  </div>
</template>

<script>
import EnhancedRiverChart from "./EnhancedRiverChart.vue";
import LogListPanel from "./LogListPanel.vue";

export default {
  name: "CenterPanel",
  components: { EnhancedRiverChart, LogListPanel },
  data() {
    return {
      bottomCollapsed: false,
      logItems: [
        {
          ts: new Date().toISOString(),
          level: "INFO",
          msg: "CenterPanel 初始化完成",
        },
      ],
    };
  },
  methods: {
    toggleBottom() {
      this.bottomCollapsed = !this.bottomCollapsed;
    },
    clearLogs() {
      this.logItems = [];
    },
    mockAppendLog() {
      this.logItems = [
        ...this.logItems,
        {
          ts: new Date().toISOString(),
          level: "DEBUG",
          msg: "示例日志：你可以在这里展示轮次事件、点击事件、后端响应等",
        },
      ];
    },
  },
};
</script>

<style scoped>
/* ===== Layout: 70/30 vertical split ===== */
.center-panel {
  width: 100%;
  height: 100%; /* 你如果外层已经控制高度，可改为 100% */
  min-height: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden; 
}

/* 默认 70/30 */
.top-pane {
  flex: 0 0 70%;
  min-height: 0; /* 关键：允许内部滚动/伸缩 */
  display: flex;
  flex-direction: column;
  border-bottom: 1px solid rgba(255, 255, 255, 0.08);
  min-height: 0;
}

.bottom-pane {
  flex: 0 0 30%;
  min-height: 0;
  display: flex;
  flex-direction: column;
  min-height: 0;
}

/* ===== Collapsed behavior ===== */
.bottom-pane.collapsed {
  flex: 0 0 0%;
  height: 0;
  overflow: hidden;
  border-top: none;
}

.splitter {
  flex: 0 0 8px;
  cursor: row-resize;
  background: linear-gradient(
    to bottom,
    rgba(255, 255, 255, 0.06),
    rgba(255, 255, 255, 0.02)
  );
  border-top: 1px solid rgba(255, 255, 255, 0.06);
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
}
.splitter.collapsed {
  flex: 0 0 4px;
  cursor: pointer;
}

/* ===== Pane header/body ===== */
.pane-header {
  flex: 0 0 44px;
  height: 44px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 14px;
  color: rgba(255, 255, 255, 0.86);
  background: rgba(255, 255, 255, 0.03);
  backdrop-filter: blur(8px);
}

.pane-body {
  flex: 1 1 auto;
  min-height: 0;
  position: relative;
  overflow: hidden; /* 内部组件自己管理 */
  min-height: 0;
}

.title {
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 13px;
  font-weight: 600;
}

.dot {
  width: 10px;
  height: 10px;
  border-radius: 999px;
  display: inline-block;
  box-shadow: 0 0 0 3px rgba(255, 255, 255, 0.06);
}
.dot-blue {
  background: #4a90e2;
}
.dot-green {
  background: #21c997;
}

.actions {
  display: flex;
  align-items: center;
  gap: 8px;
}

.btn {
  padding: 7px 10px;
  border-radius: 8px;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: rgba(255, 255, 255, 0.06);
  color: rgba(255, 255, 255, 0.9);
  font-size: 12px;
  cursor: pointer;
  transition: transform 0.15s ease, background 0.15s ease;
}
.btn:hover {
  transform: translateY(-1px);
  background: rgba(255, 255, 255, 0.1);
}
.btn:active {
  transform: translateY(0px);
}

.btn-secondary {
  border-color: rgba(255, 255, 255, 0.18);
  background: rgba(33, 201, 151, 0.16);
}
.btn-secondary:hover {
  background: rgba(33, 201, 151, 0.22);
}
</style>
