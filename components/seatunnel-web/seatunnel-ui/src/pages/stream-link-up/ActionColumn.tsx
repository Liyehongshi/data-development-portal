import { DownOutlined } from "@ant-design/icons";
import { Dropdown, Modal, Popconfirm, Space, message } from "antd";
// import CreateModal from '../modal/CreateModal';
import { useRef } from "react";
import { seatunnelJobExecuteApi, seatunnelStreamJobDefinitionApi } from "./api";
import TaskViewModal from "./TaskViewModal";
import { taskExecutionApi, taskScheduleApi } from "./type";

interface ActionColumnProps {
  record: any;
  menuItems: any[];
  cbk: () => void;
  goDetail: (value: any, item: any) => void;
}

const { confirm } = Modal;

const ActionColumn: React.FC<ActionColumnProps> = ({
  record,
  menuItems,
  cbk,
  goDetail,
}) => {
  const ref = useRef<any>(null);
  console.log(record);
  const handleExecute = () => {
    seatunnelJobExecuteApi.execute(record?.id).then((data) => {
      if (data?.code === 0) {
        message.success("提交成功");
        cbk();
      } else {
        message.error(data?.message);
      }
    });
  };

  const handleStop = () => {
    const executionId = record?.executionId;
    if (executionId !== undefined) {
      taskExecutionApi.cancel(executionId).then((data) => {
        if (data?.code === 0) {
          // message.success('提交成功');
          message.success(data?.data);
          cbk();
        } else {
          message.error(data?.message);
          cbk();
        }
      });
    }
  };

  const handleDeleteTask = async (record: any) => {
    confirm({
      title: "确认删除？",
      centered: true,
      content: (
        <span>
          确定要删除任务 [
          <span style={{ color: "orange" }}> {record.jobName} </span>
          ] 吗？
          <br />
        </span>
      ),
      okText: "删除",
      okType: "primary",
      okButtonProps: {
        size: "small",
        danger: true,
      },
      cancelButtonProps: {
        size: "small",
      },
      maskClosable: true,
      onOk() {
        if (record?.id) {
          doDeleteDataSource(record?.id);
        } else {
          message.error("任务 ID 不存在");
        }
      },
    });
  };

  const doDeleteDataSource = async (id: string) => {
    const response = await seatunnelStreamJobDefinitionApi.delete(id);
    if (response.code === 0) {
      message.success(response.message);
      cbk();
    } else {
      message.error(response.message);
    }
  };

  const handleMenuClick = (info: any, item: any) => {
    info.domEvent.stopPropagation();
    if (info?.key === "delete") {
      handleDeleteTask(record);
    } else if (info?.key === "view") {
      ref.current.onOpen(true, record, cbk);
    } else if (info?.key === "edit") {
      goDetail(item?.id, item);
    } else if (info?.key === "4") {
    }
  };

  return (
    <>
      <Space size="middle">
        {record?.status === "RUNNING" ? (
          <Popconfirm
            title="停止任务"
            description={
              <div style={{ marginRight: 12 }}>
                确定要停止该任务吗？
              </div>
            }
            okText="确定"
            cancelText="取消"
            onConfirm={handleStop}
          >
            <a style={{ fontWeight: 500 }}>停止</a>
          </Popconfirm>
        ) : (
          <Popconfirm
            title="运行任务"
            description={
              <div style={{ marginRight: 12 }}>
                确定要运行该任务吗？
              </div>
            }
            okText="确定"
            cancelText="取消"
            onConfirm={handleExecute}
          >
            <a style={{ fontWeight: 500 }}>运行</a>
          </Popconfirm>
        )}

        {record?.scheduleStatus === "RUNNING" ? (
          <Popconfirm
            title="调度任务"
            description={
              <div style={{ marginRight: 12 }}>
                确定要下线该调度任务吗？
              </div>
            }
            okText="确定"
            cancelText="取消"
            onConfirm={async () => {
              if (record?.taskScheduleId) {
                const response = await taskScheduleApi.stopSchedule(
                  record?.taskScheduleId
                );
                if (response?.code === 0) {
                  cbk();
                  message.success("下线成功");
                } else {
                  message.error(response?.message);
                }
              } else {
                message.error("任务调度ID不存在");
              }
            }}
          >
            <a style={{ fontWeight: 500 }}>下线</a>
          </Popconfirm>
        ) : (
          <Popconfirm
            title="调度任务"
            description={
              <div style={{ marginRight: 12 }}>
                确定要上线该调度任务吗？
              </div>
            }
            okText="确定"
            cancelText="取消"
            onConfirm={async () => {
              if (record?.taskScheduleId) {
                const response = await taskScheduleApi.startSchedule(
                  record?.taskScheduleId
                );
                if (response?.code === 0) {
                  cbk();
                  message.success("上线成功");
                } else {
                  message.error(response?.message);
                }
              } else {
                message.error("任务调度ID不存在");
              }
            }}
          >
            <a style={{ fontWeight: 500 }}>上线</a>
          </Popconfirm>
        )}

        <Dropdown
          menu={{
            items: menuItems.map((menuItem) => ({
              ...menuItem,
              onClick: (info) => handleMenuClick(info, record),
            })),
          }}
        >
          <a style={{ fontWeight: 500 }}>
            更多 <DownOutlined style={{ fontSize: 12 }} />
          </a>
        </Dropdown>
        <TaskViewModal ref={ref} />
      </Space>
    </>
  );
};

export default ActionColumn;
