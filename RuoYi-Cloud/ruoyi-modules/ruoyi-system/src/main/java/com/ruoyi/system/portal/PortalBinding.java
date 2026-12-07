package com.ruoyi.system.portal;

import com.ruoyi.common.core.exception.ServiceException;

/**
 * 组件票据与会话在 Redis 中的编码。
 *
 * Redis 使用 FastJson2 的 WriteClassName 序列化，而 autoType 白名单只放开了 com.ruoyi 前缀，
 * 因此这里刻意只写入顶层 String：String 不带 @type，读写回环不依赖任何类型还原，
 * 也不会因为 Map 的具体实现类被拒绝而失败。
 *
 * 字段以换行分隔。URL 路径、UUID 和入口标识都不可能包含换行，出现换行即视为配置或数据被破坏。
 */
final class PortalBinding
{
    private static final String SEPARATOR = "\n";

    private PortalBinding()
    {
    }

    static String encode(String... fields)
    {
        for (String field : fields)
        {
            if (field == null || field.indexOf('\n') >= 0 || field.indexOf('\r') >= 0)
            {
                throw new ServiceException("组件会话绑定内容无效");
            }
        }
        return String.join(SEPARATOR, fields);
    }

    /**
     * 解析失败时返回 null，调用方按无效凭据处理。旧版本写入的冒号分隔格式在这里同样解析失败，
     * 组件会要求重新建立会话，不需要数据迁移。
     */
    static String[] decode(Object payload, int fields)
    {
        if (!(payload instanceof String encoded))
        {
            return null;
        }
        String[] parts = encoded.split(SEPARATOR, -1);
        if (parts.length != fields)
        {
            return null;
        }
        for (String part : parts)
        {
            if (part.isEmpty())
            {
                return null;
            }
        }
        return parts;
    }
}
