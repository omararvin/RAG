#!/bin/bash
# continuous-review.sh

# Run continuous loop with Auggie
echo "Starting continuous code review with Auggie CLI..."
while :; do
  echo ""
  echo "========================================="
  echo "Review started at: $(date)"
  echo "========================================="

 auggie --print --instruction-file PROMPT.md

  echo ""
  echo "Waiting 10 seconds before next round..."
  sleep 10
done
