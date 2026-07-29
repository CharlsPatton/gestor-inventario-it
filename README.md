# Gestor de Inventario IT

Aplicación web para centralizar activos tecnológicos, asignaciones, estados, mantenimiento y fichas de entrega.

> Esta edición pública es un proyecto de portfolio. Incluye únicamente datos ficticios y no contiene información del inventario de producción.

## Funcionalidades

- Panel resumen con métricas del inventario.
- Búsqueda y filtros por equipo, persona, estado y tipo.
- Paginación con selector de 12, 25, 50 o 100 registros.
- Alta, edición y consulta de activos.
- Gestión de asignaciones y mantenimiento.
- Exportación de los resultados filtrados a CSV.
- Importación de fichas de entrega en PDF.
- OCR en el navegador para detectar personas, productos y números de serie.
- Alta y asignación por lote de los productos detectados en el PDF.
- Reutilización de activos existentes por ID o número de serie para evitar duplicados.
- Confirmación manual antes de crear o modificar las asignaciones.
- Persistencia en SQLite mediante un volumen Docker.
- Acceso protegido con autenticación básica de Caddy.

## Arquitectura

```mermaid
flowchart LR
    U[Usuario] --> C[Caddy]
    C --> W[Aplicación web]
    C --> A[API Node.js]
    A --> D[(SQLite)]
    W --> O[PDF.js + Tesseract OCR]
```

La API no expone ningún puerto directamente. Caddy es el único punto de entrada y protege la aplicación.

## Puesta en marcha

Requisitos:

- Docker Engine
- Docker Compose
- Linux o una máquina virtual Linux accesible desde la red

```bash
git clone https://github.com/CharlsPatton/gestor-inventario-it.git
cd gestor-inventario-it
bash scripts/docker-local-setup.sh
docker compose up -d --build
```

Comprueba el despliegue:

```bash
docker compose ps
docker compose logs -f --tail=100
```

Para detener los contenedores sin borrar el inventario:

```bash
docker compose down
```

No utilices `docker compose down -v` salvo que quieras eliminar también la base de datos.

La configuración con dominio, HTTPS, actualizaciones y copias de seguridad está detallada en [DEPLOY_DOCKER.md](./DEPLOY_DOCKER.md).

## Flujo de asignación desde PDF

1. El usuario carga una ficha de entrega.
2. PDF.js renderiza sus páginas y Tesseract aplica OCR en el navegador.
3. La aplicación identifica persona, productos y posibles números de serie.
4. Los números de serie se comparan con el inventario.
5. El usuario revisa una vista previa y confirma la asignación.

La revisión humana reduce el riesgo de modificar el inventario cuando el OCR confunde caracteres parecidos, como `O/0` o `I/1`.

## Tecnologías

- React 19 y Next.js 16
- TypeScript
- Node.js y SQLite
- PDF.js y Tesseract.js
- Docker Compose
- Caddy

## Seguridad

- Los 30 activos incluidos son completamente ficticios.
- `.env`, bases de datos y credenciales están excluidos de Git.
- Caddy guarda un hash bcrypt, no la contraseña en texto plano.
- El modo HTTP local debe limitarse a una red privada o situarse detrás de una VPN o túnel seguro.

Consulta [SECURITY.md](./SECURITY.md) antes de utilizar el proyecto con datos reales.

## Próximas mejoras

- Inicio de sesión con Google Workspace.
- Roles granulares en Docker.
- Registro de auditoría.
- Copias de seguridad programadas.

## Contexto

El proyecto nació para transformar varias hojas de cálculo en una aplicación interna mantenible. Incluye limpieza de datos, automatización documental con OCR y un despliegue autosuficiente en una máquina virtual Debian.
