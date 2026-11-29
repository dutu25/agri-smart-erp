#!/bin/bash
# Install K3s and base components
curl -sfL https://get.k3s.io | sh -
# Set up directory for receipts
mkdir -p /data/receipts
chmod 777 /data/receipts
# Generate security keys
SECRET_KEY=$(openssl rand -hex 16)
JWT_KEY=$(openssl rand -hex 16)
echo "LOCAL_DB_ENCRYPTION_KEY=$SECRET_KEY" > .env
echo "JWT_SECRET=$JWT_KEY" >> .env
# Apply K8s
kubectl apply -f k8s/
