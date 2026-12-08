import { useIntl } from "@umijs/max";
import defaults from "@/locales/en-US/streamSync";

type StreamMessage = keyof typeof defaults extends `pages.datasync.stream.${infer Key}` ? Key : never;

export function useStreamMessages() {
  const intl = useIntl();
  return (key: StreamMessage, values?: Record<string, string>) => {
    const id = `pages.datasync.stream.${key}` as const;
    return intl.formatMessage({ id, defaultMessage: defaults[id] }, values);
  };
}
