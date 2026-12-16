# Seguridad de AJ · Personal Projects Suite

## Informar de un problema

Envía un mensaje privado a [Alan Juarez en LinkedIn](https://www.linkedin.com/in/alan-juarez-254735259/). Indica «Seguridad AJ» y el nombre de la aplicación. No abras una incidencia pública con datos sensibles.

Indica la página o versión, el navegador, el comportamiento observado y el impacto. Usa un ejemplo sintético y elimina los parámetros de la URL y los identificadores de personas. No envíes contraseñas, tokens, archivos personales, claves de notificaciones ni capturas sin censurar. Si se requiere material sensible, acuerda primero un canal apropiado.

Este documento se refiere al sitio web de este repositorio. Para las ediciones de escritorio revisa también las instrucciones de su propio repositorio. No se promete un plazo de respuesta.

## Para quienes mantienen el sitio

- Trata cualquier archivo enviado al repositorio público como público, aunque la interfaz no lo enlace. Revisa los archivos nuevos, el contenido preparado para commit, los archivos comprimidos y la procedencia de imágenes, fuentes y dependencias.
- Los valores públicos de configuración del navegador no sustituyen los controles de acceso. Mantén las credenciales de servidor en los servicios autorizados. Comprueba RLS, separación por cuenta, aprobación y suspensión en un entorno de pruebas con datos sintéticos.
- Si se sospecha una filtración, limita el acceso, revoca o rota la credencial en su proveedor, revisa su uso y conserva un registro privado sin secretos. Retirar una cadena de la última versión no revoca una credencial. Cualquier intervención sobre el historial exige una decisión específica.
- Mantén las pruebas locales separadas de las cuentas y datos reales. Comprueba las vistas aisladas, los límites de carga, la apertura de archivos y las dependencias antes de desplegar.
- No incluyas informes privados de auditoría, exportaciones de bases de datos, registros de usuarios ni originales de marca en incidencias, artefactos públicos o commits.
