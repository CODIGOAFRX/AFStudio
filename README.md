# AF Studio

Una alternativa de código abierto a FL Studio para Windows x64. Después de años trabajando con FL Studio, quería poder grabar una voz sobre una base, editarla con los atajos que ya conozco y mezclar las pistas desde mi propio programa.

[Descargar el instalador de Windows](https://github.com/CODIGOAFRX/AFStudio/releases/download/v0.1.0/AFStudio-0.1.0-x64.msi) · [Ver la demo y las capturas](https://www.pedrogomez.dev/proyecto/af-studio/) · [Guía de uso](Guia.txt)

![Sesión Medianoche en AF Studio](AFStudio-vista.png)

## Primeros pasos

1. Instala el MSI o extrae el [ZIP portátil](https://github.com/CODIGOAFRX/AFStudio/releases/download/v0.1.0/AFStudio-Windows-x64.zip) y abre `AFStudio.exe`. Se necesita Windows x64, .NET Framework 4.6.2 o posterior y el entorno de ejecución Microsoft Edge WebView2.
2. Pulsa Espacio para escuchar la sesión de ejemplo, Medianoche. F10 abre la configuración de dispositivos, búfer y temas.
3. Para grabar, selecciona una pista de voz, conecta los auriculares y pulsa R. Ctrl + S guarda un proyecto `.afstudio` con su audio. Ctrl + R exporta la mezcla a WAV.

La versión 0.1.0 es preliminar y el instalador se distribuye sin firma digital. El proyecto es independiente de Image-Line. Tiene formato de sesión propio, con efectos WASM y captura mono. No abre proyectos FLP ni carga plugins VST3 o CLAP. El tamaño de búfer físico depende del dispositivo.

## Preferencias y teclado

F1 abre el buscador de atajos. F10 abre los ajustes. El tema AF · Tinta conserva la distribución del escritorio. Consulta [Configuraciones](Configuraciones.md), [Atajos](Atajos.md) y el [índice contrastado](Manual.md). La lista de atajos se genera con `node audit.cjs` y `node catalog.cjs` a partir de copias locales de la [tabla de Image-Line](https://www.image-line.com/fl-studio-learning/fl-studio-online-manual/html/basics_shortcuts.htm) en `build/keyboard.html` y de su índice de búsqueda en `build/manual-index.js`. Estos archivos de referencia externos no se redistribuyen y son opcionales para compilar. El paquete portátil solo requiere los recursos locales.

El parámetro de búfer solicita el tamaño de renderizado de Web Audio cuando el motor lo admite. La frecuencia y el tamaño de grabación son independientes de la exportación WAV. El modo de copia automática usa IndexedDB en el perfil local, con un máximo compartido entre proyectos. Se activa expresamente desde Archivos.

## Diseño

El ejecutable WinForms carga la interfaz local en WebView2 y gestiona los permisos del micrófono, la confirmación de cierre y el diálogo de guardado. Las pistas y tomas residen en RAM. Web Audio programa las fuentes, panoramas, niveles y compresión del máster. El procesamiento de canal utiliza Rust compilado a WebAssembly con SIMD en un AudioWorklet. La interfaz se ejecuta en otro hilo. El procesador reserva los búferes al crear cada instancia.

Los efectos se ejecutan en serie por canal. No hay un planificador propio para repartir plugins entre núcleos. Cada pista congelada reproduce su búfer estéreo sin ejecutar el procesador de canal. La congelación se mantiene durante la sesión y no sustituye al audio guardado. La compensación mueve el comienzo de la toma usando una estimación del retardo y la corrección del usuario. No reduce la latencia física ni habilita monitorización en directo.

El archivo de proyecto lleva la firma AFS1, longitud de cabecera u32 little-endian, JSON UTF-8 y canales PCM float32 consecutivos. Los proyectos no incrustan ejecutables. Los módulos externos se vuelven a vincular con su huella SHA-256 cuando el usuario decide cargarlos manualmente.

## Compilación y pruebas

Con PowerShell 7 en Windows x64, instala el destino de Rust y compila desde esta carpeta. El script usa rustc desde la carpeta .cargo del usuario y csc de .NET Framework. Descarga el SDK WebView2 desde NuGet si no se ha extraído en build/webview.

```powershell
rustup target add wasm32-unknown-unknown
./build.ps1
./installer.ps1
./smoke.ps1
node bench.cjs
```

La prueba nativa de WebView2 usa una copia instrumentada, su propio perfil y un destino de descarga automático en build/smoke. Comprueba el renderizado del proyecto y la descarga de un WAV estéreo. La prueba `node test.cjs` necesita Chrome y playwright-core disponible en la resolución de módulos de Node. Usa una entrada de micrófono artificial, carga el plugin de ejemplo y comprueba la congelación, importación, edición, deshacer, rehacer, serialización y exportación. La prueba del procesador se ejecuta con `rustc --test dsp.rs -o build/test.exe` y `./build/test.exe`.

## Plugins

[plugin.rs](plugin.rs) muestra la interfaz mínima. Módulo WebAssembly sin importaciones, con exportaciones memory, audio() y process(amount: f32, sample_rate: f32). audio() devuelve un desplazamiento en bytes alineado a cuatro para 256 float32 contiguos. El primer bloque de 128 muestras es el canal izquierdo, el segundo es el derecho. process recibe una intensidad entre cero y uno y modifica las muestras en el mismo búfer. La intensidad cero omite el módulo. No se debe cambiar la memoria ni bloquear el procesamiento. No hay aislamiento de fallos o control de tiempo de ejecución por plugin. Usa módulos de confianza.

## Medición local del 13 de diciembre de 2026

Prueba sintética con Node 26.13.1 en este equipo de ocho procesadores lógicos, bloques estéreo de 128 muestras, 48 kHz y 2,667 ms disponibles por bloque. Se ejecuta el mismo método process de rack.js con los binarios de la distribución. Hay 300 bloques de calentamiento y 3.000 medidos por escenario. La carga mixta incluye siete efectos de Rust y una instancia de Amplitud por pista. La última fila repite ocho veces el plugin de ejemplo por pista. Cada instancia tiene estado propio.

| Pistas | Efectos totales | Mediana | Percentil 99 | Máximo | Bloques fuera de plazo |
|---:|---:|---:|---:|---:|---:|
| 8 | 64 | 0,142 ms | 0,394 ms | 2,858 ms | 1 |
| 16 | 128 | 0,287 ms | 0,611 ms | 1,555 ms | 0 |
| 32 | 256 | 0,614 ms | 1,354 ms | 5,705 ms | 5 |
| 64 | 512 | 1,218 ms | 3,326 ms | 46,001 ms | 44 |
| 32 | 256 de Amplitud | 0,166 ms | 0,592 ms | 1,008 ms | 0 |

La carga del sistema varía entre ejecuciones. La prueba excluye los controladores, la entrada y salida de audio, la interfaz y la suma del máster. No establece una capacidad garantizada de plugins, la latencia de ida y vuelta ni una ventaja frente a FL Studio. Una comparación válida necesitaría el mismo material, los mismos efectos y controladores, búfer, frecuencia de muestreo y mediciones de cortes y uso de CPU en ambos programas. Esta versión carece de ASIO y VST3.

## Límites

El programa es una versión preliminar sin firma digital. El motor de audio depende de WebView2. Se han verificado el renderizado y la descarga en Windows y los flujos de edición con entrada simulada. Quedan por medir la sincronización con micrófono físico y las sesiones largas. Las pistas y la exportación se almacenan enteras en memoria. Guarda copias del proyecto con frecuencia.

## Distribución y licencia

El script de instalación descarga WiX 3.14.1 en la carpeta local de trabajo y crea el MSI en `build/`. El instalador añade un acceso al menú Inicio del usuario. La versión portátil se genera con `build.ps1`.

El código de AF Studio se distribuye bajo [licencia MIT](LICENSE). Cuprum e Inter conservan sus [licencias](studio/OFL-Cuprum.txt) [OFL](studio/OFL-inter.txt). Los binarios del SDK de WebView2 conservan la licencia y los avisos de Microsoft incluidos en la distribución.

