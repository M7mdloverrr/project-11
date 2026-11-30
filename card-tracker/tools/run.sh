#!/bin/bash
set -e
cd "$(dirname "$0")/.."
rm -rf /tmp/ct && mkdir -p /tmp/ct
javac -encoding UTF-8 -d /tmp/ct app/src/main/java/io/github/m7mdloverrr/cardtracker/Detector.java app/src/main/java/io/github/m7mdloverrr/cardtracker/Templates.java app/src/main/java/io/github/m7mdloverrr/cardtracker/Tracker.java app/src/main/java/io/github/m7mdloverrr/cardtracker/Learner.java app/src/main/java/io/github/m7mdloverrr/cardtracker/Unknowns.java tools/Train.java tools/TrackTest.java tools/LearnTest.java tools/BgTest.java 2>&1 | grep -v JDK_JAVA || true
java -Dfile.encoding=UTF-8 -cp /tmp/ct ${MAIN:-Train} "$@" 2>&1 | grep -v JDK_JAVA
