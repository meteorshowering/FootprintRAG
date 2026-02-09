<template>
  <div class="center">
    <div class="toolbar">
      <div class="modes">
        <button class="btn">Single Select</button>
        <button class="btn">Multiple Select</button>
        <button class="btn">Area Select</button>
      </div>
      <button class="btn primary">Save</button>
    </div>

    <div class="canvas">
      <!-- 你后续把 D3 的主视图 / EnhancedRiverChart 放在这里 -->
      <div class="placeholder">Semantic Subspace Map View (center canvas)</div>
    </div>
  </div>
</template>

<script>
export default { name: 'CenterPanel' }
</script>

<style scoped>
.center{ height: 100%; display: flex; flex-direction: column; min-height: 0; }
.toolbar{
  height: 44px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 12px;
  border-bottom: 1px solid #e6e6e6;
  background: #fff;
}
.modes{ display: flex; gap: 8px; }
.btn{
  height: 28px;
  padding: 0 10px;
  font-size: 12px;
  border: 1px solid #e6e6e6;
  background: #fff;
  border-radius: 999px;
  cursor: pointer;
}
.btn.primary{
  border-color: #111;
  background: #111;
  color: #fff;
}
.canvas{
  flex: 1;
  min-height: 0;
  position: relative;
}
.placeholder{
  position: absolute;
  inset: 0;
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding-top: 16px;
  color: #999;
  font-size: 12px;
}
</style>
