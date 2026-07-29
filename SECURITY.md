# Seguridad

## Datos de demostración

El repositorio contiene solo activos, nombres, números de serie y valores ficticios. No debe añadirse una copia de una base de datos real al control de versiones.

## Archivos excluidos

La configuración local, los hashes de acceso y las bases de datos deben permanecer fuera de Git:

- `.env` y variantes
- `docker/caddy/users.caddy`
- `*.db`, `*.sqlite` y archivos auxiliares
- copias de seguridad
- documentos PDF reales

## Despliegue

- No publiques directamente los puertos de la aplicación web o de la API.
- Utiliza Caddy como único punto de entrada.
- Para acceso por Internet, configura HTTPS y un mecanismo de identidad adecuado.
- Realiza copias de seguridad cifradas del volumen SQLite.
- Actualiza con regularidad las imágenes y dependencias.

## Aviso de vulnerabilidades

Si encuentras un problema de seguridad, no publiques credenciales ni datos reales en una incidencia. Describe el comportamiento utilizando datos ficticios.
