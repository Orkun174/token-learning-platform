#!/bin/sh
# Uses the certificate mounted at /etc/nginx/certs. On a developer laptop no
# certificate is mounted, so a self-signed one is created for localhost.
set -e
CERT_DIR=/etc/nginx/certs
if [ ! -f "$CERT_DIR/tls.crt" ] || [ ! -f "$CERT_DIR/tls.key" ]; then
  mkdir -p "$CERT_DIR"
  openssl req -x509 -nodes -newkey rsa:2048 -days 365 \
    -subj "/CN=localhost" -addext "subjectAltName=DNS:localhost,IP:127.0.0.1" \
    -keyout "$CERT_DIR/tls.key" -out "$CERT_DIR/tls.crt" 2>/dev/null
  echo "10-self-signed-cert: created a self-signed certificate for localhost"
fi
