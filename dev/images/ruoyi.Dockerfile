FROM maven:3.9.11-eclipse-temurin-21 AS build
WORKDIR /src
COPY .github/maven-settings.xml /settings.xml
COPY RuoYi-Cloud/ ./
RUN --mount=type=cache,target=/root/.m2 mvn -B -ntp -s /settings.xml -DskipTests \
    -pl ruoyi-auth,ruoyi-gateway,ruoyi-modules/ruoyi-system -am package

FROM eclipse-temurin:21-jre
WORKDIR /app
COPY --from=build /src/ruoyi-auth/target/ruoyi-auth.jar ./auth.jar
COPY --from=build /src/ruoyi-gateway/target/ruoyi-gateway.jar ./gateway.jar
COPY --from=build /src/ruoyi-modules/ruoyi-system/target/ruoyi-modules-system.jar ./system.jar
ENTRYPOINT ["java", "-Xms64m", "-Xmx384m", "-jar"]
