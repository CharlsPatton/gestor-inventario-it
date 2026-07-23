#!/usr/bin/env bash
set -euo pipefail

command -v docker >/dev/null 2>&1 || { echo "Docker no está instalado." >&2; exit 1; }
docker compose version >/dev/null 2>&1 || { echo "Docker Compose no está disponible." >&2; exit 1; }

read -r -p "Dominio completo (ej. inventario.empresa.com): " domain
read -r -p "Correo para los certificados HTTPS: " email
read -r -p "Usuario de acceso [admin]: " admin_user
admin_user="${admin_user:-admin}"
read -r -s -p "Contraseña de acceso: " admin_password
echo
read -r -s -p "Repite la contraseña: " admin_password_repeat
echo

[[ -n "${domain}" && -n "${email}" ]] || { echo "Dominio y correo son obligatorios." >&2; exit 1; }
[[ "${domain}" != http://* && "${domain}" != https://* ]] || { echo "Introduce el dominio sin http:// ni https://" >&2; exit 1; }
[[ "${domain}" =~ ^[A-Za-z0-9.-]+$ ]] || { echo "El dominio contiene caracteres no válidos." >&2; exit 1; }
[[ "${admin_user}" =~ ^[A-Za-z0-9._-]+$ ]] || { echo "El usuario contiene caracteres no válidos." >&2; exit 1; }
[[ "${admin_password}" == "${admin_password_repeat}" ]] || { echo "Las contraseñas no coinciden." >&2; exit 1; }
[[ ${#admin_password} -ge 12 ]] || { echo "La contraseña debe tener al menos 12 caracteres." >&2; exit 1; }

password_hash="$(docker run --rm caddy:2.10-alpine caddy hash-password --plaintext "${admin_password}")"

printf 'DOMAIN=%s\nACME_EMAIL=%s\n' "${domain}" "${email}" > .env
printf '%s %s\n' "${admin_user}" "${password_hash}" > docker/caddy/users.caddy
chmod 600 .env docker/caddy/users.caddy

docker compose config --quiet

echo
echo "Configuración preparada para https://${domain}"
echo "Siguiente paso: docker compose up -d --build"
