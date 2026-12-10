package com.ruoyi.system.portal;

import java.io.InputStream;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.file.AtomicMoveNotSupportedException;
import java.nio.file.DirectoryStream;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.Instant;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicReference;
import java.util.regex.Pattern;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Service;
import org.springframework.util.StringUtils;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.ruoyi.common.core.exception.ServiceException;

@Service
public class SeatunnelConnectorService
{
    public static final String VIEW_PERMISSION = "portal:entry:seatunnel-home";
    public static final String INSTALL_PERMISSION = "portal:seatunnel:connector:install";

    private static final Logger log = LoggerFactory.getLogger(SeatunnelConnectorService.class);
    private static final Pattern SAFE_ARTIFACT = Pattern.compile("[a-z0-9][a-z0-9-]{1,80}");
    private static final Pattern SAFE_VERSION = Pattern.compile("[0-9A-Za-z][0-9A-Za-z._-]{0,40}");
    private static final long MAX_DOWNLOAD_BYTES = 256L * 1024 * 1024;

    private final Catalog catalog;
    private final Path connectorDirectory;
    private final HttpClient client;
    private final Map<String, ConnectorSpec> specs;
    private final Map<String, CachedDigest> digestCache = new ConcurrentHashMap<>();
    private final Map<String, MutableTask> tasks = new ConcurrentHashMap<>();
    private final Map<String, String> activeTasks = new ConcurrentHashMap<>();
    private final ExecutorService executor = Executors.newFixedThreadPool(2);

    public SeatunnelConnectorService(
            @Value("${data-portal.seatunnel.connector-dir:/opt/seatunnel/connectors}") String connectorDir)
    {
        ObjectMapper objectMapper = new ObjectMapper();
        try (InputStream input = new ClassPathResource("portal/seatunnel-connectors.json").getInputStream())
        {
            catalog = objectMapper.readValue(input, Catalog.class);
        }
        catch (Exception ex)
        {
            throw new IllegalStateException("SeaTunnel Connector Catalog 无法加载", ex);
        }
        validateCatalog();
        String configuredDirectory = StringUtils.hasText(connectorDir)
                ? connectorDir : "/opt/seatunnel/connectors";
        connectorDirectory = Path.of(configuredDirectory).toAbsolutePath().normalize();
        try
        {
            Files.createDirectories(connectorDirectory);
        }
        catch (Exception ex)
        {
            throw new IllegalStateException("SeaTunnel Connector 目录无法创建: " + connectorDirectory, ex);
        }
        specs = new LinkedHashMap<>();
        catalog.connectors().forEach(spec -> specs.put(spec.id(), spec));
        client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(10)).followRedirects(
                HttpClient.Redirect.NEVER).build();
    }

    public List<ConnectorView> connectors()
    {
        return catalog.connectors().stream().map(this::view).toList();
    }

    public ConnectorAction ensure(String connectorId)
    {
        ConnectorSpec spec = requireSpec(connectorId);
        ConnectorView current = view(spec);
        if (current.installed())
        {
            return new ConnectorAction("INSTALLED", null, current);
        }
        return start(spec);
    }

    public ConnectorAction sync(String connectorId)
    {
        return start(requireSpec(connectorId));
    }

    public List<ConnectorAction> syncMissing()
    {
        return catalog.connectors().stream().filter(ConnectorSpec::downloadable)
                .filter(spec -> !view(spec).installed()).map(this::start).toList();
    }

    public TaskView task(String taskId)
    {
        MutableTask task = tasks.get(taskId);
        if (task == null)
        {
            throw new ServiceException("Connector 安装任务不存在");
        }
        return task.view();
    }

    ConnectorSpec specForTest(String connectorId)
    {
        return requireSpec(connectorId);
    }

    private ConnectorAction start(ConnectorSpec spec)
    {
        if (!spec.downloadable())
        {
            throw new ServiceException("该 Connector 只能随镜像提供，不支持在线同步");
        }
        ConnectorView current = view(spec);
        if (current.installed())
        {
            return new ConnectorAction("INSTALLED", null, current);
        }
        String existingId = activeTasks.get(spec.id());
        if (existingId != null)
        {
            MutableTask existing = tasks.get(existingId);
            if (existing != null && existing.running())
            {
                return new ConnectorAction(existing.status(), existingId, current);
            }
            activeTasks.remove(spec.id(), existingId);
        }
        String taskId = UUID.randomUUID().toString();
        MutableTask task = new MutableTask(taskId, spec.id());
        tasks.put(taskId, task);
        activeTasks.put(spec.id(), taskId);
        executor.submit(() -> install(task, spec));
        return new ConnectorAction(task.status(), taskId, current);
    }

    private void install(MutableTask task, ConnectorSpec spec)
    {
        Path temporary = null;
        try
        {
            task.update("DOWNLOADING", 5, "正在连接受控 Maven 仓库", null);
            URI source = artifactUri(spec);
            HttpRequest request = HttpRequest.newBuilder(source).timeout(Duration.ofMinutes(5))
                    .header("Accept", "application/java-archive").GET().build();
            HttpResponse<InputStream> response = client.send(request,
                    HttpResponse.BodyHandlers.ofInputStream());
            if (response.statusCode() != 200)
            {
                response.body().close();
                throw new IllegalStateException("下载失败，HTTP " + response.statusCode());
            }
            long expectedBytes = response.headers().firstValueAsLong("Content-Length").orElse(-1);
            if (expectedBytes > MAX_DOWNLOAD_BYTES)
            {
                response.body().close();
                throw new IllegalStateException("Connector 文件超过允许大小");
            }
            temporary = Files.createTempFile(connectorDirectory, "." + spec.id() + "-", ".downloading");
            long written = copy(response.body(), temporary, expectedBytes, task);
            if (written < 4)
            {
                throw new IllegalStateException("下载文件为空或不是 JAR");
            }
            byte[] magic = new byte[2];
            int magicLength;
            try (InputStream input = Files.newInputStream(temporary))
            {
                magicLength = input.readNBytes(magic, 0, magic.length);
            }
            if (magicLength != 2 || magic[0] != 'P' || magic[1] != 'K')
            {
                throw new IllegalStateException("下载文件不是有效 JAR");
            }
            task.update("VERIFYING", 90, "正在校验 Connector 摘要", null);
            String actual = digest(temporary, spec.digestAlgorithm());
            if (!MessageDigest.isEqual(actual.toLowerCase().getBytes(), spec.digest().toLowerCase().getBytes()))
            {
                throw new IllegalStateException("Connector 摘要校验失败");
            }
            Path target = connectorFile(spec);
            try
            {
                Files.move(temporary, target, StandardCopyOption.ATOMIC_MOVE,
                        StandardCopyOption.REPLACE_EXISTING);
            }
            catch (AtomicMoveNotSupportedException ex)
            {
                Files.move(temporary, target, StandardCopyOption.REPLACE_EXISTING);
            }
            temporary = null;
            removeOldVersions(spec, target);
            digestCache.put(spec.id(), new CachedDigest(Files.size(target),
                    Files.getLastModifiedTime(target).toMillis(), actual));
            task.update("INSTALLED", 100, "Connector 已同步", null);
            log.info("SeaTunnel connector synchronized: {}", spec.id());
        }
        catch (Exception ex)
        {
            log.warn("SeaTunnel connector synchronization failed: {}", spec.id(), ex);
            task.update("FAILED", task.progress(), "Connector 同步失败", ex.getMessage());
        }
        finally
        {
            if (temporary != null)
            {
                try
                {
                    Files.deleteIfExists(temporary);
                }
                catch (Exception ignored)
                {
                }
            }
            activeTasks.remove(spec.id(), task.taskId());
        }
    }

    private long copy(InputStream input, Path target, long expectedBytes, MutableTask task) throws Exception
    {
        try (InputStream source = input;
                var output = Files.newOutputStream(target))
        {
            byte[] buffer = new byte[64 * 1024];
            long total = 0;
            int read;
            while ((read = source.read(buffer)) >= 0)
            {
                total += read;
                if (total > MAX_DOWNLOAD_BYTES)
                {
                    throw new IllegalStateException("Connector 文件超过允许大小");
                }
                output.write(buffer, 0, read);
                if (expectedBytes > 0)
                {
                    int progress = 5 + (int) Math.min(75, total * 75 / expectedBytes);
                    task.update("DOWNLOADING", progress, "正在下载 Connector", null);
                }
            }
            return total;
        }
    }

    URI artifactUri(ConnectorSpec spec)
    {
        URI base = URI.create(catalog.repository());
        if (!"https".equalsIgnoreCase(base.getScheme()) || base.getHost() == null)
        {
            throw new ServiceException("Connector Catalog 仓库地址无效");
        }
        String groupPath = catalog.groupId().replace('.', '/');
        String fileName = fileName(spec);
        URI repositoryRoot = URI.create(catalog.repository().replaceFirst("/?$", "/"));
        URI uri = repositoryRoot.resolve(groupPath + "/" + spec.artifact() + "/" + spec.version()
                + "/" + fileName);
        if (!"https".equalsIgnoreCase(uri.getScheme()) || !Objects.equals(base.getHost(), uri.getHost())
                || base.getPort() != uri.getPort() || uri.getUserInfo() != null)
        {
            throw new ServiceException("Connector 下载地址不在受控仓库内");
        }
        return uri;
    }

    private ConnectorView view(ConnectorSpec spec)
    {
        Path file = connectorFile(spec);
        if (!Files.isRegularFile(file))
        {
            return ConnectorView.missing(spec, file.getFileName().toString());
        }
        try
        {
            long size = Files.size(file);
            long modified = Files.getLastModifiedTime(file).toMillis();
            CachedDigest cached = digestCache.get(spec.id());
            String actual = cached != null && cached.size() == size && cached.modified() == modified
                    ? cached.digest() : digest(file, spec.digestAlgorithm());
            digestCache.put(spec.id(), new CachedDigest(size, modified, actual));
            boolean verified = actual.equalsIgnoreCase(spec.digest());
            return ConnectorView.installed(spec, file.getFileName().toString(), verified, actual);
        }
        catch (Exception ex)
        {
            return ConnectorView.failed(spec, file.getFileName().toString(), ex.getMessage());
        }
    }

    private Path connectorFile(ConnectorSpec spec)
    {
        Path file = connectorDirectory.resolve(fileName(spec)).normalize();
        if (!file.startsWith(connectorDirectory))
        {
            throw new ServiceException("Connector 文件名无效");
        }
        return file;
    }

    private void removeOldVersions(ConnectorSpec spec, Path current) throws Exception
    {
        String pattern = spec.artifact() + "-*.jar";
        try (DirectoryStream<Path> stale = Files.newDirectoryStream(connectorDirectory, pattern))
        {
            for (Path file : stale)
            {
                if (!file.toAbsolutePath().normalize().equals(current.toAbsolutePath().normalize()))
                {
                    Files.deleteIfExists(file);
                }
            }
        }
    }

    private String fileName(ConnectorSpec spec)
    {
        return spec.artifact() + "-" + spec.version() + ".jar";
    }

    private ConnectorSpec requireSpec(String id)
    {
        ConnectorSpec spec = specs.get(id);
        if (spec == null)
        {
            throw new ServiceException("未知 Connector: " + id);
        }
        return spec;
    }

    private void validateCatalog()
    {
        try
        {
            URI repository = URI.create(catalog.repository());
            if (!"https".equalsIgnoreCase(repository.getScheme()) || repository.getHost() == null)
            {
                throw new IllegalArgumentException("repository must use HTTPS");
            }
            if (!catalog.groupId().matches("[a-z0-9]+(?:\\.[a-z0-9]+)+"))
            {
                throw new IllegalArgumentException("groupId is invalid");
            }
            for (ConnectorSpec spec : catalog.connectors())
            {
                if (!SAFE_ARTIFACT.matcher(spec.artifact()).matches()
                        || !SAFE_VERSION.matcher(spec.version()).matches()
                        || !spec.id().matches("[a-z0-9][a-z0-9-]{0,80}"))
                {
                    throw new IllegalArgumentException("connector id or artifact is invalid: " + spec.id());
                }
                int expectedLength = "SHA-512".equals(spec.digestAlgorithm()) ? 128
                        : "SHA-1".equals(spec.digestAlgorithm()) ? 40 : 0;
                if (expectedLength == 0 || !spec.digest().matches("[0-9a-fA-F]{" + expectedLength + "}"))
                {
                    throw new IllegalArgumentException("connector digest is invalid: " + spec.id());
                }
            }
        }
        catch (Exception ex)
        {
            throw new IllegalStateException("SeaTunnel Connector Catalog 无效", ex);
        }
    }

    private static String digest(Path file, String algorithm) throws Exception
    {
        MessageDigest messageDigest = MessageDigest.getInstance(algorithm);
        try (InputStream input = Files.newInputStream(file))
        {
            byte[] buffer = new byte[64 * 1024];
            int read;
            while ((read = input.read(buffer)) >= 0)
            {
                messageDigest.update(buffer, 0, read);
            }
        }
        return HexFormat.of().formatHex(messageDigest.digest());
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record Catalog(String repository, String groupId, List<ConnectorSpec> connectors) {}

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record ConnectorSpec(String id, String name, String artifact, String version,
            String digestAlgorithm, String digest, boolean downloadable, List<String> dataSourceTypes,
            String description)
    {
        public ConnectorSpec
        {
            dataSourceTypes = dataSourceTypes == null ? List.of() : List.copyOf(dataSourceTypes);
        }
    }

    public record ConnectorView(String id, String name, String version, String fileName,
            List<String> dataSourceTypes, String description, boolean downloadable, boolean installed,
            boolean verified, String status, String digestAlgorithm, String actualDigest, String error) {
        static ConnectorView missing(ConnectorSpec spec, String fileName)
        {
            String status = spec.downloadable() ? "AVAILABLE" : "MISSING";
            return new ConnectorView(spec.id(), spec.name(), spec.version(), fileName, spec.dataSourceTypes(),
                    spec.description(), spec.downloadable(), false, false, status, spec.digestAlgorithm(), null,
                    null);
        }

        static ConnectorView installed(ConnectorSpec spec, String fileName, boolean verified, String digest)
        {
            return new ConnectorView(spec.id(), spec.name(), spec.version(), fileName, spec.dataSourceTypes(),
                    spec.description(), spec.downloadable(), true, verified,
                    verified ? "INSTALLED" : "MISMATCH", spec.digestAlgorithm(), digest, null);
        }

        static ConnectorView failed(ConnectorSpec spec, String fileName, String error)
        {
            return new ConnectorView(spec.id(), spec.name(), spec.version(), fileName, spec.dataSourceTypes(),
                    spec.description(), spec.downloadable(), true, false, "FAILED",
                    spec.digestAlgorithm(), null, error);
        }
    }

    public record ConnectorAction(String status, String taskId, ConnectorView connector) {}

    public record TaskView(String taskId, String connectorId, String status, int progress,
            String message, String error, Instant startedAt, Instant finishedAt) {}

    private record CachedDigest(long size, long modified, String digest) {}

    private static final class MutableTask
    {
        private final String taskId;
        private final String connectorId;
        private final Instant startedAt = Instant.now();
        private final AtomicReference<TaskState> state = new AtomicReference<>(
                new TaskState("QUEUED", 0, "等待同步", null, null));

        private MutableTask(String taskId, String connectorId)
        {
            this.taskId = taskId;
            this.connectorId = connectorId;
        }

        private String taskId()
        {
            return taskId;
        }

        private String status()
        {
            return state.get().status();
        }

        private int progress()
        {
            return state.get().progress();
        }

        private boolean running()
        {
            return !"INSTALLED".equals(status()) && !"FAILED".equals(status());
        }

        private void update(String status, int progress, String message, String error)
        {
            Instant finished = "INSTALLED".equals(status) || "FAILED".equals(status) ? Instant.now() : null;
            state.set(new TaskState(status, progress, message, error, finished));
        }

        private TaskView view()
        {
            TaskState current = state.get();
            return new TaskView(taskId, connectorId, current.status(), current.progress(), current.message(),
                    current.error(), startedAt, current.finishedAt());
        }
    }

    private record TaskState(String status, int progress, String message, String error, Instant finishedAt) {}
}
