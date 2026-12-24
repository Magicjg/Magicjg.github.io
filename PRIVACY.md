# Privacidad en AJ · Personal Projects Suite

Actualizado el 15 de diciembre de 2026. Alan Juarez mantiene estas herramientas web. Puedes enviar un [mensaje privado por LinkedIn](https://www.linkedin.com/in/alan-juarez-254735259/). LinkedIn gestiona los mensajes bajo sus propias condiciones y puede requerir una cuenta. Este aviso describe las aplicaciones web. Los instaladores y sitios externos tienen sus propias condiciones.

## Al visitar el sitio

GitHub Pages entrega páginas, imágenes, bibliotecas y modelos. [GitHub describe el registro de IP por motivos de seguridad](https://docs.github.com/en/pages/getting-started-with-github-pages/what-is-github-pages). Al abrir un enlace externo, el destino recibe tu solicitud. No se identificó analítica publicitaria propia en las páginas revisadas.

El catálogo guarda favoritas en el almacenamiento local del navegador. La búsqueda y la categoría pueden quedar en la URL mediante los parámetros q y grupo. Al compartir, volver a cargar o guardar esa dirección puedes incluir esos términos. Evita introducir secretos y elimina los parámetros antes de compartirla.

## Cómo funciona cada herramienta

| Herramienta | Qué ocurre con los datos |
|---|---|
| MergeMasterPDF | El navegador reúne PDF e imágenes. Un proyecto ZIP incluye los originales activos, incluso páginas retiradas de la vista. Para compartir, revisa el PDF exportado. |
| PDFShield | Un proceso local utiliza la contraseña para proteger o desbloquear el PDF. Una copia desbloqueada puede leerse sin contraseña. |
| MergeMasterSheets | Los libros XLSX y CSV se combinan en memoria. Las descargas pueden contener filas de varios archivos y hojas. |
| DataConverter | Las tablas y los textos se convierten localmente. Al copiar, el resultado pasa al portapapeles. Revisa también el archivo exportado. |
| XSDocValidator | Los documentos y esquemas se validan localmente. Los proyectos incluyen los originales y los errores del informe pueden mostrar valores del documento. |
| XMLDiffStudio | La comparación de XML se ejecuta en el navegador. Los resultados compartidos pueden revelar texto, atributos y rutas de los documentos. |
| TextDiffStudio | Los textos se comparan en tu dispositivo. Un informe puede incluir fragmentos de ambas versiones. |
| MergeMasterImages | El navegador compone las imágenes que seleccionas. Revisa la vista completa antes de exportar o compartir. |
| ColorStudio | El navegador extrae colores de la imagen. Al copiar, el valor seleccionado pasa al portapapeles. |
| ImageCut | Se descargan el modelo y el motor desde el sitio. La imagen se procesa en tu dispositivo. |
| MockupStudio | Las capturas y composiciones se procesan en el navegador. Oculta nombres, mensajes y otros datos visibles antes de exportar. |
| IconForge | Las imágenes que eliges, pegas o arrastras se procesan localmente. Los paquetes incluyen los iconos generados y, según el formato, archivos de configuración. |
| FileForge | Los archivos se empaquetan o extraen en tu dispositivo. Los ZIP pueden incluir nombres de carpetas y el contenido íntegro de los archivos. |
| AudioStudio | El audio se decodifica y edita en tu dispositivo. Los fragmentos exportados pueden contener voces reconocibles. |
| ChartStudio | La tabla se procesa en el navegador. El proyecto JSON contiene la tabla completa de la hoja del editor, incluidas columnas ocultas en la gráfica. Las imágenes y el PDF contienen la gráfica. |
| MarkdownStudio | El texto se procesa en esta pestaña y no se guarda automáticamente. La vista previa muestra el HTML como texto y sustituye las imágenes por descripciones. Al abrir enlaces web visitas sitios externos. |
| WeatherStudio | Open-Meteo recibe tu IP, el texto de búsqueda y las coordenadas redondeadas de cada consulta. Al abrir se consulta Ciudad de México. Solo se solicita ubicación si pulsas Mi ubicación. Guardamos las ciudades favoritas en este navegador hasta que las quites. La ubicación del dispositivo no se guarda como favorita. |
| WorldClock | WorldClock usa el reloj y las zonas horarias del navegador sin solicitar ubicación. Las zonas elegidas, la referencia y el formato de hora se guardan en este navegador. Restablecer borra esas preferencias. Las fechas de consulta no se guardan. |
| GameRadar | CheapShark recibe tu IP y las consultas de ofertas, títulos e identificadores de juegos. Frankfurter recibe tu IP al consultar USD/MXN. Los favoritos y objetivos se guardan en este navegador hasta que los quites. Las ofertas abren enlaces de CheapShark hacia tiendas externas. |
| CurrencyForge | Frankfurter recibe tu IP, las divisas y las fechas al abrir la app o cambiar la consulta. El importe se calcula en tu dispositivo. Los pares favoritos se guardan en este navegador hasta que los quites. |
| UnitForge | Los cálculos se hacen localmente. Al copiar, el resultado pasa al portapapeles. |
| QRStudio | El QR codifica los datos ingresados, incluidas claves Wi-Fi o contactos. Quien lo escanee podrá leerlos. Copiar envía la imagen al portapapeles. |
| CodeStudio | El borrador se guarda en este navegador y se ejecuta en una vista aislada. No pegues secretos. Un proyecto exportado y abierto aparte queda fuera de ese aislamiento. |
| NetPulse | La medición intercambia tráfico de prueba con Cloudflare, que recibe tu IP. Usa bytes generados y conserva hasta 30 resultados en este navegador. |
| Radar de precios | El modo local guarda productos en tu navegador. Las cuentas usan Supabase. Las alertas pueden mostrar precios en pantalla bloqueada. Mercado Libre está pendiente de configuración y validación. |

Si me escribes, usaré tu nombre de perfil y los datos que decidas compartir para responderte. No envíes documentos ni credenciales.

Los archivos seleccionados para el procesamiento local no se envían a AJ como parte de esas operaciones. Cierra la pestaña para terminar la sesión de trabajo. Las aplicaciones de este dominio comparten origen. Si usas un equipo compartido, cierra la sesión de Radar y revisa los datos locales antes de dejarlo. Las descargas, el portapapeles, la caché, los borradores y otros datos persistentes se administran por separado.

## Radar de precios

- El modo local guarda productos e historial en el navegador. La sesión de Supabase usa almacenamiento de sesión. El servicio de caché de Radar incluye archivos estáticos y configuración pública, no la lista de productos de la cuenta.
- Al abrir Radar se solicitan recursos de jsDelivr y Google Fonts y se consulta configuración de Supabase. Fotos de productos pueden solicitarse a dominios de Mercado Libre. Estas conexiones proporcionan al destino datos técnicos como IP y navegador.
- En modo conectado, Supabase gestiona identidad, correo, identificador y sesión. Google interviene si eliges ese acceso. La administración puede consultar las solicitudes de cuenta y tomar decisiones de acceso. Se almacenan por cuenta productos, enlaces, precios, metas e historial.
- Si la integración está habilitada y autorizada, las funciones de servidor consultan Mercado Libre y conservan identificadores y tokens OAuth para actualizar los precios. El código solicita lectura y acceso para renovaciones. La disponibilidad y frecuencia reales dependen del despliegue.
- Si activas notificaciones, se guardan la dirección del dispositivo para notificaciones y las claves de suscripción. Los servicios de entrega intervienen en el envío. El nombre del producto y los precios pueden verse en la pantalla bloqueada.

Al eliminar un producto, la base activa elimina por relación sus precios y alertas. No se encontró una caducidad general de productos o precios. La eliminación de una cuenta de autenticación tiene relaciones de borrado en cascada. Esto no acredita el borrado inmediato en copias de respaldo.

## Marca y fondos

La paleta escribe el color en el portapapeles al pulsar un botón. Las ediciones animadas muestran la hora local sin transmitirla. Las vistas se cargan al solicitarlas y se detienen al cerrar.

## Qué puedes controlar

Las preferencias y borradores locales pueden persistir entre visitas. Quita favoritas con la estrella, borra el historial de NetPulse desde la herramienta o reemplaza el borrador de CodeStudio con Nuevo. Guarda antes una copia de lo que quieras conservar. Borrar los datos de magicjg.github.io puede afectar a varias aplicaciones del mismo origen. Los archivos descargados y el portapapeles se gestionan aparte.

En Radar, cerrar sesión o borrar los datos del navegador no elimina la cuenta en la nube. Puedes retirar el permiso de notificaciones del navegador. Para consultar datos o solicitar su eliminación, utiliza el [contacto del portafolio](https://magicjg.github.io/portafolio.html#scrollspyHeading4) sin incluir contraseñas ni tokens.

## Solicitudes y cambios

Puedes solicitar acceso, corrección, eliminación u oposición al tratamiento y retirar permisos mediante el contacto indicado. Menciona la herramienta y tu solicitud. Evita incluir documentos, claves o tokens. Podrá ser necesario verificar tu identidad. La conservación de registros técnicos y respaldos depende del proveedor y no se ha confirmado un plazo único. Publicaré los cambios de este aviso aquí con su fecha de actualización.
