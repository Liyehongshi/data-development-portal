<script setup lang="ts">
import { init, use, type ECharts } from 'echarts/core'
import { LineChart } from 'echarts/charts'
import { GridComponent, TooltipComponent } from 'echarts/components'
import { CanvasRenderer } from 'echarts/renderers'
import { ElMessage } from 'element-plus'
import { Refresh } from '@element-plus/icons-vue'
import {
  seatunnelApi,
  unwrapSeaTunnel,
  type SeaTunnelCharts,
  type SeaTunnelMetricSummary
} from '@/api/portal/seatunnel'
import { errorMessage } from '../utils'

use([LineChart, GridComponent, TooltipComponent, CanvasRenderer])

const loading = ref(false)
const summary = ref<SeaTunnelMetricSummary>()
const charts = ref<SeaTunnelCharts>()
const timeRange = ref('H24')
const taskType = ref('ALL')
const recordsEl = ref<HTMLElement>()
const bytesEl = ref<HTMLElement>()
let recordsChart: ECharts | undefined
let bytesChart: ECharts | undefined

const cards = computed(() => [
  {
    label: '总任务数',
    value: summary.value?.totalTasks ?? 0,
    detail: '选定时间范围内'
  },
  {
    label: '成功任务',
    value: summary.value?.successTasks ?? 0,
    detail: '后端汇总口径'
  },
  {
    label: '读取记录',
    value: summary.value?.totalRecords ?? 0,
    detail: summary.value?.totalRecordsUnit || ''
  },
  {
    label: '写入字节',
    value: summary.value?.totalBytes ?? 0,
    detail: summary.value?.totalBytesUnit || ''
  }
])

function lineOption(items: Array<{ date: string; value: number; unit?: string }>, color: string) {
  return {
    animation: false,
    grid: { top: 20, right: 24, bottom: 38, left: 56 },
    tooltip: { trigger: 'axis' },
    xAxis: {
      type: 'category',
      data: items.map(item => item.date),
      axisLine: { lineStyle: { color: '#dcdfe6' } },
      axisLabel: { color: '#606266', hideOverlap: true }
    },
    yAxis: {
      type: 'value',
      axisLabel: { color: '#606266' },
      splitLine: { lineStyle: { color: '#f0f2f5' } }
    },
    series: [{
      type: 'line',
      smooth: true,
      symbolSize: 5,
      data: items.map(item => item.value),
      lineStyle: { width: 2, color },
      itemStyle: { color },
      areaStyle: { color: `${color}22` }
    }]
  }
}

async function renderCharts() {
  await nextTick()
  if (recordsEl.value) {
    recordsChart ||= init(recordsEl.value)
    recordsChart.setOption(lineOption(charts.value?.recordsTrend || [], '#2f6fed'))
  }
  if (bytesEl.value) {
    bytesChart ||= init(bytesEl.value)
    bytesChart.setOption(lineOption(charts.value?.bytesTrend || [], '#14a37f'))
  }
}

async function load() {
  loading.value = true
  try {
    const [nextSummary, nextCharts] = await Promise.all([
      seatunnelApi.metricsSummary(timeRange.value, taskType.value),
      seatunnelApi.metricsCharts(timeRange.value, taskType.value)
    ])
    summary.value = unwrapSeaTunnel(nextSummary)
    charts.value = unwrapSeaTunnel(nextCharts)
    await renderCharts()
  } catch (error) {
    ElMessage.error(errorMessage(error, '运行指标加载失败'))
  } finally {
    loading.value = false
  }
}

function resize() {
  recordsChart?.resize()
  bytesChart?.resize()
}

onMounted(() => {
  void load()
  window.addEventListener('resize', resize)
})

onUnmounted(() => {
  window.removeEventListener('resize', resize)
  recordsChart?.dispose()
  bytesChart?.dispose()
})
</script>

<template>
  <section v-loading="loading" class="metrics">
    <header class="toolbar">
      <el-select v-model="timeRange" class="select" @change="load">
        <el-option label="最近 1 小时" value="H1" />
        <el-option label="最近 6 小时" value="H6" />
        <el-option label="最近 12 小时" value="H12" />
        <el-option label="最近 24 小时" value="H24" />
        <el-option label="最近 7 天" value="D7" />
        <el-option label="最近 30 天" value="D30" />
      </el-select>
      <el-select v-model="taskType" class="select" @change="load">
        <el-option label="全部任务" value="ALL" />
        <el-option label="离线任务" value="BATCH" />
        <el-option label="实时任务" value="STREAMING" />
      </el-select>
      <el-button :icon="Refresh" @click="load">刷新</el-button>
    </header>

    <div class="cards">
      <article v-for="card in cards" :key="card.label">
        <span>{{ card.label }}</span>
        <strong>{{ card.value }} <small>{{ card.detail }}</small></strong>
      </article>
    </div>

    <div class="chart-grid">
      <section class="chart-panel">
        <header>
          <h3>读取记录趋势</h3>
          <span>{{ charts?.recordsTrend?.[0]?.unit || 'records' }}</span>
        </header>
        <div ref="recordsEl" class="chart" />
      </section>
      <section class="chart-panel">
        <header>
          <h3>写入字节趋势</h3>
          <span>{{ charts?.bytesTrend?.[0]?.unit || 'bytes' }}</span>
        </header>
        <div ref="bytesEl" class="chart" />
      </section>
    </div>
  </section>
</template>

<style scoped>
.metrics {
  display: flex;
  flex-direction: column;
  gap: 16px;
  min-height: 420px;
}
.toolbar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  padding: 12px 14px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  background: var(--el-fill-color-lighter);
}
.select {
  width: 160px;
}
.cards {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}
.cards article {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 18px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  background: var(--el-bg-color);
}
.cards span {
  color: var(--el-text-color-secondary);
  font-size: 13px;
}
.cards strong {
  font-size: 26px;
  font-weight: 600;
}
.cards small {
  color: var(--el-text-color-secondary);
  font-size: 12px;
  font-weight: 400;
}
.chart-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}
.chart-panel {
  min-width: 0;
  padding: 16px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  background: var(--el-bg-color);
}
.chart-panel header {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
}
.chart-panel h3 {
  margin: 0;
  font-size: 15px;
}
.chart-panel span {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
.chart {
  height: 300px;
  margin-top: 10px;
}
@media (max-width: 1000px) {
  .cards {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .chart-grid {
    grid-template-columns: 1fr;
  }
}
@media (max-width: 600px) {
  .cards {
    grid-template-columns: 1fr;
  }
}
</style>
