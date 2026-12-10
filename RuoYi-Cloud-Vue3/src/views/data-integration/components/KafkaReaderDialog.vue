<script setup lang="ts">
import { ElMessage } from 'element-plus'
import { Refresh } from '@element-plus/icons-vue'
import {
  seatunnelApi,
  unwrapSeaTunnel,
  type SeaTunnelDataSource,
  type SeaTunnelKafkaMessage
} from '@/api/portal/seatunnel'
import { errorMessage } from '../utils'

const props = defineProps<{
  modelValue: boolean
  source?: SeaTunnelDataSource
}>()

const emit = defineEmits<{
  'update:modelValue': [value: boolean]
}>()

const visible = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value)
})

const sources = ref<SeaTunnelDataSource[]>([])
const sourceId = ref('')
const topics = ref<string[]>([])
const topic = ref('')
const startMode = ref('earliest')
const messages = ref<SeaTunnelKafkaMessage[]>([])
const configuration = ref('')
const loading = ref(false)
const topicLoading = ref(false)

const selectedSource = computed(() =>
  sources.value.find((item: SeaTunnelDataSource) => item.id === sourceId.value)
)

async function loadSources() {
  try {
    sources.value = unwrapSeaTunnel(await seatunnelApi.dataSourceAll())
      .filter(item => item.dbType === 'KAFKA')
    if (props.source) {
      sourceId.value = props.source.id
    } else if (!sourceId.value && sources.value.length === 1) {
      sourceId.value = sources.value[0].id
    }
  } catch (error) {
    ElMessage.error(errorMessage(error, 'Kafka 数据源加载失败'))
  }
}

async function loadTopics() {
  topic.value = ''
  messages.value = []
  configuration.value = ''
  if (!sourceId.value) return
  topicLoading.value = true
  try {
    topics.value = unwrapSeaTunnel(await seatunnelApi.kafkaTopics(sourceId.value))
  } catch (error) {
    topics.value = []
    ElMessage.error(errorMessage(error, 'Topic 加载失败'))
  } finally {
    topicLoading.value = false
  }
}

async function previewMessages() {
  if (!sourceId.value || !topic.value) return
  loading.value = true
  try {
    messages.value = unwrapSeaTunnel(
      await seatunnelApi.kafkaMessages(sourceId.value, topic.value)
    )
    configuration.value = ''
  } catch (error) {
    ElMessage.error(errorMessage(error, 'Kafka 消息读取失败'))
  } finally {
    loading.value = false
  }
}

async function buildConfiguration() {
  if (!sourceId.value || !topic.value) return
  loading.value = true
  try {
    configuration.value = unwrapSeaTunnel(
      await seatunnelApi.kafkaConfiguration(sourceId.value, topic.value, startMode.value)
    )
    messages.value = []
  } catch (error) {
    ElMessage.error(errorMessage(error, '读取配置生成失败'))
  } finally {
    loading.value = false
  }
}

watch(
  () => props.modelValue,
  async (open: boolean) => {
    if (!open) return
    messages.value = []
    configuration.value = ''
    topics.value = []
    topic.value = ''
    sourceId.value = props.source?.id || ''
    await loadSources()
    if (sourceId.value) await loadTopics()
  }
)
</script>

<template>
  <el-dialog v-model="visible" title="读取 Kafka" width="min(980px, 94vw)" destroy-on-close>
    <el-form label-width="100px">
      <el-form-item label="Kafka 数据源">
        <el-select
          v-model="sourceId"
          filterable
          placeholder="选择 Kafka 数据源"
          class="full"
          :disabled="Boolean(source)"
          @change="loadTopics"
        >
          <el-option
            v-for="item in sources"
            :key="item.id"
            :label="item.dbName"
            :value="item.id"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="Topic">
        <el-select
          v-model="topic"
          filterable
          clearable
          placeholder="选择 Topic"
          class="full"
          :loading="topicLoading"
          :disabled="!sourceId"
        >
          <el-option v-for="name in topics" :key="name" :label="name" :value="name" />
        </el-select>
      </el-form-item>
    </el-form>

    <div class="reader-actions">
      <el-button
        type="primary"
        :icon="Refresh"
        :loading="loading"
        :disabled="!topic"
        @click="previewMessages"
      >
        预览消息
      </el-button>
      <el-select v-model="startMode" :disabled="loading" class="mode-select">
        <el-option label="从最早位点读取" value="earliest" />
        <el-option label="从最新位点读取" value="latest" />
      </el-select>
      <el-button :loading="loading" :disabled="!topic" @click="buildConfiguration">
        生成 SeaTunnel 配置
      </el-button>
    </div>

    <el-alert
      v-if="selectedSource?.jdbcUrl"
      :title="`Broker: ${selectedSource.jdbcUrl}`"
      type="info"
      :closable="false"
      class="broker"
    />

    <el-table v-if="messages.length" :data="messages" size="small" max-height="360" border>
      <el-table-column prop="timestamp" label="时间" width="190" />
      <el-table-column prop="partition" label="分区" width="72" />
      <el-table-column prop="offset" label="位点" width="90" />
      <el-table-column prop="key" label="键" min-width="120" show-overflow-tooltip />
      <el-table-column prop="value" label="消息" min-width="300" show-overflow-tooltip />
    </el-table>

    <el-input
      v-if="configuration"
      v-model="configuration"
      type="textarea"
      :rows="16"
      readonly
      class="configuration"
    />
  </el-dialog>
</template>

<style scoped>
.full {
  width: 100%;
}
.reader-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
}
.mode-select {
  width: 180px;
}
.broker {
  margin: 14px 0;
}
.configuration {
  margin-top: 14px;
  font-family: 'SFMono-Regular', Consolas, monospace;
}
</style>
