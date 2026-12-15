#!/usr/bin/env bash
set -euo pipefail
# Only a fixed test harness and pinned tools are packaged. No user code is compiled.
root="$PWD"
cache="${MC_BUILD_CACHE:-$(mktemp -d)}"
runtime=$(mktemp -d)
fetch() {
  if [[ ! -f "$cache/$1" ]]; then
    curl -fsSL --retry 2 --max-time 170 "$2" -o "$cache/$1"
  fi
  echo "$3  $cache/$1" | sha256sum -c -
}
central=https://repo.maven.apache.org/maven2
fetch jdk.tgz 'https://github.com/adoptium/temurin21-binaries/releases/download/jdk-21.0.13.1%2B2/OpenJDK21U-jdk_x64_linux_hotspot_21.0.13.1_2.tar.gz' bb8a93f9ae6e7a693b2b721e85dbeff26ae1a77447985a8d7afcdd9c7cf6222e
fetch mvn.tgz "$central/org/apache/maven/apache-maven/3.9.9/apache-maven-3.9.9-bin.tar.gz" 7a9cdf674fc1703d6382f5f330b3d110ea1b512b51f1652846d9e4e8a588d766
fetch driver.zip https://storage.googleapis.com/chrome-for-testing-public/158.0.8127.0/linux64/chromedriver-linux64.zip 53462c1f21c3c2aa56c912c6953e7a71f1e76432c64310814fe8fdf272cb513c
fetch allure.tgz "$central/io/qameta/allure/allure-commandline/2.34.1/allure-commandline-2.34.1.tgz" df13c5883429edd5041a24d6d072a8944e65274d1d76a441fd45d2585511349a
export JAVA_HOME="$cache/jdk"
export PATH="$JAVA_HOME/bin:$cache/apache-maven-3.9.9/bin:$PATH"
mkdir -p "$JAVA_HOME" "$runtime/allure"
if [[ ! -x "$JAVA_HOME/bin/java" ]]; then tar xzf "$cache/jdk.tgz" -C "$JAVA_HOME" --strip-components=1; fi
tar xzf "$cache/mvn.tgz" -C "$cache"
tar xzf "$cache/allure.tgz" -C "$runtime/allure" --strip-components=1
(cd "$runtime"; jar xf "$cache/driver.zip"; chmod +x chromedriver-linux64/chromedriver)
mvn -B -q -f java/pom.xml compile org.apache.maven.plugins:maven-dependency-plugin:3.8.1:copy-dependencies -DincludeScope=runtime
cp -r java/target/{classes,dependency} "$runtime"
jlink --add-modules java.se,jdk.unsupported,jdk.crypto.ec,jdk.charsets,jdk.zipfs,jdk.management,jdk.naming.dns --no-header-files --no-man-pages --strip-debug --output "$runtime/jre"
tar czf "$root/runtime.tgz" -C "$runtime" .
du -h "$root/runtime.tgz"
if [[ "${VERCEL:-}" == "1" ]]; then cp "$root/runtime.tgz" "$root/mission.bin"; fi
