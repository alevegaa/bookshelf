# BookShelf

Biblioteca electrónica personal para Windows y macOS. Los libros y las anotaciones se guardan en tu equipo.

## Descargar BookShelf

Abre la [última versión de BookShelf](https://github.com/alevegaa/bookshelf/releases/latest) y elige el archivo correspondiente en **Assets**. No necesitas instalar Node.js ni Git.

| Equipo | Archivo |
| --- | --- |
| Windows de 64 bits | `BookShelf.Setup.X.Y.Z.exe` |
| Mac con chip de Apple (serie M) | `BookShelf-X.Y.Z-mac-arm64.dmg` |
| Mac con procesador Intel | `BookShelf-X.Y.Z-mac-x64.dmg` |

En **Windows**, ejecuta el instalador. Si ya tienes BookShelf, puedes conservar tu biblioteca o iniciar una instalación limpia. Windows puede mostrar una advertencia porque el instalador no tiene firma digital.

En **macOS**, abre el menú Apple y selecciona **Acerca de este Mac** para identificar el chip o el procesador. Abre el archivo `.dmg`, arrastra **BookShelf** a **Aplicaciones** y expulsa la imagen de disco. Abre la app desde **Aplicaciones**. Para actualizar, cierra BookShelf y sustituye la aplicación por la versión nueva. Las actualizaciones automáticas solo están disponibles en Windows.

Los paquetes de Mac llevan una firma local, sin Developer ID ni notarización de Apple. Si macOS bloquea la apertura, consulta la [guía de seguridad de Apple](https://support.apple.com/es-es/guide/mac-help/-mh40616/mac). Junto a cada imagen de disco hay un archivo `.dmg.sha256` para comprobar la integridad de la descarga.

## Actualizaciones en Windows desde la versión 1.1.0

Si usas la 1.0.0, instala la nueva versión manualmente una vez y elige conservar los datos. En **Configuración → Actualizaciones**, BookShelf busca y descarga versiones estables al arrancar y cada seis horas. Puedes desactivar esta opción y usar **Buscar actualizaciones** cuando quieras. Al terminar la descarga, pulsa **Instalar y reiniciar** o sigue leyendo y hazlo después. Las actualizaciones desde la aplicación conservan la biblioteca y los ajustes.

Las actualizaciones se descargan directamente desde la publicación pública de BookShelf. A partir de la versión 1.1.1, la aplicación elimina al iniciarse la credencial local que pudiera haber guardado la 1.1.0. Si en la 1.1.0 falla la búsqueda con una credencial antigua, pulsa **Olvidar acceso** y vuelve a buscar actualizaciones.

Para distribuir una actualización, aumenta la versión de `package.json` y `package-lock.json`, compila el instalador de Windows y publica una versión estable de GitHub marcada como última, con etiqueta `vX.Y.Z`, instalador `BookShelf.Setup.X.Y.Z.exe` y `SHA256.txt`. El actualizador verifica el tamaño y el SHA256 que GitHub proporciona para el archivo. Reemplazar el instalador sin aumentar la versión no activa una actualización.

## Perfil y estantería en la versión 1.11.0

- Abre **Mi perfil** al pie de la barra lateral. Desde **Editar perfil** elige tu nombre, una foto o tus iniciales y un fondo para Inicio y la biblioteca. Puedes subir imágenes JPG, PNG o WebP de hasta 12 MB y ajustar la intensidad del fondo. La copia de seguridad incluye el perfil y las imágenes.
- El corazón de cada libro lo añade a tu vitrina. Pulsa una portada para leer. Puedes destacar hasta tres logros en el orden que elijas. Si dejas la selección vacía, la vitrina se completa automáticamente.
- Cada minuto de lectura registrado suma **1 XP**. Empiezas en el nivel 1 y subes un nivel cada 100 XP. Se reconoce el tiempo de tu historial anterior, también el de libros en la papelera. Borrar libros conserva los puntos. El estudio y la práctica se contabilizan aparte.
- Consigue seis insignias al acumular 10, 60, 300, 900, 3000 y 6000 XP. Aplica temas desde el perfil o desde **Configuración → Apariencia**. Desbloqueas **Ámbar** con tu primer libro terminado, **Laguna** al leer tres horas en un día y **Nebulosa** al terminar diez libros distintos.
- En **Todos los libros** o en una colección, elige **Estantería** junto a Cuadrícula y Lista. Se mantienen los filtros y el orden. La aplicación recuerda la vista y el tema en este equipo.

## Organización de la biblioteca en la versión 1.10.0

Abre **Organizar** en la barra lateral.

- **Sagas y tomos** agrupa títulos a partir de los metadatos de serie disponibles en el EPUB y de nombres como `Bruma 01`, `Bruma Vol. 03` o `Bruma - Tomo 5`. El lápiz permite corregir el tomo, cambiar el orden de lectura sin renumerar la colección o excluir un libro. Usa **Asignar libro** para las obras sin numeración.
- Los números ausentes se calculan desde el 1 hasta el mayor tomo detectado. Si sabes cuántos tomos se publicaron, escribe la cifra en **Total de tomos** y guarda. Pulsa el corazón de un hueco para añadirlo a **Lista de deseos**. También puedes anotar un título y su autor directamente en la lista.
- En **Detalles → Mover a la papelera**, BookShelf guarda la ficha y los archivos internos. Desde **Papelera** puedes restaurar el progreso, las anotaciones, el historial y las colecciones que sigan existiendo. El borrado definitivo requiere otra confirmación. Las copias de seguridad incluyen la papelera y la lista de deseos.
- En **Carpetas**, selecciona las carpetas que quieras supervisar en este equipo. BookShelf revisa el primer nivel al abrirse y cada 30 segundos. Incluye los archivos existentes la primera vez. Elige cuáles importar o ignorar. Dejar de supervisar una carpeta conserva todos los libros importados. Los permisos de carpetas no viajan en la copia de seguridad.

**Nuevos formatos.** Importa TXT, FB2, MOBI y AZW3 sin DRM desde **Añadir libros** o desde **Carpetas**. Se genera una copia EPUB local para leer, subrayar, buscar y estudiar. La ficha y los filtros conservan el formato de origen. Se priorizan el texto, los títulos de sección y las imágenes compatibles. La maquetación avanzada, las portadas, los enlaces y algunas imágenes pueden variar o faltar. La entrada y la copia convertida tienen un límite de 100 MB cada una. Conserva los originales para poder reutilizar su diseño.

## Mejoras de lectura en la versión 1.9.0

### Ritmo y tiempo restante

En la barra inferior del lector, pulsa **Tu ritmo de lectura** para ver cómo se calcula. Al avanzar, BookShelf mide las palabras visibles y el tiempo activo de las páginas que acabas de leer. Ignora los saltos rápidos, el tiempo en segundo plano, la narración y el estudio. Las primeras estimaciones usan tu ritmo en otros libros cuando está disponible. Si aún no hay datos, lee una página y avanza.

- **EPUB** estima el tiempo hasta el final del libro y del capítulo según las palabras restantes desde la posición visible. El recuento del libro se completa en segundo plano. Los capítulos se delimitan con las secciones del EPUB y los enlaces del índice.
- **PDF** muestra las palabras por minuto (ppm) cuando hay texto. Estima la duración por página y muestra el tiempo de capítulo cuando hay un índice con destinos de página.
- **CBR y CBZ** usan segundos por página para estimar la duración del cómic. Cada formato conserva su propia media de tiempo por página.

### Ambiente y movimiento

Pulsa **Ambiente** y elige lluvia, chimenea, cafetería o bosque. Los sonidos se generan en el equipo, se pausan en los descansos y se detienen al cerrar el libro. Se recuerda el volumen. En **Paso de página** puedes elegir papel, deslizamiento o ningún efecto, y activar el sonido de papel. El desplazamiento continuo y el ajuste de movimiento reducido desactivan la animación.

### Historial y relecturas

Abre **Estadísticas → Historial** y elige el año. Filtra por título o autor y pulsa un libro para ver sus fechas. En **Detalles → Historial de lecturas** puedes registrar fechas anteriores, corregir registros o pulsar **Empezar relectura** en un libro terminado. La relectura comienza al principio y conserva las notas, las fechas anteriores y la posición de estudio. Cada finalización con fecha suma una lectura al objetivo de su año. Los logros por títulos distintos siguen contando cada libro una vez.

### Buscar en libros

Abre **Buscar en libros** en la barra lateral o pulsa **Ctrl + Mayús + F**. Escribe una palabra o frase. Se buscan coincidencias sin distinguir tildes o mayúsculas y se agrupan por libro. Puedes cancelar la búsqueda y conservar los resultados encontrados. Al abrir un pasaje en consulta, la posición guardada y la actividad de lectura se conservan hasta que eliges **Leer desde aquí** o **Estudiar desde aquí**.

La opción **Incluir imágenes y documentos escaneados** utiliza Tesseract.js con modelos locales de español e inglés para los cómics, los PDF sin texto legible y las secciones de EPUB con imágenes y poco texto. Los resultados de imagen se identifican con **OCR**. Pueden contener errores, especialmente con tipografías decorativas, fondos complejos y otros idiomas. La búsqueda funciona sin conexión y conserva una caché temporal en memoria hasta salir del buscador.

## Centro de estudio en la versión 1.8.0

En **Centro de estudio → Hoy** puedes seleccionar un libro, ver el plan del día y repasar las tarjetas pendientes. También puedes pulsar **Estudiar** en la ficha de un libro. Para leer por ocio, ábrelo desde **Inicio** o **Biblioteca** sin un temporizador activo.

### Dos formas de usar un mismo libro

El botón **Lectura** o **Estudio** del lector permite cambiar de modo sin abandonar la página. BookShelf recuerda dos posiciones independientes. La primera vez que estudies un libro, partirás de la página en la que estabas leyendo. Estudiar el final de un tema deja intactos el progreso de ocio, los libros terminados, el objetivo anual, las páginas y la racha de lectura. El historial anterior se conserva.

Iniciar el temporizador activa el estudio. Para volver a leer por ocio, termina la sesión y pulsa **Estudio** en el lector. También puedes estudiar sin temporizador.

### Preparar y repasar material

- **Tarjetas.** Abre **Marcadores y notas** y pulsa **Tarjeta** en un subrayado. Escribe la pregunta y revisa la respuesta. También puedes crear tarjetas sin libro. Pulsa el título del libro para volver al pasaje si la anotación sigue disponible.
- **Repaso espaciado.** Pulsa **Mostrar respuesta** y elige cuánto te ha costado recordarla. En el primer repaso, **Otra vez** programa la tarjeta para dentro de 10 minutos, **Difícil** para dentro de una hora, **Bien** para mañana y **Fácil** para dentro de cuatro días. El intervalo se ajusta en los repasos siguientes.
- **Exámenes.** Crea preguntas con dos a seis opciones y una respuesta correcta. Al terminar verás los aciertos y errores. El historial guarda el título, la fecha y la puntuación de cada intento.
- **Cuaderno.** Reúne apuntes, notas, marcadores y subrayados. Asigna temas, filtra por libro o busca en el texto. Las anotaciones son compartidas por los dos modos.
- **Calendario.** Selecciona un día para planificar tareas, asignarles un libro y marcarlas como completadas. También muestra los repasos programados.
- **Estadísticas.** Consulta el tiempo de estudio y descanso, los ciclos completos, las tarjetas repasadas y los aciertos en exámenes. Sin temporizador se mide la actividad en libros de estudio, repasos y exámenes mientras la aplicación está en primer plano, con el mismo límite de inactividad de cinco minutos del lector. Con temporizador se registra cada intervalo una sola vez, incluso al minimizar. Las pausas manuales no suman tiempo. Saltar un bloque de estudio no suma un ciclo.

### Burbuja sobre otras aplicaciones

Inicia el temporizador, pulsa la burbuja y elige **Fijar sobre otras ventanas**. Arrastra la burbuja externa para moverla. Puedes pausar, reanudar, saltar un intervalo o pulsar la flecha para volver a BookShelf. Cerrar BookShelf termina la sesión.

El material de estudio y los resultados se guardan en el equipo y en **Copias de seguridad**. Para trasladarlos usa una copia completa. La exportación del catálogo a CSV o JSON deja fuera las tarjetas, los apuntes independientes, el calendario y los exámenes.

## Modo de estudio en la versión 1.7.0

Abre **Modo de estudio** en la barra lateral o pulsa el icono del temporizador dentro de un EPUB, PDF, CBR o CBZ. Puedes estudiar con BookShelf abierto aunque no estés leyendo un libro.

1. Elige **Pomodoro** (25/5), **Doble** (50/10), **Equilibrado** (52/17) o **Personalizado**. Ajusta los minutos de estudio y descanso entre 1 y 480.
2. Indica cuántos **ciclos** quieres hacer (de 1 a 999). Revisa la duración total y decide si quieres avisos sonoros y un descanso al final del último ciclo.
3. Pulsa **Empezar sesión**. Con 23 minutos de estudio y 7 de descanso durante 4 ciclos, dedicarás 1 h 32 min al estudio y 28 min al descanso. Si desactivas el último descanso, la sesión termina tras 1 h 53 min.

La burbuja muestra el ciclo y el tiempo restante. El anillo se vacía en cada intervalo y cambia de azul a verde al descansar. Arrástrala para moverla o pulsa sobre ella para pausar, reanudar, saltar un intervalo o terminar la sesión. Los ciclos avanzan automáticamente. Al terminar puedes repetir el mismo plan.

El temporizador sigue activo al cambiar de libro, al minimizar BookShelf y en el modo concentración (**F**) y la pantalla completa (**F11**). En estas dos vistas, mueve el ratón para ver el temporizador junto al botón **Salir**. Si bloqueas o suspendes el equipo, pulsa **Reanudar** cuando vuelvas. Cerrar la aplicación termina la sesión y conserva tus preferencias en el equipo.

Las pausas y los descansos quedan fuera de las estadísticas de lectura. La lectura en voz alta se pausa al entrar en un descanso y puedes reanudarla desde sus controles.

## Novedades de la versión 1.6.0

### Colecciones inteligentes

Pulsa **+** junto a **Colecciones**, elige **Inteligente** y escribe un nombre. Puedes combinar hasta 12 filtros y exigir que se cumplan **todos** o **alguno**. La vista previa muestra el resultado antes de guardar. Para reunir tus mangas pendientes, por ejemplo, usa **Estado → es → Pendiente** y **Género → es → Cómic y manga**.

También puedes filtrar por autor, formato, favorito, valoración, progreso, título, editorial, páginas, año de publicación, recomendación y reseña. El filtro de género incluye los géneros adicionales. Los libros entran y salen al cambiar sus datos. Usa **Editar filtros** para ajustar una colección inteligente. Las colecciones manuales mantienen su selección y los dos tipos se incluyen en las copias de seguridad.

### Lectura de CBZ

Con **Añadir libros** puedes importar cómics CBZ con imágenes JPG, PNG, WebP o GIF. Las páginas se ordenan numéricamente dentro de sus carpetas. La primera imagen sirve de portada. En **Ajustes de lectura** puedes elegir página única, doble página, lectura de derecha a izquierda o desplazamiento vertical continuo. El progreso, los marcadores y las notas se guardan como en CBR.

Los límites por CBZ son 512 MiB de archivo, 3000 páginas, 32 MiB por imagen y 2 GiB de contenido descomprimido. Las páginas protegidas por contraseña no son compatibles.

### Exportar el catálogo

En **Configuración → Exportar**, elige el formato y dónde guardarlo. La opción de incluir reseñas, frases, anotaciones y marcadores viene desactivada.

- **CSV** genera una fila por libro en UTF-8. Puedes elegir punto y coma para Excel en español o coma para otras aplicaciones.
- **JSON** conserva la estructura de los datos, los filtros de las colecciones, el historial por día, los objetivos y los logros.

Para trasladar la biblioteca con los archivos de los libros y las portadas, usa **Configuración → Copias de seguridad**.

### Temas personalizados

En **Configuración → Apariencia → Crear tema**, elige un nombre y una paleta inicial. Ajusta el fondo, las barras lateral y superior, los paneles, el texto y el acento con el selector de color o un código hexadecimal. Revisa la vista previa y pulsa **Guardar y aplicar**. En **Mis temas** puedes editar, duplicar o eliminar tus diseños.

Los seis temas originales siguen disponibles. Las paletas personalizadas son preferencias locales de este equipo y no forman parte del catálogo exportado ni de las copias de seguridad. El aspecto de las páginas se configura por separado en el lector.

## Duplicados y logros en la versión 1.5.0

### Importar sin duplicar

Al añadir un EPUB, PDF, CBR o CBZ, BookShelf compara el contenido de los archivos del mismo formato y tamaño en tu equipo. Aunque hayas cambiado el nombre, si ya tienes una copia idéntica, conserva la ficha, el progreso, las anotaciones y la reseña. Si importas desde una colección, añade a ella el libro que ya tenías. El aviso **Ver archivos** permite abrir las fichas afectadas.

En **Todos los libros → Revisar posibles duplicados** puedes comparar copias anteriores y ediciones que comparten ISBN o título y autor. Los archivos distintos se conservan para que puedas elegir qué edición quieres guardar. Antes de eliminar una ficha, comprueba sus notas, reseña y progreso. Las fichas no se fusionan automáticamente.

### Tu vitrina

Abre **Logros** en el menú lateral para ver el progreso, filtrar por rareza o consultar los logros desbloqueados, pendientes y ocultos. Hay ocho logros visibles y tres secretos. Los avisos de desbloqueo esperan a que salgas del lector.

- **Primer capítulo**, **Ratón de biblioteca** y **Bibliófilo** se consiguen al terminar 1, 10 y 50 libros. También cuentan los libros marcados como leídos sin fecha.
- **Coleccionista** requiere tener 100 libros. Los ejemplares idénticos solo cuentan una vez para los objetivos de libros y reseñas.
- **Maratón literaria** suma 3 horas de lectura en un mismo día local, aunque cambies de libro. **Constancia** requiere leer 30 días consecutivos, incluso si cambia el año. Las barras muestran tu mejor día y tu mejor racha.
- **Crítico literario** requiere escribir reseñas de 10 libros. **Explorador** cuenta 10 géneros distintos de libros empezados o terminados, incluidos los géneros adicionales.

Los logros se calculan en tu equipo con el historial disponible. Los que ya habías conseguido al actualizar se identifican con **Por tu historial**. Los nuevos muestran la fecha de desbloqueo. Se conservan aunque elimines el libro o cambies su estado y se incluyen en las copias de seguridad de la biblioteca.

## Lectura y géneros en la versión 1.4.1

En **Detalles del libro** elige el género principal y añade otros desde los desplegables. Con **Crear género** puedes añadir una categoría propia. La biblioteca y las estadísticas agrupan nombres que solo difieren en mayúsculas o espacios, como «misterio» y «Misterio». Al abrir tu catálogo también se unifican los nombres antiguos.

- **EPUB y PDF.** Selecciona un fragmento para subrayarlo en amarillo, verde, azul o rosa y escribir una nota. La lupa busca palabras o frases en todo el libro. Los PDF escaneados necesitan una capa de texto para estas funciones.
- **Voz en EPUB.** Pulsa el altavoz, elige una voz local y la velocidad y pulsa **Leer desde esta página**. La narración avanza por el libro y admite pausa, reanudación y parada. También puedes seleccionar un fragmento y pulsar **Leer selección**. Si la reproducción directa falla en Windows, BookShelf usa el sintetizador de .NET Framework para generar cada fragmento de audio en memoria. Si faltan voces, instala una desde los ajustes de voz de Windows y reinicia BookShelf.
- **Diccionario en EPUB.** Selecciona una palabra y pulsa **Diccionario**, o escríbela en el panel. Al pulsar **Consultar**, se envía la palabra a [Wikcionario](https://es.wiktionary.org/) para buscar definiciones en español. Requiere conexión. Las definiciones se muestran como texto y se guardan en memoria durante la sesión. Cada resultado enlaza la entrada original de los colaboradores de Wikcionario, con licencia [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
- **Manga y cómic CBR.** En **Ajustes de lectura → Vista de página**, elige una página, doble página o desplazamiento vertical continuo. En las vistas paginadas puedes cambiar el sentido de lectura. En vertical usa la rueda, las flechas de arriba y abajo o las teclas de avance y retroceso de página. El zoom ajusta el ancho y la aplicación recuerda la página al cerrar.
- **Todos los formatos.** Marca la página con el icono de marcador y vuelve a ella desde **Marcadores y notas**. Pulsa **F** para leer en modo concentración dentro de la ventana o **F11** para usar la pantalla completa. Vuelve con **Esc**.

## Metadatos de los libros

BookShelf lee primero los datos del archivo. En **Configuración → Metadatos**, activa **Completar metadatos al importar** para buscar datos que falten en [Open Library](https://openlibrary.org/). También puedes activarlo cuando importes libros por primera vez. Para los títulos que ya tienes, pulsa **Consultar** en esa misma pestaña. Se consultan en grupos de hasta diez.

- **Privacidad.** La consulta automática está desactivada hasta que la actives. Se envía el ISBN o, si falta, el título y el autor disponible. El título puede proceder del nombre del archivo. Para completar la ficha y descargar la portada se usan los identificadores públicos de Open Library e Internet Archive. Tus archivos, notas, reseñas y estadísticas se quedan en el equipo.
- **Coincidencias.** BookShelf contrasta el ISBN de la edición o busca una coincidencia clara por título y autor. Si hay varias ediciones, la consulta por título evita completar datos específicos de una edición sin identificar. Puedes usar su ISBN para precisar la búsqueda. La aplicación solicita la portada grande cuando está disponible y respeta las imágenes que elijas manualmente.
- **Edición manual.** Pulsa los tres puntos de una portada. En **Detalles del libro** puedes modificar el título, autor, editorial, ISBN de 10 o 13 dígitos, fecha de publicación, número de páginas, géneros y sinopsis. Se admiten fechas completas o parciales, por ejemplo 2020, 2020-06 y 2020-06-15. **Guardar cambios** conserva tus correcciones aunque dejes un campo opcional en blanco.
- **Comparar ediciones.** Abre **Buscar en Open Library**, busca por título y autor o ISBN y elige un resultado. Marca los campos que quieres cambiar, pulsa **Usar selección** y revisa la ficha antes de guardar. La búsqueda individual funciona aunque tengas desactivada la consulta automática.
- **Biblioteca.** La búsqueda también admite ISBN y editorial. Puedes filtrar por el género principal o por los adicionales, que se tienen en cuenta al calcular los géneros más leídos. El número de páginas de la ficha es bibliográfico y no modifica el progreso del lector ni las estadísticas de páginas leídas.

Las fichas y portadas se guardan en local y se incluyen en las copias de seguridad. Puedes leer, importar y editar sin conexión.

## Inicio en la versión 1.3.0

Al abrir BookShelf, **Inicio** te muestra la última lectura en curso. Usa las flechas para cambiar de libro y pulsa **Continuar lectura** para volver a la posición guardada. Si aún no tienes lecturas en curso, puedes empezar un libro pendiente o volver a abrir uno terminado.

- Recorre **Añadidos recientemente**, **Lecturas pendientes** y **Libros favoritos**. Pulsa el corazón para cambiar tus favoritos o **Ver todos** para abrir la lista completa en **Biblioteca**.
- En **Selección aleatoria**, pulsa **Elegir otro** para ver una sugerencia distinta si tienes más de un libro.
- El **Objetivo anual** se comparte con **Estadísticas**. En **Actividad reciente** puedes abrir las últimas cinco entradas, agrupadas por libro y día, con páginas, tiempo y finalizaciones.

La búsqueda de Inicio abre los resultados en Biblioteca. Las fechas y posiciones se guardan en este equipo. Para ordenar las lecturas anteriores a esta versión, BookShelf utiliza el último día registrado y resuelve los empates por fecha de incorporación.

## Estadísticas de lectura en la versión 1.2.0

Abre **Estadísticas** en la barra lateral y elige un año. El gráfico permite alternar entre libros terminados, páginas y tiempo de lectura. Selecciona un mes para ver los tres datos juntos.

- **Fechas de finalización.** Al llegar al final de un libro o marcarlo como «Leído», se registra la fecha local. Volver a consultar el libro conserva esa fecha. Puedes añadirla o corregirla en **Detalles**. Los libros antiguos sin fecha aparecen agrupados en Estadísticas. Cambiar manualmente el estado a «Pendiente» o «En lectura» quita la fecha actual. Usa **Empezar relectura** para conservarla.
- **Páginas y tiempo.** Una página o vista doble debe permanecer visible al menos tres segundos. Cada página cuenta una vez por libro y día. Las relecturas suman tiempo y los saltos no añaden páginas intermedias. En EPUB se cuentan las páginas de cada capítulo según la presentación en pantalla, por lo que cambiar la tipografía o el tamaño de la ventana puede variar la estimación.
- **Sesiones y rachas.** El reloj se pausa cuando la ventana pierde el foco, se minimiza, se bloquea el equipo o pasan cinco minutos sin actividad. La racha sigue vigente si leíste hoy o ayer y puede cruzar el 31 de diciembre. El récord anual se limita al año elegido. La media diaria usa los días de lectura y al pie aparece también la media por día natural, incluidos los días sin actividad.
- **Autores y géneros.** Se muestran hasta cinco de cada uno, por número de títulos distintos con actividad o finalizados durante el año. Las páginas desempatan. Puedes completar los datos desconocidos en **Detalles**.
- **Objetivo y resumen.** Usa **Fijar objetivo** para elegir cuántos libros quieres terminar ese año. El lápiz permite editarlo o quitarlo. **Ver resumen** muestra las lecturas destacadas en tarjetas que puedes recorrer con los botones o las flechas del teclado. Pulsa Esc para salir.

Las sesiones se registran desde que empiezas a usar esta versión. Añadir una fecha antigua cuenta para los totales y objetivos sin inventar tiempo, páginas ni rachas. El historial y los objetivos se guardan en el catálogo local y en las copias de seguridad. Quitar un libro de una colección conserva su actividad. Al restaurarlo desde la papelera se recuperan también sus estadísticas.

## Versión 1.0.0

- Instalador guiado con icono propio y conservación de datos durante las actualizaciones.
- Configuración con consulta de versión, exportación e importación de copias de seguridad.
- Mejoras de seguridad y validación de archivos.

## Versión 0.6.2

- Selector de ordenación simplificado a cinco criterios: fecha de incorporación, título, autor, progreso y valoración. La flecha contigua invierte el orden y muestra la dirección activa. Se conserva la preferencia anterior; los libros sin valorar y los autores desconocidos siguen al final.

### Versión 0.6.1

- Valoraciones en incrementos de media estrella, desde 0,5 hasta 5. Pulsa la mitad izquierda o derecha de una estrella para elegir la puntuación; se admite también la selección con teclado. Se conservan las valoraciones enteras anteriores y se permite quitar la valoración.
- Selector de ordenación junto al filtro de género: recientes (orden original de importación), título o autor de la A a la Z y de la Z a la A, progreso o valoración de mayor a menor y de menor a mayor. Los libros sin valoración y autores desconocidos quedan al final de sus respectivos criterios, en ambas direcciones. El orden se recuerda localmente y funciona en cuadrícula, lista, filtros y colecciones sin modificar el catálogo.

### Versión 0.6.0

- **Ficha de lectura** independiente de favoritos: pulsa la estrella situada junto a «Leer» en cualquier libro, tanto en cuadrícula como en lista. Puedes asignar de una a cinco estrellas o quitar la valoración, escribir y editar una reseña, indicar si recomendarías el libro (sí, no o sin decidir) y conservar varias frases favoritas con su página, capítulo o referencia opcional. Todos los campos son independientes; no hace falta haber terminado el libro.
- Para guardar una frase directamente, selecciona texto en un EPUB o PDF con capa de texto y pulsa **Guardar como frase** en el panel de marcadores y notas. En PDF se incluye el número de página; en EPUB puedes añadir tu referencia posteriormente. En los CBR y PDF escaneados las frases pueden introducirse manualmente.
- Los datos son personales y quedan en el catálogo local. Quitar un libro de una colección no afecta a su ficha; eliminarlo completamente de la biblioteca también elimina la ficha. Las bibliotecas anteriores no requieren migración. No se envían reseñas ni valoraciones a Internet.

### Versión 0.5.0

- Al pulsar **Añadir libros** dentro de una colección manual, los archivos importados correctamente se incluyen en esa colección automáticamente; las importaciones fallidas no dejan asociaciones.
- **Eliminar de la colección** activa una selección múltiple en la cuadrícula o lista. Selecciona las portadas que quieres quitar y confirma **Quitar seleccionados**. Los libros, archivos, progreso, notas y demás colecciones se conservan.
- Lector CBR (archivos RAR4/RAR5 con imágenes JPG, PNG, WebP o GIF): portada automática a partir de la primera imagen, género Cómic y manga, páginas ordenadas numéricamente, lectura por defecto de derecha a izquierda (clic en el lateral izquierdo para avanzar; ajustable a izquierda a derecha), zoom, ajuste de página, vista doble con portada individual, salto a página, marcadores, notas, progreso flotante y pantalla completa. El lector conserva los colores de las imágenes, no aplica textura ni ofrece ajustes tipográficos. Las preferencias de manga son independientes de EPUB/PDF.
- La extracción de CBR se realiza localmente en un hilo de trabajo, sin instalar WinRAR. La copia del CBR y las imágenes numeradas se guardan en la biblioteca local, por lo que ocupan espacio adicional. Los títulos se toman del nombre del archivo y el autor puede editarse manualmente.
- Límites de CBR: 512 MiB de archivo, hasta 3000 páginas de 32 MiB cada una y 2 GiB de imágenes extraídas en total; no se admiten RAR cifrados ni multivolumen. La búsqueda global incluye reconocimiento de texto en mangas. Las imágenes no admiten subrayado de palabras. Se conserva el formato de catálogo de 0.4.0, pero versiones anteriores no reconocen los nuevos libros CBR.

### Versión 0.4.0

- Colecciones personalizadas: crea grupos con tu propio nombre para sagas, temarios o cualquier selección de libros. Desde la barra lateral, pulsa el icono de carpeta con un +, escribe el nombre y selecciona varios libros (o crea la colección vacía). Abre una colección y pulsa **Gestionar** para cambiar el nombre, añadir o quitar libros, o eliminar solo la colección. Un libro puede pertenecer a varias colecciones.
- En los tres puntos de cada libro, selecciona las colecciones a las que pertenece o pulsa **Mover a la papelera**.
- El catálogo anterior se lee automáticamente. Al guardar cambios, se convierte al formato versionado que incluye las colecciones, sin perder los libros ni el progreso. Las versiones anteriores a 0.4.0 no reconocen el formato nuevo.

### Mejoras anteriores

- Se elimina la barra de desplazamiento de la biblioteca mientras el lector está abierto. Los PDF ajustados a página completa no muestran barras de desplazamiento al 100 %; el desplazamiento interior sigue disponible al ampliar o utilizar otros modos de ajuste.
- Interfaz oscura con acentos blancos y grises neutros en los menús, controles, botones y barras de progreso. Los temas de página y los colores de subrayado se mantienen.
- Navegación con un clic o toque en los laterales del área de lectura (izquierda: anterior; derecha: siguiente). La cápsula flotante de progreso aparece al mover el puntero y se oculta tras 1,6 segundos de inactividad. Las flechas del teclado siguen disponibles; el salto de página PDF se sitúa arriba.
- PDF de hasta 1 GB: lectura local por rangos para evitar enviar el documento entero al proceso de interfaz. Se añade el género Oposiciones.
- Importación y lectura integrada de EPUB y PDF sin DRM; reanudación, progreso y favoritos.
- Extracción local automática del título, autor, género (si está disponible) y portada de los EPUB. Para los PDF se consultan los metadatos y se genera una miniatura de la primera página.
- Portadas propias en JPG, PNG y WebP, edición del título y autor, géneros predefinidos y personalizados. Un clic en la portada abre el libro; los tres puntos abren los detalles. La extracción automática también se aplica paulatinamente a los libros ya importados; respeta los cambios manuales y portadas propias. «Extraer del archivo» permite volver a detectar los campos disponibles.
- Lector con pantalla completa (F11), temas blanco (predeterminado para nuevas preferencias), sepia y oscuro, textura de papel natural activada de forma predeterminada (regulable o desactivable), ajustes de tipografía, interlineado, márgenes y ancho para EPUB, y vista de una o dos páginas según el espacio disponible. Los ajustes se muestran como botones circulares flotantes, con un único panel individual, y se aplican sin cerrar los controles. Las preferencias se guardan al modificarlas; los temas ya guardados se respetan.
- PDF: ajuste predeterminado de la página completa a la ventana. Selecciona también ajuste al ancho o tamaño original, y modifica el zoom.
- Búsqueda en el contenido, marcadores de página, subrayados de colores y notas con acceso rápido a su posición. Selecciona texto para subrayarlo o añadir una nota; los cambios se guardan en la biblioteca local.
- Índice EPUB con una entrada activa; se ha ocultado el menú nativo en inglés.

## Primeros pasos

Pulsa **Añadir libros**, selecciona un EPUB, PDF, MOBI, AZW3, TXT, FB2, CBR o CBZ sin DRM y abre su portada. Usa las flechas del teclado o pulsa los laterales izquierdo y derecho del área de lectura. La flecha superior te devuelve a **Inicio** o **Biblioteca**, según desde dónde hayas abierto el libro.

## Desarrollo: comprobar y compilar

```bash
npm test
npm run build
```

Tras compilar, puedes probar los lectores en un perfil temporal con `npm run test:reader`. Este paso utiliza Python 3 para generar un EPUB y un PDF de ejemplo.

Para generar un PDF de prueba de 420 MiB sin guardar archivos binarios en Git: `python tests/make-fixtures.py --large`.

`npm run dev` muestra una vista previa de la interfaz sin acceso a los archivos. Para utilizar la biblioteca y los lectores, descarga la aplicación desde Releases.

## Datos locales

Electron guarda los libros en `library/books`, las portadas en `library/covers`, las páginas CBR y CBZ en `library/comics` y el catálogo, con las colecciones, el progreso y anotaciones, en `library/catalog.json`, dentro de su directorio `userData`. El borrado definitivo desde la papelera elimina la copia gestionada y su portada. El archivo de origen se conserva. Si el sistema operativo impide borrar algún archivo, se muestra un aviso. Los libros no se suben a Internet ni al repositorio de GitHub. Por ahora el catálogo utiliza JSON con escritura serializada y reemplazo de archivo; SQLite queda pendiente.

El proceso principal controla el acceso a los archivos con IPC limitado y valida los identificadores. El visor bloquea las solicitudes HTTP/HTTPS externas y los scripts de los EPUB. El actualizador consulta GitHub desde el proceso principal sin enviar información de los libros. Usa archivos de fuentes de confianza.

## Límites actuales

- EPUB y PDF sin DRM; EPUB de hasta 100 MB y PDF de hasta 1 GB (1024 MiB). La memoria y velocidad dependen de la complejidad del PDF, sus imágenes y páginas. Los archivos dañados o cifrados pueden no abrirse.
- En los PDF escaneados sin capa de texto puedes buscar con el OCR de **Buscar en libros** y guardar marcadores. Para subrayar palabras hace falta una capa de texto. Sus páginas conservan los colores originales del documento.
- La disponibilidad del texto de la sinopsis y la resolución de la portada dependen del archivo y de la edición catalogada. Si la consulta falla, puedes reintentarla o completar la ficha a mano. La clasificación automática solo asigna géneros reconocidos.
- La búsqueda del lector muestra hasta 200 coincidencias. La búsqueda global cuenta las coincidencias y presenta hasta 50 fragmentos por título. Las vistas dobles dependen del espacio de lectura disponible.
- SQLite y la firma digital del instalador quedan pendientes.
