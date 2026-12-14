(() => {
	"use strict";

	const STORAGE_KEY = "magicjg.priceRadar.v1";
	const currencyFormatters = new Map();
	function formatCurrency(value, currencyCode = "MXN") {
		const code = /^[A-Z]{3}$/.test(currencyCode) ? currencyCode : "MXN";
		if (!currencyFormatters.has(code)) {
			currencyFormatters.set(code, new Intl.NumberFormat("es-MX", {
				style: "currency",
				currency: code,
				maximumFractionDigits: 2,
			}));
		}
		return currencyFormatters.get(code).format(value);
	}
	const dateFormatter = new Intl.DateTimeFormat("es-MX", {
		day: "numeric",
		month: "short",
		year: "numeric",
		hour: "2-digit", minute: "2-digit",
	});

	const form = document.querySelector("#productForm");
	if (!form) return;
	const cloudConfig = window.RADAR_SUPABASE_CONFIG || {};
	const cloudMode = Boolean(cloudConfig.url && cloudConfig.anonKey && window.supabase?.createClient);
	const supabaseClient = cloudMode
		? window.supabase.createClient(cloudConfig.url, cloudConfig.anonKey, {
			auth: { storage: window.sessionStorage, storageKey: "radar.auth.v1", flowType: "pkce" },
		})
		: null;
	const cloudAuth = document.querySelector("#cloudAuth");
	const trackerApp = document.querySelector("#trackerApp");
	const authForm = document.querySelector("#authForm");
	const accountControls = document.querySelector("#accountControls");
	const authMessage = document.querySelector("#authMessage");

	const productsGrid = document.querySelector("#productsGrid");
	const emptyState = document.querySelector("#emptyState");
	const formMessage = document.querySelector("#formMessage");
	const searchInput = document.querySelector("#productSearch");
	const priceDialog = document.querySelector("#priceDialog");
	const updateForm = document.querySelector("#priceUpdateForm");
	const updatedPriceInput = document.querySelector("#updatedPrice");
	let editingProductId = null;
	let sessionVersion = 0;
	let products = cloudMode ? [] : loadProducts();

	if (cloudMode) {
		cloudAuth.hidden = false;
		trackerApp.hidden = true;
		document.querySelector("#manualNameField").hidden = true;
		document.querySelector("#manualPriceField").hidden = true;
		document.querySelector("#productName").required = false;
		document.querySelector("#productPrice").required = false;
		document.querySelector(".tracker-form-row").classList.add("is-cloud");
		document.querySelector("#productUrl").placeholder = "https://articulo.mercadolibre.com.mx/MLM...";
		document.querySelector(".tracker-notice p").textContent = "Mercado Libre está en revisión. Cuando se habilite, podrás conectar tu cuenta y seguir publicaciones de México.";
		document.querySelector(".tracker-form .panel-heading h2").textContent = "Seguir en Mercado Libre";
		document.querySelector(".tracker-form .panel-heading p").textContent = "Pega el enlace de una publicación activa de México.";
		document.querySelector("#productForm button[type=submit]").innerHTML = 'Consultar y agregar <span aria-hidden="true">→</span>';
		document.querySelector(".tracker-app-footer span:last-child").textContent = "Historial guardado en tu cuenta de Supabase";
	}

	function isValidPrice(value) {
		return Number.isFinite(value) && value > 0;
	}

	function safeProductUrl(value) {
		try {
			const parsed = new URL(value);
			return ["http:", "https:"].includes(parsed.protocol) ? parsed.href : null;
		} catch {
			return null;
		}
	}

	function cleanProduct(product) {
		if (!product || typeof product !== "object") return null;
		const url = safeProductUrl(product.url);
		const currencyCode = typeof product.currencyCode === "string" ? product.currencyCode : "MXN";
		const history = Array.isArray(product.history)
			? product.history
					.filter((entry) => entry && isValidPrice(Number(entry.price)) && !Number.isNaN(Date.parse(entry.date)))
					.map((entry) => ({
						price: Number(entry.price),
						date: new Date(entry.date).toISOString(),
						currencyCode: typeof entry.currencyCode === "string" ? entry.currencyCode : currencyCode,
					}))
			: [];
		const target = product.targetPrice == null ? null : Number(product.targetPrice);

		if (!url || !String(product.name || "").trim() || history.length === 0) return null;

		return {
			id: String(product.id || makeId()),
			name: String(product.name).trim().slice(0, 100),
			url,
			targetPrice: isValidPrice(target) ? target : null,
			currencyCode,
			targetCurrencyCode: product.targetCurrencyCode || currencyCode,
			createdAt: product.createdAt && !Number.isNaN(Date.parse(product.createdAt))
				? new Date(product.createdAt).toISOString()
				: history[0].date,
			history,
		};
	}

	function loadProducts() {
		try {
			const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
			return Array.isArray(saved) ? saved.map(cleanProduct).filter(Boolean) : [];
		} catch {
			return [];
		}
	}

	function saveProducts() {
		try {
			localStorage.setItem(STORAGE_KEY, JSON.stringify(products));
			return true;
		} catch {
			formMessage.textContent = "No se pudo guardar. Revisa el espacio disponible del navegador.";
			return false;
		}
	}

	function makeId() {
		return window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
	}

	function makeElement(tag, className, text) {
		const element = document.createElement(tag);
		if (className) element.className = className;
		if (text !== undefined) element.textContent = text;
		return element;
	}

	function latestPrice(product) {
		return product.history[product.history.length - 1].price;
	}

	function historyInProductCurrency(product) {
		const currentCurrency = product.currencyCode || "MXN";
		return product.history.filter((entry) => (entry.currencyCode || currentCurrency) === currentCurrency);
	}

	let chartId = 0;
	function drawChart(product, entries) {
		const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
		svg.setAttribute("class", "product-chart");
		svg.setAttribute("viewBox", "0 0 320 100");
		svg.setAttribute("preserveAspectRatio", "none");
		svg.setAttribute("role", "img");
		svg.setAttribute("aria-label", `Historial de ${product.name}, ${entries.length} registros`);

		[18, 50, 82].forEach((y) => {
			const line = document.createElementNS(svg.namespaceURI, "line");
			line.setAttribute("x1", "0");
			line.setAttribute("x2", "320");
			line.setAttribute("y1", String(y));
			line.setAttribute("y2", String(y));
			svg.append(line);
		});

		const values = entries.map((entry) => entry.price);
		const start = Date.parse(entries[0].date);
		const end = Date.parse(entries.at(-1).date);
		const min = Math.min(...values);
		const max = Math.max(...values);
		const range = max - min || Math.max(max * 0.04, 1);
		const points = values.map((value, index) => {
			const x = end === start ? 160 : 5 + ((Date.parse(entries[index].date) - start) / (end - start)) * 310;
			const y = min === max ? 50 : 84 - ((value - min) / range) * 66;
			return `${x.toFixed(1)},${y.toFixed(1)}`;
		});

		const gradientId = "shade-" + (++chartId);
		function shape(tag, attrs, parent = svg) {
			const node = document.createElementNS(svg.namespaceURI, tag);
			for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
			parent.append(node);
			return node;
		}
		const gradient = shape("linearGradient", {id:gradientId,x1:0,y1:0,x2:0,y2:1},shape("defs",{}));
		shape("stop", {offset:"0%", "stop-color":"#55e7ba", "stop-opacity":".23"},gradient);
		shape("stop", {offset:"100%", "stop-color":"#55e7ba", "stop-opacity":0},gradient);
		if (points.length > 1) shape("polygon", {points:"5,98 "+points.join(" ")+" 315,98",fill:"url(#"+gradientId+")"});
		const polyline = document.createElementNS(svg.namespaceURI, "polyline");
		polyline.setAttribute("points", points.join(" "));
		svg.append(polyline);

		const [lastX, lastY] = points[points.length - 1].split(",");
		const circle = document.createElementNS(svg.namespaceURI, "circle");
		circle.setAttribute("cx", lastX);
		circle.setAttribute("cy", lastY);
		circle.setAttribute("r", "4");
		svg.append(circle);
		const figure = makeElement("div", "chart-wrap");
		const info = makeElement("div", "chart-readout");
		const stamp = makeElement("time");
		const change = makeElement("strong");
		info.append(stamp, change);
		const cursor = shape("line", {class:"cursor",y1:"6",y2:"96"});
		const valueText = i => dateFormatter.format(new Date(entries[i].date)) + " · " +
			formatCurrency(entries[i].price, product.currencyCode);
		let selected;
		function inspect(i) {
			selected = Math.max(0, Math.min(points.length - 1, i));
			const [x,y] = points[selected].split(",");
			cursor.setAttribute("x1",x);
			cursor.setAttribute("x2",x);
			circle.setAttribute("cx",x);
			circle.setAttribute("cy",y);
			stamp.textContent = dateFormatter.format(new Date(entries[selected].date));
			change.textContent = formatCurrency(entries[selected].price, product.currencyCode);
			figure.setAttribute("aria-valuenow", selected + 1);
			figure.setAttribute("aria-valuetext", valueText(selected));
		}
		figure.setAttribute("role","slider");
		figure.setAttribute("aria-label","Historial de precios de " + product.name);
		figure.setAttribute("aria-valuemin","1");
		figure.setAttribute("aria-valuemax",String(entries.length));
		figure.tabIndex = 0;
		figure.addEventListener("keydown", event => {
			const next = {ArrowLeft:selected-1,ArrowDown:selected-1,ArrowRight:selected+1,ArrowUp:selected+1,Home:0,End:entries.length-1}[event.key];
			if (Number.isInteger(next)) { event.preventDefault(); inspect(next); }
		});
		function locate(event) {
			const rect = svg.getBoundingClientRect();
			const ratio = Math.max(0, Math.min(1, ((event.clientX - rect.left) / rect.width * 320 - 5) / 310));
			const at = start + ratio * (end-start);
			let lo = 0, hi = entries.length-1;
			while (lo < hi) {
				const mid = (lo + hi) >> 1;
				if (Date.parse(entries[mid].date) < at) lo = mid+1;
				else hi = mid;
			}
			inspect(lo > 0 && at-Date.parse(entries[lo-1].date) < Date.parse(entries[lo].date)-at ? lo-1 : lo);
		}
		svg.addEventListener("pointerdown", locate);
		svg.addEventListener("pointermove", locate);
		svg.addEventListener("pointerleave", event => { if (event.pointerType === "mouse") inspect(points.length-1); });
		inspect(points.length-1);
		figure.append(svg,info);
		return figure;
	}

	function createStat(label, value, date) {
		const stat = makeElement("div", "product-stat");
		stat.append(makeElement("span", "", label), makeElement("strong", "", value));
		if (date) stat.append(makeElement("span", "", dateFormatter.format(new Date(date))));
		return stat;
	}

	function mapCloudProduct(row) {
		const history = (row.price_snapshots || [])
			.map((entry) => ({
				price: Number(entry.price),
				date: entry.observed_at,
				currencyCode: entry.currency_code || row.currency_code || "MXN",
			}))
			.filter((entry) => isValidPrice(entry.price) && !Number.isNaN(Date.parse(entry.date)))
			.sort((left, right) => Date.parse(left.date) - Date.parse(right.date));
		const url = safeProductUrl(row.product_url);
		if (!history.length || !url || !/^https:\/\/([a-z0-9-]+\.)*mercadolibre\.com\.mx\//i.test(url)) return null;
		return {
			id: row.id,
			name: row.title,
			url,
			image: row.image_url,
			targetPrice: row.target_price == null ? null : Number(row.target_price),
			currencyCode: history.at(-1).currencyCode,
			targetCurrencyCode: row.target_currency_code || row.currency_code || "MXN",
			history,
			lastError: row.last_error,
			lastChecked: row.last_checked_at,
		};
	}

	async function cloudRequest(functionPath, method = "GET", body = undefined) {
		const { data: { session } } = await supabaseClient.auth.getSession();
		if (!session) throw new Error("Inicia sesión para continuar.");
		const response = await fetch(`${cloudConfig.url.replace(/\/$/, "")}/functions/v1/${functionPath}`, {
			method,
			headers: {
				apikey: cloudConfig.anonKey,
				Authorization: `Bearer ${session.access_token}`,
				...(body === undefined ? {} : { "Content-Type": "application/json" }),
			},
			...(body === undefined ? {} : { body: JSON.stringify(body) }),
		});
		const result = await response.json().catch(() => ({}));
		if (!response.ok) {
			const error = new Error(result.error || `El servidor respondió ${response.status}.`);
			error.status = response.status;
			throw error;
		}
		return result;
	}

	async function loadCloudProducts() {
		const version = sessionVersion;
		const { data, error } = await supabaseClient
			.from("products")
			.select("id, title, product_url, image_url, currency_code, target_price, target_currency_code, active, last_error, last_checked_at, created_at")
			.eq("active", true)
			.order("created_at", { ascending: false });
		if (error) throw new Error("No pude cargar los productos guardados en Supabase.");
		const productRows = data || [];
		const productIds = productRows.map((product) => product.id);
		const snapshotsByProduct = new Map();
		for (let start = 0; start < productIds.length; start += 50) {
			const idBatch = productIds.slice(start, start + 50);
			for (let offset = 0; ; offset += 500) {
				const { data: snapshots, error: snapshotError } = await supabaseClient
					.from("price_snapshots")
					.select("id, product_id, price, currency_code, observed_at")
					.in("product_id", idBatch)
					.order("id", { ascending: true })
					.range(offset, offset + 499);
				if (snapshotError) throw new Error("No pude cargar el historial de precios.");
				for (const snapshot of snapshots || []) {
					if (!snapshotsByProduct.has(snapshot.product_id)) snapshotsByProduct.set(snapshot.product_id, []);
					snapshotsByProduct.get(snapshot.product_id).push(snapshot);
				}
				if (!snapshots || snapshots.length < 500) break;
			}
		}
		if (version !== sessionVersion) return;
		products = productRows
			.map((product) => mapCloudProduct({
				...product,
				price_snapshots: snapshotsByProduct.get(product.id) || [],
			}))
			.filter(Boolean);
		render();
	}

	function renderProduct(product) {
		const price = latestPrice(product);
		const format = (value) => formatCurrency(value, product.currencyCode);
		const entries = historyInProductCurrency(product);
		const low = entries.reduce((a, b) => b.price < a.price ? b : a);
		const peak = entries.reduce((a, b) => b.price > a.price ? b : a);
		const high = peak.price;
		const dropFromHigh = high > 0 ? ((high - price) / high) * 100 : 0;
		const targetMatchesCurrency = product.targetPrice !== null && product.targetCurrencyCode === product.currencyCode;
		const reachedTarget = targetMatchesCurrency && price <= product.targetPrice;
		const card = makeElement("article", "product-card");
		card.dataset.productId = product.id;

		const heading = makeElement("div", "product-card-top");
		const productHeading = makeElement("div", "product-card-heading");
		const nameGroup = makeElement("div");
		nameGroup.append(makeElement("h4", "product-name", product.name));
		const host = new URL(product.url).hostname.replace(/^www\./, "");
		nameGroup.append(makeElement("span", "product-store", host));

		const status = makeElement("span", `product-status${reachedTarget ? " is-target" : ""}`,
			reachedTarget ? "Objetivo alcanzado" : product.targetPrice && !targetMatchesCurrency ? "Revisa moneda del objetivo" : product.targetPrice ? "Siguiendo objetivo" : "En seguimiento");
		if (product.image) {
			const photo = makeElement("img", "product-photo");
			photo.alt = "";
			photo.loading = "lazy";
			photo.referrerPolicy = "no-referrer";
			photo.addEventListener("error", () => photo.remove());
			photo.src = product.image;
			productHeading.append(photo);
		}
		nameGroup.append(status);
		productHeading.append(nameGroup);

		const link = makeElement("a", "product-link", "Ver tienda ↗");
		link.href = product.url;
		link.target = "_blank";
		link.rel = "noopener noreferrer";
		heading.append(productHeading, link);
		card.append(heading);

		const priceRow = makeElement("div", "product-price-row");
		priceRow.append(makeElement("strong", "product-current-price", format(price)));
		const changeLabel = entries.length === 1 ? "Primer registro"
			: low.price === high ? "Sin cambios"
			: dropFromHigh > 0
			? `↓ ${dropFromHigh.toFixed(1)}% desde el máximo`
			: "En su máximo registrado";
		priceRow.append(makeElement("span", "product-change", changeLabel));
		card.append(priceRow, drawChart(product, entries));

		const stats = makeElement("div", "product-stats");
		stats.append(
			createStat("Mínimo", format(low.price), low.date),
			createStat("Máximo", format(high), peak.date),
			createStat("Promedio", format(entries.reduce((sum, e) => sum + e.price, 0) / entries.length)),
			createStat("Objetivo", targetMatchesCurrency ? format(product.targetPrice) : product.targetPrice ? "Moneda distinta" : "Sin definir"),
		);
		card.append(stats);

		const checked = product.lastChecked || entries.at(-1).date;
		const details = makeElement("details", "price-history");
		details.append(makeElement("summary", "", "Historial · " + entries.length + (entries.length === 1 ? " registro" : " registros") + " · " + product.currencyCode));
		const list = makeElement("ol", "");
		for (const entry of entries.slice().reverse()) {
			const row = makeElement("li", "");
			row.append(makeElement("time", "", dateFormatter.format(new Date(entry.date))),
				makeElement("strong", "", format(entry.price)));
			list.append(row);
		}
		details.append(list);
		card.append(details, makeElement("p", "product-footnote",
			(cloudMode ? "Última consulta" : "Último registro") + ": " + dateFormatter.format(new Date(checked))));
		if (product.lastError) card.append(makeElement("p", "product-error", product.lastError));

		const actions = makeElement("div", "product-actions");
		const updateButton = makeElement("button", "", cloudMode ? "↻ Consultar precio" : "＋ Registrar precio");
		updateButton.type = "button";
		updateButton.dataset.action = "update";
		const deleteButton = makeElement("button", "delete-product", "Eliminar");
		deleteButton.type = "button";
		deleteButton.dataset.action = "delete";
		actions.append(updateButton, deleteButton);
		card.append(actions);
		return card;
	}

	function render() {
		const query = searchInput.value.trim().toLocaleLowerCase("es-MX");
		const visibleProducts = products.filter((product) =>
			`${product.name} ${new URL(product.url).hostname}`.toLocaleLowerCase("es-MX").includes(query));

		productsGrid.replaceChildren(...visibleProducts.map(renderProduct));
		emptyState.hidden = visibleProducts.length > 0;
		if (addFirst) addFirst.hidden = !cloudMode || products.length > 0;
		if (previewDemo) previewDemo.hidden = !cloudMode || products.length > 0;
		if (products.length === 0) {
			emptyState.querySelector("h2, h3").textContent = "Tu radar está listo";
			emptyState.querySelector("p").textContent = cloudMode ? "Explora un historial de ejemplo mientras Mercado Libre revisa la conexión." : "Agrega un producto para empezar a registrar su precio.";
		} else if (visibleProducts.length === 0) {
			emptyState.querySelector("h2, h3").textContent = "No encontramos productos";
			emptyState.querySelector("p").textContent = "Prueba con otro nombre o tienda en el campo de búsqueda.";
		}

		const targetCount = products.filter((product) => product.targetPrice
			&& product.targetCurrencyCode === product.currencyCode
			&& latestPrice(product) <= product.targetPrice).length;
		const currencyCodes = new Set(products.map((product) => product.currencyCode || "MXN"));
		const lowest = products.length && currencyCodes.size === 1 ? Math.min(...products.map(latestPrice)) : null;
		document.querySelector("#metricCount").textContent = String(products.length);
		document.querySelector("#metricTargets").textContent = String(targetCount);
		document.querySelector("#metricLowest").textContent = lowest === null
			? (products.length ? "Varias monedas" : "—")
			: formatCurrency(lowest, products[0].currencyCode);
		document.querySelector("#productCountLabel").textContent = products.length
			? `${products.length} ${products.length === 1 ? "producto guardado" : "productos guardados"}`
			: "Todavía no hay productos guardados.";
	}

	form.addEventListener("submit", async (event) => {
		event.preventDefault();
		formMessage.textContent = "";
		if (cloudMode) {
			try {
				const targetText = form.elements.target.value.trim();
				await cloudRequest("add-mercadolibre-product", "POST", {
					url: form.elements.url.value.trim(),
					targetPrice: targetText ? Number(targetText) : null,
				});
				form.reset();
				searchInput.value = "";
				await loadCloudProducts();
				selectView("products");
				formMessage.textContent = "Precio consultado y producto guardado.";
			} catch (error) {
				formMessage.textContent = error instanceof Error ? error.message : "No se pudo agregar el producto.";
			}
			return;
		}

		const name = form.elements.name.value.trim();
		const url = safeProductUrl(form.elements.url.value.trim());
		const price = Number(form.elements.price.value);
		const targetText = form.elements.target.value.trim();
		const targetPrice = targetText ? Number(targetText) : null;

		if (!url) {
			formMessage.textContent = "Escribe un enlace válido que comience con http:// o https://.";
			return;
		}
		if (!isValidPrice(price) || (targetPrice !== null && !isValidPrice(targetPrice))) {
			formMessage.textContent = "El precio debe ser un número mayor que cero.";
			return;
		}

		products.unshift({
			id: makeId(),
			name,
			url,
			targetPrice,
			currencyCode: "MXN",
			targetCurrencyCode: "MXN",
			createdAt: new Date().toISOString(),
			history: [{ price, date: new Date().toISOString(), currencyCode: "MXN" }],
		});
		saveProducts();
		form.reset();
		searchInput.value = "";
		render();
	});

	productsGrid.addEventListener("click", async (event) => {
		const button = event.target.closest("button[data-action]");
		if (!button) return;
		const card = button.closest("[data-product-id]");
		const product = products.find((item) => item.id === card?.dataset.productId);
		if (!product) return;

		if (button.dataset.action === "update") {
			if (cloudMode) {
				button.disabled = true;
				formMessage.textContent = "Consultando Mercado Libre…";
				try {
					await cloudRequest("refresh-price", "POST", { productId: product.id });
					await loadCloudProducts();
					formMessage.textContent = "Precio actualizado desde Mercado Libre.";
				} catch (error) {
					formMessage.textContent = error instanceof Error ? error.message : "No se pudo consultar el precio.";
					button.disabled = false;
				}
				return;
			}
			editingProductId = product.id;
			document.querySelector("#priceDialogProduct").textContent = product.name;
			updatedPriceInput.value = String(latestPrice(product));
			priceDialog.showModal();
			updatedPriceInput.focus();
		} else if (button.dataset.action === "delete" && window.confirm(`¿Eliminar “${product.name}” y su historial?`)) {
			if (cloudMode) {
				const { error } = await supabaseClient.from("products").delete().eq("id", product.id);
				if (error) {
					formMessage.textContent = "No pude eliminar el producto. Revisa tu sesión.";
					return;
				}
				await loadCloudProducts();
				return;
			}
			products = products.filter((item) => item.id !== product.id);
			saveProducts();
			render();
		}
	});

	updateForm.addEventListener("submit", (event) => {
		event.preventDefault();
		const price = Number(updatedPriceInput.value);
		const product = products.find((item) => item.id === editingProductId);
		if (!product || !isValidPrice(price)) return;

		product.history.push({ price, date: new Date().toISOString() });
		saveProducts();
		priceDialog.close();
		editingProductId = null;
		render();
	});

	function closeDialog() {
		priceDialog.close();
		editingProductId = null;
	}

	document.querySelector("#closePriceDialog").addEventListener("click", closeDialog);
	document.querySelector("#cancelPriceUpdate").addEventListener("click", closeDialog);
	priceDialog.addEventListener("click", (event) => {
		if (event.target === priceDialog) closeDialog();
	});
	searchInput.addEventListener("input", render);

	document.querySelector("#exportProducts").addEventListener("click", () => {
		const file = new Blob([JSON.stringify(products, null, 2)], { type: "application/json" });
		const downloadUrl = URL.createObjectURL(file);
		const link = document.createElement("a");
		link.href = downloadUrl;
		link.download = `radar-precios-${new Date().toISOString().slice(0, 10)}.json`;
		link.click();
		URL.revokeObjectURL(downloadUrl);
	});

	async function refreshMercadoLibreStatus() {
		try {
			const status = await cloudRequest("mercadolibre-status");
			const statusLabel = document.querySelector("#connectionStatus");
			statusLabel.textContent = status.connected
				? "Mercado Libre conectado ✓"
				: "Mercado Libre no conectado";
			statusLabel.classList.toggle("is-connected", status.connected);
			document.querySelector("#connectMercadoLibre").textContent = status.connected
				? "Volver a conectar Mercado Libre"
				: "Conectar Mercado Libre";
		} catch (error) {
			authMessage.textContent = error instanceof Error ? error.message : "No pude revisar la conexión.";
		}
	}

	const demo = document.querySelector("#radarDemo");
	const demoDay = document.querySelector("#demoDay");
	const sample = [1999, 1849, 1899, 2050, 1799, 1699, 1799, 1549, 1650, 1499]
		.map((price, i) => ({ price, date: new Date(2026, 10, i + 1, 12).toISOString() }));
	function showDemo() {
		const history = sample.slice(0, Number(demoDay.value));
		const card = renderProduct({
			id: "demo", image: "./imagenes/mouse.jpg", name: "Mouse inalámbrico", url: "https://www.mercadolibre.com.mx/",
			currencyCode: "MXN", targetCurrencyCode: "MXN", targetPrice: 1500, history,
		});
		card.querySelectorAll(".product-actions, .product-link, .product-footnote").forEach(el => el.remove());
		card.querySelector(".product-store").textContent = "Ejemplo de seguimiento";
		card.querySelector(".price-history").open = Boolean(demo.querySelector("details[open]"));
		document.querySelector("#demoCard").replaceChildren(card);
		const date = new Date(history.at(-1).date).toLocaleDateString("es-MX", {day:"numeric", month:"short", year:"numeric"});
		document.querySelector("#demoDate").value = date;
		demoDay.setAttribute("aria-valuetext", date);
	}
	if (demo && demoDay) {
		demo.hidden = false;
		showDemo();
		demoDay.addEventListener("input", showDemo);
	}

	const adminPanel = document.querySelector("#adminPanel");
	const accessStatus = document.querySelector("#accessStatus");
	const checkAccess = document.querySelector("#checkAccess");
	const connectButton = document.querySelector("#connectMercadoLibre");
	const memberList = document.querySelector("#memberList");
	const memberMessage = document.querySelector("#memberMessage");
	const labels = {
		admin: "Superadministrador", approved: "Acceso aprobado", pending: "Pendiente de aprobación",
		denied: "Solicitud rechazada", suspended: "Acceso suspendido",
	};

	async function loadMembers() {
		const version = sessionVersion;
		memberMessage.textContent = "Cargando cuentas…";
		const {data, error} = await supabaseClient.rpc("radar_accounts");
		if (version !== sessionVersion) return;
		memberList.replaceChildren();
		if (error) {
			memberMessage.textContent = "No se pudo consultar la lista de cuentas.";
			return;
		}
		memberMessage.textContent = data.length
			? "Pendientes de aprobación · " + data.filter(m => m.status === "pending").length
			: "Aún no hay otras cuentas con correo confirmado.";
		for (const member of data) {
			const row = makeElement("div", "member-row");
			const info = makeElement("div", "", member.email);
			info.append(makeElement("small", "", labels[member.status] + " · " + dateFormatter.format(new Date(member.registered))));
			row.append(info);
			function addDecision(label, decision) {
				const button = makeElement("button", decision === "approved" ? "tracker-primary" : "tracker-secondary", label);
				button.type = "button";
				button.addEventListener("click", async () => {
					if (!confirm("¿" + label + " el acceso de " + member.email + "?")) return;
					row.querySelectorAll("button").forEach(el => { el.disabled = true; });
					const result = await supabaseClient.rpc("radar_decide", {member_id: member.id, decision});
					if (version !== sessionVersion) return;
					await loadMembers();
					if (result.error && version === sessionVersion) memberMessage.textContent = "No se pudo cambiar el acceso. Revisa el estado actual.";
				});
				row.append(button);
			}
			if (member.status === "approved") addDecision("Suspender", "suspended");
			else addDecision(member.status === "suspended" ? "Reactivar" : "Aprobar", "approved");
			if (member.status === "pending") addDecision("Rechazar", "denied");
			memberList.append(row);
		}
	}
	document.querySelector("#reloadMembers").addEventListener("click", loadMembers);
	checkAccess.addEventListener("click", async () => {
		const {data} = await supabaseClient.auth.getSession();
		await setCloudSession(data.session);
	});

	const pushPanel = document.querySelector("#pushPanel");
	const pushState = document.querySelector("#pushState");
	const pushFeedback = document.querySelector("#pushFeedback");
	const togglePush = document.querySelector("#togglePush");
	const testPush = document.querySelector("#testPush");
	let pushDevice;
	let pushBusy = false;

	function pushRequest(action, subscription) {
		return cloudRequest("radar-push", "POST", { action, subscription });
	}

	function showPushState(enabled) {
		pushState.textContent = enabled ? "Activos en este dispositivo" : "Desactivados";
		pushState.classList.toggle("active", enabled);
		togglePush.hidden = false;
		togglePush.textContent = enabled ? "Desactivar avisos" : "Activar avisos";
		testPush.hidden = !enabled;
	}

	async function preparePush(version, userId) {
		pushPanel.hidden = false;
		pushFeedback.textContent = "";
		pushState.textContent = "";
		pushState.classList.remove("active");
		togglePush.hidden = testPush.hidden = true;
		const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
			(navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
		if (ios && !navigator.standalone && !matchMedia("(display-mode: standalone)").matches) {
			pushFeedback.textContent = "En iPhone o iPad, agrega Radar a la pantalla de inicio y ábrelo desde su icono para activar los avisos.";
			return;
		}
		if (!("serviceWorker" in navigator && "PushManager" in window && "Notification" in window)) {
			pushFeedback.textContent = "Este navegador no admite notificaciones web. Prueba con un navegador actualizado.";
			return;
		}
		if (Notification.permission === "denied") {
			pushFeedback.textContent = "Las notificaciones están bloqueadas. Habilítalas en los ajustes del dispositivo o del navegador y vuelve a abrir Radar.";
			return;
		}
		try {
			const registration = await Promise.race([
				navigator.serviceWorker.ready,
				new Promise((_, reject) => setTimeout(reject, 10000)),
			]);
			const sub = await registration.pushManager.getSubscription();
			const result = await pushRequest("status", sub && {endpoint:sub.endpoint});
			if (version !== sessionVersion) return;
			if (!result.key) throw new Error();
			const key = Uint8Array.from(atob(result.key.replaceAll("-", "+").replaceAll("_", "/")), ch => ch.charCodeAt(0));
			pushDevice = {userId, registration, key, sub, enabled:result.enabled};
			showPushState(result.enabled);
		} catch {
			if (version === sessionVersion) pushFeedback.textContent = "No se pudo comprobar el estado de los avisos. Recarga la página.";
		}
	}

	async function disablePush(device) {
		if (!device?.sub) return;
		const sub = device.sub;
		try {
			await pushRequest("disable", {endpoint:sub.endpoint});
		} finally {
			await sub.unsubscribe();
			device.sub = null;
			device.enabled = false;
		}
	}

	async function runPushAction(test) {
		const device = pushDevice;
		if (pushBusy || !device) return;
		pushBusy = togglePush.disabled = testPush.disabled = true;
		pushFeedback.textContent = "";
		try {
			if (test) {
				await pushRequest("test", {endpoint:device.sub.endpoint});
				if (device === pushDevice) pushFeedback.textContent = "Prueba enviada. Revisa las notificaciones de este dispositivo.";
			} else if (device.enabled) {
				await disablePush(device);
			} else {
				// Request permission synchronously with the tap, as required by iOS.
				const permission = await Notification.requestPermission();
				if (permission !== "granted") throw new Error("Necesitas permitir las notificaciones para activar los avisos.");
				if (device !== pushDevice) return;
				if (device.sub) await device.sub.unsubscribe();
				const sub = await device.registration.pushManager.subscribe({
					userVisibleOnly:true, applicationServerKey:device.key,
				});
				if (device !== pushDevice) { await sub.unsubscribe(); return; }
				try {
					await pushRequest("enable", sub.toJSON());
				} catch (error) {
					await sub.unsubscribe();
					throw error;
				}
				device.sub = sub;
				device.enabled = true;
				if (device === pushDevice) pushFeedback.textContent = "Avisos activados. Puedes enviar una prueba ahora.";
			}
		} catch (error) {
			if (device === pushDevice) {
				if (error?.status === 410) device.enabled = false;
				pushFeedback.textContent = error instanceof Error && !(error instanceof DOMException)
					? error.message : "No se pudo completar la acción. Revisa los permisos de notificaciones.";
			}
		} finally {
			pushBusy = togglePush.disabled = testPush.disabled = false;
			if (device === pushDevice) showPushState(device.enabled);
		}
	}

	navigator.serviceWorker?.addEventListener("message", (event) => {
		if (event.data?.type === "radar-prices" && cloudMode && !trackerApp.hidden) {
			loadCloudProducts().catch(() => { formMessage.textContent = "No pude actualizar los precios. Recarga Radar."; });
		}
	});

	togglePush?.addEventListener("click", () => runPushAction(false));
	testPush?.addEventListener("click", () => runPushAction(true));

	const nav = document.querySelector("#radarNav");
	const addFirst = document.querySelector("#addFirst");
	const previewDemo = document.querySelector("#previewDemo");
	previewDemo?.addEventListener("click", () => {
		demo.hidden = !demo.hidden;
		previewDemo.textContent = demo.hidden ? "Ver ejemplo" : "Ocultar ejemplo";
		if (!demo.hidden) demo.scrollIntoView({block:"start"});
	});
	const jumpAuth = document.querySelector("#jumpAuth");
	const page = document.body;
	let memberId = null;
	function selectView(view, move = true) {
		if (!nav || nav.hidden) return;
		page.dataset.view = view;
		demo.hidden = true;
		previewDemo.textContent = "Ver ejemplo";
		for (const button of nav.querySelectorAll("button")) {
			button.setAttribute("aria-pressed",String(button.dataset.view === view));
		}
		if (move) {
			formMessage.textContent = "";
			window.scrollTo(0,0);
		}
	}
	nav?.addEventListener("click", event => {
		const button = event.target.closest("button[data-view]");
		if (button) selectView(button.dataset.view);
	});
	addFirst?.addEventListener("click", () => selectView("add"));

	async function setCloudSession(session) {
		const sameAccount = memberId && memberId === session?.user.id;
		const previousView = sameAccount && page.dataset.view;
		memberId = session?.user.id;
		delete page.dataset.view;
		if (nav) nav.hidden = true;
		if (jumpAuth) jumpAuth.hidden = Boolean(session);
		const version = ++sessionVersion;
		pushDevice = null;
		if (pushPanel) pushPanel.hidden = true;
		trackerApp.hidden = true;
		adminPanel.hidden = true;
		memberList.replaceChildren();
		memberMessage.textContent = "";
		accessStatus.textContent = "";
		connectButton.hidden = true;
		document.querySelector("#connectionStatus").hidden = true;
		checkAccess.hidden = true;
		document.querySelector(".tracker-auth-intro h2").textContent = session ? "Mi cuenta" : "Conecta tu radar";
		authForm.hidden = Boolean(session);
		accountControls.hidden = !session;
		if (demo) demo.hidden = false;
		document.querySelector("#accountEmail").textContent = session?.user.email || "";
		form.reset();
		searchInput.value = "";
		formMessage.textContent = "";
		products = [];
		render();
		if (!session) return;
		authForm.reset();
		const { data: role, error } = await supabaseClient.rpc("radar_access");
		if (version !== sessionVersion) return;
		checkAccess.hidden = false;
		accessStatus.textContent = error ? "No se pudo verificar tu acceso." : labels[role] || labels.pending;
		if (error || !["admin","approved"].includes(role)) return;
		if (demo) demo.hidden = true;
		if (nav) {
			nav.hidden = false;
			selectView(previousView || (callbackResult ? "account" : "products"), false);
		}
		if (role === "admin") {
			adminPanel.hidden = false;
			void loadMembers();
		}
		checkAccess.hidden = true;
		trackerApp.hidden = false;
		if (pushPanel) void preparePush(version, session.user.id);
		connectButton.hidden = false;
		document.querySelector("#connectionStatus").hidden = false;
		await refreshMercadoLibreStatus();
		if (version !== sessionVersion) return;
		try {
			await loadCloudProducts();
		} catch (error) {
			formMessage.textContent = error instanceof Error ? error.message : "No pude cargar tus productos.";
		}
	}

	async function signUp() {
		if (!authForm.reportValidity()) return;
		authMessage.textContent = "";
		const { data, error } = await supabaseClient.auth.signUp({
			email: document.querySelector("#authEmail").value.trim(),
			password: document.querySelector("#authPassword").value,
			options: { emailRedirectTo: window.location.origin + "/radar.html" },
		});
		if (error) {
			if (["email_address_not_authorized", "over_email_send_rate_limit"].includes(error.code)) {
				const reason = error.code === "over_email_send_rate_limit"
					? "Se alcanzó el límite de correos de confirmación. Intenta más tarde."
					: "El servicio de correo aún no admite esta dirección.";
				throw new Error(reason + (googleAccess?.hidden !== false ? "" : " También puedes continuar con Google."));
			}
			throw error;
		}
		if (!data.session) {
			authForm.reset();
			authMessage.textContent = "Revisa tu correo para confirmar el registro. Después, inicia sesión para consultar tu acceso.";
		}
	}

	authForm.addEventListener("submit", async (event) => {
		event.preventDefault();
		authMessage.textContent = "";
		try {
			const { error } = await supabaseClient.auth.signInWithPassword({
				email: document.querySelector("#authEmail").value.trim(),
				password: document.querySelector("#authPassword").value,
			});
			if (error) authMessage.textContent = error.message;
		} catch (error) {
			authMessage.textContent = error instanceof Error ? error.message : "No pude iniciar sesión.";
		}
	});

	document.querySelector("#signUpButton").addEventListener("click", async () => {
		try {
			await signUp();
		} catch (error) {
			authMessage.textContent = error instanceof Error ? error.message : "No pude crear la cuenta.";
		}
	});

	document.querySelector("#signOutButton").addEventListener("click", async () => {
		if (pushDevice?.enabled || (!pushDevice && !trackerApp.hidden && "serviceWorker" in navigator)) {
			try {
				const device = pushDevice || { sub: await (await navigator.serviceWorker.getRegistration())?.pushManager?.getSubscription() };
				await disablePush(device);
			}
			catch { authMessage.textContent = "Revisa las notificaciones en los ajustes de este dispositivo."; }
		}
		const { error } = await supabaseClient.auth.signOut();
		if (error) authMessage.textContent = error.message;
	});

	document.querySelector("#connectMercadoLibre").addEventListener("click", async () => {
		authMessage.textContent = "Abriendo autorización de Mercado Libre…";
		try {
			const response = await cloudRequest("mercadolibre-oauth?action=start", "POST", {});
			const destination = new URL(response.authorizationUrl);
			if (destination.origin !== "https://auth.mercadolibre.com.mx" || destination.pathname !== "/authorization") {
				throw new Error("La dirección de autorización no es válida.");
			}
			window.location.assign(destination.href);
		} catch (error) {
			authMessage.textContent = error instanceof Error ? error.message : "No pude iniciar la conexión.";
		}
	});

	const googleAccess = document.querySelector("#googleAccess");
	const googleSignIn = document.querySelector("#googleSignIn");

	async function checkGoogleProvider() {
		try {
			const response = await fetch(new URL("/auth/v1/settings", cloudConfig.url), {
				headers: { apikey: cloudConfig.anonKey },
				cache: "no-store",
				signal: AbortSignal.timeout(8000),
			});
			if (response.ok) googleAccess.hidden = (await response.json()).external?.google !== true;
		} catch {
			// Keep email login available if the provider settings cannot be read.
			googleAccess.hidden = true;
		}
	}

	googleSignIn?.addEventListener("click", async () => {
		if (googleAccess.hidden || googleSignIn.disabled) return;
		googleSignIn.disabled = true;
		authMessage.textContent = "Abriendo Google…";
		try {
			const { error } = await supabaseClient.auth.signInWithOAuth({
				provider: "google",
				options: { redirectTo: new URL("radar.html", location.href).href },
			});
			if (error) throw error;
		} catch {
			googleSignIn.disabled = false;
			authMessage.textContent = "No se pudo abrir Google. Intenta de nuevo o usa tu correo.";
		}
	});
	window.addEventListener("pageshow", (event) => {
		if (event.persisted && googleSignIn?.disabled) {
			googleSignIn.disabled = false;
			authMessage.textContent = "";
		}
	});

	const callbackResult = new URLSearchParams(window.location.search).get("meli");
	async function initializeCloud() {
		if (googleAccess) void checkGoogleProvider();
		const query = new URLSearchParams(location.search);
		const hash = new URLSearchParams(location.hash.slice(1));
		const authFailed = query.has("error") || hash.has("error");
		const hasCode = query.has("code");
		if (authFailed) {
			authMessage.textContent = "El inicio de sesión se canceló o expiró. Puedes volver a intentarlo.";
			window.history.replaceState({}, "", location.pathname);
		}

		if (callbackResult === "connected") authMessage.textContent = "Mercado Libre conectado correctamente.";
		if (callbackResult === "error") authMessage.textContent = "No se pudo conectar Mercado Libre. Revisa la configuración OAuth e inténtalo de nuevo.";
		if (callbackResult) window.history.replaceState({}, "", `${window.location.pathname}${window.location.hash}`);

		supabaseClient.auth.onAuthStateChange((event, session) => {
			if (event === "INITIAL_SESSION" && hasCode) {
				window.history.replaceState({}, "", location.pathname);
				if (!session && !authFailed) authMessage.textContent = "Si confirmaste tu correo en otra pestaña, inicia sesión con tu contraseña. Si usaste Google, vuelve a intentarlo en esta pestaña.";
			}
			if (pushBusy && session && (event === "SIGNED_IN" || event === "TOKEN_REFRESHED")
				&& session.user.id === pushDevice?.userId) return;
			window.setTimeout(() => void setCloudSession(session), 0);
		});
	}

	if ((!navigator.onLine || document.documentElement.hasAttribute("data-offline")) && cloudConfig.url) {
		cloudAuth.hidden = true;
		trackerApp.hidden = true;
		document.querySelector(".tracker-app-footer span:last-child").textContent = "Demostración sin conexión";
	} else if (cloudMode) void initializeCloud();
	else if (cloudConfig.url || cloudConfig.anonKey) {
		cloudAuth.hidden = false;
		authForm.hidden = true;
		authMessage.textContent = "No se pudo cargar la conexión segura. Recarga la página para iniciar sesión.";
	} else {
		trackerApp.hidden = false;
		render();
	}
})();
