# AF Studio · Ajustes y compatibilidad

**F10** abre las preferencias. En **OPTIONS → Audio settings** puedes elegir el búfer. Usa **Probar salida** para escuchar un tono y consultar el tamaño que ha aceptado el motor. **Aplicar** conserva los cambios en el perfil local. **Esc** descarta los ajustes en curso. Una copia creada manualmente en Archivos se escribe en el momento.

La comparación se organiza por familias de la [configuración de Image-Line](https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/envsettings.htm). La documentación en línea evoluciona y puede diferir de una instalación concreta de FL Studio 25. [Manual.md](Manual.md) documenta el barrido automático. [Atajos.md](Atajos.md) detalla cada entrada de la tabla principal de teclado y ratón. Esta relación resume las opciones de escritorio y los límites actuales. No acredita equivalencia de todos los menús o plugins.

## Audio

| Control | Qué hace en AF Studio |
|---|---|
| Entrada | Elige el micrófono predeterminado u otro de los que Windows expone a WebView2. La detección abre la entrada brevemente con permiso y la cierra. La captura es mono. |
| Salida | Selecciona la salida si el motor permite cambiarla. Con un dispositivo incompatible se muestra el error. |
| Frecuencia | 44,1, 48, 88,2 o 96 kHz para escucha y captura. El render WAV sigue a 44,1 kHz, estéreo de 16 bits. |
| Búfer solicitado | 128, 256, 512, 1024, 2048 o 4096 muestras. Se solicita al motor de audio. Los efectos de Rust y los módulos externos procesan bloques internos de 128 muestras. |
| Bloque de grabación | Los mismos seis tamaños, independientes del de salida. Define el envío de audio del procesador al editor. |
| Medición | El objetivo es muestras divididas por frecuencia. El tamaño efectivo proviene de Web Audio cuando se publica. Base y salida son estimaciones independientes de duración del bloque. No se mide la ida y vuelta del micrófono. |
| Compensación | Automática y corrección manual entre −500 y 500 ms. Mueve las tomas posteriores. |
| Voz | Controles de ganancia automática, reducción de ruido y cancelación de eco sujetos al dispositivo. |
| Máster | Compresor opcional en escucha y mezcla. |

Para grabar prueba **128 o 256** muestras. Ante chasquidos, comprueba el sonido con **512** y congela pistas con efectos. [Web Audio](https://developer.mozilla.org/en-US/docs/Web/API/AudioContext/AudioContext) permite solicitar una duración y un tamaño de renderizado. El controlador físico mantiene sus propios ajustes.

Faltan el [panel nativo ASIO](https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/envsettings_asio4all.htm), la monitorización de entrada, selección de reloj, asignación de entradas y salidas por inserto, contador de pérdidas, modos de seguridad y sobrecarga, ajuste de profundidad del controlador, triple búfer, interpoladores seleccionables, sincronía externa, selección de hilos, suspensión automática de efectos y rutas independientes de preescucha y metrónomo. Véase [Audio](https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/envsettings_audio.htm).

## Preferencias y proyecto

| Familia de referencia | Disponible | Pendiente o diferente |
|---|---|---|
| [MIDI](https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/envsettings_midi.htm) | Detección manual de entradas, dispositivo, canal 1–16 o todos, escritura de notas, teclado del PC, octava 2–6, intensidad y entrada por pasos. | Depende de Web MIDI y permisos. Sin salida física MIDI, scripts de controlador, curvas configurables, reloj, enlace a mandos, control remoto o mandos de juego. |
| [General](https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/envsettings_general.htm) | Inicio en la demo o en blanco, nomenclatura inglesa, latina o alemana, nombres de notas, 1–100 pasos de historial, deshacer alternativo, seguimiento del cursor, foco por puntero, volumen de preescucha. | Falta reasignar teclas, guardar perfiles de atajos, configurar gestos con lápiz y táctiles, cambiar idioma global, escala por plugin, gestión avanzada de ventanas, caché y opciones de rendimiento del sistema. |
| [Archivos](https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/envsettings_files.htm) | Copias completas locales bajo demanda o cada 1, 5, 10 o 15 minutos con cambios y transporte detenido. Máximo de 1 a 10 compartido. Recuperar marca la sesión como editada. Se guardan favoritos del Browser. | Desactivado de inicio. El historial de copias es independiente del historial de archivos de Windows. Sin nube, rutas de búsqueda de plugins, exploración VST, editor externo o directorios de proyecto configurables. |
| [Temas](https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/envsettings_themes.htm) | AF · Tinta y Clásico. Acento, colores de pasos, niveles y ondas resaltadas, escala de interfaz, contraste, visibilidad de información y niveles, restauración de Tinta. | Faltan comparación A/B, tema claro, paletas por componente y paquetes de terceros. |
| [Proyecto](https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/songsettings_settings.htm) | Tempo 40–240 BPM, duración y número de pistas. El formato local integra el audio. | Compás fijo de 4/4. Sin PPQ de sesión configurable, automatización de compás, ley panorámica elegible ni carpetas relativas. |
| [Información](https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/songsettings_songinfo.htm) | Título, autor y notas almacenados en el proyecto. | Sin género, enlace, contador de horas ni presentación inicial de la ficha. |
| [Transporte](https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/menu_options.htm) | Metrónomo, nivel, cuenta previa de cero a dos compases, bucle, marcadores, rejilla y modos de patrón y canción. | No hay grabación de automatización ni disparo sincronizado desde hardware. |
| [Mixer](https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/mixer.htm) | Tamaño de tiras, visibilidad de propiedades, edición de efectos, panorámica, pista de grabación, selección y mezcla de pistas, congelación. | Sin buses de envío configurables, compensación de retardo de plugins declarada por el plugin, VST3, CLAP ni editores externos. |
| [Piano roll](https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/pianoroll.htm) | Edición de 16 pasos por canal, intensidad, microdesplazamiento, silencio, fantasmas y panel de eventos integrado. | Una nota por paso, edición visual de Do3 a Do5, longitud fija. Al importar MIDI se toma el primer compás y la nota más intensa en cada paso. No hay un editor general de automatizaciones. |
| [Cuenta](https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/envsettings_account.htm) y [licencia](https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/envsettings_about.htm) | Uso local de AF Studio. | Los servicios de cuenta, compra, desbloqueo, biblioteca y suscripción de Image-Line son propios de aquel producto. |

## Gestos de edición

En Playlist mantén **Alt izquierdo** mientras arrastras un clip o un borde. Para cortar entre dos líneas, pulsa **C** y haz clic con **Alt**. **Alt derecho** tiene funciones distintas. **Mayús derecho** permite cortar sin cambiar de herramienta. **Mayús + F** muestra los controles de entrada, salida y nivel del clip. **Mayús + S** activa el deslizamiento del contenido.

El foco cambia al pasar el ratón por una ventana, salvo que lo desactives en General. **Ctrl + T** añade un marcador sobre la Playlist y alterna el teclado musical fuera de ella. Los campos de texto conservan las teclas de edición de texto. Con el teclado musical activo las letras se destinan al instrumento. Pulsa **Mayús** con la letra de una herramienta para usarla en la Playlist.
