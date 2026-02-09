<template>
  <div class="panel">
    <section class="block">
      <div class="block-title">Control Panel</div>
      <textarea class="textarea" rows="6" placeholder="Global System Prompt..."></textarea>
    </section>

    <section class="block">
      <div class="block-title">Upload PDFs to Markdown</div>
      <input type="file" multiple />
    </section>

    <section class="block">
      <div class="block-title">Hex Aggregation Range</div>
      <div class="row">
        <input type="range" min="1" max="30" v-model="hex" />
        <span class="value">{{ hex }} px</span>
      </div>
    </section>

    <section class="block">
      <div class="block-title">Semantic Source Gallery</div>
      <div class="empty">（占位：后续放缩略图/列表）</div>
    </section>

    <section class="block">
      <div class="block-title">Chat with LLM</div>
      <div class="chatbox">
        <div class="chat-hint">You are chatting with an academic assistant.</div>
        <input class="chat-input" placeholder="Say something..." />
      </div>
    </section>
  </div>
</template>

<script>
export default {
  name: 'LeftPanel',
  data() {
    return { hex: 12 }
  }
}
</script>

<style scoped>
.panel{ padding: 10px; }
.block{
  border: 1px solid #ededed;
  border-radius: 8px;
  padding: 10px;
  margin-bottom: 10px;
}
.block-title{
  font-size: 12px;
  font-weight: 600;
  margin-bottom: 8px;
}
.textarea{
  width: 100%;
  resize: vertical;
  padding: 8px;
  border: 1px solid #e6e6e6;
  border-radius: 6px;
  font-size: 12px;
}
.row{ display: flex; align-items: center; gap: 8px; }
.value{ font-size: 12px; color: #666; white-space: nowrap; }
.empty{ font-size: 12px; color: #999; padding: 8px 0; }
.chatbox{ display: flex; flex-direction: column; gap: 8px; }
.chat-hint{ font-size: 12px; color: #666; }
.chat-input{
  padding: 8px;
  border: 1px solid #e6e6e6;
  border-radius: 6px;
  font-size: 12px;
}
</style>
