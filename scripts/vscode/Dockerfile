FROM debian:trixie-slim
RUN apt-get update && apt-get install -y --no-install-recommends xvfb xauth fonts-dejavu-core libgtk-3-0 libnss3 libasound2t64 libgbm1 libxss1 libxkbfile1 libnotify4 libsecret-1-0 libx11-xcb1 libxshmfence1 ca-certificates
ENV HOME=/tmp/fixture
USER nobody
COPY start.sh /tmp/start.sh
COPY run.cjs /tmp/run.cjs
ENTRYPOINT ["bash", "/tmp/start.sh"]
