# Especificación — Springfield FS Stats

Documento de decisiones acordadas el 14/11/2026. Fuente de verdad del producto.

---

## 1. El equipo

- **Springfield FS**, equipo de **fútbol sala** de Torrejón de Ardoz (Madrid).
- Juega la **Primera División de la Liga Local**. Patrocinador: Barcalatra.
- Instagram: @springfieldfs_
- Partidos de **2 partes de 20 minutos (40')**, **sin prórroga**.
- **Los jugadores se conocen por apodos** de Los Simpson (HOMER, BART, APU, APU JR, LENNY, CLETUS, WIGGUM, SKINNER, RALPH, BOB…). En la app, **el apodo es el nombre principal** y el nombre real va en pequeño.
- Estética actual del club: fondo negro, blanco y acentos dorados o amarillos. Escudo en blanco y negro con temática Simpson.
- Publicaciones habituales en Instagram: "Convocatoria" (dorsal + apodo), "Match Day" (rival, pabellón, fecha y hora), "Resultado final" (jornada, marcador, goleadores) y "MVP" por temporada.
- Todos los jugadores son **mayores de edad**.

## 2. Usuarios, roles y acceso

| Rol | Qué puede hacer |
|---|---|
| `superadmin` | Propietario del proyecto. Todo, incluido cambiar roles |
| `admin` | Gestiona temporadas, jugadores, partidos, estadísticas y fotos |
| `player` | Consulta todo y **vota** a sus compañeros. No edita nada más (tampoco su foto) |
| `viewer` | Registrado sin ficha de jugador. Consulta todo; vota solo si el staff lo elige como votante de esa temporada |

- Login con email y con **Google** (Supabase Auth).
- **Recuperar la contraseña** (2026-12-26, maqueta aprobada): «¿Has olvidado tu contraseña?» → correo → código de un solo uso que llega por correo → contraseña nueva, y se entra. Con código y no con enlace, porque el enlace solo funciona en el navegador que lo pidió (la app instalada y el correo abren navegadores distintos). El aviso no dice si el correo tiene cuenta. Al cambiarla se cierran las demás sesiones.
- **Registro abierto**: cualquiera que se registre puede ver la app ("no hay nada que ocultar"). Sin registro no se ve nada, salvo las fotos de los jugadores si se tiene su URL (ver §8).
- **El correo de los jugadores solo lo ve el staff** (RPC `get_player_emails`); el resto de la ficha la ve cualquier registrado.
- **La confirmación de correo debe estar activada** en el proyecto de la nube: sin ella, cualquiera podría registrarse con el correo de un jugador y quedarse con su ficha.
- **El admin crea la ficha del jugador** con su email. Cuando ese email se registra **y se confirma**, un trigger vincula la cuenta a la ficha y le da el rol `player` (con Google el correo ya viene confirmado). Funciona también si el jugador se registra antes de que exista la ficha. Una cuenta sin confirmar nunca se vincula.
- Todos ven la lista completa de la plantilla y las fichas de todos.

## 3. Temporadas y competiciones

- **Un solo equipo** (sin multi-tenant).
- **Varias temporadas** con selector (2026/27…). El **dorsal es por temporada**.
- **Varias competiciones** (`league`, `cup`, `friendly`). Las reales son **Primera División Liga Local** (`league`) y **Copa** (`cup`):
  - La lista principal muestra la **suma de todas**.
  - Hay un **filtro** para ver solo una competición (p. ej., 1 gol en copa + 1 en liga = 2 en la lista).
- Los partidos de copa **también llevan número de jornada**, pero siempre se distingue que son de copa (etiqueta "Copa J2").
- Cuando un jugador deja el equipo, **se archiva**: no se borra y conserva su historial.
- **Una cuenta que ha votado no se puede borrar**, para que no cambien medias ni MVP de partidos ya cerrados.

## 4. Partidos

- Datos: fecha y hora, rival, resultado (goles a favor y en contra), jornada, competición, **pabellón** (opcional) y si jugamos **en casa o fuera** (añadidos el 2026-12-04 para «Partidos»).
- **Convocatoria**: se registra quién fue convocado. PJ = partidos con al menos 1 minuto.
- **No** se guarda si fue titular o suplente.
- **Minutos**: total a mano por el admin, de 0 a 40 (en sala los cambios son ilimitados, así que entrada y salida no son prácticas).
- El partido se marca como terminado (`is_finished`); eso **abre la votación**.

## 5. Estadísticas por jugador y partido

- **Goles como eventos**: goleador + asistente opcional + tipo (`regular`, `penalty`, `double_penalty`). Un penalti no lleva asistencia.
- **Penaltis y dobles penaltis fallados**: tabla aparte.
- **Tarjetas**: amarilla y roja. **La doble amarilla cuenta solo como 1 roja** (sin amarillas).
- **Portero** (solo hay uno): goles encajados y porterías a cero, sacados del resultado del partido cuando jugó.
- Posiciones: `goalkeeper` (portero), `defender` (cierre), `winger` (ala), `pivot` (pívot), `universal`.
- Estado del jugador: `available`, `injured`, `suspended` (lo cambia el admin).
- Ficha: nombre, apellidos, **apodo**, email, posición, estado, foto.

### Pantalla de la plantilla

Decidida el 2026-11-21 con dos referencias del propietario (FotMob y BeSoccer). Los datos salen de `get_squad_stats`.

- **Arriba:** temporada y competición (todas, liga o copa) en chips de un toque, en dos filas separadas (desde 0.17.0, como en Rankings).
- **Pestañas arriba a la derecha (desde 0.20.0, decidido el 2026-12-04):** «Jugadores» (la inicial), «Líderes» y «Lista». Sustituyen al botón «Mostrar como lista» ↔ «Mostrar como tarjetas».
- **Vista inicial, «Jugadores»:** una tarjeta por jugador, al estilo de un cromo (referencia del propietario), ordenadas por dorsal.
  - Foto a sangre (sin foto, fondo liso), dorsal grande arriba a la izquierda y, abajo a la derecha, un sello con la valoración media (no sale si aún no tiene).
  - Apodo, nombre completo, posición y la franja **PJ · G · A · MVP**.
  - Los capitanes de la temporada llevan una «C» arriba a la derecha (desde 0.21.0; los marca el staff en el panel).
  - Filtro por posición: «Todos» y cada posición con jugadores, con cuántos hay.
  - Entran una tras otra y las cifras ruedan; tocar la tarjeta abre la ficha.
- **«Líderes»:** una tarjeta por estadística con los 3 mejores de la plantilla; el primero lleva la cifra en una pastilla.
  - Tarjetas, en este orden: **Goleadores, Asistencias, Goles + asistencias, Valoración media, MVPs y Tarjetas**.
  - Tarjetas: amarillas y rojas dibujadas con su forma y su número; ordenadas por rojas y después por amarillas.
  - No aparece quien tiene 0 en esa estadística ni, en la valoración, quien no tiene nota.
- **Vista lista:** cada fila con dorsal en recuadro, foto y apodo.
  - Por defecto, ordenada por dorsal y agrupada por posición (Portero, Cierre, Ala, Pívot, Universal).
  - Se puede ordenar por goles, asistencias, valoración, MVPs, partidos o tarjetas: entonces es una lista única, sin grupos, de mayor a menor (empate: por dorsal).
  - Columnas: partidos jugados, goles (al portero, encajados), asistencias, tarjetas y valoración media.
- **Al pulsar un jugador** se abre su ficha (paso 4), a pantalla completa en `/jugador/:id`, con la misma temporada y competición.

### Navegación

Decidida el 2026-11-22 (ADR-0004): React Router con URLs reales (el «atrás» del móvil vuelve a la pantalla anterior), filtros de la plantilla en la URL (`?temporada=&competicion=`) y una **barra inferior fija** con Plantilla, Partidos, Rankings, Votar y Admin (solo staff).

## 6. Valoración (votación anónima)

- La valoración la ponen **los compañeros**, con **voto anónimo**.
- Escala **1–10 con medios puntos** (7, 7.5, 8…).
- **Votan los jugadores de la plantilla de esa temporada** (vinculados a una ficha activa y no archivada).
- **Viewers votantes:** el superadmin y los admins pueden elegir, **por temporada**, qué viewers votan (aficionados que van siempre a los partidos). Su voto **pesa igual** que el de un jugador y es igual de anónimo. Un viewer no elegido no vota.
- Solo se puede votar a quien **jugó al menos 1 minuto**. **Sin autovoto**.
- La votación está abierta **3 días desde que el admin termina el partido** (valor fijo; decidido el 2026-12-13, antes eran 7 días desde la fecha del partido). Da igual cuándo se jugara: un partido cargado tarde también vota 3 días desde que se termina, y corregir la fecha del partido no mueve el cierre. Al cambiar la regla, las votaciones abiertas se recortaron a 3 días. La fecha de cierre la calcula la base de datos y se guarda en `matches.voting_closes_at`. **Cierre anticipado** (decidido el 2026-12-08): en cuanto todos los votantes de la temporada han votado a todos los que jugaron, la votación se cierra en ese momento.
- **Votación completa o nada** (decidido el 2026-12-22): las notas de un partido se guardan todas juntas, cuando se ha votado a **todos** los compañeros que jugaron. Si falta alguno, no se guarda ninguna, para que nadie vote solo a quien le cae bien. Lo impone la base de datos (trigger `votes_require_complete`), no solo la pantalla.
- **Cada voto es definitivo:** una vez guardado no se puede cambiar ni borrar desde la app (para evitar amiguismos).
- Las **medias solo se muestran cuando la votación está cerrada**. Así nadie puede deducir el voto de otro viendo cómo cambia la media.
- **MVP** = mejor media del partido. Si hay empate, el admin lo resuelve (`mvp_override_player_id`).
- Anonimato: la tabla guarda `voter_id` (la **cuenta** del votante, para impedir votos dobles), pero RLS impide que nadie, ni el admin, lea votos ajenos desde la app.

### Pantalla de votación

Decidida el 2026-11-20 con un prototipo interactivo y retocada el 2026-11-27 sobre otra maqueta. Usa los colores de la app (§11).

- **Cuándo se entra:** con la votación de un partido abierta y algún compañero pendiente, desde el aviso «Votación abierta» (§8) o desde el inicio de la app.
- **Por dónde** (decidido el 2026-11-27): la sección **«Votar»** de la barra inferior (`/votar`), con un punto amarillo mientras te falte alguien, y un **aviso grande arriba de la Plantilla** («Votación abierta · Te faltan 5 compañeros») que lleva a ella. Sin nada pendiente, «Votar» dice que no tienes votaciones pendientes.
- **Cuenta atrás** (decidida el 2026-12-22 sobre una maqueta; hecha en 0.32.0): el aviso de la Plantilla dice cuánto queda, en dos unidades como mucho («Quedan 2 días y 5 h», «Quedan 5 h y 12 min»). Más de 24 h: aviso azul con el tiempo en blanco. Menos de 24 h: fondo `surface`, con el borde y el tiempo en `danger` (el rojo sobre el azul no se lee). La ve **todo el equipo**; a quien no le falta nadie por votar, sin «Te faltan…» ni enlace. Con varias votaciones abiertas cuenta la tuya que cierra antes o, si no te falta nadie, la del equipo que cierra antes.
- **Varios partidos abiertos a la vez:** uno tras otro, empezando por el que cierra antes. Al acabar uno, «Siguiente partido: Copa J2». Cada tarjeta dice de qué partido es.
- **Una tarjeta por compañero pendiente:** jugó al menos 1 minuto, no eres tú y aún no le has votado. Salen en **orden aleatorio**, distinto cada vez que se abre la votación.
- **Qué muestra la tarjeta:**
  - **Arriba, la foto a sangre** (mitad superior, de borde a borde, con un degradado oscuro abajo) y encima el apodo en grande y la posición. Sin foto, el dorsal enorme en azul.
  - **Bajo el apodo, en una franja propia y con cifras grandes** (separadas por líneas finas, la unidad debajo): sus datos de ese partido, es decir, los minutos y, si los hay, goles y asistencias. Al portero, los goles encajados.
  - Detrás asoman las dos siguientes, más pequeñas (la pila).
- **La nota:**
  - Barra de 1 a 10 en saltos de 0,5, con la nota en grande encima y los números debajo (rehecha el 2026-12-28: costaba acertar y se arrastraba la tarjeta sin querer). Sin botones de ±0,5.
  - **Toda la zona mueve la nota,** desde «Tu nota» hasta los números: se toca o se arrastra desde cualquier punto. Un desplazamiento vertical de la página no la cambia.
  - Por debajo sigue habiendo un control nativo, para el teclado y el lector de pantalla.
  - **Empieza sin nota** («—»): no se puede votar sin elegirla.
  - Se escribe con coma («7,5»).
- **Votar,** con el botón, que dice la nota («Aceptar un 7,5»; sin nota, «Elige una nota»), o **deslizando la tarjeta a la derecha:**
  - La tarjeta sale por la derecha y entra la siguiente.
  - Durante **5 segundos** se puede **deshacer**. La nota se queda en la pantalla, sin enviar, hasta tener las de todos.
  - Al votar al último, tras sus 5 segundos, se envían **todas juntas**, sin botón de confirmar, y desde ese momento son definitivas.
  - Si sales de la pantalla durante esa última cuenta atrás, se envían en ese momento (la votación ya está completa).
  - Sin nota elegida, la tarjeta vuelve a su sitio y lo avisa con un **mini pop-up** sobre la foto, de 2 segundos, que se lee sin bajar por la página (2026-12-28).
- **Saltar por ahora,** con el botón «Saltar por ahora» o **deslizando la tarjeta a la izquierda:** el compañero pasa al final de la fila. Si es el último, la tarjeta vuelve a su sitio y lo avisa con el mismo mini pop-up.
- **El gesto:**
  - La tarjeta sigue al dedo y, al pasar un umbral, muestra «Votar 7,5» o «Saltar». Si se suelta antes, vuelve a su sitio.
  - El gesto no empieza en la zona de la nota ni sobre los botones, para no confundir mover la nota con deslizar la tarjeta.
  - Los botones hacen lo mismo, para quien no use gestos.
- **Progreso:** «3 de 8» y una marca por cada tarjeta.
- **Al terminar:** «Has votado a todos», cuándo se publican las medias (al cerrarse la votación, 3 días desde que se termina el partido) y tus notas, que solo ves tú.
- **Si sales a medias** (cambiado el 2026-12-22, 0.33.0; antes se perdían las notas), no se envía ninguna nota, pero las aceptadas se quedan en un **borrador solo en ese dispositivo**. Al volver, la portada dice «Ya llevas 2 de 5» y «Continuar» sigue por quien falta. Si ya estaban todas sin enviar, se vuelve a pedir la última, que es la que confirma. El borrador es de una sola cuenta (otra en el mismo móvil no lo ve) y se borra al enviarse, al cerrar sesión o, si la votación ya no está abierta, al volver a abrir la app.
- **Si falla el envío,** se avisa, las notas se conservan y se puede reintentar. Si la votación ya se cerró o ya habías votado, se vuelve a cargar. Nada cuenta como votado sin la confirmación de la base de datos.

## 7. Ficha del jugador y su gráfica

Decidida el 2026-11-22 sobre una maqueta aprobada por el propietario (vistas a 360 px y a 1280 px).

- **Dónde:** `/jugador/:id`, a pantalla completa, con la temporada y la competición de la plantilla (los selectores también están en la ficha). Si el jugador no está en la plantilla de esa temporada, se dice.
- **Cabecera:** foto (sin foto, sus iniciales), apodo en grande, nombre real y dorsal, posición y estado (disponible, lesionado o sancionado). De fondo, el dorsal enorme: relleno gris, contorno más claro y difuminado hacia abajo.
- **Valoración media:** medidor de media luna de 1 a 10 y cuántos partidos la forman. Sin votaciones cerradas, «–».
- **Seis cifras:** partidos jugados (de cuántas convocatorias), minutos (y por partido), goles (cuántos de penalti; destacada en azul), asistencias (y goles + asistencias), MVP y tarjetas. Al portero, goles encajados y porterías a cero (destacada) en lugar de goles y asistencias.
- **Gráfica «Partido a partido»** (SVG propio, sin librería). De barras desde el 2026-12-19 (0.30.0), elegida por el propietario entre tres maquetas; antes eran tres líneas:
  - **Una barra por partido** con la votación cerrada, en una escala fija de 0 a 10. Arriba, la jornada ("J5"; si no es de liga, con la competición encima: "Copa", "Amis"); debajo, la nota. Caben todas sin desplazarse: con muchos partidos se estrechan y solo algunas llevan texto (la última, siempre).
  - **Color según la nota:** azul desde 8, verde desde 6, amarillo desde 5, naranja desde 4 y rojo por debajo. Cuenta la nota que se lee: un 7,95 sale como «8,0» y va en azul. A la derecha, la escala.
  - **Línea discontinua:** su media de la temporada, con el valor sobre la gráfica.
  - Al pasar el ratón o el dedo, los datos de ese partido: rival, nota, **media acumulada** y **media del equipo**. Un toque los deja a la vista y otro en la misma barra, o fuera de la gráfica, los quita. «Ver como tabla» da lo mismo en una tabla.
  - Siempre de todas las competiciones (la RPC no filtra por competición); si hay un filtro, se avisa.
  - Datos: RPC `get_player_rating_timeline(p_player_id, p_season_id)`.
- **Últimos partidos:** los 4 más recientes («Ver todos los partidos» enseña el resto): rival, minutos, goles, asistencias (al portero, encajados), MVP y la nota. Con la votación abierta, «Votación abierta hasta el …». Datos: RPC `get_player_match_log(p_player_id, p_season_id, p_competition_id)`.
- **Movimiento** (§11): el apodo entra letra a letra; cada bloque sube al aparecer en pantalla, con las cifras rodando, el medidor llenándose y las barras de la gráfica creciendo, de izquierda a derecha (inspirado en una referencia del propietario).
- No se enseña la media del equipo de toda la temporada: ninguna RPC la da y calcularla en el frontend iría contra la regla de los totales.

## 8. Otras funcionalidades

- **Rankings** (decididos el 2026-12-01, sobre una maqueta aprobada; hechos en 0.17.0). La Plantilla ya da el top 3 de la temporada; esta pantalla aporta la **historia del club**:
  - **Dónde:** `/rankings`, en la barra inferior entre Plantilla y Votar.
  - **Alcance:** **histórico** (todas las temporadas) por defecto, o una temporada, y la competición (Liga y Copa son las mismas en todas). Se eligen con **chips de un toque** (no desplegables, para ahorrar toques en el móvil); la temporada va en la URL (`?temporada=`, sin ella es el histórico) y la competición también (`?competicion=`).
  - **Siete clasificaciones, en este orden:** Goleadores, Asistencias, Goles + asistencias, Mejor valorado, MVPs, Partidos jugados y Tarjetas (rojas y después amarillas).
  - **Mejor valorado:** hace falta tener nota en **al menos un tercio** de los partidos con votación cerrada del equipo en ese alcance (y como mínimo 1); se dice bajo el título. Media = promedio de las notas de cada partido.
  - **Vista:** una tarjeta por clasificación. El **líder es protagonista** (foto grande con aro azul, apodo en grande, la cifra en el bloque azul con su unidad y un «1» enorme de fondo, como el dorsal de la ficha); debajo, hasta el 5.º (2.º y 3.º con el puesto en azul). «Ver todos» enseña el resto. Los empatados comparten puesto (1, 1, 3). No sale quien tiene 0.
  - **Exjugadores** (archivados): en su puesto, con la marca «Exjugador».
  - Datos: RPC `get_rankings(p_season_id, p_competition_id)` (`null` = histórico / todas), que da también `team_rated_matches` para el mínimo.
- **Partidos: calendario y resultados** (decidido el 2026-12-04, sobre una foto de referencia y una maqueta aprobada; hecho en 0.19.0):
  - **Dónde:** `/partidos`, en la barra inferior entre Plantilla y Rankings, para todos los registrados.
  - **Alcance:** una temporada y la competición, con los mismos chips que la Plantilla (`?temporada=&competicion=`).
  - **Pestañas** «Todos», «Jugados» y «Próximos», con su recuento; la elegida va en la URL (`?ver=jugados|proximos`). Jugados = terminados; un partido ya pasado sin terminar sigue en «Próximos», marcado «Pendiente».
  - **Tarjeta:** jornada (o «Copa J2»), estado, los dos equipos en el orden oficial (el local primero; Springfield con su escudo, el rival con sus iniciales: no hay escudos de rivales), el marcador o «VS», fecha, hora y pabellón.
  - **Resultado en color:** verde (`win`) si ganamos, rojo (`danger`) si perdemos y blanco si empatamos, en el marcador y el borde izquierdo. El resultado también se dice con palabras al lector de pantalla.
  - Datos: lectura directa de `matches` con su competición (RLS: todos los registrados leen). No hay totales que calcular.
- **Notificaciones push** (Web Push). Solo llegan a quien las ha activado en su dispositivo. Nota: en iPhone solo funcionan si la PWA está añadida a la pantalla de inicio.

  | Aviso | Cuándo | A quién |
  |---|---|---|
  | **Votación abierta** | Al marcar el partido como terminado (mientras siga abierta la votación) | Votantes de esa temporada: plantilla no archivada y viewers elegidos |
  | **Queda 1 día** | Entre el día 6 y el 7 desde la fecha del partido | Solo los votantes a los que **les falta algún compañero** que jugó ≥1 minuto (sin contarse a sí mismos) |
  | **MVP del partido** | Al cerrarse la votación (día 7), hasta 24 h después | **Todos los registrados** con notificaciones activas |

  - Cada aviso se envía **una sola vez** por partido. Una tarea programada (`pg_cron`, cada 15 minutos) lo comprueba, así que puede llegar hasta 15 minutos tarde.
  - El recordatorio usa **si** alguien ha votado, nunca **qué** ha votado.
  - Los partidos cerrados hace más de 24 h no generan aviso de MVP (evita una avalancha al activar las notificaciones por primera vez).
  - **Cómo se activan** (decidido el 2026-12-03; hecho en 0.18.0): una **campana «Avisos» junto a «Salir»**, arriba a la derecha, por dispositivo. Al pulsarla pide permiso al navegador. En iPhone y iPad sin la app instalada explica cómo añadirla a la pantalla de inicio; si el usuario los bloqueó, que se reactivan en los ajustes del navegador; en un navegador sin Web Push no aparece. Funciona en Chrome, Edge, Firefox, Samsung Internet y Safari (iOS 16.4+ con la app instalada).
  - **Al pulsar el aviso:** «Votación abierta» y «Queda 1 día» abren «Votar»; el del MVP, el inicio.
  - **Un dispositivo, una cuenta:** recibe los avisos de la última cuenta que los activó en él, y cerrar sesión los quita.
- **Sin modo offline** para editar. Siempre con conexión.
- **Sin exportación** a PDF/Excel.
- **Fotos**: solo las suben, cambian o borran el admin y el superadmin. Bucket **público** `player-photos` (máx. 2 MB; webp/jpeg/png): se ven por URL directa sin iniciar sesión, por decisión expresa (más simple y rápido que URLs firmadas).

## 9. Backend implementado (`supabase/migrations/20261114120000_initial_schema.sql`)

### Tablas
`profiles`, `seasons`, `competitions`, `players`, `player_seasons`, `matches`, `match_squad`, `goals`, `missed_penalties`, `votes`, `push_subscriptions`.

### Funciones RPC para el frontend
```js
supabase.rpc('get_squad_stats', { p_season_id, p_competition_id: null }) // null = todas
supabase.rpc('get_player_rating_timeline', { p_player_id, p_season_id })
supabase.rpc('get_season_mvps', { p_season_id })
supabase.rpc('get_player_match_log', { p_player_id, p_season_id, p_competition_id: null }) // 20261122120000
supabase.rpc('get_mvp_ties', { p_season_id }) // solo staff; panel de admin (§12)
supabase.rpc('set_current_season', { p_season_id }) // panel de admin: la actual, en un solo paso
```
`get_player_match_log` da los partidos terminados en los que jugó (≥1 minuto), del más reciente al más antiguo: etiqueta, rival, minutos, goles, asistencias, goles encajados (portero), nota y MVP (solo con la votación cerrada) y fecha de cierre de la votación.
`get_squad_stats` devuelve por jugador: dorsal, apodo, posición, estado, foto, convocatorias, PJ, minutos, goles, asistencias, goles de penalti, penaltis fallados, amarillas, rojas, valoración media, partidos valorados, MVPs, goles encajados y porterías a cero (estas dos solo para porteros).

### Validaciones en la base de datos (triggers y constraints)
- Solo se puede convocar a jugadores de la plantilla de esa temporada.
- No se puede marcar un gol (ni asistir) con 0 minutos jugados.
- No puede haber más goles registrados que `goals_for`, ni bajar `goals_for` por debajo de los goles ya registrados.
- Minutos de 0 a 40, notas solo en medios puntos y sin autovoto.
- **Integridad de los votos (panel de admin, §12):**
  - un partido con votos no se borra ni se reabre, y su fecha no se cambia si eso reabre una votación ya cerrada;
  - a un jugador con votos no se le quita de la convocatoria ni se le deja a 0 minutos; a quien tiene goles o asistencias tampoco se le deja a 0 minutos, ni se le quita de la convocatoria (ni a quien falló un penalti): se borrarían, y también los goles de los compañeros a los que asistió;
  - un partido con convocatoria no cambia de temporada;
  - un voto no se cuela en un partido que se está reabriendo, ni a quien se le están quitando los minutos;
  - la cuenta vinculada a una ficha no la cambia nadie desde la app (un admin podría votarse), y como votante de la temporada solo se elige a un viewer;
  - un partido terminado no puede tener fecha futura;
  - no se quita de la plantilla a quien ya fue convocado esa temporada;
  - el MVP elegido a mano tiene que ser uno de los empatados con la mejor media, con la votación cerrada.

### Probado
31 pruebas en PostgreSQL 16 con una imitación de Supabase Auth: permisos por rol, vínculo de usuarios con fichas, anonimato, cierre de votación, empate de MVP, jugador archivado y cálculos de totales, filtros y gráfica.

### Puesta en marcha
1. Aplicar en orden todas las migraciones de `supabase/migrations/` (SQL Editor, una sola vez cada una).
2. Activar Google en Authentication → Providers.
3. Site URL `http://localhost:5173` mientras se desarrolla; añadir la URL de Vercel al desplegar.
4. Crear el usuario del propietario y ejecutar:
   `update public.profiles set role = 'superadmin' where email = '<correo del propietario>';`
5. **Notificaciones push** (una vez por proyecto; los valores nunca van al repo):
   - En el SQL Editor, guardar en Vault la URL del proyecto y la clave `service_role`:
     `select vault.create_secret('https://<ref>.supabase.co', 'project_url');` y `select vault.create_secret('<clave service_role>', 'secret_key');`
   - Generar claves VAPID (`npx web-push generate-vapid-keys`) y guardarlas como *secrets* de Edge Functions: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` y `VAPID_SUBJECT` (`mailto:` de contacto o URL de la app).
   - Desplegar la función: `npx supabase functions deploy send-push --no-verify-jwt`.
   - La clave secreta de Vault (`secret_key`) es la `sb_secret_…` *default* (Settings → API Keys): la función la compara con la que Supabase le da en `SUPABASE_SECRET_KEYS`.
   - La clave pública VAPID va en `VITE_VAPID_PUBLIC_KEY` (`.env` y variables de Vercel). Para probar en local, las tres claves VAPID en `supabase/functions/.env` (no se sube): `npx supabase functions serve send-push --no-verify-jwt` y la configuración `pwa-supabase-local`.
   - Vigilante de accesos (`watch-abuse`): secrets, despliegue y comprobación en `docs/security/vigilante.md`.

## 10. Pendiente

### Decisiones abiertas
- [x] Pabellón (`venue`) y local/visitante (`is_home`) en `matches`: no se añadieron el 2026-11-19; **añadidos el 2026-12-04** para «Partidos» (migración `20261204120000_match_venue`).
- [x] Nombre real de las competiciones: **Primera División Liga Local** y **Copa**.
- [x] Escudo en alta resolución: `public/escudo-hd.png` (1024×1024); los iconos de la PWA se generan con `npm run icons`.
- [x] Diseño visual: **decidido** el 2026-11-20 (ver §11).

### Por construir
- [x] Edge Function para enviar Web Push y tarea programada (`pg_cron`) para los avisos, y suscripción desde la PWA (0.18.0).

### Orden de trabajo sugerido
1. Crear el proyecto Vite + React + Tailwind + `vite-plugin-pwa`.
2. Cliente de Supabase, login (email + Google) y contexto de sesión con el rol del usuario.
3. Lista de la plantilla (`get_squad_stats`) con selector de temporada y filtro de competición (ver §5, «Pantalla de la plantilla»).
4. Ficha del jugador: estadísticas grandes y ordenadas, más la gráfica (SVG propio, sin librería; decidido el 2026-11-22). Hecha en 0.11.0 (§7), tras la navegación entre pantallas (0.10.0, ADR-0004).
5. Panel de admin: temporadas, jugadores (con foto), plantilla y dorsales, partidos, convocatoria y minutos, goles, tarjetas, penaltis fallados, cerrar partido y desempatar MVP. También competiciones, viewers votantes, copiar la plantilla anterior y usuarios y roles (ver §12). Hecho en 0.12.0-0.15.0.
6. Pantalla de votación para jugadores (ver §6, «Pantalla de votación»).
7. Rankings: histórico y por temporada (§8). Hecho en 0.17.0.
8. Notificaciones push (§8). Hecho en 0.18.0; la prueba en móviles, con una preview de Vercel al empezar el paso 9.
9. Despliegue en Vercel: primero una preview, aplicando las migraciones de push y desplegando `send-push`, para probar los avisos en móviles reales (Android con Chrome, iPhone con la app instalada) con 2-3 compañeros; después, producción.

### Ideas para más adelante
- Generar automáticamente las imágenes de "Convocatoria" y "Resultado final" para Instagram a partir de los datos de la app.

## 11. Diseño visual

Decidido el 2026-11-20 a partir de dos referencias: [Kopetzki](https://www.awwwards.com/sites/kopetzki) y [DeepBook](https://www.awwwards.com/sites/deepbook) (Awwwards). Los ejemplos visuales están en el sistema de diseño del propietario (privado). Lo que manda está aquí y, en el código, en los tokens de `src/index.css`.

### Color

Toda la app es negra, blanca y gris, con el **azul eléctrico** como único color de datos, acciones y lo destacado, igual en todas las pantallas: la pastilla del líder, la cifra destacada de la ficha y la nota de los partidos en que fue MVP (decidido el 2026-11-23). El amarillo queda solo para las tarjetas amarillas. Los dorsales de la lista van en una pastilla azul, como la del líder.

**Una excepción** (decidida el 2026-12-19): las barras de «Partido a partido» (§7) van por colores según la nota, de azul a rojo. La nota se lee también en número (debajo de la barra si cabe, en los datos del partido y en la tabla), para no depender solo del color.

| Token | Color | Para qué |
|---|---|---|
| `bg` | `#000000` | Fondo de todas las pantallas |
| `surface` | `#121417` | Tarjetas y filas destacadas |
| `line` | `#262626` | Líneas finas entre filas (decorativas) |
| `border` | `#6a7681` | Bordes de campos, chips y botones secundarios |
| `text` / `text-muted` | `#ffffff` / `#8a96a3` | Texto principal y secundario |
| `accent` | `#1e6ef3` | Acción principal (con texto blanco), chip seleccionado, pastilla del líder y del dorsal, cifra destacada, medidor, barras de 8 o más en la gráfica de la ficha y foco |
| `accent-text` | `#4d8ef7` | Enlaces, texto azul pequeño y nota de MVP |
| `danger` | `#ff4d4f` | Errores (siempre con una frase), tarjeta roja, botones de borrar, último día de la cuenta atrás de la votación, derrota en «Partidos» y notas de menos de 4 en la gráfica de la ficha |
| `win` | `#34d17a` | Solo la victoria en «Partidos» (marcador y borde de la tarjeta) y las notas desde 6 en la gráfica de la ficha |
| `card-yellow` | `#ffd90f` | Tarjeta amarilla y notas desde 5 en la gráfica de la ficha |
| `orange` | `#ff9a3d` | Solo las notas desde 4 en la gráfica de la ficha |

**Votación:** con los mismos colores que el resto de la app (decidido el 2026-11-27 tras comparar una maqueta con la paleta «Donut» reducida y otra en azul; la Donut quedaba como otra app). El botón de votar, los píxeles de la barra, el progreso y el dorsal sin foto, en `accent`/`accent-text`; la tarjeta, en `surface`; la nota que se está poniendo, en blanco (el 10, en `accent-text`); el aviso de deshacer y tus notas del final, en `accent-text`. Los antiguos tokens `vote-*` se borran.

Todas las combinaciones de texto cumplen WCAG AA: 4,5:1, y 3:1 en texto grande, bordes y foco. Las tarjetas amarilla y roja se dibujan siempre con su forma y su número, no solo con el color.

### Tipografía

- **Archivo** (gratuita y variable). Estrecha (ancho 62,5 %, peso 800) para titulares, cifras (tabulares) y apodos; a ancho normal para el resto.

### Movimiento

- **Cinco animaciones base, con GSAP:**
  - en la entrada (el login), un campo de rayitas verticales que suben por curvas, al estilo de DeepBook, con destellos azules (decidido el 2026-11-21);
  - los titulares, letra a letra;
  - las cifras, que ruedan hasta su valor;
  - la ficha, que avanza con el scroll;
  - la tarjeta de votación, que sigue al dedo y sale deslizándose al votar (derecha) o al saltar (izquierda).
- **En la votación, además** (decidido el 2026-11-27, para que sea llamativa):
  - una portada al entrar («Jornada 5 · Vota a tus compañeros») con rayitas que suben barriendo la pantalla, grises y alguna en azul (el motivo del escudo);
  - la pila: detrás asoman las siguientes tarjetas, y al votar la de detrás sube a su sitio;
  - la barra de la nota (2026-12-28): la cifra rueda y detrás del tirador queda una cola de píxeles azules. Al llegar al 10, los píxeles llenan la barra y salen ondas y chispas; se para sola antes de 5 s;
  - la tarjeta se inclina hacia el lado al que la arrastras;
  - al terminar, «Has votado a todos» letra a letra con la misma animación de rayitas de la portada, y tus notas aparecen una a una, en azul.
  - Con «reducir movimiento», la tarjeta se sigue pudiendo arrastrar (la mueve el dedo), pero sin vuelos ni efectos.
- Solo se animan la posición y la opacidad. Con «reducir movimiento» activado en el dispositivo, nada se mueve.
- Lo que se mueva más de 5 s seguidos lleva un botón para pararlo (WCAG 2.2.2), como el campo de rayitas del login.

### Motivo

- Las rayas verticales del escudo: rayitas finas y grises que fluyen, alguna en azul.

## 12. Panel de admin

Decidido el 2026-11-22. Pensado para el móvil, a pie de pista. El diseño visual se aprueba sobre una maqueta antes de construirlo.

### Acceso e inicio

- `/admin` y sus pantallas, solo para el staff (`admin` y `superadmin`); a los demás, «Esta página no existe». Botón «Admin» en la barra inferior, solo para el staff. La seguridad la da RLS.
- El código del panel se descarga solo al entrar en él. Sin animaciones nuevas.
- **Inicio:** selector de temporada (`?temporada=`), avisos (partidos jugados sin terminar, empates de MVP) y las secciones, en tarjetas con icono: dos columnas en el móvil y tres en escritorio (decidido el 2026-11-26).
- **Confirmaciones:** archivar, quitar, borrar, terminar, reabrir y cambiar roles la piden en el mismo sitio («¿Seguro? Sí, archivar · Cancelar»), sin ventanas emergentes.
- **Errores:** siempre con una frase en español.

### Temporadas y competiciones

- **Temporadas:** crear y editar (nombre, inicio y fin) y marcar la actual (solo una). Al editar, «Borrar» en rojo (decidido el 2026-11-23, por si hubo un error): pide confirmación, se lleva su plantilla y sus votantes, y no se puede si ya tiene partidos.
- **Competiciones:** crear y editar (nombre y tipo: Liga, Copa o Amistoso). Al editar, «Borrar», igual: no se puede si ya tiene partidos.

### Jugadores

- Fichas activas y, aparte, archivadas: foto, apodo, nombre, posición, estado, correo y si tiene cuenta vinculada.
- Crear y editar: nombre, apellidos, apodo (opcional), correo (opcional), posición y estado.
- Archivar y recuperar. No se borran. Un archivado no entra en temporadas nuevas.
- **Foto:** la app recorta el centro en cuadrado, la reduce a 512 × 512 y la guarda en webp (jpeg si el navegador no sabe webp), con vista previa. Se puede cambiar y quitar.

### Plantilla y votantes (por temporada)

- **Plantilla:** añadir fichas no archivadas con su dorsal (1-99, único en la temporada), cambiar el dorsal, marcar **capitán** (puede haber más de uno; desde 0.21.0) y quitar (solo si no fue convocado esa temporada).
- Con la plantilla vacía, **copiar la de la temporada anterior:** los no archivados, con su dorsal (el capitán no se copia: se elige cada temporada).
- **Votantes:** los viewers, cada uno con «Vota esta temporada». La plantilla vota siempre.

### Partidos

- **Lista** de la temporada: etiqueta (`J5`, `Copa J2`), rival, fecha, resultado y estado: por jugar, por terminar, votación abierta hasta el …, votación cerrada o empate de MVP.
- **Crear y editar:** competición, jornada (propone la siguiente), fecha y hora, rival y resultado. Borrar, solo si no está terminado.
- **Convocatoria,** de la plantilla: por convocado, minutos, amarilla y roja.
- **Goles:** goleador con minutos, tipo y asistente opcional (nunca en penaltis). **Penaltis fallados:** jugador y tipo. Un gol mal apuntado se borra y se apunta otra vez.
- **El marcador manda:** puede haber menos goles apuntados que goles a favor (un gol en propia puerta del rival no se apunta). La app avisa de los que faltan, pero deja terminar.
- **Terminar** pide resultado, que el partido ya se haya jugado y alguien con minutos. Dice hasta cuándo estará abierta la votación (3 días desde que se termina).
- **Reabrir,** solo si nadie ha votado.
- **Con votos, se corrige sin tocar votos:** se pueden corregir resultado, minutos, goles, tarjetas, rival, jornada y competición; lo que afecta a los votos lo impide la base de datos (§9). La fecha se puede corregir, salvo que eso reabra una votación cerrada (las medias ya se vieron y se perdería el anonimato).
- **Desempate de MVP:** con la votación cerrada y empate en la mejor media, el admin elige entre los empatados y puede cambiar su elección.

### Usuarios (solo superadmin)

- Cuentas con correo, nombre, rol y ficha vinculada.
- «Hacer admin» y «Quitar admin» (vuelve a jugador si tiene ficha; si no, a viewer). Ni la propia cuenta ni la de otro superadmin se cambian desde la app.
