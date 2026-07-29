# Despliegue con Docker e Internet

Esta configuración publica el gestor mediante HTTPS y protege todo el sitio con usuario y contraseña.

## Qué necesitas

- Un VPS o servidor encendido permanentemente con una IP pública.
- Un dominio o subdominio, por ejemplo `inventario.empresa.com`.
- Un registro DNS de tipo `A` apuntando ese dominio a la IP pública del servidor.
- Los puertos TCP 80 y 443 abiertos. Para HTTP/3 también se utiliza UDP 443.
- Docker Engine y Docker Compose instalados.

Docker por sí solo no proporciona una dirección pública. El VPS y el DNS son los que hacen accesible el contenedor desde Internet.

## Primer despliegue

Desde la carpeta del proyecto en el servidor:

```bash
bash scripts/docker-setup.sh
docker compose up -d --build
```

El asistente solicita:

- el dominio;
- un correo para emitir y renovar el certificado HTTPS;
- el usuario y la contraseña de acceso al inventario.

La contraseña no se guarda. Se almacena únicamente su hash bcrypt en `docker/caddy/users.caddy`, archivo excluido de Git.

Comprueba el estado con:

```bash
docker compose ps
docker compose logs -f --tail=100
```

Cuando los tres servicios estén sanos, abre `https://tu-dominio`.

## Primera prueba dentro de la red local

Antes de publicar el servicio en Internet, puede comprobarse desde la red local:

```bash
bash scripts/docker-local-setup.sh
docker compose up -d --build
```

El asistente detecta la IP de Debian y solicita un usuario y una contraseña de
al menos 12 caracteres. Después abre la dirección indicada, por ejemplo
`http://IP_DEL_SERVIDOR`. Este modo no debe exponerse directamente a Internet porque
utiliza HTTP; su objetivo es validar los contenedores y la persistencia antes de
configurar Google Workspace y HTTPS.

## Persistencia y actualizaciones

Los cambios del inventario se guardan en el volumen Docker `inventory_data`. Recrear o actualizar los contenedores no borra ese volumen.

Para instalar una nueva versión:

```bash
git pull
docker compose up -d --build
```

No ejecutes `docker compose down -v`: la opción `-v` elimina el volumen y, con él, la base de datos.

## Copia de seguridad

Detén brevemente la API para obtener una copia consistente:

```bash
docker compose stop api
docker run --rm \
  -v inventario-it_inventory_data:/data:ro \
  -v "$PWD/backups:/backup" \
  alpine cp /data/inventory.sqlite /backup/inventory.sqlite
docker compose start api
```

El nombre real del volumen depende del nombre de la carpeta del proyecto. Puedes comprobarlo con `docker volume ls`.

## Arquitectura

- `caddy`: entrada pública, autenticación y HTTPS automático.
- `web`: interfaz del gestor y procesamiento local de los PDF/OCR.
- `api`: altas y ediciones sobre SQLite.
- `inventory_data`: almacenamiento persistente de SQLite.

La base de datos inicial se crea con registros ficticios de demostración. Los cambios que existan en otra instalación no se copian automáticamente a Docker.
