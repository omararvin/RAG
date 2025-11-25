#!/bin/bash
# continuous-review.sh

counter=1

# Run continuous loop with Auggie
echo "Starting continuous code review with Auggie CLI..."
while :; do
  echo ""
  echo "========================================="
  echo "Review started at: $(date)"
  echo "========================================="

  auggie --print --instruction-file PROMPT.md

  echo "Committing current changes..."
  git add .
  git commit -m "improvement ${counter}"

  echo ""
  echo "Waiting 60 seconds before next round..."
  sleep 60

  counter=$((counter + 1))
done

