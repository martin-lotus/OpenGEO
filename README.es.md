<div align="center">

<img src="assets/opengeo-logo.jpeg" alt="Logotipo del pulpo de OpenGEO" width="180" />

<h1>🐙 OpenGEO</h1>

<p><strong>Si tú mismo no impulsas tu producto, ¿quién lo hará?</strong></p>

<p>
  <a href="https://github.com/martin-lotus/OpenGEO/stargazers"><img src="https://img.shields.io/github/stars/martin-lotus/OpenGEO?style=for-the-badge&logo=github&color=f97316&label=Star" alt="GitHub Stars" /></a>
  <a href="https://github.com/martin-lotus/OpenGEO/network/members"><img src="https://img.shields.io/github/forks/martin-lotus/OpenGEO?style=for-the-badge&logo=github&color=1d4ed8&label=Fork" alt="GitHub Forks" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-Apache_2.0-0f172a?style=for-the-badge" alt="Apache 2.0 License" /></a>
  <img src="https://img.shields.io/badge/Node.js-22.13%2B-339933?style=for-the-badge&logo=node.js&logoColor=white" alt="Node.js 22.13+" />
  <img src="https://img.shields.io/badge/Local--First-SQLite-1d4ed8?style=for-the-badge" alt="Local-First SQLite" />
</p>

<p>
  <a href="https://github.com/martin-lotus/OpenGEO/stargazers">⭐ Dale una estrella 🐙</a> ·
  <a href="https://github.com/martin-lotus/OpenGEO/fork">🍴 Fork</a> ·
  <a href="https://github.com/martin-lotus/OpenGEO/issues">🐞 Reportar problema</a> ·
  <a href="https://github.com/martin-lotus/OpenGEO/pulls">🤝 Enviar PR</a>
</p>

</div>

[简体中文](README.md) · [English](README.en.md) · [Русский](README.ru.md) · **Español**

Cuando tus clientes preguntan a ChatGPT, Gemini, Claude, Perplexity, Grok o Google AI Overview *«¿cuál me recomiendas?»*, nadie va a promocionarte gratis: otros recomendarán su propio producto. **Si tu marca no aparece en esas respuestas, le estás entregando clientes a la competencia.**

**OpenGEO 🐙** es un espacio de trabajo **gratuito, de código abierto y local** para la optimización en motores generativos (GEO). Como un pulpo que alcanza todas las plataformas de IA a la vez: sin suscripciones SaaS ni cajas negras, usa los servicios de IA que ya tienes para convertir tu conocimiento real en contenido que la IA quiera citar, y mide cada resultado con total transparencia.

[Por qué OpenGEO](#por-qué-opengeo) · [Funciones e interfaz](#funciones-e-interfaz) · [Inicio rápido](#inicio-rápido) · [Tu primer flujo GEO](#tu-primer-flujo-geo) · [Monitoreo de IA](#monitoreo-de-ia) · [Cómo contribuir](#cómo-contribuir)

## Por qué OpenGEO

La forma de descubrir marcas cambió: hoy la gente le pide respuestas directas a la IA. Sin embargo, el mercado de GEO está lleno de atajos caros que no protegen tu marca:

- **Deja de pagar fortunas por cajas negras y texto de relleno.** Muchos creen que hacer GEO requiere comprar herramientas carísimas o contratar una agencia para «despreocuparse». En realidad, gran parte de ese dinero acaba en artículos masivos de baja calidad que pueden dañar tu reputación en lugar de construirla. **El GEO real empieza organizando tu propia base de conocimiento.**
- **No necesitas grandes presupuestos para competir.** La búsqueda con IA volvió a nivelar la línea de salida. **¿Por qué solo los más grandes iban a quedarse con el mercado?** El código abierto transforma la **barrera del dinero** en una **barrera de ejecución**: los equipos pequeños y los expertos independientes que se esfuerzan también tienen derecho a sentarse a la mesa.
- **Control total, cero intermediarios dudosos.** Conecta tus propias claves de API, tus sesiones de Chrome o tus asistentes locales de redacción. Tu base de conocimiento, tus borradores, tus datos y tus credenciales se quedan en tu equipo.

| Lo de siempre | Con OpenGEO |
| --- | --- |
| Pagar agencias o software cerrado mes tras mes | Gratis y de código abierto (Apache 2.0): solo pagas las API que decidas usar |
| No saber qué se publica y arriesgar la imagen de marca | Contenido basado en tus propios datos verificados, siempre con revisión humana |
| Adivinar cómo habla la IA de ti y tus competidores | Captura respuestas reales y enlaces citados para comparar con datos |
| Datos de marca atrapados en la nube de terceros | Funciona en local con Node.js y SQLite: todo permanece bajo tu control |

> 🐙 **Nuestra meta es clara**: que las personas y empresas no se vean limitadas por su capital inicial ni por su presupuesto publicitario; **con tu propio esfuerzo, los clientes te encuentran y te ganas tu lugar en el mercado.**

El espacio de trabajo se ejecuta en tu equipo y se usa desde el navegador. Para iniciarlo necesitas Node.js y npm. SQLite viene incluido con Node.js. La interfaz está disponible en chino simplificado, inglés, ruso y español.

## Funciones e interfaz

Gestiona todo el ciclo desde un solo lugar: desde **las preguntas reales y las fuentes que la IA cita** hasta la redacción verificada, la publicación y el seguimiento. Selecciona cualquier captura para ampliarla.

| Área | Qué obtienes |
| --- | --- |
| [Resumen](#1-resumen-visibilidad-y-progreso-en-una-pantalla) | Menciones, recomendaciones orgánicas, citas propias y comparativa por plataforma |
| [Monitoreo y fuentes de IA](#2-monitoreo-y-fuentes-de-ia-investigar-fuentes-supera-a-publicar-a-ciegas) | **Identifica primero los dominios y páginas que la IA más cita** antes de publicar |
| [Preguntas de clientes](#3-preguntas-de-clientes-el-punto-de-partida) | Organiza preguntas reales, detecta oportunidades y lanza monitoreo o borradores |
| [Auditoría del sitio web](#4-auditoría-del-sitio-web-arregla-primero-tu-base) | Revisa `robots.txt`, `sitemap.xml`, `llms.txt` y la estructura web |
| [Perfil de marca y estudio](#5-perfil-de-marca-y-estudio-de-contenidos-hechos-reales-sin-relleno) | Organiza hechos, bases de conocimiento y borradores revisados por humanos |
| [Publicación, tareas y configuración](#6-publicación-tareas-y-configuración) | Envía borradores con MediaSync, conecta asistentes locales y gestiona tus API |

### 1. Resumen: visibilidad y progreso en una pantalla

Consulta la tasa de mención, recomendación orgánica, citación de fuentes propias, evolución diaria y resultados por plataforma de IA en un solo vistazo.

<a href="assets/screenshots/es-day-dashboard.png"><img src="assets/screenshots/es-day-dashboard.png" alt="Resumen (interfaz en español)" width="100%" /></a>

### 2. Monitoreo y fuentes de IA: investigar fuentes supera a publicar a ciegas

> **El error más común en GEO es publicar en todas partes sin criterio.** Antes de repartir artículos por decenas de sitios, averigua **qué dominios y páginas cita realmente la IA**. Priorizar información real de tu producto en las fuentes más citadas rinde mucho más que publicar a ciegas.

En **Fuentes de las respuestas de IA**, ves la cobertura por dominio y página, menciones de marca, **recomendaciones de competidores** y citas propias, además de revisar cada respuesta de origen.

<a href="assets/screenshots/es-day-source-analysis.png"><img src="assets/screenshots/es-day-source-analysis.png" alt="Fuentes de las respuestas de IA (interfaz en español)" width="100%" /></a>

<table>
  <tr>
    <td width="50%" valign="top">
      <strong>Muestras y creación desde fuentes (chino)</strong><br />
      <a href="assets/screenshots/cn-night-source-samples.png"><img src="assets/screenshots/cn-night-source-samples.png" alt="Muestras de fuentes" width="100%" /></a><br />
      Verifica las respuestas reales que citan una página y crea un borrador desde la brecha.
    </td>
    <td width="50%" valign="top">
      <strong>Visibilidad de la competencia (chino)</strong><br />
      <a href="assets/screenshots/cn-night-competitors.png"><img src="assets/screenshots/cn-night-competitors.png" alt="Visibilidad de la competencia" width="100%" /></a><br />
      Compara menciones, recomendaciones y brechas frente a cada competidor.
    </td>
  </tr>
</table>

### 3. Preguntas de clientes: el punto de partida

Centraliza las preguntas reales de compra, organízalas por grupo y estado, e inicia borradores o lotes de monitoreo en un clic.

<a href="assets/screenshots/cn-questions.png"><img src="assets/screenshots/cn-questions.png" alt="Preguntas de clientes (interfaz en chino)" width="100%" /></a>

### 4. Auditoría del sitio web: arregla primero tu base

Comprueba señales esenciales de GEO (`robots.txt`, `sitemap.xml`, `llms.txt`, estructura y metadatos) con reglas automáticas o sugerencias opcionales de IA.

<table>
  <tr>
    <td width="50%" valign="top">
      <strong>Entrada e historial (chino)</strong><br />
      <a href="assets/screenshots/cn-day-website-check.png"><img src="assets/screenshots/cn-day-website-check.png" alt="Auditoría web" width="100%" /></a>
    </td>
    <td width="50%" valign="top">
      <strong>Informe detallado (chino)</strong><br />
      <a href="assets/screenshots/cn-night-website-report.png"><img src="assets/screenshots/cn-night-website-report.png" alt="Informe de auditoría web" width="100%" /></a>
    </td>
  </tr>
</table>

### 5. Perfil de marca y estudio de contenidos: hechos reales, sin relleno

Guarda hechos verificados, base de conocimiento y plantillas en el perfil de marca, y redacta y revisa borradores en el estudio de contenidos.

<a href="assets/screenshots/cn-night-brand-profile.png"><img src="assets/screenshots/cn-night-brand-profile.png" alt="Perfil de marca (interfaz en chino)" width="100%" /></a>

<table>
  <tr>
    <td width="50%" valign="top">
      <strong>Estudio de contenidos (chino)</strong><br />
      <a href="assets/screenshots/cn-night-content-studio.png"><img src="assets/screenshots/cn-night-content-studio.png" alt="Estudio de contenidos" width="100%" /></a>
    </td>
    <td width="50%" valign="top">
      <strong>Revisión y vista previa (chino)</strong><br />
      <a href="assets/screenshots/cn-night-article-detail.png"><img src="assets/screenshots/cn-night-article-detail.png" alt="Vista previa de artículo" width="100%" /></a>
    </td>
  </tr>
</table>

### 6. Publicación, tareas y configuración

Envía borradores con MediaSync, conecta asistentes locales para redacción semanal y configura tus propias API de modelos: las claves permanecen siempre en tu equipo.

<a href="assets/screenshots/es-day-settings.png"><img src="assets/screenshots/es-day-settings.png" alt="Configuración de modelos y permisos (interfaz en español)" width="100%" /></a>

<details>
<summary>Más capturas: publicación, tareas y tema oscuro</summary>

<table>
  <tr>
    <td width="50%" valign="top">
      <strong>Centro de publicación (chino)</strong><br />
      <a href="assets/screenshots/cn-night-publish.png"><img src="assets/screenshots/cn-night-publish.png" alt="Publicación" width="100%" /></a>
    </td>
    <td width="50%" valign="top">
      <strong>Tareas y asistente local (chino)</strong><br />
      <a href="assets/screenshots/cn-day-task.png"><img src="assets/screenshots/cn-day-task.png" alt="Tareas" width="100%" /></a>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>Fuentes de IA (tema oscuro, chino)</strong><br />
      <a href="assets/screenshots/cn-night-source-analysis.png"><img src="assets/screenshots/cn-night-source-analysis.png" alt="Fuentes (tema oscuro)" width="100%" /></a>
    </td>
    <td width="50%" valign="top">
      <strong>Iniciar monitoreo (inglés)</strong><br />
      <a href="assets/screenshots/en-ai-monitor.png"><img src="assets/screenshots/en-ai-monitor.png" alt="Iniciar monitoreo (inglés)" width="100%" /></a>
    </td>
  </tr>
</table>

[Todas las capturas](assets/screenshots)

</details>

## Inicio rápido

Sin servidores ni bases de datos externas. Si tienes Node.js, puedes poner en marcha tu propio espacio de trabajo GEO en unos minutos.

1. En la página del repositorio, selecciona **Code → Download ZIP** y descomprime el archivo. Si tienes Git, también puedes copiar la dirección de **Code → HTTPS** y clonar el repositorio. Sustituye `YOUR_REPOSITORY_URL` por la dirección copiada.

   ```sh
   git clone "YOUR_REPOSITORY_URL" OpenGEO
   cd OpenGEO
   ```

2. Instala [Node.js LTS 22.13 o posterior](https://nodejs.org/en/download). El instalador incluye npm. Abre una terminal nueva y comprueba las versiones y la disponibilidad de SQLite.

   ```sh
   node --version
   npm --version
   node -e "require('node:sqlite'); console.log('SQLite OK')"
   ```

3. Desde la carpeta que contiene `package.json` y el directorio `apps`, instala las dependencias e inicia el espacio de trabajo. Para los siguientes arranques basta con ejecutar el segundo comando.

   **macOS**

   ```sh
   npm --prefix apps/workbench ci --ignore-scripts --no-audit --no-fund
   npm run local
   ```

   El navegador se abre automáticamente de forma predeterminada. Después del primer inicio también puedes abrir `start-workbench.command` desde Finder.

   **Windows PowerShell**

   ```powershell
   npm.cmd --prefix apps/workbench ci --ignore-scripts --no-audit --no-fund
   npm.cmd run local
   ```

   En PowerShell, usa también `npm.cmd` para comprobar la versión de npm. Copia en el navegador la dirección completa que aparece después de `Open in your browser`, incluido el fragmento `#setup=` en el primer inicio. El desarrollo y las pruebas principales se realizan en macOS. La validación completa en Windows, incluidos algunos métodos de captura en navegador, sigue pendiente.

4. En la pantalla de configuración, elige **Español** y crea una cuenta de administración con una contraseña de 12 a 256 caracteres. El espacio de trabajo está vacío por defecto. Si quieres probar los datos de ejemplo, marca la opción de importar marcas y preguntas históricas. Inicia sesión con tu nueva cuenta. Puedes cambiar de idioma en la pantalla de inicio de sesión o en el menú de tu cuenta, al pie de la barra lateral.

En los siguientes arranques, la dirección habitual es [http://127.0.0.1:8787](http://127.0.0.1:8787/). Mantén abierta la terminal mientras trabajas. Pulsa `Ctrl+C` en esa terminal cuando quieras detener el servicio.

## Tu primer flujo GEO

No esperes al plan perfecto. Empieza hoy con **una marca y una pregunta real de cliente** 🐙: comprueba qué responde la IA ahora y trabaja para merecer una respuesta mejor.

Tras iniciar sesión, abre **Primeros pasos en GEO** en **Resumen** para consultar el progreso de tu marca y el siguiente paso.

1. **Crea una marca.** En **Perfil de marca**, añade el nombre, el sitio y una descripción de los productos. Si lo necesitas, añade datos verificados, fuentes y material para la base de conocimiento. **Cuanto más sólidos sean tus hechos, más razones tendrá la IA para citarte.**
2. **Añade una pregunta de cliente.** En **Preguntas de clientes**, guarda y activa una pregunta real. Por ejemplo, «¿Cómo puede una pequeña empresa elegir un CRM?».
3. **Audita tu sitio.** Abre **Auditoría del sitio web**, introduce la URL de una página pública y ejecuta la auditoría. La comprobación basada en reglas también funciona con las sugerencias de IA desactivadas.
4. **Captura respuestas.** Configura la [captura por API o en navegador](#monitoreo-de-ia). En **Monitoreo de IA**, pulsa **Iniciar monitoreo** y elige una pregunta, una plataforma y una ronda. En **Capturas y respuestas**, revisa el texto original y los enlaces. Consulta las métricas en **Visibilidad de la marca**.
5. **Redacta un artículo.** Parte de una pregunta guardada, elige un tipo de artículo y prepara el borrador a mano, con un modelo o con un asistente local. Revisa los datos y las fuentes en el estudio de contenidos.
6. **Prepara la publicación.** Configura primero los canales y las cuentas. Tras revisar el artículo, elige cómo publicarlo y registra el enlace público para hacer seguimiento y repetir la medición.

En el análisis de fuentes de IA puedes abrir una respuesta concreta y agrupar las citas por dominio o página. Las tasas de mención y recomendación se calculan con respuestas verificadas a preguntas que no nombraban la marca.

## Monitoreo de IA

Las interfaces en español, ruso e inglés comparten el catálogo internacional de plataformas, la configuración de API y los canales de publicación predefinidos. ChatGPT se selecciona de forma predeterminada al iniciar un monitoreo.

| Método de captura | Plataformas del catálogo internacional |
| --- | --- |
| Sitios web en Chrome | ChatGPT, Claude, Google AI Overview, Gemini, Perplexity, Grok, Qwen, DeepSeek, Dola y Copilot |
| API oficial con búsqueda web | ChatGPT (OpenAI), Claude, Gemini, Perplexity, Grok, Qwen y DeepSeek |

### API oficial

Con una cuenta de administración, abre **Configuración → Configuración del sistema** y añade un modelo con su clave de API, su identificador y su URL base HTTPS sin `/chat/completions`. Prueba la conexión antes de guardar. El primer modelo añadido se convierte en el predeterminado. También puede usarse para generar contenido, ofrecer sugerencias de auditoría y evaluar respuestas.

Para monitorear por API, configura el proveedor de la plataforma que te interesa y comprueba la compatibilidad de la búsqueda web con tu cuenta y modelo. Después, selecciona **API oficial con búsqueda web** al iniciar el monitoreo. Las pruebas de conexión y las capturas pueden consumir cuota. Consulta la [guía de configuración](config/README.md) y las [notas sobre integración de modelos](apps/workbench/docs/model-config.md).

### Captura en navegador

1. Instala [Chrome](https://www.google.com/chrome/) y la [extensión OpenCLI](https://chromewebstore.google.com/detail/opencli/ildkmabpimmkaediidaifkhjpohdnifk). Inicia sesión en los sitios de IA desde el perfil de Chrome que se usará para capturar las respuestas.
2. Instala desde la raíz del proyecto la versión de OpenCLI fijada en el repositorio.

   ```sh
   npm --prefix apps/workbench/src/web-sampling ci --ignore-scripts --no-audit --no-fund
   ```

   En Windows, usa `npm.cmd`. Algunas comprobaciones e informes requieren [Python 3.10 o posterior](https://www.python.org/downloads/).

3. Reinicia el espacio de trabajo. Abre **Monitoreo de IA → Capturas y respuestas** y pulsa **Comprobar navegador**. Si usas varios perfiles de Chrome, elige el adecuado en la configuración de monitoreo.
4. Haz una prueba con una pregunta y una plataforma. Comprueba que la respuesta aparece en el espacio de trabajo y que se muestran los enlaces a las fuentes si la plataforma los proporcionó.

La disponibilidad depende de la región, la cuenta y el estado del sitio. Google AI Overview, Dola y Copilot se capturan desde el navegador. Algunos flujos de acceso y captura aún requieren validación en Windows. Consulta la [guía de captura](apps/workbench/src/web-sampling/README.md).

## Borradores e integraciones

- **MediaSync.** Importa una carpeta Markdown desde **Publicaciones → Cola de publicación**. Conecta la extensión de Chrome mediante el token de CLI / MCP, vincula una cuenta con la marca y envía un artículo a borradores. Puedes comprobar la entrega en el historial. Guardar un borrador y publicarlo son acciones independientes. [Guía de MediaSync en inglés](docs/mediasync.en.md).
- **Asistentes locales.** En **Tareas**, elige Claude Code, OpenCode, Antigravity, TRAE, Kimi Code o WorkBuddy. Abre en el cliente el directorio de trabajo indicado y sigue las instrucciones de conexión. El cliente lee la cola local y devuelve los borradores. También puedes programar la redacción semanal y revisar los artículos antes de publicarlos. [Conexión de asistentes](apps/workbench/docs/local-executor.md) · [Redacción semanal](apps/workbench/docs/weekly-workbuddy.md).
- **Gestión de contenidos.** El planificador permite consultar el uso y los límites de los modelos. La biblioteca guarda imágenes JPEG y PNG con autorización y sugiere imágenes para los artículos. Puedes comparar borradores de prueba al editar plantillas y detectar posibles duplicados en la cola de publicación. [Descripción detallada en inglés](README.en.md#your-first-geo-workflow).

## Datos y copias de seguridad

La base de datos `v3.sqlite` se guarda de forma predeterminada en `apps/workbench/.local/`. Las credenciales de los modelos se guardan en `config/.models.local.json` o, en instalaciones anteriores, en `config/.env.local`. Antes de actualizar, detén el espacio de trabajo y guarda en privado la base de datos, las colas, los adjuntos, la configuración y los archivos de la base de conocimiento que necesites.

Desde la raíz del proyecto, crea una copia de la base de datos. Usa una ruta nueva al restaurar para preservar el archivo original.

```sh
node apps/workbench/src/maintenance.mjs backup apps/workbench/.local/v3.sqlite apps/workbench/.local/backups/geo-backup.sqlite
node apps/workbench/src/maintenance.mjs restore-new apps/workbench/.local/backups/geo-backup.sqlite apps/workbench/.local/restored.sqlite
```

Al actualizar el código, vuelve a instalar las dependencias y reinicia el espacio de trabajo. Si usas la captura en navegador, reinstala también las dependencias de ese módulo. Si cambias de equipo, revisa la configuración del asistente local y vuelve a vincular MediaSync. [Guía de mantenimiento y copias de seguridad](apps/workbench/README.md#备份恢复).

## Solución de problemas

| Problema | Qué comprobar |
| --- | --- |
| No se encuentra `node`, `npm` o `node:sqlite` | Instala Node.js 22.13 o posterior y abre la terminal de nuevo. En Windows, usa `npm.cmd` |
| No se abre la configuración inicial | Usa la dirección completa de un solo uso que muestra la terminal. Si la perdiste, reinicia el servicio para obtener otra |
| El puerto 8787 está ocupado | Comprueba si el espacio de trabajo ya está en marcha. Si lo ocupa otra aplicación, detén cualquier instancia anterior del espacio de trabajo e inicia el servicio en el puerto 8788 |
| Falla la conexión al modelo | Verifica la clave de API, la URL base, el identificador del modelo, la cuota y la conexión de red |
| Falla la captura en navegador | Comprueba el perfil de Chrome, la extensión, la CLI de OpenCLI y la sesión en el sitio. Vuelve a probar con una sola plataforma |
| No aparece el borrador o hay una tarea pendiente | Revisa la conexión de MediaSync, la sesión de la cuenta o el escaneo de la cola por el asistente local. Consulta la [guía de diagnóstico de MediaSync](docs/mediasync.en.md#troubleshooting) |

Para usar el puerto 8788 en macOS ejecuta `GEO_PORT=8788 npm run local`. En PowerShell, ejecuta `$env:GEO_PORT = "8788"` y luego `npm.cmd run local`. Abre la dirección que muestra la terminal. Para restaurar el valor predeterminado en la sesión actual de PowerShell, ejecuta `Remove-Item Env:GEO_PORT`.

## Cómo contribuir

**Las plataformas de IA cambian cada semana, pero los equipos pequeños y los expertos independientes merecen seguir siendo visibles.** 🐙

Las herramientas cerradas no tienen motivos para mantener este terreno abierto y gratuito; la comunidad de código abierto sí. Programes o no, tu aporte marca la diferencia:

- **Dale una estrella (Star) ⭐** al repositorio para que más creadores y equipos pequeños descubran a nuestro pulpo de código abierto 🐙 y una alternativa transparente.
- **Comparte pruebas reales**, sobre todo en Windows, accesos regionales o cambios en los sitios de IA.
- **Envía pull requests** con correcciones, mejoras, documentación o traducciones.

<p>
  <a href="https://github.com/martin-lotus/OpenGEO/stargazers"><img src="https://img.shields.io/github/stars/martin-lotus/OpenGEO?style=social" alt="Star OpenGEO" /></a>
  &nbsp;
  <a href="https://github.com/martin-lotus/OpenGEO/fork"><img src="https://img.shields.io/github/forks/martin-lotus/OpenGEO?style=social" alt="Fork OpenGEO" /></a>
  &nbsp;
  <a href="https://github.com/martin-lotus/OpenGEO/issues"><img src="https://img.shields.io/github/issues/martin-lotus/OpenGEO?style=social" alt="Open Issues" /></a>
</p>

Guía rápida para contribuir:

- Si encuentras un error, repórtalo en GitHub Issues. Incluye el sistema operativo, la versión de Node.js, el idioma de la interfaz, los pasos para reproducirlo y el resultado esperado y el observado. Elimina los datos privados y las claves de los registros y capturas.
- Para proponer un cambio importante, puedes abrir un hilo en GitHub Issues y comentar la idea antes de implementarla.
- En la pull request, explica qué cambiaste y cómo lo comprobaste. Si modifica la interfaz o una traducción, indica las pantallas afectadas.

Una vez instaladas las dependencias, ejecuta las comprobaciones desde la raíz del proyecto.

```sh
npm test
```

En Windows, usa `npm.cmd test`. Para las pruebas de captura en navegador, instala también las dependencias de ese módulo. [Desarrollo y mantenimiento](apps/workbench/README.md) · [Guía de interfaz](docs/uiux-redesign/workbench-ui.md) · [Estructura del repositorio](docs/directory-structure.md). Estos documentos están principalmente en chino.

## Contacto

Para consultas, comentarios o colaboración, escribe a: [ant68451271@gmail.com](mailto:ant68451271@gmail.com).

## Licencia

[Apache License 2.0](LICENSE).

## Patrocinador

Este proyecto cuenta con el apoyo de **果冻科技 (Jellytech)**.

## Agradecimientos especiales

姚金刚, 光头牛哥, 余俊
