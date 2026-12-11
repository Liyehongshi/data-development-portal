<template>
  <section class="query-result" aria-label="查询结果">
    <div class="result-bar">
      <span>{{ result.rows.length }} 行 · {{ result.elapsedMs }} ms</span>
      <el-tag v-if="result.truncated" type="warning" effect="plain">结果已截断</el-tag>
      <div class="spacer" />
      <el-button size="small" @click="copy">复制结果</el-button>
      <el-button size="small" @click="download">导出 CSV</el-button>
    </div>
    <el-table :data="pageRows" border size="small" max-height="380" empty-text="查询结果为空">
      <el-table-column
        v-for="(column, index) in result.columns" :key="index" :label="column.name" min-width="130"
        show-overflow-tooltip
      >
        <template #default="{ row }">
          <span v-if="row[index] === null" class="null-cell">NULL</span>
          <span v-else class="cell-value">{{ row[index] }}</span>
        </template>
      </el-table-column>
    </el-table>
    <el-pagination
      v-if="result.rows.length > pageSize" v-model:current-page="page" :page-size="pageSize"
      :total="result.rows.length" layout="prev, pager, next" small
    />
  </section>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ElMessage } from 'element-plus'
import { saveAs } from 'file-saver'
import type { DorisResult } from '@/api/portal/doris'

const props = defineProps<{ result: DorisResult }>()
const page = ref(1)
const pageSize = 50
const pageRows = computed(() => props.result.rows.slice((page.value - 1) * pageSize, page.value * pageSize))
watch(() => props.result, () => { page.value = 1 })

function csvCell(value: string | null) {
  if (value === null) return ''
  const numeric = /^[+-]?\d+(?:\.\d+)?(?:[Ee][+-]?\d+)?$/.test(value)
  const formula = /^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/.test(value)
  const safe = formula && !numeric ? "'" + value : value
  return '"' + safe.replaceAll('"', '""') + '"'
}

function csv() {
  const rows = [props.result.columns.map(column => column.name), ...props.result.rows]
  return rows.map(row => row.map(csvCell).join(',')).join('\r\n')
}

async function copy() {
  try {
    await navigator.clipboard.writeText(csv())
    ElMessage.success('已复制结果')
  } catch {
    ElMessage.error('无法访问剪贴板，可使用 CSV 导出')
  }
}

function download() {
  saveAs(new Blob(['\uFEFF', csv()], { type: 'text/csv;charset=utf-8' }), 'doris-query.csv')
}
</script>

<style scoped>
.result-bar { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding: 10px 0; }
.spacer { flex: 1; }
.null-cell { color: var(--el-text-color-secondary); font-style: italic; }
.cell-value { white-space: pre-wrap; }
.el-pagination { margin-top: 10px; }
</style>
