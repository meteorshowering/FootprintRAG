<template>
  <div class="app-shell">
    <header class="app-header">
      <div class="app-title">Semantic Subspace Map Visual Analytics System (SeSMapVA)</div>
    </header>

    <div class="app-body">
      <aside class="left-panel">
        <LeftPanel />
      </aside>

      <main class="center-panel">
        <CenterPanel />
      </main>

      <aside class="right-panel">
        <RightPanel />
      </aside>
    </div>
  </div>
</template>

<script>
import LeftPanel from './components/LeftPanel.vue'
import CenterPanel from './components/CenterPanel.vue'
import RightPanel from './components/RightPanel.vue'

export default {
  name: 'App',
  components: { LeftPanel, CenterPanel, RightPanel }
}
</script>
