#!/bin/bash
# Deploys CAD Pelequén over FTP. The data (server/data/*.csv: drivers with RUT
# and domicilio, registrations, results) is not in git: it lives on the live
# server and moves only through this script.
#
#   ./deploy.sh              code only; the live data is left as is
#   ./deploy.sh --with-data  code, and the live CSVs are replaced by the local
#                            ones. Only after checking nobody changed data on
#                            the live site since your last pull/deploy.
#   ./deploy.sh --pull-data  no deploy: download the live CSVs into server/data
#                            (e.g. on a fresh copy of the project)
#
# Every run first backs up the live CSVs to backups/live-<date>/ (not in git).

set -e
cd "$(dirname "$0")"

if [ ! -f .ftpconfig ]; then
    echo "Error: .ftpconfig file not found"
    echo "Please create .ftpconfig with your FTP credentials"
    exit 1
fi

MODE=code
case "$1" in
    "") ;;
    --with-data) MODE=data ;;
    --pull-data) MODE=pull ;;
    *) echo "Usage: ./deploy.sh [--with-data | --pull-data]"; exit 1 ;;
esac

source .ftpconfig

# The lftp scripts hold the password: private temp files, always removed
SCRIPT=$(mktemp -t cad_deploy)
trap 'rm -f "$SCRIPT"' EXIT

connect() {
    cat > "$SCRIPT" << EOF
set ftp:ssl-allow no
set net:timeout 10
set net:max-retries 2
set net:reconnect-interval-base 5
open -u $FTP_USER,$FTP_PASS $FTP_HOST
cd $FTP_REMOTE_PATH || exit 1
EOF
}

# 1. Back up the live data
BACKUP="backups/live-$(date +%Y%m%d-%H%M%S)"
mkdir -p "$BACKUP"
connect
echo "mirror --exclude .DS_Store ./server/data $BACKUP" >> "$SCRIPT"
echo "bye" >> "$SCRIPT"
echo "💾 Backing up the live data to $BACKUP ..."
if ! lftp -f "$SCRIPT" > /dev/null; then
    echo "❌ Could not back up the live data; nothing was deployed"
    exit 1
fi

if [ "$MODE" = pull ]; then
    mkdir -p server/data
    if ls server/data/*.csv > /dev/null 2>&1; then
        LOCAL_BACKUP="backups/local-$(date +%Y%m%d-%H%M%S)"
        mkdir -p "$LOCAL_BACKUP"
        cp server/data/*.csv "$LOCAL_BACKUP/"
        echo "💾 Previous local data saved in $LOCAL_BACKUP"
    fi
    cp "$BACKUP"/*.csv server/data/
    echo "✅ Live data copied into server/data"
    exit 0
fi

echo "🚀 Deploying CAD Pelequen to $FTP_HOST..."
if [ "$MODE" = data ]; then
    echo "⚠️  Including server/data: the live CSVs will be replaced by the local ones"
    DATA_CMD="mirror --reverse --delete --verbose --exclude .DS_Store ./server/data ./server/data"
else
    echo "ℹ️  Code only: live data (server/data) is left as is"
    DATA_CMD=""
fi

connect
cat >> "$SCRIPT" << EOF
# Upload public directory (frontend)
mirror --reverse --delete --verbose --exclude node_modules/ --exclude .git/ --exclude .DS_Store ./public ./public

# Upload server directory (backend), without the live data
mirror --reverse --delete --verbose --exclude node_modules/ --exclude .git/ --exclude .DS_Store --exclude ^data/ ./server ./server

# Data, only with --with-data
$DATA_CMD

# Upload package files
put package.json
put package-lock.json

# Try multiple restart triggers
# Method 1: tmp/restart.txt
mkdir -p tmp
put /dev/null -o tmp/restart.txt

# Method 2: .restart file in root
put /dev/null -o .restart

# Method 3: Touch package.json timestamp (upload again with new timestamp)
!sleep 1
put package.json

# Method 4: Touch server/index.js timestamp
!sleep 1
put server/index.js

echo "✅ Files uploaded successfully"
bye
EOF

if lftp -f "$SCRIPT"; then
    echo "✅ Deploy completed!"
    echo "⚠️  Remember to restart the Node.js app in cPanel if needed"
else
    echo "❌ Deploy failed"
    exit 1
fi
