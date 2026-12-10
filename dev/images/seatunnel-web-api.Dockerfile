FROM maven:3.9.11-eclipse-temurin-21 AS build
WORKDIR /src
COPY . .
RUN --mount=type=cache,target=/root/.m2 mvn -B -ntp -pl seatunnel-admin -am -DskipTests package \
    && mvn -B -ntp -N org.apache.maven.plugins:maven-dependency-plugin:3.8.1:copy \
        -Dartifact=mysql:mysql-connector-java:8.0.29 -DoutputDirectory=/src/jdbc-drivers \
    && mvn -B -ntp -N org.apache.maven.plugins:maven-dependency-plugin:3.8.1:copy \
        -Dartifact=com.clickhouse:clickhouse-jdbc:0.3.2-patch11 -DoutputDirectory=/src/jdbc-drivers \
    && mvn -B -ntp -N org.apache.maven.plugins:maven-dependency-plugin:3.8.1:copy \
        -Dartifact=com.microsoft.sqlserver:mssql-jdbc:9.2.1.jre8 -DoutputDirectory=/src/jdbc-drivers

FROM eclipse-temurin:21-jre
WORKDIR /app
COPY --from=build /src/seatunnel-admin/target/seatunnel-admin.jar ./seatunnel-admin.jar
COPY --from=build /src/jdbc-drivers ./jdbc-drivers-default
ENTRYPOINT ["/bin/sh", "-c", "mkdir -p /app/jdbc-drivers; for file in /app/jdbc-drivers-default/*.jar; do [ -e \"$file\" ] || continue; target=/app/jdbc-drivers/$(basename \"$file\"); [ -e \"$target\" ] || cp \"$file\" \"$target\"; done; exec java -jar /app/seatunnel-admin.jar"]
