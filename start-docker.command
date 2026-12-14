#!/bin/bash
# Double-click (macOS) to build (first time / after git pull) and start the Trade Journal.
cd "$(dirname "$0")" || exit 1
if docker compose up -d --build; then
  open http://localhost:8090
else
  echo
  echo "Avvio fallito: Docker (OrbStack/Docker Desktop) e' acceso? Il file .env esiste?"
  read -r -p "Premi Invio per chiudere"
fi
