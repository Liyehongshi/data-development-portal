import { Button } from "antd";
import React, { useState } from "react";
import KafkaReadDialog from "../data-source/components/KafkaReadDialog";

// 图标组件
import DataSourceSelect from "./DataSourceSelect";
import IconRightArrow from "./IconRightArrow";
import "./index.less";
import { generateCDCDataSourceOptions, generateDataSourceOptions } from "../batch-link-up/DataSourceSelect";

const sourceOptions = [
  ...generateCDCDataSourceOptions(),
  { value: "KAFKA", label: "Kafka", connectorType: "Kafka" },
];

interface DataSyncHeaderProps {
  goDetail: (value: any) => void;
  sourceType: any;
  targetType: any;
  setSourceType: (value: any) => void;
  setTargetType: (value: any) => void;
}

export interface SyncParams {
  sourceType: string;
  targetType: string;
}

const DataSyncHeader: React.FC<DataSyncHeaderProps> = ({
  goDetail,
  sourceType,
  setSourceType,
  targetType,
  setTargetType,
}) => {
  const [readingKafka, setReadingKafka] = useState(false);
  const handleSourceChange = (value: string, option: any) => {
    setSourceType({
      dbType: value,
      connectorType: option?.connectorType,
    });
  };

  const handleTargetChange = (value: string, option: any) => {
    setTargetType({
      dbType: value,
      connectorType: option?.connectorType,
    });
  };

  const isKafkaSource = sourceType?.dbType === "KAFKA";
  const isButtonDisabled = !sourceType || (!isKafkaSource && !targetType);

  return (
    <div className="jy-dc-ui-pro-header">
      <KafkaReadDialog open={readingKafka} onClose={() => setReadingKafka(false)} />
      <div className="jy-dc-ui-pro-header-heading">
        <div className="jy-dc-ui-pro-header-heading-title">
          <div className="jy-dc-ui-title-dc-ui-title-large-dc-ui-title-LR">
            <div className="jy-dc-ui-title-name">
              <div
                className="jy-dc-ui-title-name-content"
                title="流式同步"
              >
                流式同步
              </div>
              <div className="jy-dc-ui-title-sub-name">
                选择来源和目标配置同步任务，也可以直接读取 Kafka 消息。
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="jy-dc-ui-pro-header-footer">
        <div style={{ padding: "12px 24px 16px" }}>
          <div style={{ display: "flex", alignItems: "center" }}>
            <DataSourceSelect
              value={sourceType}
              onChange={handleSourceChange}
              dataSourceOptions={sourceOptions}
              placeholder="选择来源"
              prefix="来源："
            />

            {!isKafkaSource && (
              <>
                <div style={{ display: "flex", alignItems: "center", margin: "0 8px" }}>
                  <IconRightArrow />
                </div>
                <DataSourceSelect
                  value={targetType}
                  dataSourceOptions={generateDataSourceOptions()}
                  onChange={handleTargetChange}
                  placeholder="选择目标"
                  prefix="目标："
                />
              </>
            )}

            <Button
              style={{ marginLeft: "1.5%", width: "13%" }}
              type="primary"
              disabled={isButtonDisabled}
              onClick={() => isKafkaSource ? setReadingKafka(true) : goDetail(undefined)}
            >
              {isKafkaSource ? "读取 Kafka" : "开始配置"}
            </Button>
            {!isKafkaSource && (
              <Button style={{ marginLeft: 8 }} onClick={() => setReadingKafka(true)}>读取 Kafka</Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default DataSyncHeader;
