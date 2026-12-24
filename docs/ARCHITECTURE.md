Arquitectura de GIHTS Studio

«Documento de trabajo. Separa las capacidades comprobadas del código original de las funciones que se desarrollarán.»

1. Objetivo

GIHTS Studio evolucionará a partir del fork de Lyricistant para convertirse en un entorno de composición musical centrado en escritura, organización de proyectos y revisión de letras.

La pantalla principal será una hoja de escritura limpia. Las herramientas aparecerán bajo demanda mediante gestos, paneles y menús contextuales.

Prioridades:

1. Escritura y edición de letras.
2. Organización de proyectos, canciones y secciones.
3. Guardado persistente, historial y recuperación.
4. Análisis lingüístico para español mexicano.
5. Método de trabajo y rescate de proyectos abandonados.
6. Asistencia de IA opcional.
7. Motor de audio en una fase posterior.

2. Arquitectura existente

El proyecto original utiliza:

- TypeScript.
- React.
- CodeMirror.
- Webpack.
- Gulp.
- Capacitor para aplicaciones móviles.

La gestión de dependencias se realiza desde el "package.json" raíz.

Componentes comprobados

- Renderer: interfaz React y editor CodeMirror.
- Common platform: lógica compartida y administradores.
- Notebook: "NotebookManager", "LyricsNotebook" y "LyricsStorage".
- Formato: archivos ".lyrics".
- Android/iOS: "MobileLyricsStorage", mediante Capacitor Filesystem.
- Web: actualmente registra "UnsupportedLyricsStorage".
- Compilación: existen tareas Gulp para web y móvil.
- Pruebas: existen tareas unitarias y de interfaz.
- Rimas: el motor existente utiliza recursos orientados al inglés y no es suficiente para español mexicano.

La existencia de tareas de compilación no demuestra que el fork compile correctamente. Se necesitan ejecuciones y pruebas.

3. Arquitectura objetivo

3.1 Interfaz

- Diseño mobile-first.
- Hoja de escritura como pantalla inicial.
- Herramientas ocultas hasta que el usuario las solicite.
- Panel izquierdo para proyectos.
- Panel derecho para herramientas de escritura.
- Panel inferior para funciones generales.
- Pulsación prolongada para acciones contextuales.
- Menús radiales y paneles deslizables.

Los gestos serán configurables y no deberán interferir con el teclado Android, la selección de texto, el desplazamiento ni la navegación del sistema.

Toda función importante deberá contar con una alternativa accesible.

3.2 Editor musical

Reutilizar CodeMirror y el editor actual.

Funciones objetivo:

- Canciones y secciones configurables.
- Intro, verso, pre-coro, coro, puente y outro.
- Notas e ideas asociadas a fragmentos.
- Marcadores.
- Versiones recuperables.
- Comparación entre versiones.
- Fragmentos favoritos y reutilizables.

3.3 Núcleo de proyectos

Modelo lógico objetivo:

- "Project": proyecto musical.
- "Song": canción.
- "Section": sección de una canción.
- "Version": versión recuperable.
- "Fragment": fragmento o idea reutilizable.
- "Task": tarea pendiente.
- "Reference": referencia o inspiración.
- "EditorialRule": regla editorial personal.
- "Diagnostic": observación de un analizador.

Este modelo debe adaptarse al código existente. No se crearán estructuras duplicadas sin revisar primero el modelo original.

3.4 Análisis de español mexicano

El motor será independiente de la interfaz y tendrá pruebas propias.

Debe distinguir:

1. Error objetivo.
2. Variante regional o coloquial válida.
3. Elección artística.
4. Sugerencia opcional.

Áreas:

- Tokenización.
- Silabificación.
- Métrica aproximada.
- Rimas consonantes y asonantes.
- Familias fonéticas.
- Repeticiones.
- Coherencia de referencias.
- Cadencia y fluidez como heurísticas.
- Reglas editoriales personales.

No se corregirán automáticamente mexicanismos, regionalismos ni expresiones urbanas válidas.

Las sugerencias explicarán el motivo y nunca reemplazarán el texto sin autorización.

3.5 Persistencia

- Mantener compatibilidad con ".lyrics".
- Evaluar IndexedDB para almacenamiento web.
- Mantener Capacitor Filesystem para almacenamiento nativo mientras las pruebas lo respalden.
- Definir exportación e importación versionadas.
- Probar guardado, recuperación y migraciones.
- No sustituir el almacenamiento existente sin una migración probada.

3.6 Inteligencia artificial

- Uso opcional y bajo acción explícita.
- Letras locales por defecto.
- Mostrar qué contenido se enviará antes de una solicitud remota.
- Claves API exclusivamente en backend seguro.
- Nunca almacenar secretos en frontend ni en Git.
- La IA propondrá cambios; el usuario decidirá cuáles aplicar.

3.7 Audio futuro

El motor de audio queda fuera de las primeras fases.

Solo se integrará después de estabilizar proyectos, escritura, persistencia, historial y análisis.

4. Principios técnicos

- Cambios pequeños y revisables.
- Reutilizar la arquitectura original.
- Mantener TypeScript y las convenciones existentes.
- Separar lógica de dominio, interfaz y plataformas.
- Priorizar funcionamiento local.
- Probar los cambios en los entornos afectados.
- Documentar decisiones que afecten datos y compatibilidad.

5. Seguridad y privacidad

- No subir contraseñas, tokens, claves privadas ni archivos ".env".
- No exponer credenciales en el bundle del navegador.
- No enviar letras a servicios externos sin consentimiento explícito.
- Proteger operaciones de borrado.
- Probar importaciones y migraciones con copias de datos.
- No introducir sincronización sin definir privacidad y resolución de conflictos.

6. Licencia

El repositorio base declara GPL-3.0-or-later.

Antes de distribuir versiones modificadas, revisar las obligaciones de la licencia, conservar avisos y documentar modificaciones y procedencia de componentes de terceros.

7. Criterios de aceptación

Una función se considerará implementada cuando:

- El código esté integrado.
- Existan pruebas apropiadas.
- Se haya probado en los entornos afectados.
- Los datos sobrevivan al cierre y reapertura cuando corresponda.
- Exista una ruta de recuperación para el contenido del usuario.
- No se haya roto la edición básica ni la compatibilidad existente.
