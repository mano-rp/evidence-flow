#!/bin/bash
# tester.sh
# ---------
# Simple executable wrapper script to identify and parse any forensic artifact.
#
# Usage: ./tester.sh <path-to-artifact>

node "$(dirname "$0")/test/tester.js" "$@"
exit $?
