# Gestor de Inventario IT

Aplicación web para centralizar el parque informático de una organización: equipos, asignaciones, estados, mantenimiento y documentación de entrega.

> Esta edición pública es un proyecto de portfolio. Incluye únicamente datos ficticios generados para demostración; no contiene información del inventario de producción.

## Funcionalidades

- Panel resumen con métricas del inventario.
- Búsqueda y filtros por equipo, persona, ubicación, estado y tipo.
- Alta, edición y consulta de activos.
- Gestión de asignaciones y mantenimiento.
- Exportación de los resultados filtrados a CSV.
- Importación de fichas de entrega en PDF.
- OCR ejecutado en el navegador para detectar persona, productos y números de serie.
- Confirmación manual antes de aplicar una asignación detectada desde un PDF.
- Persistencia en SQLite mediante un volumen de Docker.
- Acceso protegido con autenticación básica de Caddy.
- Diseño adaptable a ordenador y móvil.

## Arquitectura

```mermaid
flowchart LR
    U[Usuario] --> C[Caddy]
    C --> W[Aplicación web]
    C --> A[API Node.js]
    A --> D[(SQLite)]
    W --> O[PDF.js + Tesseract OCR]
```

La API no publica ningún puerto directamente. Caddy actúa como único punto de entrada, protege la aplicación y, cuando se configura un dominio, gestiona HTTPS automáticamente.

## Puesta en marcha local

Requisitos:

- Docker Engine
- Docker Compose
- Linux o una máquina virtual Linux accesible desde la red

Clona el repositorio y ejecuta el asistente:

```bash
git clone https://github.com/CharlsPatton/gestor-inventario-it.git
cd gestor-inventario-it
bash scripts/docker-local-setup.sh
docker compose up -d --build
```

El asistente detecta la IP del servidor y solicita un usuario y una contraseña. Al terminar, muestra la dirección que debes abrir desde otro equipo de la red.

Comprueba el despliegue con:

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

1. El usuario carga una ficha de entrega escaneada.
2. PDF.js renderiza sus páginas y Tesseract aplica OCR en el propio navegador.
3. La aplicación identifica la persona, los productos y posibles números de serie.
4. Los números de serie se comparan con el inventario.
5. Se presenta una vista previa para revisar y confirmar la asignación.

La confirmación humana evita modificar el inventario cuando el escaneo confunde caracteres similares, como `O/0` o `I/1`.

## Tecnologías

- React 19 y Next.js 16
- TypeScript
- Tailwind CSS
- Node.js
- SQLite
- PDF.js y Tesseract.js
- Docker Compose
- Caddy

## Seguridad y datos

- El repositorio contiene solo registros de demostración.
- `.env`, la base de datos y el archivo de credenciales generado están excluidos de Git.
- Caddy almacena un hash bcrypt, no la contraseña en texto plano.
- El modo HTTP local está pensado únicamente para una red privada o para utilizarse detrás de una VPN o túnel seguro.
- Antes de publicar una instancia real deben configurarse HTTPS, copias de seguridad y control de acceso adecuado a la organización.

Consulta [SECURITY.md](./SECURITY.md) antes de usar el proyecto con datos reales.

## Próximas mejoras

- Inicio de sesión con Google Workspace sin depender de ChatGPT.
- Roles granulares en la edición Docker: superadmin, administración y solo lectura.
- Registro de auditoría de cambios.
- Importación y exportación completa de inventarios.
- Copias de seguridad programadas.

## Contexto del proyecto

El proyecto nació para transformar varias hojas de cálculo independientes en una aplicación interna mantenible. Además del desarrollo de la interfaz, incluye limpieza y normalización de datos, automatización documental mediante OCR y un despliegue autosuficiente en una máquina virtual Debian.
