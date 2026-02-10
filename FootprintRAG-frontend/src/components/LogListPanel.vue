<template>
  <div class="log-panel">
    <div v-if="!items || items.length === 0" class="empty">
      暂无日志。你可以在这里展示：轮次切换、点击节点事件、后端返回、错误信息等。
    </div>

    <div v-else class="list">
      <div v-for="(it, idx) in items" :key="idx" class="row">
        <span class="ts">{{ it.ts }}</span>
        <span class="level" :class="`lv-${(it.level || 'INFO').toLowerCase()}`">
          {{ it.level || "INFO" }}
        </span>
        <span class="msg">{{ it.msg }}</span>
      </div>
    </div>
  </div>
</template>

<script>
export default {
  name: "LogListPanel",
  props: {
    items: {
      type: Array,
      default: () => [],
    },
  },
};
</script>

<style scoped>
.log-panel {
  width: 100%;
  height: 100%;
  overflow: auto;
  padding: 10px 12px;
  color: rgba(255, 255, 255, 0.86);
}

.empty {
  opacity: 0.65;
  font-size: 13px;
  padding: 14px;
  border: 1px dashed rgba(255, 255, 255, 0.18);
  border-radius: 10px;
}

.list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.row {
  display: grid;
  grid-template-columns: 190px 70px 1fr;
  gap: 10px;
  padding: 10px 12px;
  border-radius: 10px;
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid rgba(255, 255, 255, 0.08);
}

.ts {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono",
    "Courier New", monospace;
  font-size: 12px;
  opacity: 0.75;
}

.level {
  font-size: 12px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 999px;
  width: fit-content;
  height: fit-content;
  border: 1px solid rgba(255, 255, 255, 0.14);
  background: rgba(255, 255, 255, 0.06);
}

.lv-info {
  background: rgba(74, 144, 226, 0.18);
}
.lv-debug {
  background: rgba(255, 193, 7, 0.18);
}
.lv-warn {
  background: rgba(255, 107, 107, 0.18);
}
.lv-error {
  background: rgba(220, 53, 69, 0.22);
}

.msg {
  font-size: 13px;
  line-height: 1.45;
  word-break: break-word;
}
</style>
