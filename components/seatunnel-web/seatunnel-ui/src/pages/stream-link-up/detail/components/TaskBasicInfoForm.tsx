import { useStreamMessages } from "@/pages/stream-link-up/useStreamMessages";
import ZetaIcon from "@/pages/batch-link-up/workflow/sider/icon/ZetaIcon";
import { Col, Form, Input, Row, Select } from "antd";
import TextArea from "antd/es/input/TextArea";
import IncrementalIcon from "./icon/IncrementalIcon";
import StreamIcon from "./icon/StreamIcon";
type TaskBasicInfoFormProps = {
  form: any;
  sourceType: any;
  sinkType: any;
};

const TaskBasicInfoForm = ({
  form,
  sourceType,
  sinkType,
}: TaskBasicInfoFormProps) => {
  const text = useStreamMessages();
  const useTaskGenerator = (sourceType: any, targetType: any) => {
    return `streaming_${sourceType.toLowerCase()}_to_${targetType.toLowerCase()}`;
  };

  return (
    <>
      <Form
        form={form}
        initialValues={{
          jobName: useTaskGenerator(sourceType, sinkType),
          jobType: "STREAMING",
          jobDesc: "stream sync",
          checkpointInterval: "30000",
          checkpointTimeout: "30000",
          parallelism: 1,
          clientId: "123456",
        }}
      >
        <Row gutter={24}>
          <Col span={12}>
            <Form.Item
              label={text("taskName")}
              name="jobName"
              labelCol={{ span: 4 }}
              wrapperCol={{ span: 19 }}
              rules={[{ required: true }]}
            >
              <Input placeholder={text("input")} maxLength={100} size="small" />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item
              label={text("taskType")}
              name="jobType"
              labelCol={{ span: 4 }}
              wrapperCol={{ span: 19 }}
              rules={[{ required: true }]}
            >
              <Select
                size="small"
                options={[
                  {
                    value: "STREAMING",
                    label: (
                      <div style={{ display: "flex", alignItems: "center" }}>
                        <StreamIcon height="12" width="12" /> &nbsp;&nbsp;{text("streaming")}
                      </div>
                    ),
                  },
                  {
                    value: "INCREMENT",
                    label: (
                      <div style={{ display: "flex", alignItems: "center" }}>
                        <IncrementalIcon height="12" width="12" />{" "}
                        &nbsp;&nbsp;{text("increment")}
                      </div>
                    ),
                  },
                ]}
                placeholder={text("select")}
              />
            </Form.Item>
          </Col>
        </Row>

        <Row gutter={24}>
          <Col span={12}>
            <Form.Item
              label={text("checkpointInterval")}
              name="checkpointInterval"
              labelCol={{ span: 4 }}
              wrapperCol={{ span: 19 }}
              rules={[{ required: true }]}
            >
              <Input placeholder={text("input")} maxLength={100} size="small" />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item
              label={text("checkpointTimeout")}
              name="checkpointTimeout"
              labelCol={{ span: 4 }}
              wrapperCol={{ span: 19 }}
              rules={[{ required: true }]}
            >
              <Input size="small" placeholder={text("input")} />
            </Form.Item>
          </Col>
        </Row>

        <Row gutter={24} style={{ marginBottom: 4 }}>
          <Col span={12}>
            <Form.Item
              label={text("client")}
              name="clientId"
              labelCol={{ span: 4 }}
              wrapperCol={{ span: 19 }}
            >
              <Select
                size="small"
                placeholder={text("select")}
                options={[
                  {
                    label: (
                      <div style={{ display: "flex", alignItems: "center" }}>
                        <ZetaIcon width="13" height="13" /> &nbsp; ZETA
                      </div>
                    ),
                    value: "123456",
                  },
                ]}
              />
            </Form.Item>
          </Col>
          <Col span={12}>
            <Form.Item
              label={text("parallelism")}
              name="parallelism"
              labelCol={{ span: 4 }}
              wrapperCol={{ span: 19 }}
              rules={[{ required: true }]}
            >
              <Input placeholder={text("input")} maxLength={100} size="small" />
            </Form.Item>
          </Col>
        </Row>
        <Row gutter={24} style={{ marginBottom: 16 }}>
          <Col span={12}>
            <Form.Item
              label={text("description")}
              name="jobDesc"
              labelCol={{ span: 4 }}
              wrapperCol={{ span: 19 }}
            >
              <TextArea
                showCount
                rows={4}
                placeholder={text("input")}
                size="small"
                maxLength={1024}
              />
            </Form.Item>
          </Col>
        </Row>
      </Form>
    </>
  );
};

export default TaskBasicInfoForm;
