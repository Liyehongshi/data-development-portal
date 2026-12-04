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
CMD ["bash", "bin/seatunnel-cluster.sh"]
