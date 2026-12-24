(() => {
  const $ = id => document.getElementById(id);
  const about = $("ajAbout");
  if (about) {
    const name = document.title.split(" · ")[0].split(" | ")[0];
    const info = document.createElement("dialog");
    info.className="aj-dialog";
    info.innerHTML='<p class="aj-kicker">AJ / PERSONAL PROJECTS SUITE · UI v1.0</p><h2></h2><p class="purpose"></p><p class="handling"></p><p><a href="./confianza.html">Privacidad, seguridad y créditos ↗</a></p><form method="dialog"><button>Cerrar</button></form>';
    info.querySelector("h2").textContent = name;
    info.querySelector(".purpose").textContent = document.querySelector('meta[name="description"]')?.content || "Proyecto independiente de Alan Juarez.";
    const page = location.pathname.split("/").pop();
    info.querySelector(".handling").textContent = ({
      "mergemasterpdf.html": "El navegador reúne PDF e imágenes. Un proyecto ZIP incluye los originales activos, incluso páginas retiradas de la vista. Para compartir, revisa el PDF exportado.",
      "pdfshield.html": "Un proceso local utiliza la contraseña para proteger o desbloquear el PDF. Una copia desbloqueada puede leerse sin contraseña.",
      "mergemastersheets.html": "Los libros XLSX y CSV se combinan en memoria. Las descargas pueden contener filas de varios archivos y hojas.",
      "dataconverter.html": "Las tablas y los textos se convierten localmente. Al copiar, el resultado pasa al portapapeles. Revisa también el archivo exportado.",
      "xsdocvalidator.html": "Los documentos y esquemas se validan localmente. Los proyectos incluyen los originales y los errores del informe pueden mostrar valores del documento.",
      "xmldiffstudio.html": "La comparación de XML se ejecuta en el navegador. Los resultados compartidos pueden revelar texto, atributos y rutas de los documentos.",
      "textdiffstudio.html": "Los textos se comparan en tu dispositivo. Un informe puede incluir fragmentos de ambas versiones.",
      "mergemasterimages.html": "El navegador compone las imágenes que seleccionas. Revisa la vista completa antes de exportar o compartir.",
      "colorstudio.html": "El navegador extrae colores de la imagen. Al copiar, el valor seleccionado pasa al portapapeles.",
      "imagecut.html": "Se descargan el modelo y el motor desde el sitio. La imagen se procesa en tu dispositivo.",
      "mockupstudio.html": "Las capturas y composiciones se procesan en el navegador. Oculta nombres, mensajes y otros datos visibles antes de exportar.",
      "iconforge.html": "Las imágenes que eliges, pegas o arrastras se procesan localmente. Los paquetes incluyen los iconos generados y, según el formato, archivos de configuración.",
      "fileforge.html": "Los archivos se empaquetan o extraen en tu dispositivo. Los ZIP pueden incluir nombres de carpetas y el contenido íntegro de los archivos.",
      "audiostudio.html": "El audio se decodifica y edita en tu dispositivo. Los fragmentos exportados pueden contener voces reconocibles.",
      "chartstudio.html": "La tabla se procesa en el navegador. El proyecto JSON contiene la tabla completa de la hoja del editor, incluidas columnas ocultas en la gráfica. Las imágenes y el PDF contienen la gráfica.",
      "markdownstudio.html": "El texto se procesa en esta pestaña y no se guarda automáticamente. La vista previa muestra el HTML como texto y sustituye las imágenes por descripciones. Al abrir enlaces web visitas sitios externos.",
      "weatherstudio.html": "Open-Meteo recibe tu IP, el texto de búsqueda y las coordenadas redondeadas de cada consulta. Al abrir se consulta Ciudad de México. Solo se solicita ubicación si pulsas Mi ubicación. Guardamos las ciudades favoritas en este navegador hasta que las quites. La ubicación del dispositivo no se guarda como favorita.",
      "worldclock.html": "WorldClock usa el reloj y las zonas horarias del navegador sin solicitar ubicación. Las zonas elegidas, la referencia y el formato de hora se guardan en este navegador. Restablecer borra esas preferencias. Las fechas de consulta no se guardan.",
      "gameradar.html": "CheapShark recibe tu IP y las consultas de ofertas, títulos e identificadores de juegos. Frankfurter recibe tu IP al consultar USD/MXN. Los favoritos y objetivos se guardan en este navegador hasta que los quites. Las ofertas abren enlaces de CheapShark hacia tiendas externas.",
      "currencyforge.html": "Frankfurter recibe tu IP, las divisas y las fechas al abrir la app o cambiar la consulta. El importe se calcula en tu dispositivo. Los pares favoritos se guardan en este navegador hasta que los quites.",
      "unitforge.html": "Los cálculos se hacen localmente. Al copiar, el resultado pasa al portapapeles.",
      "qrstudio.html": "El QR codifica los datos ingresados, incluidas claves Wi-Fi o contactos. Quien lo escanee podrá leerlos. Copiar envía la imagen al portapapeles.",
      "codestudio.html": "El borrador se guarda en este navegador y se ejecuta en una vista aislada. No pegues secretos. Un proyecto exportado y abierto aparte queda fuera de ese aislamiento.",
      "netpulse.html": "La medición intercambia tráfico de prueba con Cloudflare, que recibe tu IP. Usa bytes generados y conserva hasta 30 resultados en este navegador.",
      "radar.html": "El modo local guarda productos en tu navegador. Las cuentas usan Supabase. Las alertas pueden mostrar precios en pantalla bloqueada. Mercado Libre está pendiente de configuración y validación."
    })[page] || "La herramienta procesa el contenido en este dispositivo. Revisa los archivos antes de compartirlos.";
    document.body.append(info);
    about.onclick=()=>info.showModal();
  }
  for (const button of document.querySelectorAll("[data-hex]")) {
    button.onclick=async()=>{
      try {await navigator.clipboard.writeText(button.dataset.hex);$("feedback").textContent="Copiado · "+button.dataset.hex;}
      catch {window.prompt("Copia el color",button.dataset.hex);}
    };
  }
  for (const button of document.querySelectorAll("[data-play]")) {
    button.onclick=()=>{
      const dialog=$("demoWindow");
      const frame=dialog.querySelector("iframe");
      frame.src=button.dataset.play;
      frame.title=button.textContent;
      dialog.onclose=()=>frame.removeAttribute("src");
      dialog.showModal();
    };
  }

  if (document.querySelector(".lab #speed")) {
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    const chip = document.querySelector(".lab .chip");
    const pause = $("pause");
    const update = () => {
      pause.disabled = $("speed").disabled = reduce.matches;
      $("motion").textContent = reduce.matches ? "Tu dispositivo tiene activada la reducción de movimiento." : "Cambia el tiempo que tarda la luz en recorrer las pistas.";
    };
    update();
    reduce.addEventListener("change", update);
    $("speed").oninput = event => {
      chip.style.setProperty("--period", event.target.value + "s");
      $("seconds").textContent = event.target.value + " s";
    };
    pause.onclick = () => {
      pause.textContent = chip.classList.toggle("paused") ? "Reanudar" : "Pausar";
    };
  }
})();
