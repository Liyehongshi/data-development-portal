import { useStreamMessages } from "@/pages/stream-link-up/useStreamMessages";
interface ExecutionStatusProps {
  record: any;
}
// <Progress percent={40} percentPosition={{ align: 'center', type: 'inner' }} size={[300, 20]} />
const ExecutionStatus: React.FC<ExecutionStatusProps> = ({ record }) => {
  const text = useStreamMessages();
  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center' }}>
        <span style={{ fontWeight: 700, fontSize: 19, marginRight: 8 }}>·</span>
        <span style={{ marginRight: 16, fontWeight: 700 }}>{text("duration")}</span>
        <span style={{ color: 'gray' }}>{record?.duration || '-'}</span>
      </div>
      <div style={{ display: 'flex', alignItems: 'center' }}>
        <span style={{ fontWeight: 700, fontSize: 19, marginRight: 8 }}>·</span>
        <span style={{ marginRight: 16, fontWeight: 700 }}>{text("recordCount")}</span>
        <span style={{ color: 'gray' }}>
          {record?.sinkTotalRecord !== undefined ? record?.sinkTotalRecord || '0' : '0'} {text("recordUnit")}
        </span>
      </div>
      <div style={{ display: 'flex', alignItems: 'center' }}>
        <span style={{ fontWeight: 700, fontSize: 19, marginRight: 8 }}>·</span>
        <span style={{ marginRight: 42, fontWeight: 700 }}>QPS: </span>
        <span style={{ color: 'gray' }}>{record?.qps || '0' + ' QPS' || '-'}</span>
      </div>
      <div style={{ display: 'flex', alignItems: 'center' }}>
        <span style={{ fontWeight: 700, fontSize: 19, marginRight: 8 }}>·</span>
        <span style={{ marginRight: 16, fontWeight: 700 }}>{text("syncSize")}</span>
        <span style={{ color: 'gray' }}>{record?.syncSize || '-'}</span>
      </div>
    </>
  );
};

export default ExecutionStatus;
