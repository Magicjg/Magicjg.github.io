(() => {
	"use strict";
	const install = document.querySelector("#installRadar");
	const guide = document.querySelector("#installGuide");
	const notice = document.querySelector("#radarNetwork");
	const standalone = matchMedia("(display-mode: standalone)");
	const apple = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
		(navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
	const android = /Android/.test(navigator.userAgent);
	let promptEvent;
	let installed = false;
	const openedOffline = !navigator.onLine || document.documentElement.hasAttribute("data-offline");

	function update() {
		install.hidden = installed || standalone.matches || navigator.standalone === true ||
			openedOffline || !navigator.onLine || !(apple || android || promptEvent);
		notice.hidden = !openedOffline && navigator.onLine;
		notice.textContent = openedOffline
			? "Sin conexión. Puedes explorar la demo. Vuelve a conectarte para acceder a tu cuenta."
			: "Sin conexión. Las consultas y los cambios requieren internet.";
	}

	window.addEventListener("offline", update);
	window.addEventListener("online", () => {
		if (openedOffline) location.reload();
		else update();
	});
	document.querySelector("#retryRadar").hidden = !openedOffline;
	document.querySelector("#retryRadar").addEventListener("click", () => location.reload());
	standalone.addEventListener("change", update);
	window.addEventListener("beforeinstallprompt", event => {
		event.preventDefault();
		promptEvent = event;
		update();
	});
	window.addEventListener("appinstalled", () => {
		installed = true;
		promptEvent = null;
		guide.close();
		update();
	});

	install.addEventListener("click", async () => {
		if (promptEvent) {
			const current = promptEvent;
			promptEvent = null;
			try {
				await current.prompt();
				const choice = await current.userChoice;
				if (choice.outcome === "accepted") installed = true;
				update();
				return;
			} catch {
				// Some browsers only support installation from their menu.
			}
		}
		document.querySelector("#installSteps").textContent = apple
			? "Abre Radar en Safari. Toca Compartir y elige Agregar a pantalla de inicio. Si aparece Abrir como app web, actívalo y pulsa Agregar."
			: "Abre el menú de tu navegador y elige Instalar aplicación o Agregar a la pantalla principal. Confirma la instalación.";
		guide.showModal();
	});
	document.querySelector("#closeInstall").addEventListener("click", () => guide.close());
	update();
	if ("serviceWorker" in navigator && window.isSecureContext) {
		navigator.serviceWorker.register("./radar-sw.js", { scope: "./radar.html" })
			.catch(() => console.warn("No se pudo habilitar la demo sin conexión."));
	}
})();
