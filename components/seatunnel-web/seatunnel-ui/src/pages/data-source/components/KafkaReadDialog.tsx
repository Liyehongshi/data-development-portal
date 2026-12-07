import HttpUtils from '@/utils/HttpUtils';
import { Alert, Button, Form, Input, Modal, Select, Space, Table, message } from 'antd';
import { useEffect, useState } from 'react';
import { DataSource, dataSourceApi } from '../type';

interface KafkaMessage {
  partition: number;
  offset: string;
  timestamp: string | null;
  key: string | null;
  value: string | null;
}

interface Props {
  open: boolean;
  source?: DataSource;
  onClose: () => void;
}

const KafkaReadDialog = ({ open, source, onClose }: Props) => {
  const [sourceId, setSourceId] = useState<string>();
  const [sources, setSources] = useState<{ value: string; label: string }[]>([]);
  const [topics, setTopics] = useState<string[]>([]);
  const [topic, setTopic] = useState<string>();
  const [startMode, setStartMode] = useState('earliest');
  const [pendingTopics, setPendingTopics] = useState(false);
  const [action, setAction] = useState<'messages' | 'configuration'>();
  const [rows, setRows] = useState<KafkaMessage[]>();
  const [configuration, setConfiguration] = useState<string>();

  useEffect(() => {
    if (!open) return;
    setSourceId(source?.id);
    setStartMode('earliest');
    if (source) return;
    let current = true;
    dataSourceApi.option('KAFKA').then((result) => {
      if (current && result.code === 0) {
        setSources(result.data.map(({ label, value }) => ({ label, value: String(value) })));
      }
    });
    return () => { current = false; };
  }, [open, source]);

  useEffect(() => {
    setTopic(undefined);
    setTopics([]);
    setRows(undefined);
    setConfiguration(undefined);
    if (!open || !sourceId) {
      setPendingTopics(false);
      return;
    }
    let current = true;
    setPendingTopics(true);
    HttpUtils.get<string[]>(`/api/v1/data-source/kafka/${sourceId}/topics`)
      .then((result) => {
        if (current && result.code === 0) setTopics(result.data);
      })
      .finally(() => { if (current) setPendingTopics(false); });
    return () => { current = false; };
  }, [open, sourceId]);

  const read = async (kind: 'messages' | 'configuration') => {
    setAction(kind);
    setRows(undefined);
    setConfiguration(undefined);
    try {
      const url = `/api/v1/data-source/kafka/${sourceId}/${kind}?topic=${encodeURIComponent(topic ?? '')}`;
      if (kind === 'messages') {
        const result = await HttpUtils.get<KafkaMessage[]>(url);
        if (result.code === 0) setRows(result.data);
        else message.error(result.message || '读取 Kafka 消息失败');
      } else {
        const result = await HttpUtils.get<string>(`${url}&startMode=${startMode}`);
        if (result.code === 0) setConfiguration(result.data);
        else message.error(result.message || '生成读取配置失败');
      }
    } catch {
      message.error('Kafka 请求失败，请检查连接后重试');
    } finally {
      setAction(undefined);
    }
  };

  return (
    <Modal title="读取 Kafka" open={open} onCancel={onClose} footer={null}
      width={880} closable={!action} maskClosable={!action} keyboard={!action}>
      <Form layout="vertical">
        <Form.Item label="Kafka 数据源">
          {source ? <span>{source.dbName}</span> : (
            <Select aria-label="Kafka 数据源" options={sources} value={sourceId} disabled={!!action}
              onChange={setSourceId} placeholder="请选择已保存的 Kafka 数据源"
              notFoundContent="请先在数据源管理中添加 Kafka" />
          )}
        </Form.Item>
        <Form.Item label="Topic">
          <Select aria-label="Topic" showSearch value={topic} loading={pendingTopics}
            options={topics.map((name) => ({ label: name, value: name }))}
            disabled={!sourceId || !!action}
            onChange={(value) => { setTopic(value); setRows(undefined); setConfiguration(undefined); }}
            placeholder="请选择 Topic" />
        </Form.Item>
        <Space wrap>
          <Button type="primary" disabled={!topic || !!action} loading={action === 'messages'}
            onClick={() => void read('messages')}>预览消息</Button>
          <Select aria-label="读取起点" value={startMode} onChange={setStartMode} disabled={!!action}
            options={[{ value: 'earliest', label: '从最早位点读取' }, { value: 'latest', label: '从最新位点读取' }]} />
          <Button disabled={!topic || !!action} loading={action === 'configuration'}
            onClick={() => void read('configuration')}>生成读取配置</Button>
        </Space>
      </Form>
      {rows && <Table<KafkaMessage> style={{ marginTop: 16 }} size="small" pagination={false}
        rowKey={(record) => `${record.partition}:${record.offset}`} dataSource={rows}
        locale={{ emptyText: '当前没有可预览的消息' }} columns={[
          { title: '时间', dataIndex: 'timestamp', width: 195 },
          { title: '分区', dataIndex: 'partition', width: 60 },
          { title: '位点', dataIndex: 'offset', width: 80 },
          { title: '键', dataIndex: 'key', ellipsis: true },
          { title: '消息', dataIndex: 'value', render: (value) => (
            <span style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{value ?? 'null'}</span>
          ) },
        ]} />}
      {configuration && (
        <div style={{ marginTop: 16 }}>
          <Alert type="info" message="示例配置将读取到的消息输出到 SeaTunnel 控制台" />
          <Input.TextArea aria-label="SeaTunnel 读取配置" value={configuration} readOnly rows={14} />
        </div>
      )}
    </Modal>
  );
};

export default KafkaReadDialog;
