// CAMBIA AQUÍ EL USUARIO Y CONTRASEÑA QUE DESEES:
const USUARIO_VALIDO = "FIS102";
const CLAVE_VALIDA = "FICAM";

const form = document.getElementById("form-login");
const inputClave = document.getElementById("clave");

// Mostrar / ocultar contraseña con el ojo
const ojoAbierto = '<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/>';
const ojoTachado = '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/>';

document.getElementById("btn-ver-clave").addEventListener("click", () => {
    const oculto = inputClave.type === "password";
    inputClave.type = oculto ? "text" : "password";
    document.getElementById("icono-ojo").innerHTML = oculto ? ojoTachado : ojoAbierto;
});

// Entrar a la pantalla selectora
form.addEventListener("submit", (e) => {
    e.preventDefault();
    const user = document.getElementById("usuario").value.trim();
    const pass = inputClave.value;

    if (user === USUARIO_VALIDO && pass === CLAVE_VALIDA) {
        document.getElementById("pantalla-login").style.display = "none";
        document.getElementById("pantalla-selector").style.display = "block";
        document.getElementById("mensaje-error").textContent = "";
    } else {
        const error = document.getElementById("mensaje-error");
        error.textContent = "Usuario o contraseña incorrectos";
        error.style.color = "#D9232E";
        error.style.fontWeight = "bold";
    }
});

// Abrir el ensayo elegido (Tensión o Compresión)
function abrirEnsayo(modo) {
    document.getElementById("pantalla-selector").style.display = "none";
    document.getElementById("pantalla-lab").style.display = "block";
    document.getElementById("titulo-ensayo").textContent =
        modo === "tension" ? "Ensayo por Tensión · Física 102" : "Ensayo por Compresión · Física 102";
}

// Volver a elegir modelo desde el laboratorio
document.getElementById("btn-volver-inicio").addEventListener("click", () => {
    document.getElementById("pantalla-lab").style.display = "none";
    document.getElementById("pantalla-selector").style.display = "block";
});

// Cerrar sesión desde la pantalla selectora
document.getElementById("btn-salir").addEventListener("click", () => {
    document.getElementById("pantalla-selector").style.display = "none";
    document.getElementById("pantalla-login").style.display = "flex";
    inputClave.value = "";
});
const MATERIALES = {
    acero_carbono: { G: 79.3e9, tau: 450e6, color: 0x52525b, metalness: 0.88, roughness: 0.25 },
    acero_inox:    { G: 77.2e9, tau: 380e6, color: 0xe2e8f0, metalness: 0.94, roughness: 0.16 },
    bronce:        { G: 41.4e9, tau: 260e6, color: 0xd97706, metalness: 0.88, roughness: 0.22 },
    cobre_berilio: { G: 48.0e9, tau: 340e6, color: 0xc2410c, metalness: 0.88, roughness: 0.20 }
};
const G_SUCRE = 9.78;
const DEFAULTS_LAB = { material: "acero_carbono", largo: 15.0, grosor: 1.0, diametro: 20.0, espiras: 25 };

let modoActual = "tension", estadoResorte = "normal", datosTabla = [];
let simulando = false, oscilaciones = 0, tiempoSim = 0;
let zoomGrafica = 1.0, panGraficaX = 0, panGraficaY = 0;

// Variables de escena 3D (Three.js)
let escena3D, camara3D, renderizador3D, controles3D, grupoDinamico3D;
let escenaLista = false;

function vincularControl(idRange, idNum, decimales) {
    const r = document.getElementById(idRange), n = document.getElementById(idNum);
    r.addEventListener("input", () => {
        n.value = parseFloat(r.value).toFixed(decimales);
        alCambiarParametro();
    });
    n.addEventListener("input", () => {
        const val = parseFloat(n.value);
        if (!isNaN(val)) {
            r.value = Math.min(parseFloat(r.max), Math.max(parseFloat(r.min), val));
            alCambiarParametro();
        }
    });
    n.addEventListener("change", () => {
        let val = parseFloat(n.value);
        if (isNaN(val)) val = parseFloat(r.min);
        val = Math.min(parseFloat(r.max), Math.max(parseFloat(r.min), val));
        n.value = val.toFixed(decimales);
        r.value = val;
        alCambiarParametro();
    });
}
vincularControl("largo-inicial", "num-largo", 1);
vincularControl("grosor", "num-grosor", 1);
vincularControl("diametro", "num-diametro", 1);
vincularControl("espiras", "num-espiras", 0);

function crearTexturaMadera() {
    const c = document.createElement("canvas");
    c.width = 512; c.height = 512;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#8b5a2b";
    ctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 3) {
        const tono = 115 + Math.sin(y * 0.08) * 18 + (Math.random() - 0.5) * 14;
        ctx.fillStyle = `rgb(${tono + 25}, ${Math.round(tono * 0.65)}, ${Math.round(tono * 0.32)})`;
        ctx.fillRect(0, y, 512, 3);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 2);
    return tex;
}

function crearEntorno360() {
    const c = document.createElement("canvas");
    c.width = 1024; c.height = 512;
    const ctx = c.getContext("2d");
    const grad = ctx.createLinearGradient(0, 0, 0, 512);
    grad.addColorStop(0, "#dbeafe");
    grad.addColorStop(0.55, "#f1f5f9");
    grad.addColorStop(1, "#cbd5e1");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1024, 512);

    ctx.strokeStyle = "rgba(11, 34, 73, 0.07)";
    ctx.lineWidth = 2;
    for (let x = 0; x <= 1024; x += 64) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, 512); ctx.stroke();
    }
    for (let y = 0; y <= 512; y += 64) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(1024, y); ctx.stroke();
    }
    const domo = new THREE.Mesh(
        new THREE.SphereGeometry(150, 32, 24),
        new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), side: THREE.BackSide })
    );
    return domo;
}

function inicializarEscena3D() {
    if (escenaLista) return;
    const contenedor = document.getElementById("contenedor-3d");
    const ancho = contenedor.clientWidth || 500;
    const alto = contenedor.clientHeight || 730;

    escena3D = new THREE.Scene();
    camara3D = new THREE.PerspectiveCamera(42, ancho / alto, 0.1, 1000);

    renderizador3D = new THREE.WebGLRenderer({ antialias: true });
    renderizador3D.setSize(ancho, alto);
    renderizador3D.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderizador3D.shadowMap.enabled = true;
    contenedor.innerHTML = "";
    contenedor.appendChild(renderizador3D.domElement);

    // Entorno 360° luminoso que nunca bloquea la visión
    escena3D.add(crearEntorno360());

    // Iluminación de estudio con reflejos metálicos
    escena3D.add(new THREE.AmbientLight(0xffffff, 0.72));
    const luzPrincipal = new THREE.DirectionalLight(0xffffff, 1.0);
    luzPrincipal.position.set(22, 38, 28);
    luzPrincipal.castShadow = true;
    escena3D.add(luzPrincipal);

    const luzCalida = new THREE.DirectionalLight(0xfef3c7, 0.45);
    luzCalida.position.set(-24, 15, 18);
    escena3D.add(luzCalida);

    // Mesa de laboratorio de madera
    const matMadera = new THREE.MeshStandardMaterial({ map: crearTexturaMadera(), roughness: 0.45, metalness: 0.08 });
    const tableroMesa = new THREE.Mesh(new THREE.BoxGeometry(46, 2.2, 28), matMadera);
    tableroMesa.position.set(0, -29.1, 0);
    tableroMesa.receiveShadow = true;
    escena3D.add(tableroMesa);

    const bordeMesa = new THREE.Mesh(
        new THREE.BoxGeometry(46.4, 0.6, 28.4),
        new THREE.MeshStandardMaterial({ color: 0x0b2249, metalness: 0.7, roughness: 0.3 })
    );
    bordeMesa.position.set(0, -30.3, 0);
    escena3D.add(bordeMesa);

    grupoDinamico3D = new THREE.Group();
    escena3D.add(grupoDinamico3D);

    controles3D = new THREE.OrbitControls(camara3D, renderizador3D.domElement);
    controles3D.enableDamping = true;
    controles3D.dampingFactor = 0.07;
    controles3D.enableZoom = false; // Lo gestionamos hacia el cursor
    controles3D.minDistance = 10;
    controles3D.maxDistance = 95;

    // Zoom en 3D dirigido exactamente hacia la posición del puntero
    const raycaster = new THREE.Raycaster();
    const mouseNDC = new THREE.Vector2();
    const planoZ = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
    const puntoImpacto = new THREE.Vector3();

    renderizador3D.domElement.addEventListener("wheel", (e) => {
        e.preventDefault();
        const rect = renderizador3D.domElement.getBoundingClientRect();
        mouseNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        mouseNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

        raycaster.setFromCamera(mouseNDC, camara3D);
        const acercar = e.deltaY < 0;
        const factor = acercar ? 0.86 : 1.16;

        if (raycaster.ray.intersectPlane(planoZ, puntoImpacto)) {
            const mezcla = acercar ? 0.22 : -0.12;
            controles3D.target.lerp(puntoImpacto, mezcla);
        }

        const dir = camara3D.position.clone().sub(controles3D.target);
        const nuevaDist = Math.min(95, Math.max(10, dir.length() * factor));
        dir.setLength(nuevaDist);
        camara3D.position.copy(controles3D.target).add(dir);
        controles3D.update();
    }, { passive: false });

    window.addEventListener("resize", () => {
        if (!contenedor.clientWidth) return;
        camara3D.aspect = contenedor.clientWidth / contenedor.clientHeight;
        camara3D.updateProjectionMatrix();
        renderizador3D.setSize(contenedor.clientWidth, contenedor.clientHeight);
    });

    escenaLista = true;
    fijarVistaCamara("frontal");
    bucleRender3D();
}

function fijarVistaCamara(tipo) {
    if (!escenaLista) return;
    controles3D.target.set(0, 0, 0);
    if (tipo === "frontal") {
        camara3D.position.set(0, 0, 62);
    } else if (tipo === "3d") {
        camara3D.position.set(34, 14, 48);
    } else if (tipo === "superior") {
        camara3D.position.set(0, 56, 12);
    }
    controles3D.update();
}

function bucleRender3D() {
    requestAnimationFrame(bucleRender3D);
    if (controles3D) controles3D.update();
    if (renderizador3D && escena3D && camara3D) {
        renderizador3D.render(escena3D, camara3D);
    }
}

function alCambiarParametro() {
    simulando = false;
    document.getElementById("btn-simular").textContent = "▶ Simular";
    dibujarSimulacion();
    actualizarTablaYGrafica();
}

function abrirEnsayo(modo) {
    modoActual = modo;
    document.getElementById("pantalla-selector").style.display = "none";
    document.getElementById("pantalla-lab").style.display = "block";
    document.getElementById("titulo-ensayo").textContent =
        modo === "tension" ? "Ensayo por Tensión · Física 102" : "Ensayo por Compresión · Física 102";
    inicializarEscena3D();
    setTimeout(() => {
        window.dispatchEvent(new Event("resize"));
        fijarVistaCamara("frontal");
        reiniciarEnsayo();
    }, 30);
}

function obtenerParametros() {
    const mat = MATERIALES[document.getElementById("material").value];
    const l0_cm = parseFloat(document.getElementById("largo-inicial").value);
    const d_mm = parseFloat(document.getElementById("grosor").value);
    const D_mm = parseFloat(document.getElementById("diametro").value);
    const N = parseInt(document.getElementById("espiras").value);
    const m_g = Math.max(0, parseFloat(document.getElementById("masa").value) || 0);

    const d = d_mm / 1000, D = D_mm / 1000;
    const k = (mat.G * Math.pow(d, 4)) / (8 * Math.pow(D, 3) * N);
    const F_adm = (Math.PI * Math.pow(d, 3) * mat.tau) / (8 * D);
    const pmi_g = Math.round((F_adm / G_SUCRE) * 1000);
    document.getElementById("val-pmi").textContent = pmi_g + " g";

    if (estadoResorte === "normal") {
        const alerta = document.getElementById("alerta-estado");
        if (modoActual === "tension" && m_g > pmi_g * 1.5) {
            estadoResorte = "roto"; simulando = false;
            alerta.textContent = `⚠️ ¡ROTURA DEL RESORTE! Superaste el límite de fractura (${Math.round(pmi_g * 1.5)} g). Reinicia el ensayo.`;
            alerta.style.display = "block";
        } else if (modoActual === "tension" && m_g > pmi_g) {
            estadoResorte = "deformado"; simulando = false;
            alerta.textContent = `⚠️ ¡DEFORMACIÓN PLÁSTICA! Excediste el PMI (${pmi_g} g). El resorte no recuperará su forma. Reinicia el ensayo.`;
            alerta.style.display = "block";
        } else if (modoActual === "compresion" && m_g > pmi_g) {
            estadoResorte = "solido"; simulando = false;
            alerta.textContent = `⚠️ ¡ALTURA SÓLIDA ALCANZADA! Superaste el PMI (${pmi_g} g); las espiras cerraron por completo. Reinicia el ensayo.`;
            alerta.style.display = "block";
        }
    }

    let F = (m_g / 1000) * G_SUCRE;
    let deltaL = F / k;
    if (estadoResorte === "deformado") deltaL = (F_adm / k) * 1.45;
    if (estadoResorte === "solido") deltaL = Math.max(0.01, (l0_cm / 100) - (N * d));

    document.getElementById("res-k").textContent = k.toFixed(2);
    document.getElementById("res-dl").textContent = (estadoResorte === "roto" ? 0 : deltaL).toFixed(4) + " m";
    return { mat, l0_cm, d_mm, D_mm, N, m_g, k, F, deltaL };
}

function crearTexturaRegla3D(maxCm, desdeAbajo) {
    const c = document.createElement("canvas");
    c.width = 160; c.height = 1600;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#fef9c3";
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.strokeStyle = "#1e293b"; ctx.fillStyle = "#0f172a";
    ctx.font = "bold 26px Segoe UI"; ctx.textAlign = "left";

    const margen = 40, altoUtil = c.height - margen * 2;
    for (let mm = 0; mm <= maxCm * 10; mm++) {
        const frac = mm / (maxCm * 10);
        const y = desdeAbajo ? (c.height - margen - frac * altoUtil) : (margen + frac * altoUtil);
        const largo = mm % 10 === 0 ? 52 : (mm % 5 === 0 ? 34 : 18);
        ctx.lineWidth = mm % 10 === 0 ? 3.5 : 1.8;
        ctx.beginPath(); ctx.moveTo(c.width - largo, y); ctx.lineTo(c.width, y); ctx.stroke();
        if (mm % 10 === 0) ctx.fillText((mm / 10) + " cm", 14, y + 9);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.anisotropy = 4;
    return tex;
}

function crearResorteConExtremos(yInicio, yFin, radioHelice, radioAlambre, N, material3D, tipoExtremo) {
    const grupo = new THREE.Group();
    const puntos = [];
    const pasosTotales = Math.max(140, N * 18);

    for (let i = 0; i <= pasosTotales; i++) {
        const t = i / pasosTotales;
        const angulo = t * N * Math.PI * 2;
        const y = yInicio + (yFin - yInicio) * t;
        puntos.push(new THREE.Vector3(Math.cos(angulo) * radioHelice, y, Math.sin(angulo) * radioHelice));
    }
    const geom = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(puntos), pasosTotales, radioAlambre, 12, false);
    const malla = new THREE.Mesh(geom, material3D);
    malla.castShadow = true;
    grupo.add(malla);

    if (tipoExtremo === "ganchos") {
        const rHook = radioHelice * 0.48;
        const crearCurvaGancho = (yBase, dirY) => {
            const pts = [
                new THREE.Vector3(radioHelice, yBase, 0),
                new THREE.Vector3(radioHelice * 0.45, yBase + dirY * radioHelice * 0.28, 0),
                new THREE.Vector3(0, yBase + dirY * radioHelice * 0.48, 0),
                new THREE.Vector3(0, yBase + dirY * radioHelice * 0.62, 0)
            ];
            const cy = yBase + dirY * (radioHelice * 0.62 + rHook);
            const pasosArco = 18;
            for (let a = 0; a <= pasosArco; a++) {
                const ang = -dirY * (Math.PI / 2) + dirY * (a / pasosArco) * (Math.PI * 1.48);
                pts.push(new THREE.Vector3(Math.cos(ang) * rHook, cy + Math.sin(ang) * rHook, 0));
            }
            const gHook = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 44, radioAlambre, 12, false);
            return new THREE.Mesh(gHook, material3D);
        };
        grupo.add(crearCurvaGancho(yInicio, 1));
        grupo.add(crearCurvaGancho(yFin, -1));
    } else if (tipoExtremo === "planos") {
        [yInicio, yFin].forEach((yExt, idx) => {
            const dir = idx === 0 ? 1 : -1;
            const espira1 = new THREE.Mesh(new THREE.TorusGeometry(radioHelice, radioAlambre, 10, 32), material3D);
            espira1.rotation.x = Math.PI / 2;
            espira1.position.set(0, yExt + dir * radioAlambre * 0.8, 0);
            const espira2 = new THREE.Mesh(new THREE.TorusGeometry(radioHelice, radioAlambre, 10, 32), material3D);
            espira2.rotation.x = Math.PI / 2;
            espira2.position.set(0, yExt + dir * radioAlambre * 2.2, 0);
            grupo.add(espira1, espira2);
        });
    }
    return grupo;
}

function crearFlecha3DEstilizada(x, yOrigen, dirY, largo, colorHex, texto) {
    const grupo = new THREE.Group();
    const mat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.35, metalness: 0.2 });
    const largoCuerpo = largo - 1.3;

    const cuerpo = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, largoCuerpo, 14), mat);
    cuerpo.position.set(x, yOrigen + dirY * (largoCuerpo / 2), 0);

    const punta = new THREE.Mesh(new THREE.ConeGeometry(0.45, 1.3, 18), mat);
    punta.position.set(x, yOrigen + dirY * (largoCuerpo + 0.65), 0);
    if (dirY < 0) punta.rotation.x = Math.PI;

    const c = document.createElement("canvas");
    c.width = 160; c.height = 56;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    ctx.fillRect(4, 4, 152, 48);
    ctx.fillStyle = colorHex === 0xd9232e ? "#D9232E" : "#0B2249";
    ctx.font = "bold 24px Segoe UI";
    ctx.textAlign = "center";
    ctx.fillText(texto, 80, 36);

    const badge = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c) }));
    badge.scale.set(4.2, 1.5, 1);
    badge.position.set(x + (x < 0 ? -2.6 : 2.6), yOrigen + dirY * (largo / 2), 0);

    grupo.add(cuerpo, punta, badge);
    return grupo;
}

function crearLineaYEtiquetaCota(yNivel, texto, colorHex, colorNum) {
    const grupo = new THREE.Group();
    // Línea horizontal directa desde el borde de la regla (-8.7) hasta la derecha del resorte (+7.5)
    const matLinea = new THREE.LineDashedMaterial({ color: colorNum, dashSize: 0.6, gapSize: 0.35 });
    const geomLinea = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(-8.7, yNivel, 0.3),
        new THREE.Vector3(7.5, yNivel, 0.3)
    ]);
    const linea = new THREE.Line(geomLinea, matLinea);
    linea.computeLineDistances();
    grupo.add(linea);

    // Etiqueta separada a la derecha de la regla para no tapar los números
    const c = document.createElement("canvas");
    c.width = 290; c.height = 64;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "rgba(255,255,255,0.95)";
    ctx.fillRect(0, 8, 290, 48);
    ctx.strokeStyle = colorHex; ctx.lineWidth = 4;
    ctx.strokeRect(2, 10, 286, 44);
    ctx.fillStyle = colorHex; ctx.font = "bold 24px Segoe UI";
    ctx.textAlign = "center"; ctx.fillText(texto, 145, 40);

    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c) }));
    sprite.scale.set(8.2, 1.9, 1);
    sprite.position.set(11.8, yNivel, 0.5);
    grupo.add(sprite);
    return grupo;
}

function dibujarSimulacion() {
    const p = obtenerParametros();
    if (!escenaLista) return;

    while (grupoDinamico3D.children.length > 0) {
        grupoDinamico3D.remove(grupoDinamico3D.children[0]);
    }

    let deformacionInstantanea = p.deltaL;
    if (simulando && estadoResorte === "normal" && p.m_g > 0) {
        const m_kg = p.m_g / 1000;
        const gamma = 0.22 / (2 * m_kg);
        const omega0 = Math.sqrt(p.k / m_kg);
        const omegaD = Math.sqrt(Math.max(1, omega0 * omega0 - gamma * gamma));
        const envolvente = Math.exp(-gamma * tiempoSim);

        deformacionInstantanea = p.deltaL * (1 - envolvente * Math.cos(omegaD * tiempoSim));
        oscilaciones = Math.floor((omegaD * tiempoSim) / (2 * Math.PI));
        document.getElementById("res-osc").textContent = oscilaciones;

        if (p.deltaL * envolvente < 0.0003 && tiempoSim > 0.4) {
            simulando = false;
            deformacionInstantanea = p.deltaL;
            document.getElementById("btn-simular").textContent = "▶ Simular";
        }
    }

    const maxCm = 55;
    const altoRegla3D = 52;
    const uPorCm = altoRegla3D / maxCm;
    const yTopeRegla = 26;
    const yBaseRegla = yTopeRegla - altoRegla3D;

    const matRegla = new THREE.MeshStandardMaterial({ map: crearTexturaRegla3D(maxCm, modoActual === "compresion"), roughness: 0.45 });
    const reglaMesh = new THREE.Mesh(new THREE.BoxGeometry(3.6, altoRegla3D + 2.6, 0.5), matRegla);
    reglaMesh.position.set(-10.5, (yTopeRegla + yBaseRegla) / 2, 0);
    grupoDinamico3D.add(reglaMesh);

    let colorResorte = p.mat.color;
    if (estadoResorte === "deformado") colorResorte = 0xea580c;
    if (estadoResorte === "solido") colorResorte = 0xd9232e;
    const matResorte = new THREE.MeshStandardMaterial({
        color: colorResorte, metalness: p.mat.metalness, roughness: p.mat.roughness
    });

    const matMetalPesa = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.92, roughness: 0.18 });
    const matBronceMoneda = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.90, roughness: 0.22 });
    const matAceroSoporte = new THREE.MeshStandardMaterial({ color: 0x0b2249, metalness: 0.65, roughness: 0.32 });

    const radioHelice = Math.max(1.2, (p.D_mm / 20) * 2.2);
    const radioAlambre = Math.max(0.14, (p.d_mm / 10) * 0.24);
    const verL0 = document.getElementById("ver-equilibrio").checked;
    const verFinal = document.getElementById("ver-final").checked;
    const verVectores = document.getElementById("ver-vectores").checked;

    if (modoActual === "tension") {
        const rHook = radioHelice * 0.48;
        const ySoportePin = yTopeRegla + radioHelice * 0.62 + rHook * 1.45;

        const brazoTop = new THREE.Mesh(new THREE.BoxGeometry(10, 1.0, 2.4), matAceroSoporte);
        brazoTop.position.set(1.8, ySoportePin + 0.9, 0);
        const pinSujecion = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 2.2, 16), matMetalPesa);
        pinSujecion.rotation.x = Math.PI / 2;
        pinSujecion.position.set(0, ySoportePin, 0);

        const mastil = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, altoRegla3D + 7, 16), matAceroSoporte);
        mastil.position.set(6.5, (yTopeRegla + yBaseRegla) / 2 + 1.2, 0);
        grupoDinamico3D.add(brazoTop, pinSujecion, mastil);

        const yEq = yTopeRegla - p.l0_cm * uPorCm;
        const delta3D = Math.min(deformacionInstantanea * 100 * uPorCm, (maxCm - p.l0_cm) * uPorCm);
        const yFin = Math.min(yTopeRegla - 2, yEq - delta3D);

        if (verL0) grupoDinamico3D.add(crearLineaYEtiquetaCota(yEq, `L₀ = ${p.l0_cm.toFixed(1)} cm`, "#15803d", 0x16a34a));
        if (verFinal && estadoResorte !== "roto" && !simulando) {
            const L_final_cm = p.l0_cm + p.deltaL * 100;
            const yFinalExacta = Math.max(yBaseRegla, yEq - p.deltaL * 100 * uPorCm);
            grupoDinamico3D.add(crearLineaYEtiquetaCota(yFinalExacta, `L = ${L_final_cm.toFixed(2)} cm`, "#D9232E", 0xd9232e));
        }

        if (estadoResorte === "roto") {
            grupoDinamico3D.add(crearResorteConExtremos(yTopeRegla, yTopeRegla - 9, radioHelice, radioAlambre, Math.floor(p.N / 2), matResorte, "ganchos"));
            grupoDinamico3D.add(crearResorteConExtremos(yBaseRegla + 5, yBaseRegla + 13, radioHelice, radioAlambre, Math.floor(p.N / 2), matResorte, "ganchos"));
            return;
        }

        grupoDinamico3D.add(crearResorteConExtremos(yTopeRegla, yFin, radioHelice, radioAlambre, p.N, matResorte, "ganchos"));

        const yApoyoGancho = yFin - (radioHelice * 0.62 + rHook * 1.85) + radioAlambre;

        if (p.m_g > 0 && p.m_g < 50) {
            const cantAnillos = Math.min(5, Math.max(1, Math.ceil(p.m_g / 10)));
            const radioAnillo = Math.min(rHook * 0.72, 0.34 + (p.m_g / 50) * 0.16);
            for (let g = 0; g < cantAnillos; g++) {
                const yG = yApoyoGancho - radioAnillo * 0.75 - g * (radioAnillo * 1.45);
                const anillo = new THREE.Mesh(new THREE.TorusGeometry(radioAnillo, 0.09, 10, 22), matBronceMoneda);
                if (g % 2 === 0) anillo.rotation.y = Math.PI / 2;
                anillo.position.set(0, yG, 0);
                grupoDinamico3D.add(anillo);
            }
        } else if (p.m_g >= 50) {
            const radioPesa = 1.65 + Math.min(p.m_g, 800) * 0.0022;
            const altoPesa = 1.4 + Math.min(p.m_g, 800) * 0.0038;
            const rOjal = Math.min(rHook * 0.75, 0.45);

            const ojalPesa = new THREE.Mesh(new THREE.TorusGeometry(rOjal, 0.12, 10, 22), matMetalPesa);
            ojalPesa.rotation.y = Math.PI / 2;
            ojalPesa.position.set(0, yApoyoGancho - rOjal * 0.7, 0);
            grupoDinamico3D.add(ojalPesa);

            const yCentroPesa = yApoyoGancho - rOjal * 1.55 - altoPesa / 2;
            const cilindroPesa = new THREE.Mesh(new THREE.CylinderGeometry(radioPesa, radioPesa, altoPesa, 32), matMetalPesa);
            cilindroPesa.position.set(0, yCentroPesa, 0);
            cilindroPesa.castShadow = true;
            grupoDinamico3D.add(cilindroPesa);

            [-0.25, 0.25].forEach(f => {
                const aro = new THREE.Mesh(new THREE.TorusGeometry(radioPesa + 0.02, 0.05, 8, 32), matAceroSoporte);
                aro.rotation.x = Math.PI / 2;
                aro.position.set(0, yCentroPesa + altoPesa * f, 0);
                grupoDinamico3D.add(aro);
            });
        }

        if (p.m_g > 0 && verVectores) {
            grupoDinamico3D.add(crearFlecha3DEstilizada(-3.6, yApoyoGancho - 1.2, -1, 5.2, 0xd9232e, `W=${p.F.toFixed(2)}N`));
            grupoDinamico3D.add(crearFlecha3DEstilizada(3.6, yApoyoGancho - 1.2, 1, 5.2, 0x0b2249, `Fs=${p.F.toFixed(2)}N`));
        }
    } else {
        const baseMesh = new THREE.Mesh(new THREE.CylinderGeometry(6.5, 7, 1.4, 32), matAceroSoporte);
        baseMesh.position.set(0, yBaseRegla - 0.7, 0);
        grupoDinamico3D.add(baseMesh);

        const matVarilla = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.92, roughness: 0.16 });
        [-4.8, 4.8].forEach(xVar => {
            const varilla = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 34, 16), matVarilla);
            varilla.position.set(xVar, yBaseRegla + 17, 0);
            grupoDinamico3D.add(varilla);
        });

        const yEq = yBaseRegla + p.l0_cm * uPorCm;
        const maxComp3D = Math.max(1.5, p.l0_cm * uPorCm - 2.5);
        const yTop = Math.max(yBaseRegla + 2.5, yEq - Math.min(deformacionInstantanea * 100 * uPorCm, maxComp3D));

        if (verL0) grupoDinamico3D.add(crearLineaYEtiquetaCota(yEq, `L₀ = ${p.l0_cm.toFixed(1)} cm`, "#15803d", 0x16a34a));
        if (verFinal && !simulando) {
            const L_final_cm = Math.max(0, p.l0_cm - p.deltaL * 100);
            const yFinalExacta = Math.max(yBaseRegla + 2.5, yEq - Math.min(p.deltaL * 100 * uPorCm, maxComp3D));
            grupoDinamico3D.add(crearLineaYEtiquetaCota(yFinalExacta, `L = ${L_final_cm.toFixed(2)} cm`, "#D9232E", 0xd9232e));
        }

        grupoDinamico3D.add(crearResorteConExtremos(yBaseRegla, yTop, radioHelice, radioAlambre, p.N, matResorte, "planos"));
        const ySuperficiePlana = yTop + radioAlambre * 0.2;

        if (p.m_g > 0 && p.m_g < 50) {
            const radioMoneda = radioHelice + radioAlambre * 1.45;
            const numMonedas = Math.min(8, Math.max(1, Math.ceil(p.m_g / 6)));
            for (let c = 0; c < numMonedas; c++) {
                const moneda = new THREE.Mesh(new THREE.CylinderGeometry(radioMoneda, radioMoneda, 0.28, 32), matBronceMoneda);
                moneda.position.set(0, ySuperficiePlana + 0.14 + c * 0.29, 0);
                moneda.castShadow = true;
                grupoDinamico3D.add(moneda);
            }
        } else if (p.m_g >= 50) {
            const plato = new THREE.Mesh(new THREE.CylinderGeometry(5.2, 5.2, 0.75, 32), matMetalPesa);
            plato.position.set(0, ySuperficiePlana + 0.375, 0);
            grupoDinamico3D.add(plato);

            const masaExtra = p.m_g - 50;
            if (masaExtra > 0) {
                const radioPesa = 1.65 + Math.min(masaExtra, 800) * 0.0022;
                const altoPesa = 1.1 + Math.min(masaExtra, 800) * 0.0038;
                const pesaMesh = new THREE.Mesh(new THREE.CylinderGeometry(radioPesa, radioPesa, altoPesa, 32), matMetalPesa);
                pesaMesh.position.set(0, ySuperficiePlana + 0.75 + altoPesa / 2, 0);
                pesaMesh.castShadow = true;
                grupoDinamico3D.add(pesaMesh);
            }
        }

        if (p.m_g > 0 && verVectores) {
            grupoDinamico3D.add(crearFlecha3DEstilizada(-5.6, yTop + 5.5, -1, 5.2, 0xd9232e, `W=${p.F.toFixed(2)}N`));
            grupoDinamico3D.add(crearFlecha3DEstilizada(5.6, yTop - 4.5, 1, 5.2, 0x0b2249, `Fs=${p.F.toFixed(2)}N`));
        }
    }
}

document.getElementById("btn-vista-frontal").addEventListener("click", () => fijarVistaCamara("frontal"));
document.getElementById("btn-vista-3d").addEventListener("click", () => fijarVistaCamara("3d"));
document.getElementById("btn-vista-superior").addEventListener("click", () => fijarVistaCamara("superior"));

function reiniciarEnsayo() {
    estadoResorte = "normal"; simulando = false; oscilaciones = 0; tiempoSim = 0; datosTabla = [];
    zoomGrafica = 1.0; panGraficaX = 0; panGraficaY = 0;

    document.getElementById("material").value = DEFAULTS_LAB.material;
    document.getElementById("largo-inicial").value = DEFAULTS_LAB.largo;
    document.getElementById("num-largo").value = DEFAULTS_LAB.largo.toFixed(1);
    document.getElementById("grosor").value = DEFAULTS_LAB.grosor;
    document.getElementById("num-grosor").value = DEFAULTS_LAB.grosor.toFixed(1);
    document.getElementById("diametro").value = DEFAULTS_LAB.diametro;
    document.getElementById("num-diametro").value = DEFAULTS_LAB.diametro.toFixed(1);
    document.getElementById("espiras").value = DEFAULTS_LAB.espiras;
    document.getElementById("num-espiras").value = DEFAULTS_LAB.espiras;
    document.getElementById("masa").value = modoActual === "tension" ? 100 : 200;

    document.getElementById("alerta-estado").style.display = "none";
    document.getElementById("res-osc").textContent = "0";
    document.getElementById("btn-simular").textContent = "▶ Simular";
    document.getElementById("lbl-zoom").textContent = "Zoom: 100%";
    actualizarTablaYGrafica();
    dibujarSimulacion();
}

function calcularMinimosCuadrados(puntos) {
    const n = puntos.length;
    if (n < 2) return null;
    let sumX = 0, sumY = 0, sumXY = 0, sumX2 = 0, sumY2 = 0;
    puntos.forEach(p => {
        sumX += p.dL; sumY += p.F;
        sumXY += p.dL * p.F; sumX2 += p.dL * p.dL; sumY2 += p.F * p.F;
    });
    const denom = n * sumX2 - sumX * sumX;
    if (Math.abs(denom) < 1e-12) return null;
    const m = (n * sumXY - sumX * sumY) / denom;
    const b = (sumY - m * sumX) / n;
    const rNum = n * sumXY - sumX * sumY;
    const rDen = Math.sqrt((n * sumX2 - sumX * sumX) * (n * sumY2 - sumY * sumY));
    const r2 = rDen > 0 ? Math.pow(rNum / rDen, 2) : 1;
    return { m, b, r2 };
}

function obtenerRangoGrafica() {
    const baseX = Math.max(...datosTabla.map(d => d.dL), 0.05) * 1.25;
    const baseY = Math.max(...datosTabla.map(d => d.F), 2.0) * 1.25;
    const spanX = baseX / zoomGrafica;
    const spanY = baseY / zoomGrafica;
    return { minX: panGraficaX, maxX: panGraficaX + spanX, minY: panGraficaY, maxY: panGraficaY + spanY, spanX, spanY };
}

function actualizarTablaYGrafica() {
    const tbody = document.getElementById("cuerpo-tabla");
    tbody.innerHTML = datosTabla.map((d, i) =>
        `<tr><td>${i + 1}</td><td>${d.m}</td><td>${d.L.toFixed(2)}</td><td>${d.dL.toFixed(4)}</td><td>${d.F.toFixed(2)}</td></tr>`
    ).join("");

    const cg = document.getElementById("canvas-grafica");
    const dpr = window.devicePixelRatio || 2;
    const rect = cg.getBoundingClientRect();
    const w = Math.max(850, Math.round(rect.width || 1060));
    const h = 440;
    cg.width = w * dpr;
    cg.height = h * dpr;
    const ctx = cg.getContext("2d");
    ctx.scale(dpr, dpr);

    const mIzq = 78, mDer = 35, mSup = 28, mInf = 56;
    const anchoPlot = w - mIzq - mDer, altoPlot = h - mSup - mInf;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);

    const { minX, maxX, minY, maxY, spanX, spanY } = obtenerRangoGrafica();

    const divMenores = 50;
    for (let i = 0; i <= divMenores; i++) {
        const frac = i / divMenores;
        const px = mIzq + frac * anchoPlot;
        const py = mSup + altoPlot - frac * altoPlot;
        const esMayor = i % 5 === 0;

        ctx.strokeStyle = esMayor ? "#94a3b8" : "#e2e8f0";
        ctx.lineWidth = esMayor ? 1.1 : 0.55;
        ctx.beginPath(); ctx.moveTo(px, mSup); ctx.lineTo(px, mSup + altoPlot); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(mIzq, py); ctx.lineTo(mIzq + anchoPlot, py); ctx.stroke();

        if (esMayor) {
            ctx.fillStyle = "#1e293b"; ctx.font = "600 11px Segoe UI"; ctx.textAlign = "center";
            ctx.fillText((minX + frac * spanX).toFixed(3), px, mSup + altoPlot + 18);
            ctx.textAlign = "right";
            ctx.fillText((minY + frac * spanY).toFixed(2), mIzq - 8, py + 4);
        }
    }

    ctx.strokeStyle = "#0B2249"; ctx.lineWidth = 2;
    ctx.strokeRect(mIzq, mSup, anchoPlot, altoPlot);
    ctx.fillStyle = "#0B2249"; ctx.font = "bold 13px Segoe UI"; ctx.textAlign = "center";
    ctx.fillText("Deformación ΔL [m]", mIzq + anchoPlot / 2, h - 12);
    ctx.save(); ctx.translate(20, mSup + altoPlot / 2); ctx.rotate(-Math.PI / 2);
    ctx.fillText("Fuerza aplicada F [N]", 0, 0); ctx.restore();

    const reg = calcularMinimosCuadrados(datosTabla);
    const badgeReg = document.getElementById("info-regresion");
    if (reg) {
        badgeReg.textContent = `Mínimos Cuadrados: F = ${reg.m.toFixed(2)}·ΔL ${reg.b >= 0 ? "+" : "-"} ${Math.abs(reg.b).toFixed(3)}  |  R² = ${reg.r2.toFixed(4)}`;
    } else {
        badgeReg.textContent = "Registra al menos 2 datos para calcular Mínimos Cuadrados";
    }

    if (datosTabla.length === 0) return;

    ctx.save();
    ctx.beginPath(); ctx.rect(mIzq, mSup, anchoPlot, altoPlot); ctx.clip();

    if (reg && document.getElementById("ver-minimos-cuadrados").checked) {
        const y0 = reg.m * minX + reg.b;
        const yEnd = reg.m * maxX + reg.b;
        ctx.strokeStyle = "#0B2249"; ctx.lineWidth = 2.2; ctx.setLineDash([7, 5]);
        ctx.beginPath();
        ctx.moveTo(mIzq, mSup + altoPlot - ((y0 - minY) / spanY) * altoPlot);
        ctx.lineTo(mIzq + anchoPlot, mSup + altoPlot - ((yEnd - minY) / spanY) * altoPlot);
        ctx.stroke();
        ctx.setLineDash([]);
    }

    const ordenados = [...datosTabla].sort((a, b) => a.dL - b.dL);
    const mostrarDetalles = document.getElementById("ver-puntos-exactos").checked;

    ordenados.forEach(pt => {
        const px = mIzq + ((pt.dL - minX) / spanX) * anchoPlot;
        const py = mSup + altoPlot - ((pt.F - minY) / spanY) * altoPlot;

        if (mostrarDetalles) {
            ctx.setLineDash([4, 4]);
            ctx.strokeStyle = "#64748b";
            ctx.lineWidth = 1.2;
            ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(px, mSup + altoPlot); ctx.stroke();
            ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(mIzq, py); ctx.stroke();
            ctx.setLineDash([]);

            const etiquetaPt = `(${pt.dL.toFixed(4)}, ${pt.F.toFixed(2)})`;
            ctx.font = "bold 11px Segoe UI";
            const tw = ctx.measureText(etiquetaPt).width + 8;
            ctx.fillStyle = "rgba(255,255,255,0.92)";
            ctx.fillRect(px - tw / 2, py - 24, tw, 16);
            ctx.fillStyle = "#0B2249";
            ctx.textAlign = "center";
            ctx.fillText(etiquetaPt, px, py - 12);
        }

        ctx.fillStyle = "#D9232E";
        ctx.beginPath(); ctx.arc(px, py, 5.5, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "#fff"; ctx.lineWidth = 1.8; ctx.stroke();
    });
    ctx.restore();
}

["material", "masa", "ver-vectores", "ver-equilibrio", "ver-final"].forEach(id => {
    document.getElementById(id).addEventListener("input", alCambiarParametro);
});
["ver-puntos-exactos", "ver-minimos-cuadrados"].forEach(id => {
    document.getElementById(id).addEventListener("change", actualizarTablaYGrafica);
});

document.getElementById("btn-registrar").addEventListener("click", () => {
    if (estadoResorte !== "normal") return;
    const p = obtenerParametros();
    const L_actual = modoActual === "tension" ? p.l0_cm + p.deltaL * 100 : Math.max(0, p.l0_cm - p.deltaL * 100);
    datosTabla.push({ m: p.m_g, L: L_actual, dL: p.deltaL, F: p.F });
    actualizarTablaYGrafica();
});

document.getElementById("btn-simular").addEventListener("click", () => {
    if (estadoResorte !== "normal") return;
    tiempoSim = 0; oscilaciones = 0; simulando = true;
    document.getElementById("res-osc").textContent = "0";
    document.getElementById("btn-simular").textContent = "⏳ Simulando...";
    dibujarSimulacion();
});

document.getElementById("btn-reiniciar").addEventListener("click", reiniciarEnsayo);

// Zoom en la gráfica anclado a la posición exacta del cursor
function cambiarZoomGrafica(factor, fracX = 0.5, fracY = 0.5) {
    const rangoAntes = obtenerRangoGrafica();
    const datoCursorX = rangoAntes.minX + fracX * rangoAntes.spanX;
    const datoCursorY = rangoAntes.minY + fracY * rangoAntes.spanY;

    zoomGrafica = Math.min(6.0, Math.max(0.5, zoomGrafica * factor));
    const rangoDespues = obtenerRangoGrafica();

    panGraficaX = Math.max(0, datoCursorX - fracX * rangoDespues.spanX);
    panGraficaY = Math.max(0, datoCursorY - fracY * rangoDespues.spanY);

    document.getElementById("lbl-zoom").textContent = "Zoom: " + Math.round(zoomGrafica * 100) + "%";
    actualizarTablaYGrafica();
}
document.getElementById("btn-zoom-in").addEventListener("click", () => cambiarZoomGrafica(1.25));
document.getElementById("btn-zoom-out").addEventListener("click", () => cambiarZoomGrafica(0.8));
document.getElementById("btn-zoom-reset").addEventListener("click", () => {
    zoomGrafica = 1.0; panGraficaX = 0; panGraficaY = 0;
    document.getElementById("lbl-zoom").textContent = "Zoom: 100%";
    actualizarTablaYGrafica();
});
document.getElementById("canvas-grafica").addEventListener("wheel", (e) => {
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const mIzq = 78, mDer = 35, mSup = 28, mInf = 56;
    const anchoPlot = rect.width - mIzq - mDer, altoPlot = rect.height - mSup - mInf;
    const fracX = Math.min(1, Math.max(0, (e.clientX - rect.left - mIzq) / anchoPlot));
    const fracY = Math.min(1, Math.max(0, 1 - (e.clientY - rect.top - mSup) / altoPlot));
    cambiarZoomGrafica(e.deltaY < 0 ? 1.18 : 0.85, fracX, fracY);
}, { passive: false });

document.getElementById("btn-csv").addEventListener("click", () => {
    const filas = ["N,Masa(g),L(cm),DeltaL(m),Fuerza(N)", ...datosTabla.map((d, i) => `${i+1},${d.m},${d.L.toFixed(2)},${d.dL.toFixed(4)},${d.F.toFixed(2)}`)];
    const enlace = document.createElement("a");
    enlace.href = "data:text/csv;charset=utf-8," + encodeURIComponent(filas.join("\n"));
    enlace.download = `datos_hooke_${modoActual}.csv`; enlace.click();
});
document.getElementById("btn-descargar-grafica").addEventListener("click", () => {
    const enlace = document.createElement("a");
    enlace.href = document.getElementById("canvas-grafica").toDataURL("image/png");
    enlace.download = `grafica_hooke_${modoActual}.png`; enlace.click();
});

setInterval(() => {
    if (simulando && estadoResorte === "normal") {
        tiempoSim += 0.03;
        dibujarSimulacion();
    }
}, 30);
const modalGuia = document.getElementById("modal-guia");
document.getElementById("btn-abrir-guia").addEventListener("click", () => modalGuia.style.display = "flex");
document.getElementById("btn-cerrar-guia").addEventListener("click", () => modalGuia.style.display = "none");
modalGuia.addEventListener("click", (e) => { if (e.target === modalGuia) modalGuia.style.display = "none"; });