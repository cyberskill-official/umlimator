# Native Graphviz for the benchmark: the official Graphviz 16.1.2 build for Ubuntu 24.04 (the cmake .deb from the
# Graphviz project's GitLab release, checked against its SHA-256) in the official ubuntu:24.04 image (pinned by digest).
# The support libraries and fonts come from the Ubuntu archive as it was on SNAPSHOT (snapshot.ubuntu.com), so a
# rebuild later gets the same files. The .deb is amd64 only, so the image is built and run with --platform linux/amd64 (emulated on an arm64 machine).
# Built by bench/competitive/setup.sh as umlimator-bench-graphviz:16.1.2.
FROM ubuntu:24.04@sha256:168a88cc61bdd95c8f871e3903d4e0a525e340c2b28a70dadd6d1503ecc7c391
ARG GV=16.1.2
ARG GV_SHA256=512a25f915f767da8618ad1a11a3b8d78ae8fba05137f0a16eea6da8760945db
ARG SNAPSHOT=20261215T000000Z
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates \
 && apt-get update --snapshot "$SNAPSHOT" \
 && apt-get install -y --no-install-recommends --snapshot "$SNAPSHOT" curl fontconfig fonts-liberation fonts-noto-cjk \
      libcairo2 libpango-1.0-0 libpangocairo-1.0-0 libpangoft2-1.0-0 libgd3 libgts-0.7-5t64 libltdl7 libexpat1 \
      librsvg2-2 libwebp7 libgdk-pixbuf-2.0-0 libx11-6 libxrender1 libxaw7 libgs10 libpoppler-glib8t64 libglib2.0-0t64 \
 && curl -fsSLo /tmp/gv.deb "https://gitlab.com/api/v4/projects/4207231/packages/generic/graphviz-releases/$GV/ubuntu_24.04_graphviz-$GV-cmake.deb" \
 && echo "$GV_SHA256  /tmp/gv.deb" | sha256sum -c - \
 && dpkg -i /tmp/gv.deb && rm /tmp/gv.deb && ldconfig && dot -c \
 && apt-get purge -y curl && apt-get autoremove -y && rm -rf /var/lib/apt/lists/*
RUN dot -V && echo 'digraph { a -> b }' | dot -Tsvg > /dev/null
ENTRYPOINT ["dot"]
