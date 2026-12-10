FROM eclipse-temurin:11-jdk
ARG SEATUNNEL_VERSION=3.1.0
WORKDIR /opt/seatunnel
RUN apt-get update && apt-get install -y --no-install-recommends curl ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && archive="apache-seatunnel-${SEATUNNEL_VERSION}-bin.tar.gz" \
    && url="https://archive.apache.org/dist/seatunnel/${SEATUNNEL_VERSION}/${archive}" \
    && curl -fsSLO "$url" && curl -fsSLO "${url}.sha512" \
    && digest="$(awk '{print $1}' "${archive}.sha512")" \
    && printf '%s  %s\n' "$digest" "$archive" | sha512sum --check \
    && tar -xzf "$archive" --strip-components=1 \
    && rm "$archive" "${archive}.sha512"
COPY seatunnel-connectors.txt /tmp/portal-seatunnel-connectors.txt
RUN cp config/plugin_config /tmp/portal-plugin-config \
    && cp /tmp/portal-seatunnel-connectors.txt config/plugin_config \
    && bash bin/install-plugin.sh "$SEATUNNEL_VERSION" \
    && mv /tmp/portal-plugin-config config/plugin_config \
    && curl -fsSL -o lib/mysql-connector-java-8.0.29.jar \
       https://repo1.maven.org/maven2/mysql/mysql-connector-java/8.0.29/mysql-connector-java-8.0.29.jar
RUN mv connectors connectors-default
COPY seatunnel-entrypoint.sh /usr/local/bin/portal-seatunnel-entrypoint
RUN chmod 0755 /usr/local/bin/portal-seatunnel-entrypoint
ENTRYPOINT ["bash", "/usr/local/bin/portal-seatunnel-entrypoint"]
CMD ["bash", "bin/seatunnel-cluster.sh"]
