# syntax=docker/dockerfile:1.29
#
# Image PharmaSmart pour l'intégration et le développement local : le jar Spring Boot avec le
# front Angular embarqué, sans licence ni partie Tauri (ni bureau, ni impression locale).
#
#   docker build -t pharma-smart:latest .
#   docker build --target batch -t pharma-smart-batch:latest .   (pharmaSmart-batch)
#   docker compose -f docker/docker-compose.yml --profile app up -d   (base + application + batch)
#
# Trois étapes : le front (Node), les jars (Maven, JDK 25), puis un JRE seul — une image pour
# l'application (cible par défaut, la dernière), une pour le batch (cible « batch »). Les caches npm et
# Maven sont des montages BuildKit : une reconstruction ne retélécharge pas les dépendances.

# ─── 1. Front Angular ────────────────────────────────────────────────────────────────────────
FROM node:26-bookworm-slim AS front
WORKDIR /build

COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci --no-audit --no-fund

COPY angular.json tsconfig.json tsconfig.app.json ngsw-config.json ./
COPY scripts ./scripts
COPY webpack ./webpack
COPY pharmaSmart-app/src/main/webapp ./pharmaSmart-app/src/main/webapp
# Produit pharmaSmart-app/target/classes/static (outputPath d'angular.json), traductions comprises.
RUN npm run webapp:prod

# ─── 2. Jar Spring Boot ──────────────────────────────────────────────────────────────────────
FROM maven:3.10-eclipse-temurin-25 AS back
WORKDIR /build

COPY pom.xml sonar-project.properties checkstyle.xml ./
COPY pharmaSmart-domain ./pharmaSmart-domain
COPY pharmaSmart-core ./pharmaSmart-core
COPY pharmaSmart-app ./pharmaSmart-app
COPY pharmaSmart-batch ./pharmaSmart-batch
COPY pharmaSmart-license-cli ./pharmaSmart-license-cli
# Le front déjà construit : Maven l'embarque dans le jar sans relancer npm.
COPY --from=front /build/pharmaSmart-app/target/classes/static ./pharmaSmart-app/target/classes/static

# Formatage et tests sautés : l'image se construit à partir d'un code déjà vérifié. Le batch se
# compile dans le même passage : il partage pharmaSmart-domain avec l'application.
RUN --mount=type=cache,target=/root/.m2 \
    mvn -B -q -Pprod -pl pharmaSmart-app,pharmaSmart-batch -am package \
        -DskipTests -Dskip.npm -Dskip.prettier=true -Dspotless.apply.skip=true -Dspotless.check.skip=true \
 && cp pharmaSmart-app/target/pharmaSmart-app-*.jar /build/app.jar \
 && cp pharmaSmart-batch/target/pharmaSmart-batch-*.jar /build/batch.jar

# ─── 3a. Batch (cible « batch ») ─────────────────────────────────────────────────────────────
# Pipeline nocturne (SEMOIS, classification, purge des ventes en attente…) : 00:30 et au démarrage.
# Pas de serveur web, donc pas de contrôle de santé HTTP. L'application doit tourner avec
# PHARMASMART_BATCH_ENABLED=true pour ne pas jouer le même pipeline (voir docker-compose.yml).
FROM eclipse-temurin:25-jre AS batch

RUN groupadd --system pharma && useradd --system --gid pharma --create-home --home-dir /home/pharma pharma

WORKDIR /opt/pharma-smart
COPY --from=back --chown=pharma:pharma /build/batch.jar ./batch.jar

ENV PHARMA_DB_URL=jdbc:postgresql://postgres:5432/pharma_smart \
    PHARMA_DB_USER=pharma_smart \
    PHARMA_DB_PASSWORD=2802_pharma_smart \
    PHARMA_DB_SCHEMA=pharma_smart \
    JAVA_OPTS="-XX:MaxRAMPercentage=75 -XX:+UseG1GC -XX:+ExitOnOutOfMemoryError -Duser.timezone=UTC -Dfile.encoding=UTF-8"

USER pharma
ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar /opt/pharma-smart/batch.jar"]

# ─── 3b. Application (cible par défaut) ──────────────────────────────────────────────────────
FROM eclipse-temurin:25-jre

# Polices pour les PDF (Flying Saucer) et curl pour le contrôle de santé.
RUN apt-get update \
 && apt-get install -y --no-install-recommends fontconfig fonts-dejavu-core curl \
 && rm -rf /var/lib/apt/lists/*

RUN groupadd --system pharma && useradd --system --gid pharma --create-home --home-dir /home/pharma pharma \
 && mkdir -p /data/logs /data/reports /data/images /data/json /data/csv /data/excel /data/pharmaml \
 && chown -R pharma:pharma /data

WORKDIR /opt/pharma-smart
COPY --from=back --chown=pharma:pharma /build/app.jar ./app.jar

ENV SPRING_PROFILES_ACTIVE=prod \
    SERVER_PORT=9080 \
    PHARMA_DB_URL=jdbc:postgresql://postgres:5432/pharma_smart \
    PHARMA_DB_USER=pharma_smart \
    PHARMA_DB_PASSWORD=2802_pharma_smart \
    PHARMA_DB_SCHEMA=pharma_smart \
    PHARMA_SMART_LICENSE_ENABLED=false \
    LOG_PATH=/data/logs \
    FILE_REPORT=/data/reports \
    FILE_IMAGES=/data/images \
    FILE_IMPORT_JSON=/data/json \
    FILE_IMPORT_CSV=/data/csv \
    FILE_IMPORT_EXCEL=/data/excel \
    FILE_PHARMAML=/data/pharmaml \
    JAVA_OPTS="-XX:MaxRAMPercentage=75 -XX:+UseG1GC -XX:+ExitOnOutOfMemoryError -Duser.timezone=UTC -Dfile.encoding=UTF-8"

USER pharma
VOLUME ["/data"]
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=180s --retries=5 \
  CMD curl -fsS "http://localhost:${SERVER_PORT}/management/health" || exit 1

ENTRYPOINT ["sh", "-c", "exec java $JAVA_OPTS -jar /opt/pharma-smart/app.jar"]
