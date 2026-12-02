// Variables Globales
let currentUser = null;
let tempHabilidades = [];
let tempAvatar = null;
let tempProyectoPDF = null;
let currentRegTab = 'estudiante';
let currentPublicView = 'vacantes'; 
let isMapaActivo = false;
let mapaGlobal = null;
let marcadoresLayer = null;

// --- INICIALIZACIÓN ---
window.onload = () => {
    construirDropdownCategorizado('dropdown-v-hab', 'label-v-hab', true);
    construirDropdownCategorizado('dropdown-nueva-v-hab', 'label-nueva-v-hab', false);
    construirDropdownCandidatos('');

    cargarVistaPublica();
    
    // Llenar días y años en el registro
    let selectDia = document.getElementById('reg-dia');
    for(let i=1; i<=31; i++) {
        let val = i < 10 ? '0'+i : i;
        selectDia.innerHTML += `<option value="${val}">${i}</option>`;
    }
    let selectAnio = document.getElementById('reg-anio');
    for(let i=2010; i>=1950; i--) {
        selectAnio.innerHTML += `<option value="${i}">${i}</option>`;
    }

    // Fetch de la instancia (o local)
    try { 
        fetch('http://169.254.169.254/latest/meta-data/hostname')
            .then(r => r.text())
            .then(d => document.getElementById('hostname').innerText = d)
            .catch(() => document.getElementById('hostname').innerText = "Entorno de Pruebas (Local)"); 
    } catch(e) { 
        document.getElementById('hostname').innerText = "Entorno de Pruebas (Local)"; 
    }
};

// HELPER PARA CLASES DE COLOR DE ESTATUS
function obtenerClaseEstatus(status) {
    if (status === 'En Entrevista' || status === 'Entrevista') return 'status-entrevista';
    if (status === 'Aceptado') return 'status-aceptado';
    if (status === 'Rechazado') return 'status-rechazado';
    return 'status-revisado';
}

// LOGICA DE SELECT MULTIPLE DINÁMICO
document.addEventListener('click', function(e) {
    if (!e.target.closest('.multi-select-container')) {
        document.querySelectorAll('.multi-select-dropdown').forEach(d => d.classList.remove('show'));
    }
});

function toggleMultiSelect(id) {
    document.getElementById(id).classList.toggle('show');
}

function construirDropdownCategorizado(dropdownId, labelId, triggerPublica) {
    const container = document.getElementById(dropdownId);
    let html = '';
    for (const [categoria, skills] of Object.entries(CATEGORIAS_GENERAL)) {
        html += `<div class="dropdown-category">${categoria}</div>`;
        skills.forEach(s => {
            const extraCall = triggerPublica ? 'cargarVistaPublica();' : '';
            html += `<label><input type="checkbox" value="${s}" onchange="actualizarFiltrosMulti('${dropdownId}', '${labelId}'); ${extraCall}"> ${s}</label>`;
        });
    }
    container.innerHTML = html;
}

function construirDropdownCandidatos(carreraSeleccionada) {
    const container = document.getElementById('dropdown-c-hab');
    let html = '';
    if (!carreraSeleccionada) {
        for (const [categoria, skills] of Object.entries(CATEGORIAS_GENERAL)) {
            html += `<div class="dropdown-category">${categoria}</div>`;
            skills.forEach(s => {
                html += `<label><input type="checkbox" value="${s}" onchange="actualizarFiltrosMulti('dropdown-c-hab', 'label-c-hab'); cargarVistaPublica();"> ${s}</label>`;
            });
        }
    } else {
        const skills = HABILIDADES_POR_CARRERA[carreraSeleccionada] || [];
        html += `<div class="dropdown-category">Habilidades de ${carreraSeleccionada}</div>`;
        skills.forEach(s => {
            html += `<label><input type="checkbox" value="${s}" onchange="actualizarFiltrosMulti('dropdown-c-hab', 'label-c-hab'); cargarVistaPublica();"> ${s}</label>`;
        });
    }
    container.innerHTML = html;
    actualizarFiltrosMulti('dropdown-c-hab', 'label-c-hab');
}

function alCambiarCarreraCandidato() {
    const carrera = document.getElementById('filtro-c-carrera').value;
    construirDropdownCandidatos(carrera);
    cargarVistaPublica();
}

function actualizarSugerenciasSkillPerfil() {
    const carrera = document.getElementById('edit-carrera').value;
    const datalist = document.getElementById('lista-skills-perfil');
    let skills = [];
    if (carrera && HABILIDADES_POR_CARRERA[carrera]) {
        skills = HABILIDADES_POR_CARRERA[carrera];
    } else {
        skills = Object.values(CATEGORIAS_GENERAL).flat();
    }
    datalist.innerHTML = skills.map(s => `<option value="${s}"></option>`).join('');
}

function actualizarFiltrosMulti(dropdownId, labelId) {
    const checks = document.querySelectorAll(`#${dropdownId} input:checked`);
    const label = document.getElementById(labelId);
    
    if (checks.length === 0) {
        if (dropdownId === 'dropdown-v-hab') label.innerText = "💻 Habilidades Requeridas...";
        else if (dropdownId === 'dropdown-c-hab') label.innerText = "💻 Habilidades del Candidato...";
        else label.innerText = "Seleccionar habilidades..."; 
    } else if (checks.length === 1) {
        label.innerText = `💻 ${checks[0].value}`; 
    } else {
        label.innerText = `💻 ${checks.length} seleccionadas`;
    }
}

function obtenerHabilidadesSeleccionadas(dropdownId, lowercase = true) {
    return Array.from(document.querySelectorAll(`#${dropdownId} input:checked`)).map(cb => lowercase ? cb.value.toLowerCase() : cb.value);
}

// --- MAPA ---
function toggleVistaMapa() {
    isMapaActivo = !isMapaActivo;
    document.getElementById('btn-toggle-mapa').innerText = isMapaActivo ? "📋 Ver en Lista" : "🗺️ Ver en Mapa";
    document.getElementById('resultados-publicos').style.display = isMapaActivo ? 'none' : 'block';
    document.getElementById('mapa-container').style.display = isMapaActivo ? 'block' : 'none';
    cargarVistaPublica(); 
}

function renderizarMapa(vacantesAFiltrar) {
    if (!mapaGlobal) {
        mapaGlobal = L.map('mapa-canvas').setView([25.0, -107.5], 7);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        }).addTo(mapaGlobal);
        marcadoresLayer = L.layerGroup().addTo(mapaGlobal);
    }

    setTimeout(() => { mapaGlobal.invalidateSize(); }, 200);
    marcadoresLayer.clearLayers();
    let bounds = [];

    vacantesAFiltrar.forEach(v => {
        if (!v.remoto && v.lat && v.lng) {
            let marker = L.marker([v.lat, v.lng]).addTo(marcadoresLayer);
            let htmlPopup = `
                <div style="font-family: inherit;">
                    <strong style="color:var(--aws-dark); font-size:14px;">${v.puesto}</strong><br>
                    <span style="color:var(--aws-blue);">${v.empresa}</span><br>
                    <span style="font-size:11px; color:#666;">${v.localidad}</span><br>
                    <button class="btn btn-outline" style="margin-top:10px; border-color:var(--aws-blue); color:var(--aws-blue); padding:4px 8px;" onclick="verDetalleVacante(${v.id})">Ver Detalles</button>
                </div>
            `;
            marker.bindPopup(htmlPopup);
            bounds.push([v.lat, v.lng]);
        }
    });

    if (bounds.length > 0) {
        mapaGlobal.fitBounds(bounds, { padding: [50, 50] });
    } else {
        mapaGlobal.setView([25.0, -107.5], 7);
    }
}

// --- IMÁGENES Y VIDEOS ---
function comprimirImagen(file, callback) {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = event => {
        const img = new Image();
        img.src = event.target.result;
        img.onload = () => {
            const canvas = document.createElement('canvas');
            const MAX_WIDTH = 300; const MAX_HEIGHT = 300;
            let width = img.width; let height = img.height;
            if (width > height) { if (width > MAX_WIDTH) { height *= MAX_WIDTH / width; width = MAX_WIDTH; }
            } else { if (height > MAX_HEIGHT) { width *= MAX_HEIGHT / height; height = MAX_HEIGHT; } }
            canvas.width = width; canvas.height = height;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, width, height);
            callback(canvas.toDataURL('image/jpeg', 0.7)); 
        };
    };
}

function activarVideoYoutube(contenedor, ytId) {
    contenedor.innerHTML = `<iframe src="https://www.youtube.com/embed/${ytId}?autoplay=1&rel=0" title="Demostración de Proyecto" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>`;
}

function generarHTMLVideoEmbebido(url) {
    if (!url) return '';
    const cleanUrl = url.trim();
    let ytId = null;
    const regExp = /^.*(youtu\.be\/|v\/|u\/\w\/|embed\/|watch\?v=|\&v=|shorts\/)([^#\&\?]*).*/;
    const match = cleanUrl.match(regExp);
    if (match && match[2].length === 11) ytId = match[2];

    if (ytId) {
        const thumbUrl = `https://img.youtube.com/vi/${ytId}/hqdefault.jpg`;
        return `<div class="video-wrapper" onclick="activarVideoYoutube(this, '${ytId}')"><div class="video-facade" style="background-image: url('${thumbUrl}');"></div></div>`;
    } else if (cleanUrl.match(/\.(mp4|webm|ogg)(\?.*)?$/i)) {
        return `<div class="video-wrapper"><video controls preload="none"><source src="${cleanUrl}" type="video/mp4">Tu navegador no soporta reproducción de video.</video></div>`;
    } else {
        return `<p style="margin:6px 0;"><a href="${cleanUrl}" target="_blank" style="color:var(--aws-blue); font-weight:bold;">🎬 Abrir enlace de demostración externa</a></p>`;
    }
}

// --- REGISTRO Y LOGIN ---
function abrirRegistro() { document.getElementById('registro-modal').style.display = 'flex'; }
function cerrarRegistro() { document.getElementById('registro-modal').style.display = 'none'; }

function cambiarTabRegistro(tab) {
    currentRegTab = tab;
    document.getElementById('form-reg-estudiante').style.display = tab === 'estudiante' ? 'block' : 'none';
    document.getElementById('form-reg-empresa').style.display = tab === 'empresa' ? 'block' : 'none';
    document.getElementById('tab-btn-estudiante').classList.toggle('active', tab === 'estudiante');
    document.getElementById('tab-btn-empresa').classList.toggle('active', tab === 'empresa');
}

function validarSoloLetras(input) { input.value = input.value.replace(/[^a-zA-ZáéíóúÁÉÍÓÚñÑüÜ\s]/g, ''); }

function generarUsername() {
    const nombre = document.getElementById('reg-nombre').value.trim().toLowerCase();
    const apPat = document.getElementById('reg-appat').value.trim().toLowerCase();
    if(!nombre || !apPat) return alert("Ingresa tu Nombre y Apellido Paterno primero.");
    const limpiar = (str) => str.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s/g, "");
    let baseUser = `${limpiar(nombre)}.${limpiar(apPat).charAt(0)}`;
    let users = JSON.parse(localStorage.getItem('usuarios')) || [];

    if (users.find(u => u.user === baseUser)) {
        let sugerencias = []; let contador = 1;
        while(sugerencias.length < 3) {
            let sugerencia = `${baseUser}${contador}`;
            if(!users.find(u => u.user === sugerencia)) sugerencias.push(sugerencia);
            contador++;
        }
        document.getElementById('sugerencias-user').innerHTML = `El usuario "${baseUser}" ya existe. Sugerencias: <strong>${sugerencias.join(', ')}</strong>`;
        document.getElementById('reg-user-est').value = sugerencias[0];
    } else {
        document.getElementById('reg-user-est').value = baseUser;
        document.getElementById('sugerencias-user').innerHTML = "";
    }
}

function verificarPassword() {
    const pass = document.getElementById('reg-pass').value;
    const hasLen = pass.length >= 8 && pass.length <= 32;
    const hasUpper = /[A-Z]/.test(pass);
    const hasLower = /[a-z]/.test(pass);
    const hasNum = /[0-9]/.test(pass);
    const hasSpec = /[^A-Za-z0-9]/.test(pass);
    document.getElementById('req-len').className = hasLen ? 'valid' : '';
    document.getElementById('req-upper').className = hasUpper ? 'valid' : '';
    document.getElementById('req-lower').className = hasLower ? 'valid' : '';
    document.getElementById('req-num').className = hasNum ? 'valid' : '';
    document.getElementById('req-spec').className = hasSpec ? 'valid' : '';
    return hasLen && hasUpper && hasLower && hasNum && hasSpec;
}

function procesarRegistro() {
    const pass = document.getElementById('reg-pass').value;
    if(!verificarPassword()) return alert("La contraseña no cumple con los requisitos de seguridad.");
    let users = JSON.parse(localStorage.getItem('usuarios'));

    if (currentRegTab === 'estudiante') {
        const nombre = document.getElementById('reg-nombre').value.trim();
        const apPat = document.getElementById('reg-appat').value.trim();
        const apMat = document.getElementById('reg-apmat').value.trim();
        const dia = document.getElementById('reg-dia').value;
        const mes = document.getElementById('reg-mes').value;
        const anio = document.getElementById('reg-anio').value;
        const genero = document.getElementById('reg-genero').value;
        const user = document.getElementById('reg-user-est').value.trim();

        if(!nombre || !apPat || !dia || !mes || !anio || !genero || !user) return alert("Llena todos los campos obligatorios (*).");
        if(users.find(u => u.user === user)) return alert("El nombre de usuario ya está en uso.");

        users.push({ user: user, pass: pass, role: 'estudiante', nombre: nombre, apPaterno: apPat, apMaterno: apMat, fechaNac: `${anio}-${mes}-${dia}`, genero: genero, bio: '', facultad: '', carrera: '', status: 'cursando', horario: {}, habilidades: [], proyectos: [], github: '', linkedin: '', telefono: '', correo: '', cv: null, avatar: null });
    } else {
        const nombreEmp = document.getElementById('reg-empresa-nombre').value.trim();
        const user = document.getElementById('reg-user-emp').value.trim();
        if(!nombreEmp || !user) return alert("Llena todos los campos obligatorios (*).");
        if(users.find(u => u.user === user)) return alert("El nombre de usuario ya está en uso.");
        users.push({ user: user, pass: pass, role: 'empresa', nombreEmpresa: nombreEmp });
    }
    try {
        localStorage.setItem('usuarios', JSON.stringify(users));
        alert("Registro exitoso. Ahora puedes iniciar sesión.");
        cerrarRegistro(); abrirLogin(); cargarVistaPublica();
    } catch (e) { alert("Error al guardar en el dispositivo local. Espacio insuficiente."); }
}

function abrirLogin() { document.getElementById('login-modal').style.display = 'flex'; }
function cerrarLogin() { document.getElementById('login-modal').style.display = 'none'; }

function procesarLogin() {
    const user = document.getElementById('login-user').value;
    const pass = document.getElementById('login-pass').value;
    let users = JSON.parse(localStorage.getItem('usuarios'));
    const found = users.find(u => u.user === user && u.pass === pass);
    
    if(found) {
        currentUser = found;
        if (currentUser.role === 'estudiante') {
            if (!Array.isArray(currentUser.habilidades)) currentUser.habilidades = [];
            if (!Array.isArray(currentUser.proyectos)) currentUser.proyectos = [];
        }
        iniciarSesionUI();
    } else { alert("Credenciales incorrectas"); }
}

function actualizarAvatarHeader() {
    if (!currentUser) return;
    let displayName = currentUser.role === 'estudiante' ? `${currentUser.nombre} ${currentUser.apPaterno}`.trim() : currentUser.nombreEmpresa;
    document.getElementById('lbl-user-name').innerText = displayName;
    document.getElementById('header-avatar').src = currentUser.avatar ? currentUser.avatar : `https://ui-avatars.com/api/?name=${encodeURIComponent(displayName)}&background=random&color=fff&size=100`;
}

function iniciarSesionUI() {
    cerrarLogin();
    document.getElementById('vista-publica').style.display = 'none';
    document.getElementById('vista-dashboard').style.display = 'block';
    document.getElementById('btn-header-login').style.display = 'none';
    document.getElementById('btn-header-reg').style.display = 'none';
    document.getElementById('user-info').style.display = 'flex';
    
    actualizarAvatarHeader();

    if(currentUser.role === 'estudiante') {
        document.getElementById('dash-estudiante').style.display = 'block';
        document.getElementById('dash-empresa').style.display = 'none';
        if(document.getElementById('horarios-container').children.length === 0) generarUIHorarios();
        cambiarVistaDash('mis-postulaciones');
        cargarPostulacionesEstudiante();
    } else {
        document.getElementById('dash-estudiante').style.display = 'none';
        document.getElementById('dash-empresa').style.display = 'block';
        cambiarVistaEmpresa('mis-vacantes');
    }
}

function cerrarSesion() {
    currentUser = null;
    document.getElementById('vista-dashboard').style.display = 'none';
    document.getElementById('vista-publica').style.display = 'block';
    document.getElementById('btn-header-login').style.display = 'inline-block';
    document.getElementById('btn-header-reg').style.display = 'inline-block';
    document.getElementById('user-info').style.display = 'none';
    cargarVistaPublica();
}

function irAlInicio() {
    document.getElementById('vista-dashboard').style.display = 'none';
    document.getElementById('vista-publica').style.display = 'block';
    cargarVistaPublica(); 
}

function irAlPanel() {
    document.getElementById('vista-publica').style.display = 'none';
    document.getElementById('vista-dashboard').style.display = 'block';
    if(currentUser.role === 'estudiante') cambiarVistaDash('mi-perfil'); 
    else cambiarVistaEmpresa('mis-vacantes');
}

// --- VISTA PÚBLICA ---
function cambiarVistaPublica(v) {
    currentPublicView = v;
    document.getElementById('tab-publico-vacantes').classList.toggle('active', v === 'vacantes');
    document.getElementById('tab-publico-candidatos').classList.toggle('active', v === 'candidatos');
    
    document.getElementById('filtros-vacantes').style.display = v === 'vacantes' ? 'flex' : 'none';
    document.getElementById('controles-mapa').style.display = v === 'vacantes' ? 'block' : 'none';
    document.getElementById('filtros-candidatos').style.display = v === 'candidatos' ? 'flex' : 'none';
    
    if (v !== 'vacantes' && isMapaActivo) {
        document.getElementById('mapa-container').style.display = 'none';
        document.getElementById('resultados-publicos').style.display = 'block';
    } else if (v === 'vacantes') {
        document.getElementById('mapa-container').style.display = isMapaActivo ? 'block' : 'none';
        document.getElementById('resultados-publicos').style.display = isMapaActivo ? 'none' : 'block';
    }
    cargarVistaPublica();
}

function cargarVistaPublica() {
    let html = '';
    
    if (currentPublicView === 'vacantes') {
        const fLoc = document.getElementById('filtro-v-loc').value.toLowerCase();
        const fHor = document.getElementById('filtro-v-horario').value.toLowerCase();
        const fHabilidadesSel = obtenerHabilidadesSeleccionadas('dropdown-v-hab');
        
        const vacantesBd = JSON.parse(localStorage.getItem('vacantes')) || [];

        let vacantesFiltradas = vacantesBd.filter(v => {
            const matchLoc = v.localidad.toLowerCase().includes(fLoc);
            const matchHor = v.horario.toLowerCase().includes(fHor);
            const matchHab = fHabilidadesSel.length === 0 || fHabilidadesSel.every(habSel => 
                v.habilidades.some(vh => vh.toLowerCase() === habSel)
            );
            return matchLoc && matchHor && matchHab;
        });

        if (isMapaActivo) {
            renderizarMapa(vacantesFiltradas);
        } else {
            if (vacantesFiltradas.length === 0) {
                html = '<p style="color:#888;">No se encontraron vacantes con esos filtros.</p>';
            } else {
                vacantesFiltradas.slice().reverse().forEach(v => {
                    let tags = v.habilidades.map(h => `<span class="tag">${h}</span>`).join('');
                    html += `
                    <div class="tarjeta">
                        <h3>${v.puesto}</h3>
                        <p style="margin:5px 0;"><strong>Empresa:</strong> ${v.empresa}</p>
                        <p style="margin:5px 0; font-size:13px;"><strong>Localidad:</strong> ${v.localidad}</p>
                        <p style="margin:5px 0; font-size:13px;"><strong>Horario:</strong> ${v.horario}</p>
                        <div style="margin-top:10px;">${tags}</div>
                        <button class="btn btn-secondary" onclick="verDetalleVacante(${v.id})" style="margin-top:15px; font-size:12px; padding:6px 12px;">Ver Detalles</button>
                    </div>`;
                });
            }
            document.getElementById('resultados-publicos').innerHTML = html;
        }
    } else {
        const fCar = document.getElementById('filtro-c-carrera').value;
        const fHabilidadesSel = obtenerHabilidadesSeleccionadas('dropdown-c-hab');
        const soloConCV = document.getElementById('filtro-c-cv').checked;

        let users = JSON.parse(localStorage.getItem('usuarios'));
        let estudiantes = users.filter(u => u.role === 'estudiante');
        
        let estFiltrados = estudiantes.filter(est => {
            const matchCar = fCar === '' || est.carrera === fCar;
            const matchHab = fHabilidadesSel.length === 0 || fHabilidadesSel.every(habSel => 
                (est.habilidades && est.habilidades.some(eh => eh.name.toLowerCase() === habSel))
            );
            const matchCV = !soloConCV || Boolean(est.cv);
            return matchCar && matchHab && matchCV;
        });
        
        if (estFiltrados.length === 0) {
            html = '<p style="color:#888;">No se encontraron candidatos con esos filtros.</p>';
        } else {
            estFiltrados.forEach(est => {
                let habs = est.habilidades && est.habilidades.length > 0 ? est.habilidades.map(h => `<span class="tag">${h.name}</span>`).join('') : '<span style="color:#888;">No especificadas</span>';
                let avatarUrl = est.avatar ? est.avatar : `https://ui-avatars.com/api/?name=${encodeURIComponent(est.nombre)}&background=random&color=fff&size=100`;
                let esMiPerfil = currentUser && currentUser.user === est.user;
                let badgeCV = est.cv ? `<span class="badge-cv">📄 CV Disponible</span>` : '';
                let numProj = (est.proyectos && est.proyectos.length) ? est.proyectos.length : 0;
                let badgeProj = numProj > 0 ? `<span class="badge-proj">🚀 ${numProj} Proyecto(s)</span>` : '';
                
                html += `
                <div class="tarjeta">
                    <div class="avatar-container">
                        <img src="${avatarUrl}" class="avatar-img" style="width:70px; height:70px;">
                        <div style="flex:1;">
                            <h3 style="margin:0; border:none; padding:0;">${est.nombre} ${est.apPaterno} ${esMiPerfil ? '<span style="font-size:12px; color:var(--aws-orange);">(Tú)</span>' : ''} ${badgeCV} ${badgeProj}</h3>
                            <p style="margin:2px 0; color:var(--aws-blue); font-weight:bold; font-size:14px;">${est.carrera || 'Carrera no registrada'}</p>
                            <p style="margin:0; color:#666; font-size:12px;">🏛️ ${est.facultad || 'Facultad no especificada'}</p>
                        </div>
                        <button class="btn btn-secondary" onclick="verPerfilPublico('${est.user}')" style="font-size:12px; padding:6px 12px;">Ver Perfil</button>
                    </div>
                    ${est.bio ? `<p style="font-style:italic; color:#555; font-size:13px; background:#f9f9f9; padding:8px; border-radius:5px;">"${est.bio}"</p>` : ''}
                    <p><strong>Habilidades:</strong><br>${habs}</p>
                </div>`;
            });
        }
        document.getElementById('resultados-publicos').innerHTML = html;
    }
}

// --- DETALLES DE VACANTE Y PERFIL PÚBLICO ---
function verDetalleVacante(id) {
    const vacante = (JSON.parse(localStorage.getItem('vacantes')) || []).find(v => v.id === id);
    if(!vacante) return;

    let tags = vacante.habilidades.map(h => `<span class="tag">${h}</span>`).join('');
    let btnPostular = '';
    
    if (currentUser && currentUser.role === 'estudiante') {
        btnPostular = `<button class="btn btn-primary" onclick="postularse(${vacante.id}, '${vacante.puesto}', '${vacante.empresa}')" style="width:100%; margin-top:20px; font-size:14px; padding:12px;">Postularme a esta vacante</button>`;
    } else if (!currentUser) {
        btnPostular = `<p style="text-align:center; color:#888; font-size:13px; margin-top:15px;">Inicia sesión como estudiante para postularte.</p>`;
    }

    let html = `
        <h2 style="margin:0 0 5px 0; color:var(--aws-dark);">${vacante.puesto}</h2>
        <p style="margin:0 0 15px 0; font-size:16px; font-weight:bold; color:var(--aws-blue);">${vacante.empresa}</p>
        
        <div style="background:#f4f7f6; padding:15px; border-radius:5px; margin-bottom:15px;">
            <p style="margin:5px 0;"><strong>Localidad:</strong> ${vacante.localidad}</p>
            <p style="margin:5px 0;"><strong>Horario:</strong> ${vacante.horario}</p>
            ${vacante.direccion ? `<p style="margin:5px 0;"><strong>Dirección:</strong> ${vacante.direccion}</p>` : ''}
        </div>

        <p><strong>Descripción del Puesto:</strong></p>
        <p style="font-size:14px; color:#555; line-height:1.5;">${vacante.descripcion}</p>

        <p style="margin-top:15px;"><strong>Habilidades Requeridas:</strong><br>${tags}</p>
        
        ${btnPostular}
    `;
    
    document.getElementById('contenido-vacante').innerHTML = html;
    document.getElementById('vacante-modal').style.display = 'flex';
}

function cerrarVacanteModal() {
    document.getElementById('vacante-modal').style.display = 'none';
}

function verPerfilPublico(userName) {
    let users = JSON.parse(localStorage.getItem('usuarios'));
    let est = users.find(u => u.user === userName);
    if(!est) return;

    let avatarUrl = est.avatar ? est.avatar : `https://ui-avatars.com/api/?name=${encodeURIComponent(est.nombre)}&background=random&color=fff&size=100`;
    let habs = est.habilidades && est.habilidades.length > 0 ? est.habilidades.map(h => `<span class="tag">${h.name} (${h.exp} años)</span>`).join('') : '<span style="color:#888; font-size:12px;">No especificadas</span>';
    let horarioTxt = (est.status === 'cursando' && est.horario) ? `<div style="background:#f9f9f9; padding:10px; border-radius:5px; border-left:4px solid var(--aws-blue); margin-top:10px;"><strong>Disponibilidad:</strong><br><span style="font-size:12px;">${formatearHorario(est.horario)}</span></div>` : '';
    let bioTxt = est.bio ? `<p style="font-style:italic; color:#555; background:#f9f9f9; padding:10px; border-radius:5px;">"${est.bio}"</p>` : '';
    
    let contactoHtml = '';
    if(est.telefono) contactoHtml += `<p style="margin:5px 0;">📞 ${est.telefono}</p>`;
    if(est.correo) contactoHtml += `<p style="margin:5px 0;">✉️ ${est.correo}</p>`;
    if(est.linkedin) contactoHtml += `<p style="margin:5px 0;">LinkedIn: <a href="${est.linkedin}" target="_blank">Ver perfil</a></p>`;
    if(est.github) contactoHtml += `<p style="margin:5px 0;">GitHub: <a href="${est.github}" target="_blank">Ver perfil</a></p>`;

    let contactoBox = contactoHtml ? `
        <div style="background:#f4f7f6; padding:10px; border-radius:5px; margin-top:10px; font-size:13px;">
            <p style="margin:0 0 5px 0;"><strong>Contacto:</strong></p>
            ${contactoHtml}
        </div>` : '';

    let proyectosHtml = '';
    if (est.proyectos && est.proyectos.length > 0) {
        proyectosHtml += `<hr style="border:0; border-top:1px solid #ddd; margin:20px 0 15px 0;"><h3 style="text-align:left; margin-top:0; color:var(--aws-dark);">Portafolio de Proyectos</h3>`;
        est.proyectos.forEach(p => {
            const videoHtml = generarHTMLVideoEmbebido(p.video);
            const btnPdf = p.pdf ? `<button class="btn btn-secondary" style="font-size:12px; padding:6px 12px; margin-top:5px;" onclick="cerrarPerfilPublico(); verPDFProyectoUsuario('${est.user}', ${p.id})">📄 Ver Documentación (PDF)</button>` : '';
            
            proyectosHtml += `
                <div class="proyecto-card">
                    <h4>🚀 ${p.titulo}</h4>
                    <p>${p.descripcion}</p>
                    ${videoHtml}
                    <div>${btnPdf}</div>
                </div>
            `;
        });
    }

    let html = `
        <div class="avatar-container" style="justify-content:center; flex-direction:column; gap:10px; margin-bottom:10px;">
            <img src="${avatarUrl}" class="avatar-img" style="width:90px; height:90px;">
            <h2 style="margin:0; color:var(--aws-dark);">${est.nombre} ${est.apPaterno} ${est.apMaterno || ''}</h2>
            <p style="margin:0; color:var(--aws-blue); font-weight:bold;">${est.carrera || 'Carrera no registrada'}</p>
            <p style="margin:0; color:#666; font-size:12px;">🏛️ ${est.facultad || 'Facultad no especificada'}</p>
        </div>
        ${bioTxt}
        <div style="text-align:left; margin-top:15px;">
            <p><strong>Estatus:</strong> ${est.status === 'cursando' ? 'Cursando la universidad' : 'Solo faltan prácticas'}</p>
            ${horarioTxt}
            <p style="margin-top:10px;"><strong>Habilidades:</strong><br>${habs}</p>
            ${contactoBox}
        </div>
        ${est.cv ? `<button class="btn btn-secondary" onclick="cerrarPerfilPublico(); verCVEstudiante('${est.user}')" style="width:100%; margin-top:15px;">📄 Ver Currículum</button>` : ''}
        
        ${proyectosHtml}
    `;
    
    document.getElementById('contenido-perfil-publico').innerHTML = html;
    document.getElementById('perfil-publico-modal').style.display = 'flex';
}

function cerrarPerfilPublico() {
    document.getElementById('perfil-publico-modal').style.display = 'none';
}

// --- DASHBOARD ESTUDIANTE ---
function cambiarVistaDash(v) {
    document.getElementById('dash-mis-postulaciones').style.display = 'none';
    document.getElementById('dash-mi-perfil').style.display = 'none';
    document.getElementById('dash-mis-proyectos').style.display = 'none';
    
    if(v === 'mis-postulaciones') document.getElementById('dash-mis-postulaciones').style.display = 'block';
    if(v === 'mi-perfil') { document.getElementById('dash-mi-perfil').style.display = 'block'; toggleEditarPerfil(false); cargarVistaPerfil(); }
    if(v === 'mis-proyectos') { document.getElementById('dash-mis-proyectos').style.display = 'block'; renderizarMisProyectos(); }
    
    const botones = document.querySelectorAll('#dash-estudiante .tab-btn');
    botones.forEach(b => b.classList.remove('active'));
    if(v === 'mis-postulaciones') botones[0].classList.add('active');
    if(v === 'mi-perfil') botones[1].classList.add('active');
    if(v === 'mis-proyectos') botones[2].classList.add('active');
}

function generarUIHorarios() {
    const container = document.getElementById('horarios-container');
    const dias = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
    container.innerHTML = dias.map(dia => `
        <div class="schedule-row">
            <input type="checkbox" id="chk-dia-${dia}" onchange="toggleTimeInputs('${dia}')">
            <span class="day-label">${dia}</span>
            <input type="time" id="time-ini-${dia}" disabled>
            <span>a</span>
            <input type="time" id="time-fin-${dia}" disabled>
        </div>
    `).join('');
}

function toggleTimeInputs(dia) {
    const isChecked = document.getElementById(`chk-dia-${dia}`).checked;
    document.getElementById(`time-ini-${dia}`).disabled = !isChecked;
    document.getElementById(`time-fin-${dia}`).disabled = !isChecked;
    if (!isChecked) {
        document.getElementById(`time-ini-${dia}`).value = "";
        document.getElementById(`time-fin-${dia}`).value = "";
    }
}

function formatearHorario(horarioObj) {
    if (!horarioObj || typeof horarioObj !== 'object') return 'No especificado';
    let partes = [];
    for (const [dia, rango] of Object.entries(horarioObj)) {
        if (rango) partes.push(`<span style="display:inline-block; width:100px; font-weight:bold;">${dia}:</span> ${rango}`);
    }
    return partes.length > 0 ? partes.join('<br>') : 'No especificado';
}

function cargarVistaPerfil() {
    document.getElementById('view-nombre').innerText = `${currentUser.nombre} ${currentUser.apPaterno} ${currentUser.apMaterno || ''}`;
    document.getElementById('view-carrera').innerText = currentUser.carrera || 'Carrera no registrada';
    document.getElementById('view-facultad').innerText = currentUser.facultad || 'Facultad no especificada';
    document.getElementById('view-bio').innerText = currentUser.bio || 'Sin descripción aún.';
    
    const avatarImg = document.getElementById('view-avatar');
    avatarImg.src = currentUser.avatar ? currentUser.avatar : `https://ui-avatars.com/api/?name=${encodeURIComponent(currentUser.nombre)}&background=random&color=fff&size=100`;
    
    document.getElementById('view-status').innerText = currentUser.status === 'cursando' ? 'Cursando la universidad' : 'Solo faltan prácticas profesionales';
    
    if (currentUser.status === 'cursando') {
        document.getElementById('view-horario-container').style.display = 'block';
        document.getElementById('view-horario').innerHTML = formatearHorario(currentUser.horario);
    } else {
        document.getElementById('view-horario-container').style.display = 'none';
    }

    let contactoHtml = '';
    if(currentUser.telefono) contactoHtml += `<p style="font-size:14px; margin:5px 0;">📞 <span>${currentUser.telefono}</span></p>`;
    if(currentUser.correo) contactoHtml += `<p style="font-size:14px; margin:5px 0;">✉️ <span>${currentUser.correo}</span></p>`;
    if(currentUser.linkedin) contactoHtml += `<p style="font-size:14px; margin:5px 0;">LinkedIn: <a href="${currentUser.linkedin}" target="_blank">Ver perfil</a></p>`;
    if(currentUser.github) contactoHtml += `<p style="font-size:14px; margin:5px 0;">GitHub: <a href="${currentUser.github}" target="_blank">Ver perfil</a></p>`;
    
    document.getElementById('view-contactos-lista').innerHTML = contactoHtml || '<p style="font-size:14px; color:#888;">No has agregado métodos de contacto.</p>';

    const habsContainer = document.getElementById('view-habilidades');
    habsContainer.innerHTML = currentUser.habilidades.length > 0 
        ? currentUser.habilidades.map(h => `<span class="tag">${h.name} <span style="color:#666; font-size:11px; margin-left:5px;">(${h.exp} años)</span></span>`).join('')
        : '<p style="color:#888; font-size:14px;">Aún no has agregado habilidades.</p>';

    if(currentUser.cv) {
        document.getElementById('view-cv-status').innerText = "Currículum subido correctamente.";
        document.getElementById('btn-ver-mi-cv').style.display = 'inline-block';
    } else {
        document.getElementById('view-cv-status').innerText = "Aún no has subido tu CV.";
        document.getElementById('btn-ver-mi-cv').style.display = 'none';
    }
}

function toggleEditarPerfil(isEditing) {
    if (isEditing) {
        document.getElementById('edit-carrera').value = currentUser.carrera || '';
        document.getElementById('edit-facultad').value = currentUser.facultad || '';
        document.getElementById('edit-status').value = currentUser.status || 'cursando';
        document.getElementById('edit-bio').value = currentUser.bio || '';
        document.getElementById('edit-telefono').value = currentUser.telefono || '';
        document.getElementById('edit-correo').value = currentUser.correo || '';
        document.getElementById('edit-linkedin').value = currentUser.linkedin || '';
        document.getElementById('edit-github').value = currentUser.github || '';
        
        document.getElementById('preview-edit-avatar').src = currentUser.avatar ? currentUser.avatar : `https://ui-avatars.com/api/?name=${encodeURIComponent(currentUser.nombre)}&background=random&color=fff&size=100`;
        
        actualizarSugerenciasSkillPerfil();
        
        const dias = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
        dias.forEach(d => {
            document.getElementById(`chk-dia-${d}`).checked = false;
            document.getElementById(`time-ini-${d}`).value = "";
            document.getElementById(`time-fin-${d}`).value = "";
            toggleTimeInputs(d);
        });

        if (currentUser.horario && typeof currentUser.horario === 'object') {
            for (const [dia, rango] of Object.entries(currentUser.horario)) {
                if (dias.includes(dia) && rango) {
                    document.getElementById(`chk-dia-${dia}`).checked = true;
                    toggleTimeInputs(dia);
                    const partes = rango.split(" - ");
                    if(partes.length === 2) {
                        document.getElementById(`time-ini-${dia}`).value = partes[0];
                        document.getElementById(`time-fin-${dia}`).value = partes[1];
                    }
                }
            }
        }

        toggleHorarioInput();
        tempHabilidades = JSON.parse(JSON.stringify(currentUser.habilidades || []));
        renderizarHabilidadesTemp();
        
        document.getElementById('perfil-view').style.display = 'none';
        document.getElementById('perfil-edit').style.display = 'block';
    } else {
        document.getElementById('perfil-view').style.display = 'block';
        document.getElementById('perfil-edit').style.display = 'none';
    }
}

function toggleHorarioInput() {
    document.getElementById('grupo-horario').style.display = document.getElementById('edit-status').value === 'cursando' ? 'block' : 'none';
}

function subirAvatar(event) {
    const file = event.target.files[0];
    if(!file) return;
    const msg = document.getElementById('msg-avatar-upload');
    msg.innerText = "Comprimiendo...";
    msg.style.color = "var(--aws-blue)";
    
    comprimirImagen(file, (base64) => {
        tempAvatar = base64;
        document.getElementById('preview-edit-avatar').src = base64;
        msg.innerText = "✅ Imagen lista para guardar.";
        msg.style.color = "var(--aws-green)";
    });
}

function agregarHabilidadTemp() {
    const skill = document.getElementById('select-skill').value.trim();
    const exp = parseFloat(document.getElementById('input-exp').value);
    if (!skill || isNaN(exp)) return alert("Completa los datos de la habilidad.");
    if (tempHabilidades.find(h => h.name.toLowerCase() === skill.toLowerCase())) return alert("Habilidad ya agregada.");
    tempHabilidades.push({ name: skill, exp: exp });
    document.getElementById('select-skill').value = ''; document.getElementById('input-exp').value = '';
    renderizarHabilidadesTemp();
}

function eliminarHabilidadTemp(index) { tempHabilidades.splice(index, 1); renderizarHabilidadesTemp(); }

function renderizarHabilidadesTemp() {
    const cont = document.getElementById('lista-habilidades-temp');
    cont.innerHTML = tempHabilidades.length === 0 ? '<p style="color:#888; font-size:13px; margin:0;">No hay habilidades.</p>' : 
        tempHabilidades.map((h, i) => `<div style="display:flex; justify-content:space-between; background:white; padding:8px; margin-bottom:5px; border:1px solid #eee;"><span><strong>${h.name}</strong> - ${h.exp} años</span><button class="btn btn-danger" onclick="eliminarHabilidadTemp(${i})">X</button></div>`).join('');
}

function guardarPerfilCompleto() {
    let users = JSON.parse(localStorage.getItem('usuarios'));
    let idx = users.findIndex(u => u.user === currentUser.user);
    
    users[idx].bio = document.getElementById('edit-bio').value;
    users[idx].facultad = document.getElementById('edit-facultad').value;
    users[idx].carrera = document.getElementById('edit-carrera').value;
    users[idx].status = document.getElementById('edit-status').value;
    
    users[idx].telefono = document.getElementById('edit-telefono').value;
    users[idx].correo = document.getElementById('edit-correo').value;
    users[idx].linkedin = document.getElementById('edit-linkedin').value;
    users[idx].github = document.getElementById('edit-github').value;

    let nuevoHorario = {};
    ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'].forEach(dia => {
        if (document.getElementById(`chk-dia-${dia}`).checked) {
            const ini = document.getElementById(`time-ini-${dia}`).value;
            const fin = document.getElementById(`time-fin-${dia}`).value;
            if(ini && fin) nuevoHorario[dia] = `${ini} - ${fin}`;
        }
    });
    users[idx].horario = nuevoHorario;
    users[idx].habilidades = tempHabilidades;
    if (tempAvatar) users[idx].avatar = tempAvatar;
    
    localStorage.setItem('usuarios', JSON.stringify(users));
    currentUser = users[idx];
    tempAvatar = null;
    
    actualizarAvatarHeader();
    document.getElementById('msg-avatar-upload').innerText = "Se comprimirá automáticamente al subirla.";
    document.getElementById('msg-avatar-upload').style.color = "#888";

    alert("Perfil actualizado."); 
    toggleEditarPerfil(false); 
    cargarVistaPerfil(); 
    cargarVistaPublica();
}

// --- CV Y PROYECTOS ---
function subirCV(event) {
    const file = event.target.files[0];
    if(!file) return;
    if (file.size > 2 * 1024 * 1024) {
        alert("El CV no debe superar los 2MB para cuidar el almacenamiento local.");
        event.target.value = "";
        return;
    }
    const reader = new FileReader();
    reader.onload = function(e) {
        let users = JSON.parse(localStorage.getItem('usuarios'));
        let idx = users.findIndex(u => u.user === currentUser.user);
        users[idx].cv = e.target.result;
        localStorage.setItem('usuarios', JSON.stringify(users));
        currentUser.cv = e.target.result;
        document.getElementById('status-cv').innerText = "CV subido listo para guardar.";
    };
    reader.readAsDataURL(file);
}

function abrirModalCV(base64String) {
    document.getElementById('pdf-iframe').src = base64String;
    document.getElementById('pdf-modal').style.display = 'flex';
}

function cerrarModalCV() {
    document.getElementById('pdf-iframe').src = "";
    document.getElementById('pdf-modal').style.display = 'none';
}

function verMiCV() { if(currentUser.cv) abrirModalCV(currentUser.cv); }

function verCVEstudiante(userName) {
    const student = JSON.parse(localStorage.getItem('usuarios')).find(u => u.user === userName);
    if(student && student.cv) abrirModalCV(student.cv);
    else alert("Este estudiante aún no ha subido su CV.");
}

function cargarPDFProyectoTemp(event) {
    const file = event.target.files[0];
    const status = document.getElementById('status-proj-pdf');
    if (!file) { tempProyectoPDF = null; return; }
    if (file.size > 2 * 1024 * 1024) {
        alert("El PDF del proyecto no debe superar los 2MB.");
        event.target.value = "";
        tempProyectoPDF = null;
        return;
    }
    const reader = new FileReader();
    reader.onload = function(e) {
        tempProyectoPDF = e.target.result;
        status.innerText = "✅ Documentación PDF lista para adjuntar.";
        status.style.color = "var(--aws-green)";
        status.style.fontWeight = "bold";
    };
    reader.readAsDataURL(file);
}

function agregarProyectoEstudiante() {
    const titulo = document.getElementById('proj-titulo').value.trim();
    const desc = document.getElementById('proj-desc').value.trim();
    const video = document.getElementById('proj-video').value.trim();

    if (!titulo || !desc) {
        return alert("Por favor, ingresa al menos el título y la descripción del proyecto.");
    }
    if (!video && !tempProyectoPDF) {
        return alert("Agrega un enlace de video demostrativo o sube un archivo PDF de documentación.");
    }

    let users = JSON.parse(localStorage.getItem('usuarios'));
    let idx = users.findIndex(u => u.user === currentUser.user);
    if (!Array.isArray(users[idx].proyectos)) users[idx].proyectos = [];

    const nuevoProj = {
        id: Date.now(),
        titulo: titulo,
        descripcion: desc,
        video: video,
        pdf: tempProyectoPDF
    };

    users[idx].proyectos.push(nuevoProj);

    try {
        localStorage.setItem('usuarios', JSON.stringify(users));
        currentUser = users[idx];
        document.getElementById('proj-titulo').value = "";
        document.getElementById('proj-desc').value = "";
        document.getElementById('proj-video').value = "";
        document.getElementById('proj-pdf').value = "";
        document.getElementById('status-proj-pdf').innerText = "Opcional: Sube el manual o reporte en PDF.";
        document.getElementById('status-proj-pdf').style.color = "#888";
        tempProyectoPDF = null;

        alert("Proyecto publicado exitosamente en tu portafolio.");
        renderizarMisProyectos();
        cargarVistaPublica();
    } catch (e) {
        alert("Memoria local llena. Intenta con un PDF más ligero.");
    }
}

function eliminarProyectoEstudiante(idProj) {
    if (!confirm("¿Seguro que deseas eliminar este proyecto de tu portafolio?")) return;
    let users = JSON.parse(localStorage.getItem('usuarios'));
    let idx = users.findIndex(u => u.user === currentUser.user);
    users[idx].proyectos = (users[idx].proyectos || []).filter(p => p.id !== idProj);
    localStorage.setItem('usuarios', JSON.stringify(users));
    currentUser = users[idx];
    renderizarMisProyectos();
    cargarVistaPublica();
}

function verPDFProyectoUsuario(userName, idProj) {
    const user = JSON.parse(localStorage.getItem('usuarios')).find(u => u.user === userName);
    if (!user || !Array.isArray(user.proyectos)) return;
    const proj = user.proyectos.find(p => p.id === idProj);
    if (proj && proj.pdf) {
        abrirModalCV(proj.pdf);
    } else {
        alert("Este proyecto no tiene PDF adjunto.");
    }
}

function renderizarMisProyectos() {
    const cont = document.getElementById('lista-mis-proyectos');
    const lista = currentUser.proyectos || [];
    if (lista.length === 0) {
        cont.innerHTML = '<p style="color:#888; font-size:14px;">Aún no has publicado proyectos en tu portafolio.</p>';
        return;
    }

    cont.innerHTML = lista.slice().reverse().map(p => {
        const videoHtml = generarHTMLVideoEmbebido(p.video);
        const btnPdf = p.pdf ? `<button class="btn btn-secondary" style="font-size:12px; padding:6px 12px;" onclick="verPDFProyectoUsuario('${currentUser.user}', ${p.id})">📄 Ver Documentación (PDF)</button>` : '';
        return `
            <div class="proyecto-card">
                <h4>
                    <span>🚀 ${p.titulo}</span>
                    <button class="btn btn-danger" onclick="eliminarProyectoEstudiante(${p.id})">Eliminar</button>
                </h4>
                <p>${p.descripcion}</p>
                ${videoHtml}
                <div style="margin-top:8px;">${btnPdf}</div>
            </div>
        `;
    }).join('');
}

// --- DASHBOARD EMPRESA ---
function cambiarVistaEmpresa(v) {
    document.getElementById('empresa-mis-vacantes').style.display = 'none';
    document.getElementById('empresa-crear-vacante').style.display = 'none';
    document.getElementById('empresa-postulaciones').style.display = 'none';

    if(v === 'mis-vacantes') { document.getElementById('empresa-mis-vacantes').style.display = 'block'; cargarMisVacantesEmpresa(); }
    if(v === 'crear-vacante') document.getElementById('empresa-crear-vacante').style.display = 'block';
    if(v === 'postulaciones') { document.getElementById('empresa-postulaciones').style.display = 'block'; cargarPostulacionesEmpresa(); }
    
    const botones = document.querySelectorAll('#dash-empresa .tab-btn');
    botones.forEach(b => b.classList.remove('active'));
    if(v === 'mis-vacantes') botones[0].classList.add('active');
    if(v === 'crear-vacante') botones[1].classList.add('active');
    if(v === 'postulaciones') botones[2].classList.add('active');
}

function toggleDireccionVacante() {
    const esRemoto = document.getElementById('nueva-v-remoto').checked;
    document.getElementById('grupo-direccion').style.display = esRemoto ? 'none' : 'block';
    if(esRemoto) {
        document.getElementById('nueva-v-loc').value = "Remoto";
        document.getElementById('nueva-v-loc').disabled = true;
    } else {
        document.getElementById('nueva-v-loc').value = "";
        document.getElementById('nueva-v-loc').disabled = false;
    }
}

function guardarNuevaVacante() {
    const puesto = document.getElementById('nueva-v-puesto').value.trim();
    const desc = document.getElementById('nueva-v-desc').value.trim();
    const horario = document.getElementById('nueva-v-horario').value;
    const esRemoto = document.getElementById('nueva-v-remoto').checked;
    const loc = document.getElementById('nueva-v-loc').value.trim();
    const dir = document.getElementById('nueva-v-dir').value.trim();
    
    const habilidadesArr = obtenerHabilidadesSeleccionadas('dropdown-nueva-v-hab', false); 

    if(!puesto || !desc || !loc || habilidadesArr.length === 0) return alert("Por favor, llena los campos obligatorios (*).");
    if(!esRemoto && !dir) return alert("Ingresa la dirección para que aparezca en el mapa.");

    let nLat = null, nLng = null;
    if(!esRemoto) {
        const L = loc.toLowerCase();
        if(L.includes("mochis")) { nLat = 25.7928; nLng = -108.9902; }
        else if(L.includes("culiac")) { nLat = 24.8105; nLng = -107.3970; }
        else if(L.includes("mazat")) { nLat = 23.2329; nLng = -106.4062; }
        else if(L.includes("guasav")) { nLat = 25.5746; nLng = -108.4674; }
        else { nLat = 24.0; nLng = -107.0; } 
    }

    const nuevaVacante = { id: Date.now(), puesto: puesto, empresa: currentUser.nombreEmpresa, habilidades: habilidadesArr, localidad: loc, horario: horario, remoto: esRemoto, direccion: esRemoto ? "" : dir, lat: nLat, lng: nLng, descripcion: desc };

    let vacantesBd = JSON.parse(localStorage.getItem('vacantes')) || [];
    vacantesBd.push(nuevaVacante);
    localStorage.setItem('vacantes', JSON.stringify(vacantesBd));
    alert("Vacante publicada exitosamente.");
    
    document.getElementById('nueva-v-puesto').value = ""; document.getElementById('nueva-v-desc').value = "";
    document.getElementById('nueva-v-loc').value = ""; document.getElementById('nueva-v-dir').value = "";
    document.getElementById('nueva-v-remoto').checked = false;
    
    document.querySelectorAll('#dropdown-nueva-v-hab input[type="checkbox"]').forEach(cb => cb.checked = false);
    actualizarFiltrosMulti('dropdown-nueva-v-hab', 'label-nueva-v-hab');
    
    toggleDireccionVacante(); 
    cambiarVistaEmpresa('mis-vacantes');
}

function cargarMisVacantesEmpresa() {
    let html = '';
    let vacantesBd = JSON.parse(localStorage.getItem('vacantes')) || [];
    let misVacantes = vacantesBd.filter(v => v.empresa === currentUser.nombreEmpresa);

    if(misVacantes.length === 0) {
        html = '<p>Aún no has publicado ninguna vacante.</p>';
    } else {
        misVacantes.slice().reverse().forEach(v => {
            let tags = v.habilidades.map(h => `<span class="tag">${h}</span>`).join('');
            html += `
            <div class="tarjeta">
                <div style="display:flex; justify-content:space-between;">
                    <h3 style="border:none; margin:0;">${v.puesto}</h3>
                    <button class="btn btn-danger" onclick="eliminarVacante(${v.id})" style="padding:4px 8px;">Eliminar</button>
                </div>
                <p style="margin:5px 0; font-size:13px;"><strong>Localidad:</strong> ${v.localidad}</p>
                <p style="margin:5px 0; font-size:13px;"><strong>Horario:</strong> ${v.horario}</p>
                <div style="margin-top:10px;">${tags}</div>
            </div>`;
        });
    }
    document.getElementById('lista-vacantes-empresa').innerHTML = html;
}

function eliminarVacante(id) {
    if(!confirm("¿Seguro que deseas eliminar esta vacante? Se perderán las postulaciones asociadas.")) return;
    let vacantesBd = JSON.parse(localStorage.getItem('vacantes')) || [];
    vacantesBd = vacantesBd.filter(v => v.id !== id);
    localStorage.setItem('vacantes', JSON.stringify(vacantesBd));
    cargarMisVacantesEmpresa();
    cargarVistaPublica();
}

// --- POSTULACIONES ---
function postularse(vacanteId, vacantePuesto, empresa) {
    cerrarVacanteModal();
    if(!currentUser.cv) { 
        alert("⚠️ Debes subir tu CV antes de postularte a una vacante."); 
        irAlPanel(); 
        cambiarVistaDash('mi-perfil'); 
        return; 
    }
    
    let postulaciones = JSON.parse(localStorage.getItem('postulaciones'));
    if(postulaciones.find(p => p.estudiante === currentUser.user && p.vacante === vacantePuesto)) {
        return alert("Ya estás postulado a esta vacante.");
    }
    
    postulaciones.push({ id: Date.now(), estudiante: currentUser.user, vacante: vacantePuesto, empresa: empresa, status: 'Revisado' });
    localStorage.setItem('postulaciones', JSON.stringify(postulaciones));
    
    alert("¡Postulación exitosa! La empresa podrá ver tu perfil y CV."); 
    cargarVistaPublica();
}

function cargarPostulacionesEstudiante() {
    let html = '';
    JSON.parse(localStorage.getItem('postulaciones')).filter(p => p.estudiante === currentUser.user).forEach(p => {
        html += `
        <div class="tarjeta">
            <h3>${p.vacante}</h3>
            <p><strong>Empresa:</strong> ${p.empresa}</p>
            <p><strong>Estatus actual:</strong><br>
            <span class="status-badge ${obtenerClaseEstatus(p.status)}" style="margin-top:8px;">${p.status}</span></p>
        </div>`;
    });
    document.getElementById('lista-postulaciones-estudiante').innerHTML = html || '<p>No tienes postulaciones aún.</p>';
}

function cargarPostulacionesEmpresa() {
    let html = '';
    let users = JSON.parse(localStorage.getItem('usuarios'));
    
    JSON.parse(localStorage.getItem('postulaciones')).forEach(p => {
        if(p.empresa === currentUser.nombreEmpresa) {
            const studentData = users.find(u => u.user === p.estudiante);
            if (studentData) {
                let habs = studentData.habilidades && studentData.habilidades.length > 0 ? studentData.habilidades.map(h => `<span class="tag">${h.name} (${h.exp}a)</span>`).join('') : 'No especificadas';
                let avatarUrl = studentData.avatar ? studentData.avatar : `https://ui-avatars.com/api/?name=${encodeURIComponent(studentData.nombre)}&background=random&color=fff&size=100`;
                let horarioTxt = (studentData.status === 'cursando' && studentData.horario) ? `<p><strong>Disponibilidad:</strong><br><span style="font-size:12px; color:#555;">${formatearHorario(studentData.horario)}</span></p>` : '';
                let bioTxt = studentData.bio ? `<p style="font-style:italic; color:#555; background:#f9f9f9; padding:10px; border-radius:5px;">"${studentData.bio}"</p>` : '';

                html += `
                <div class="tarjeta">
                    <div class="avatar-container">
                        <img src="${avatarUrl}" class="avatar-img" style="width:70px; height:70px;">
                        <div style="flex:1;">
                            <h3 style="margin:0; border:none; padding:0;">${studentData.nombre} ${studentData.apPaterno} ${studentData.apMaterno || ''}</h3>
                            <p style="margin:2px 0; color:#666; font-size:14px;">Postulado a: <strong>${p.vacante}</strong></p>
                            <p style="margin:0; color:var(--aws-blue); font-size:13px; font-weight:bold;">${studentData.carrera || 'Carrera no especificada'}</p>
                        </div>
                        <button class="btn btn-secondary" style="font-size:12px;" onclick="verPerfilPublico('${p.estudiante}')">Ver Perfil Completo</button>
                    </div>
                    ${bioTxt}
                    ${horarioTxt}
                    <p><strong>Habilidades:</strong><br>${habs}</p>
                    
                    <div style="margin-top:15px; border-top:1px solid #eee; padding-top:15px; display:flex; gap:10px; align-items:center;">
                        <label style="font-weight:bold; font-size:13px;">Cambiar Estatus del Candidato:</label>
                        <select class="status-select" onchange="actualizarEstatusPostulacion(${p.id}, this.value)">
                            <option value="Revisado" ${p.status === 'Revisado' ? 'selected' : ''}>Revisado</option>
                            <option value="En Entrevista" ${p.status === 'En Entrevista' ? 'selected' : ''}>En Entrevista</option>
                            <option value="Aceptado" ${p.status === 'Aceptado' ? 'selected' : ''}>Aceptado</option>
                            <option value="Rechazado" ${p.status === 'Rechazado' ? 'selected' : ''}>Rechazado</option>
                        </select>
                    </div>
                </div>`;
            }
        }
    });
    document.getElementById('lista-postulaciones-empresa').innerHTML = html || '<p>No hay postulaciones para tu empresa aún.</p>';
}

function actualizarEstatusPostulacion(idPostulacion, nuevoEstatus) {
    let postulaciones = JSON.parse(localStorage.getItem('postulaciones'));
    let idx = postulaciones.findIndex(p => p.id === idPostulacion);
    if (idx !== -1) {
        postulaciones[idx].status = nuevoEstatus;
        localStorage.setItem('postulaciones', JSON.stringify(postulaciones));
        cargarPostulacionesEmpresa();
    }
}