#!/usr/bin/env bash
set -euo pipefail

command -v docker >/dev/null 2>&1 || { echo "Docker no está instalado." >&2; exit 1; }
docker compose version >/dev/null 2>&1 || { echo "Docker Compose no está disponible." >&2; exit 1; }

default_ip="$(hostname -I | awk '{print $1}')"
read -r -p "IP de la máquina Debian [${default_ip}]: " server_ip
server_ip="${server_ip:-$default_ip}"
read -r -p "Usuario de acceso [admin]: " admin_user
admin_user="${admin_user:-admin}"
read -r -s -p "Contraseña de acceso: " admin_password
echo
read -r -s -p "Repite la contraseña: " admin_password_repeat
echo

[[ "${server_ip}" =~ ^[0-9a-fA-F:.]+$ ]] || { echo "La dirección IP no es válida." >&2; exit 1; }
[[ "${admin_user}" =~ ^[A-Za-z0-9._-]+$ ]] || { echo "El usuario contiene caracteres no válidos." >&2; exit 1; }
[[ "${admin_password}" == "${admin_password_repeat}" ]] || { echo "Las contraseñas no coinciden." >&2; exit 1; }
[[ ${#admin_password} -ge 12 ]] || { echo "La contraseña debe tener al menos 12 caracteres." >&2; exit 1; }

echo "Preparando la protección de acceso…"
password_hash="$(docker run --rm caddy:2.10-alpine caddy hash-password --plaintext "${admin_password}")"

printf 'DOMAIN=http://%s\nACME_EMAIL=local@example.invalid\n' "${server_ip}" > .env
printf '%s %s\n' "${admin_user}" "${password_hash}" > docker/caddy/users.caddy
chmod 600 .env docker/caddy/users.caddy

docker compose config --quiet

echo
echo "Configuración local preparada para http://${server_ip}"
echo "Arranca el inventario con: docker compose up -d --build"
