package com.ruoyi.system.portal;

import com.alibaba.fastjson2.JSON;
import com.alibaba.fastjson2.JSONException;
import com.ruoyi.common.core.exception.ServiceException;

/**
 * 组件票据与会话使用 StringRedisTemplate 保存。字段以换行分隔。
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

    static String[] decode(String encoded, int fields)
    {
        if (encoded == null)
        {
            return null;
        }
        if (encoded.startsWith("\""))
        {
            // The previous Redis serializer stored these values as JSON string literals.
            try
            {
                encoded = JSON.parseObject(encoded, String.class);
            }
            catch (JSONException ex)
            {
                return null;
            }
        }
        if (encoded == null)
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
