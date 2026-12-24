Hoja de ruta de GIHTS Studio

«Las fases son puertas de calidad, no fechas prometidas.»

Estado general

- [x] Fork de Lyricistant creado.
- [x] Workflow básico de verificación agregado.
- [x] Primera auditoría de arquitectura.
- [x] Identificación del cuaderno y del almacenamiento móvil.
- [ ] Auditoría de fase 0 cerrada.
- [ ] Implementación de GIHTS Studio iniciada.

Fase 0 — Auditoría y línea base

Objetivo: conocer el comportamiento real del fork antes de modificar código.

- [x] Confirmar versión, licencia y gestor de paquetes.
- [x] Identificar compilación y pruebas Gulp.
- [x] Confirmar que existe el cuaderno de letras.
- [x] Confirmar almacenamiento persistente nativo.
- [x] Detectar que la web utiliza "UnsupportedLyricsStorage".
- [x] Confirmar CodeMirror como editor.
- [x] Detectar que el motor de rimas no cubre español mexicano.
- [ ] Revisar configuración completa de plataformas.
- [ ] Ejecutar compilación web.
- [ ] Ejecutar pruebas unitarias.
- [ ] Ejecutar pruebas de interfaz web.
- [ ] Verificar CI heredado en el fork.
- [ ] Documentar fallos preexistentes.

Criterio de salida: compilación y pruebas ejecutadas, con fallos conocidos documentados.

Fase 1 — Persistencia web

Objetivo: guardar letras de forma persistente en el navegador.

- [ ] Revisar el contrato "LyricsStorage".
- [ ] Diseñar adaptador IndexedDB.
- [ ] Probar creación, lectura, actualización y borrado.
- [ ] Probar cierres inesperados y datos corruptos.
- [ ] Activar el cuaderno web tras superar las pruebas.
- [ ] Verificar importación y exportación ".lyrics".

Criterio de salida: las letras sobreviven al cierre y reapertura del navegador.

Fase 2 — Proyectos y canciones

- [ ] Mapear el modelo existente.
- [ ] Definir migraciones y versión de esquema.
- [ ] Implementar proyectos.
- [ ] Implementar canciones.
- [ ] Implementar secciones.
- [ ] Asociar notas e ideas.
- [ ] Probar migración, importación y exportación.

Criterio de salida: proyectos y canciones pueden organizarse y recuperarse sin pérdida.

Fase 3 — Editor de composición

- [ ] Definir secciones configurables.
- [ ] Mejorar navegación entre secciones.
- [ ] Añadir notas y marcadores.
- [ ] Implementar versiones recuperables.
- [ ] Comparar versiones.
- [ ] Recuperar versiones anteriores.
- [ ] Probar edición prolongada.

Criterio de salida: escribir una canción completa, organizarla y recuperar versiones.

Fase 4 — Interacción gestual

- [ ] Definir zonas y prioridades de gestos.
- [ ] Implementar panel izquierdo.
- [ ] Implementar panel derecho.
- [ ] Implementar panel inferior.
- [ ] Implementar menú radial.
- [ ] Implementar herramientas contextuales.
- [ ] Añadir alternativas accesibles.
- [ ] Probar teclado, selección y scroll Android.
- [ ] Crear tutorial de gestos.

Criterio de salida: las herramientas funcionan sin interferir con la escritura.

Fase 5 — Análisis de español mexicano

- [ ] Crear corpus de pruebas.
- [ ] Implementar tokenizador.
- [ ] Implementar silabificación y métrica.
- [ ] Implementar rimas.
- [ ] Detectar repeticiones.
- [ ] Clasificar diagnósticos.
- [ ] Reconocer regionalismos y coloquialismos.
- [ ] Añadir reglas editoriales personales.
- [ ] Presentar sugerencias explicadas y no destructivas.

Criterio de salida: distinguir errores objetivos, variantes válidas y sugerencias subjetivas.

Fase 6 — Método creativo

- [ ] Crear tareas por proyecto y canción.
- [ ] Guardar fragmentos favoritos.
- [ ] Conservar descartes recuperables.
- [ ] Detectar proyectos sin actividad.
- [ ] Registrar decisiones editoriales.
- [ ] Crear flujo de revisión y cierre.
- [ ] Mostrar pendientes y progreso.

Criterio de salida: poder retomar un proyecto con su contexto y tareas conservados.

Fase 7 — Asistente de IA

- [ ] Definir solicitudes y respuestas estructuradas.
- [ ] Diseñar backend seguro.
- [ ] Mostrar el contenido que se enviará.
- [ ] Aplicar reglas editoriales.
- [ ] Separar propuestas del texto original.
- [ ] Probar errores de red y respuestas inválidas.

Criterio de salida: IA opcional, transparente y sin cambios automáticos.

Fase 8 — PWA y Android

- [ ] Revisar manifest e iconos.
- [ ] Implementar Service Worker.
- [ ] Definir caché y actualizaciones.
- [ ] Probar funcionamiento offline.
- [ ] Probar instalación Android.
- [ ] Probar compilación nativa.
- [ ] Documentar distribución y recuperación.

Criterio de salida: instalación y funcionamiento estables en los escenarios documentados.

Fase 9 — Motor de audio

- [ ] Definir requisitos de grabación y reproducción.
- [ ] Evaluar bibliotecas compatibles.
- [ ] Diseñar almacenamiento de audio.
- [ ] Probar latencia y permisos.
- [ ] Integrar audio con proyectos y canciones.

Criterio de salida: audio estable sin comprometer el editor.

Reglas de trabajo

1. No modificar varias capas a la vez sin necesidad.
2. No reemplazar sistemas existentes antes de auditarlos.
3. Cada cambio debe incluir pruebas.
4. Los cambios que afecten letras deben tener recuperación.
5. No subir secretos ni datos personales.
6. Un check verde solo acredita lo que realmente ejecuta el workflow.
7. La prioridad es escribir y conservar el contenido.

Próximo paso

Cerrar fase 0: revisar los proveedores de plataforma y ejecutar compilación y pruebas base. Después se diseñará el almacenamiento web con evidencia suficiente.
