package com.ruoyi.system.portal;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

import java.nio.file.Path;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import com.ruoyi.common.core.exception.ServiceException;

class SeatunnelConnectorServiceTest
{
    @TempDir
    Path connectorDirectory;

    @Test
    void catalogSeparatesDownloadableAndImageBuiltInConnectors()
    {
        SeatunnelConnectorService service = service();
        var connectors = service.connectors();

        assertTrue(connectors.size() >= 20);
        var jdbc = connectors.stream().filter(item -> "jdbc".equals(item.id())).findFirst().orElseThrow();
        var kafka = connectors.stream().filter(item -> "kafka".equals(item.id())).findFirst().orElseThrow();
        var console = connectors.stream().filter(item -> "console".equals(item.id())).findFirst().orElseThrow();

        assertEquals("AVAILABLE", jdbc.status());
        assertTrue(jdbc.downloadable());
        assertTrue(kafka.dataSourceTypes().contains("KAFKA"));
        assertFalse(console.downloadable());
        assertEquals("MISSING", console.status());
    }

    @Test
    void imageBuiltInConnectorsCannotBeDownloaded()
    {
        SeatunnelConnectorService service = service();

        assertThrows(ServiceException.class, () -> service.sync("console"));
    }

    @Test
    void connectorDownloadStaysInsideMavenRepositoryRoot()
    {
        SeatunnelConnectorService service = service();

        assertEquals(
                "https://repo.maven.apache.org/maven2/org/apache/seatunnel/"
                        + "connector-kafka/3.1.0/connector-kafka-3.1.0.jar",
                service.artifactUri(service.specForTest("kafka")).toString());
    }

    private SeatunnelConnectorService service()
    {
        return new SeatunnelConnectorService(connectorDirectory.toString());
    }
}
