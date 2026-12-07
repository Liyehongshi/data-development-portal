FROM maven:3.9.11-eclipse-temurin-21 AS build
WORKDIR /src
COPY . .
RUN --mount=type=cache,target=/root/.m2 mvn -B -ntp -pl seatunnel-admin -am -DskipTests package \
    && mvn -B -ntp -N org.apache.maven.plugins:maven-dependency-plugin:3.8.1:copy \
        -Dartifact=mysql:mysql-connector-java:8.0.29 -DoutputDirectory=/src/jdbc-drivers

FROM eclipse-temurin:21-jre
WORKDIR /app
COPY --from=build /src/seatunnel-admin/target/seatunnel-admin.jar ./seatunnel-admin.jar
COPY --from=build /src/jdbc-drivers ./jdbc-drivers
ENTRYPOINT ["java", "-jar", "seatunnel-admin.jar"]
