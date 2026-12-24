# AJ · Personal Projects Suite

[Portafolio de Alan Juarez y catálogo de 23 aplicaciones web](https://magicjg.github.io/).

La [edición 2026.12.24](RELEASE.md) incorpora [WeatherStudio](https://magicjg.github.io/weatherstudio.html). Consulta el clima y el pronóstico de 14 días desde **Información y seguimiento**, junto a WorldClock, CurrencyForge, GameRadar y Radar de precios.

Sirve esta carpeta por HTTP en desarrollo, por ejemplo con `python -m http.server 8080 --bind 127.0.0.1`. Abre la raíz en el navegador. Algunas funciones requieren un contexto seguro. El sitio es estático. Radar tiene un backend independiente y su configuración pública puede apuntar a servicios reales. Usa un entorno aislado para pruebas de cuentas.

- [Sistema de diseño](BRAND.md)
- [Seguridad](SECURITY.md) y [privacidad](PRIVACY.md)
- [Licencias por proyecto](LICENSING.md) y [atribuciones](THIRD_PARTY_NOTICES.md)

Antes de publicar revisa rutas relativas, funciones en móvil y escritorio, política de caché, licencias, secretos y el contenido de las descargas. Evita almacenar originales de marca, credenciales, datos de prueba personales e informes privados dentro del árbol público.
