FROM debian:trixie-slim
RUN apt-get update && apt-get install -y --no-install-recommends \
    firefox-esr python3 xvfb xauth xdotool fonts-dejavu-core \
    && rm -rf /var/lib/apt/lists/*
COPY probe.py /tmp/probe.py
ENV HOME=/tmp
USER nobody
ENTRYPOINT ["xvfb-run","-a","python3","/tmp/probe.py"]
