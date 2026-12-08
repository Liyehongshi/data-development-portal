import { useStreamMessages } from "@/pages/stream-link-up/useStreamMessages";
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
  const text = useStreamMessages();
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
      title: text("deleteTask"),
      centered: true,
      content: text("deleteConfirm", { name: record.jobName }),
      okText: text("delete"),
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
          message.error(text("missingTaskId"));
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
            title={text("stopTask")}
            description={
              <div style={{ marginRight: 12 }}>
                {text("stopConfirm")}
              </div>
            }
            okText={text("confirm")}
            cancelText={text("cancel")}
            onConfirm={handleStop}
          >
            <a style={{ fontWeight: 500 }}>{text("stop")}</a>
          </Popconfirm>
        ) : (
          <Popconfirm
            title={text("runTask")}
            description={
              <div style={{ marginRight: 12 }}>
                {text("runConfirm")}
              </div>
            }
            okText={text("confirm")}
            cancelText={text("cancel")}
            onConfirm={handleExecute}
          >
            <a style={{ fontWeight: 500 }}>{text("run")}</a>
          </Popconfirm>
        )}

        {record?.scheduleStatus === "RUNNING" ? (
          <Popconfirm
            title={text("schedule")}
            description={
              <div style={{ marginRight: 12 }}>
                {text("disableScheduleConfirm")}
              </div>
            }
            okText={text("confirm")}
            cancelText={text("cancel")}
            onConfirm={async () => {
              if (record?.taskScheduleId) {
                const response = await taskScheduleApi.stopSchedule(
                  record?.taskScheduleId
                );
                if (response?.code === 0) {
                  cbk();
                  message.success(text("scheduleDisabled"));
                } else {
                  message.error(response?.message);
                }
              } else {
                message.error("任务调度ID不存在");
              }
            }}
          >
            <a style={{ fontWeight: 500 }}>{text("disableSchedule")}</a>
          </Popconfirm>
        ) : (
          <Popconfirm
            title={text("schedule")}
            description={
              <div style={{ marginRight: 12 }}>
                {text("enableScheduleConfirm")}
              </div>
            }
            okText={text("confirm")}
            cancelText={text("cancel")}
            onConfirm={async () => {
              if (record?.taskScheduleId) {
                const response = await taskScheduleApi.startSchedule(
                  record?.taskScheduleId
                );
                if (response?.code === 0) {
                  cbk();
                  message.success(text("scheduleEnabled"));
                } else {
                  message.error(response?.message);
                }
              } else {
                message.error("任务调度ID不存在");
              }
            }}
          >
            <a style={{ fontWeight: 500 }}>{text("enableSchedule")}</a>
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
            More <DownOutlined style={{ fontSize: 12 }} />
          </a>
        </Dropdown>
        <TaskViewModal ref={ref} />
      </Space>
    </>
  );
};

export default ActionColumn;
