# MergeMasterSheets web

Editor local de CSV y XLSX enlazado desde la portada y el portafolio. Ejecutar en un servidor HTTP estático desde la raíz del sitio. No requiere cuenta ni envía documentos al servidor.

- La primera fila con datos define los encabezados. Los encabezados repetidos reciben sufijos numéricos.
- En modo grupo, Ventas_1 y Ventas_2 se unen. En modo separación cada hoja de Excel genera una tabla y los CSV se dividen en bloques de filas.
- Los duplicados se identifican por los valores de las claves convertidos a texto. Se conserva la primera fila en el orden elegido. El origen no forma parte de la clave.
- Vista previa de las primeras 100 filas de cada tabla. Se exporta el resultado completo, en ZIP si hay varias tablas.
- Se leen valores, incluidas fórmulas con resultado guardado. No se preservan fórmulas, gráficos, macros o estilos. No se admiten libros cifrados. El tamaño práctico depende de la memoria del navegador.
- ExcelJS 4.4.0 y Papa Parse 5.7.2 están en vendor con sus licencias. JSZip 3.10.1 se comparte con MergeMasterPDF.

La distribución web de ExcelJS parte de lib/exceljs.bare.js con uuid 11.1.1. Solo se usan libros XLSX en memoria. No se utiliza el lector de archivos de Node ni la protección criptográfica de hojas. Para CSV se usa Papa Parse. Véanse los [avisos de las dependencias integradas](vendor/THIRD-PARTY.txt).
