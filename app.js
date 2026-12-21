/**
 * ============================================================================
 * Proceso de abastecimiento de suministros — Corporación Favorita
 * Aplicación SPA en JavaScript puro con persistencia en localStorage.
 * ============================================================================
 */

(() => {
  'use strict';

  /* --------------------------------------------------------------------------
   * 1. CONSTANTES DEL DOMINIO, PERFILES Y ESTADOS DEL FLUJO
   * -------------------------------------------------------------------------- */
  const STORAGE_KEY = 'cf_abastecimiento_state_v1';

  // Identificador del departamento que representa el perfil "Departamento solicitante"
  const CURRENT_SOLICITANTE_ID = 'DEP-OPS';
  const CURRENT_SOLICITANTE_LABEL = 'Departamento de Operaciones';

  const PERFILES = {
    solicitante: {
      id: 'solicitante',
      nombre: 'Departamento solicitante',
      descripcion:
        'Crea solicitudes, corrige las devueltas y confirma la recepción final. Solo visualiza sus propias solicitudes (' +
        CURRENT_SOLICITANTE_LABEL +
        ').',
    },
    jefatura: {
      id: 'jefatura',
      nombre: 'Jefatura del departamento',
      descripcion:
        'Revisa solicitudes enviadas: devuelve para corrección, rechaza con motivo o aprueba para avanzar a Bodega (R2).',
    },
    bodega: {
      id: 'bodega',
      nombre: 'Bodega',
      descripcion:
        'Verifica existencias antes de comprar (R3), valida conformidad de pedidos recibidos (R5), actualiza stock y realiza entregas.',
    },
    compras: {
      id: 'compras',
      nombre: 'Compras',
      descripcion:
        'Cotiza con proveedores, emite órdenes de compra con presupuesto autorizado (R4), registra llegadas y gestiona devoluciones.',
    },
    finanzas: {
      id: 'finanzas',
      nombre: 'Finanzas',
      descripcion:
        'Verifica disponibilidad presupuestaria (R4), autoriza o cancela compras, y registra el pago de pedidos ingresados conformes (R5).',
    },
  };

  // Definición exacta de todos los estados del flujo
  const ESTADOS = {
    ENVIADA: 'Enviada',
    EN_CORRECCION: 'En corrección',
    RECHAZADA: 'Rechazada',
    EN_REVISION_BODEGA: 'En revisión de bodega',
    LISTA_ENTREGA: 'Lista para entrega',
    EN_COTIZACION: 'En cotización',
    EN_VERIFICACION_PRESUPUESTO: 'En verificación de presupuesto',
    PRESUPUESTO_AUTORIZADO: 'Presupuesto autorizado',
    CANCELADA: 'Cancelada',
    ORDEN_EMITIDA: 'Orden emitida',
    PEDIDO_RECIBIDO: 'Pedido recibido',
    INGRESADO: 'Ingresado',
    DEVUELTO: 'Devuelto',
    PAGADA: 'Pagada',
    ENTREGADA: 'Entregada',
    CERRADA: 'Cerrada',
  };

  // Metadatos visuales y responsable por cada estado
  const ESTADO_META = {
    [ESTADOS.ENVIADA]: { cls: 'st-info', color: '#2563eb', responsable: 'jefatura' },
    [ESTADOS.EN_CORRECCION]: { cls: 'st-warn', color: '#d97706', responsable: 'solicitante' },
    [ESTADOS.RECHAZADA]: { cls: 'st-danger', color: '#dc2626', responsable: null, final: true },
    [ESTADOS.EN_REVISION_BODEGA]: { cls: 'st-info', color: '#0284c7', responsable: 'bodega' },
    [ESTADOS.LISTA_ENTREGA]: { cls: 'st-success', color: '#059669', responsable: 'bodega' },
    [ESTADOS.EN_COTIZACION]: { cls: 'st-purple', color: '#7c3aed', responsable: 'compras' },
    [ESTADOS.EN_VERIFICACION_PRESUPUESTO]: { cls: 'st-warn', color: '#ca8a04', responsable: 'finanzas' },
    [ESTADOS.PRESUPUESTO_AUTORIZADO]: { cls: 'st-success', color: '#0d9488', responsable: 'compras' },
    [ESTADOS.CANCELADA]: { cls: 'st-danger', color: '#b91c1c', responsable: null, final: true },
    [ESTADOS.ORDEN_EMITIDA]: { cls: 'st-purple', color: '#6d28d9', responsable: 'compras' },
    [ESTADOS.PEDIDO_RECIBIDO]: { cls: 'st-info', color: '#1d4ed8', responsable: 'bodega' },
    [ESTADOS.INGRESADO]: { cls: 'st-success', color: '#15803d', responsable: 'finanzas' },
    [ESTADOS.DEVUELTO]: { cls: 'st-danger', color: '#e11d48', responsable: 'compras' },
    [ESTADOS.PAGADA]: { cls: 'st-success', color: '#047857', responsable: 'bodega' },
    [ESTADOS.ENTREGADA]: { cls: 'st-success', color: '#0f766e', responsable: 'solicitante' },
    [ESTADOS.CERRADA]: { cls: 'st-final', color: '#111827', responsable: null, final: true },
  };

  const ORDEN_ESTADOS = Object.values(ESTADOS);

  /* --------------------------------------------------------------------------
   * 2. DATOS FICTICIOS INICIALES (6 artículos, 3 CC, 6 solicitudes)
   * -------------------------------------------------------------------------- */
  function crearDatosIniciales() {
    return {
      perfilActivo: 'solicitante',
      contadorSolicitud: 7,
      contadorOC: 2,

      // Inventario inicial de 6 artículos con stock
      inventario: [
        { id: 'ART-001', nombre: 'Resma de papel bond A4 (500 hojas)', unidad: 'resmas', stock: 45, costoRef: 4.5 },
        { id: 'ART-002', nombre: 'Tóner láser negro HP 85A', unidad: 'unidades', stock: 2, costoRef: 48.0 },
        { id: 'ART-003', nombre: 'Caja de esferos azules (12 u.)', unidad: 'cajas', stock: 30, costoRef: 3.8 },
        { id: 'ART-004', nombre: 'Etiquetas térmicas para código de barras', unidad: 'rollos', stock: 1, costoRef: 14.5 },
        { id: 'ART-005', nombre: 'Cinta de embalaje transparente', unidad: 'rollos', stock: 25, costoRef: 2.6 },
        { id: 'ART-006', nombre: 'Chaleco reflectivo de seguridad', unidad: 'unidades', stock: 3, costoRef: 9.5 },
      ],

      // 3 centros de costo con presupuesto total; el disponible se calcula
      // dinámicamente restando el gasto autorizado de las solicitudes (evita desfases).
      centrosCosto: [
        { id: 'CC-100', nombre: 'Operaciones y Logística', presupuestoTotal: 2500.0 },
        { id: 'CC-200', nombre: 'Tecnología y Sistemas', presupuestoTotal: 1200.0 },
        { id: 'CC-300', nombre: 'Administración y Finanzas', presupuestoTotal: 800.0 },
      ],

      // 6 solicitudes de ejemplo cubriendo distintos estados, permisos y KPIs
      solicitudes: [
        {
          id: 'SOL-2026-001',
          solicitanteId: CURRENT_SOLICITANTE_ID,
          solicitanteNombre: CURRENT_SOLICITANTE_LABEL,
          articuloId: 'ART-001',
          cantidad: 10,
          centroCostoId: 'CC-100',
          justificacion: 'Impresión de guías de despacho y reportes semanales de inventario.',
          fechaCreacion: '2026-12-16T09:15:00-05:00',
          estado: ESTADOS.ENVIADA,
          aprobadoPorJefatura: false,
          atendidoConStock: null,
          enviadoACompras: false,
          proveedor: '',
          montoCotizado: null,
          presupuestoAutorizado: false,
          ordenCompra: '',
          recepcionConforme: null,
          factura: '',
          pagada: false,
          verificacionesCount: 0,
          devolucionesCount: 0,
          reposicionesCount: 0,
          historial: [
            {
              fecha: '2026-12-16T09:15:00-05:00',
              quien: 'Departamento solicitante (Operaciones)',
              que: 'Solicitud creada y enviada',
              detalle: '10 resmas de papel bond A4 · CC-100',
              estadoResultante: ESTADOS.ENVIADA,
            },
          ],
        },
        {
          id: 'SOL-2026-002',
          solicitanteId: CURRENT_SOLICITANTE_ID,
          solicitanteNombre: CURRENT_SOLICITANTE_LABEL,
          articuloId: 'ART-003',
          cantidad: 5,
          centroCostoId: 'CC-100',
          justificacion: 'Esferos para recepción.',
          fechaCreacion: '2026-12-15T14:20:00-05:00',
          estado: ESTADOS.EN_CORRECCION,
          aprobadoPorJefatura: false,
          atendidoConStock: null,
          enviadoACompras: false,
          proveedor: '',
          montoCotizado: null,
          presupuestoAutorizado: false,
          ordenCompra: '',
          recepcionConforme: null,
          factura: '',
          pagada: false,
          verificacionesCount: 0,
          devolucionesCount: 0,
          reposicionesCount: 0,
          historial: [
            {
              fecha: '2026-12-15T14:20:00-05:00',
              quien: 'Departamento solicitante (Operaciones)',
              que: 'Solicitud creada y enviada',
              detalle: '5 cajas de esferos azules · CC-100',
              estadoResultante: ESTADOS.ENVIADA,
            },
            {
              fecha: '2026-12-15T16:40:00-05:00',
              quien: 'Jefatura del departamento',
              que: 'Devuelta para corrección',
              detalle: 'Por favor detallar el turno o área exacta que utilizará las cajas y confirmar la cantidad.',
              estadoResultante: ESTADOS.EN_CORRECCION,
            },
          ],
        },
        {
          id: 'SOL-2026-003',
          solicitanteId: CURRENT_SOLICITANTE_ID,
          solicitanteNombre: CURRENT_SOLICITANTE_LABEL,
          articuloId: 'ART-002',
          cantidad: 8,
          centroCostoId: 'CC-200',
          justificacion: 'Reposición bimestral de tóner para impresoras de facturación en centro de distribución.',
          fechaCreacion: '2026-12-14T10:05:00-05:00',
          estado: ESTADOS.EN_REVISION_BODEGA,
          aprobadoPorJefatura: true,
          atendidoConStock: null,
          enviadoACompras: false,
          proveedor: '',
          montoCotizado: null,
          presupuestoAutorizado: false,
          ordenCompra: '',
          recepcionConforme: null,
          factura: '',
          pagada: false,
          verificacionesCount: 0,
          devolucionesCount: 0,
          reposicionesCount: 0,
          historial: [
            {
              fecha: '2026-12-14T10:05:00-05:00',
              quien: 'Departamento solicitante (Operaciones)',
              que: 'Solicitud creada y enviada',
              detalle: '8 unidades de Tóner láser negro HP 85A · CC-200',
              estadoResultante: ESTADOS.ENVIADA,
            },
            {
              fecha: '2026-12-14T13:10:00-05:00',
              quien: 'Jefatura del departamento',
              que: 'Solicitud aprobada',
              detalle: 'Autorizado para revisión de existencias en Bodega (R2).',
              estadoResultante: ESTADOS.EN_REVISION_BODEGA,
            },
          ],
        },
        {
          id: 'SOL-2026-004',
          solicitanteId: CURRENT_SOLICITANTE_ID,
          solicitanteNombre: CURRENT_SOLICITANTE_LABEL,
          articuloId: 'ART-005',
          cantidad: 6,
          centroCostoId: 'CC-100',
          justificacion: 'Sellado de cajas en línea de empaque y despacho regional.',
          fechaCreacion: '2026-12-12T08:30:00-05:00',
          estado: ESTADOS.ENTREGADA,
          aprobadoPorJefatura: true,
          atendidoConStock: true,
          enviadoACompras: false,
          proveedor: '',
          montoCotizado: null,
          presupuestoAutorizado: false,
          ordenCompra: '',
          recepcionConforme: null,
          factura: '',
          pagada: false,
          verificacionesCount: 0,
          devolucionesCount: 0,
          reposicionesCount: 0,
          historial: [
            {
              fecha: '2026-12-12T08:30:00-05:00',
              quien: 'Departamento solicitante (Operaciones)',
              que: 'Solicitud creada y enviada',
              detalle: '6 rollos de cinta de embalaje transparente · CC-100',
              estadoResultante: ESTADOS.ENVIADA,
            },
            {
              fecha: '2026-12-12T10:15:00-05:00',
              quien: 'Jefatura del departamento',
              que: 'Solicitud aprobada',
              detalle: 'Pasa a revisión de existencias en Bodega.',
              estadoResultante: ESTADOS.EN_REVISION_BODEGA,
            },
            {
              fecha: '2026-12-12T11:45:00-05:00',
              quien: 'Bodega',
              que: 'Asignada para entrega de stock',
              detalle: 'Existencias suficientes en bodega; no requiere compra (R3).',
              estadoResultante: ESTADOS.LISTA_ENTREGA,
            },
            {
              fecha: '2026-12-12T15:20:00-05:00',
              quien: 'Bodega',
              que: 'Suministros entregados',
              detalle: 'Se descontaron 6 rollos del inventario. Pendiente de confirmación del solicitante.',
              estadoResultante: ESTADOS.ENTREGADA,
            },
          ],
        },
        {
          // Solicitud de OTRO departamento: no visible para el Solicitante actual
          id: 'SOL-2026-005',
          solicitanteId: 'DEP-TEC',
          solicitanteNombre: 'Departamento de Tecnología',
          articuloId: 'ART-004',
          cantidad: 12,
          centroCostoId: 'CC-200',
          justificacion: 'Etiquetado de nuevos activos de red y servidores en bodegas periféricas.',
          fechaCreacion: '2026-12-11T09:00:00-05:00',
          estado: ESTADOS.EN_VERIFICACION_PRESUPUESTO,
          aprobadoPorJefatura: true,
          atendidoConStock: false,
          enviadoACompras: true,
          proveedor: 'Etiquetas Andinas S.A.',
          montoCotizado: 174.0,
          presupuestoAutorizado: false,
          ordenCompra: '',
          recepcionConforme: null,
          factura: '',
          pagada: false,
          verificacionesCount: 0,
          devolucionesCount: 0,
          reposicionesCount: 0,
          historial: [
            {
              fecha: '2026-12-11T09:00:00-05:00',
              quien: 'Departamento solicitante (Tecnología)',
              que: 'Solicitud creada y enviada',
              detalle: '12 rollos de etiquetas térmicas · CC-200',
              estadoResultante: ESTADOS.ENVIADA,
            },
            {
              fecha: '2026-12-11T11:00:00-05:00',
              quien: 'Jefatura del departamento',
              que: 'Solicitud aprobada',
              detalle: 'Aprobación registrada.',
              estadoResultante: ESTADOS.EN_REVISION_BODEGA,
            },
            {
              fecha: '2026-12-11T14:10:00-05:00',
              quien: 'Bodega',
              que: 'Enviada a Compras',
              detalle: 'Stock insuficiente (disponible: 1, requerido: 12).',
              estadoResultante: ESTADOS.EN_COTIZACION,
            },
            {
              fecha: '2026-12-12T09:35:00-05:00',
              quien: 'Compras',
              que: 'Cotización registrada',
              detalle: 'Proveedor: Etiquetas Andinas S.A. · Monto: $174.00',
              estadoResultante: ESTADOS.EN_VERIFICACION_PRESUPUESTO,
            },
          ],
        },
        {
          // Solicitud cerrada de OTRO departamento con 1 devolución y reposición previa
          id: 'SOL-2026-006',
          solicitanteId: 'DEP-ADM',
          solicitanteNombre: 'Departamento de Administración',
          articuloId: 'ART-006',
          cantidad: 15,
          centroCostoId: 'CC-300',
          justificacion: 'Dotación anual de chalecos reflectivos para personal administrativo en recorridos de planta.',
          fechaCreacion: '2026-12-03T08:45:00-05:00',
          estado: ESTADOS.CERRADA,
          aprobadoPorJefatura: true,
          atendidoConStock: false,
          enviadoACompras: true,
          proveedor: 'Proveseg Cía. Ltda.',
          montoCotizado: 142.5,
          presupuestoAutorizado: true,
          ordenCompra: 'OC-2026-0001',
          recepcionConforme: true,
          factura: 'FAC-001-002-0004821',
          pagada: true,
          verificacionesCount: 2,
          devolucionesCount: 1,
          reposicionesCount: 1,
          historial: [
            {
              fecha: '2026-12-03T08:45:00-05:00',
              quien: 'Departamento solicitante (Administración)',
              que: 'Solicitud creada y enviada',
              detalle: '15 chalecos reflectivos de seguridad · CC-300',
              estadoResultante: ESTADOS.ENVIADA,
            },
            {
              fecha: '2026-12-03T11:20:00-05:00',
              quien: 'Jefatura del departamento',
              que: 'Solicitud aprobada',
              detalle: 'Aprobación conforme a plan de seguridad industrial.',
              estadoResultante: ESTADOS.EN_REVISION_BODEGA,
            },
            {
              fecha: '2026-12-03T14:00:00-05:00',
              quien: 'Bodega',
              que: 'Enviada a Compras',
              detalle: 'Stock insuficiente (disponible: 3, requerido: 15).',
              estadoResultante: ESTADOS.EN_COTIZACION,
            },
            {
              fecha: '2026-12-04T09:15:00-05:00',
              quien: 'Compras',
              que: 'Cotización registrada',
              detalle: 'Proveedor: Proveseg Cía. Ltda. · Monto: $142.50',
              estadoResultante: ESTADOS.EN_VERIFICACION_PRESUPUESTO,
            },
            {
              fecha: '2026-12-04T15:30:00-05:00',
              quien: 'Finanzas',
              que: 'Presupuesto autorizado',
              detalle: 'Autorizado $142.50 con cargo a CC-300 (R4).',
              estadoResultante: ESTADOS.PRESUPUESTO_AUTORIZADO,
            },
            {
              fecha: '2026-12-05T08:50:00-05:00',
              quien: 'Compras',
              que: 'Orden de compra emitida',
              detalle: 'OC-2026-0001 emitida a Proveseg Cía. Ltda.',
              estadoResultante: ESTADOS.ORDEN_EMITIDA,
            },
            {
              fecha: '2026-12-07T10:10:00-05:00',
              quien: 'Compras',
              que: 'Llegada del pedido registrada',
              detalle: 'Primer despacho recibido en muelle para inspección.',
              estadoResultante: ESTADOS.PEDIDO_RECIBIDO,
            },
            {
              fecha: '2026-12-07T11:45:00-05:00',
              quien: 'Bodega',
              que: 'Pedido devuelto por no conformidad',
              detalle: 'Recibido: 12 u. (esperado: 15 u.) · Estado: Con daños o defectos. Faltaron 3 chalecos y 2 presentaron cierres dañados (R5).',
              estadoResultante: ESTADOS.DEVUELTO,
            },
            {
              fecha: '2026-12-07T15:00:00-05:00',
              quien: 'Compras',
              que: 'Devolución registrada y reposición solicitada',
              detalle: 'Proveedor aceptó reposición total bajo OC-2026-0001.',
              estadoResultante: ESTADOS.ORDEN_EMITIDA,
            },
            {
              fecha: '2026-12-09T09:20:00-05:00',
              quien: 'Compras',
              que: 'Llegada del pedido registrada',
              detalle: 'Reposición completa recibida en bodega.',
              estadoResultante: ESTADOS.PEDIDO_RECIBIDO,
            },
            {
              fecha: '2026-12-09T11:05:00-05:00',
              quien: 'Bodega',
              que: 'Ingreso conforme registrado',
              detalle: '15 u. en buen estado, coinciden con OC-2026-0001. Sumadas al inventario (R5).',
              estadoResultante: ESTADOS.INGRESADO,
            },
            {
              fecha: '2026-12-09T16:40:00-05:00',
              quien: 'Finanzas',
              que: 'Pago registrado',
              detalle: 'Factura FAC-001-002-0004821 cancelada por $142.50.',
              estadoResultante: ESTADOS.PAGADA,
            },
            {
              fecha: '2026-12-10T10:00:00-05:00',
              quien: 'Bodega',
              que: 'Suministros entregados',
              detalle: '15 chalecos entregados y descontados del stock.',
              estadoResultante: ESTADOS.ENTREGADA,
            },
            {
              fecha: '2026-12-10T14:25:00-05:00',
              quien: 'Departamento solicitante (Administración)',
              que: 'Recepción confirmada',
              detalle: 'Conformidad final otorgada. Solicitud cerrada.',
              estadoResultante: ESTADOS.CERRADA,
            },
          ],
        },
      ],
    };
  }

  /* --------------------------------------------------------------------------
   * 3. ESTADO EN MEMORIA Y PERSISTENCIA EN LOCALSTORAGE
   * -------------------------------------------------------------------------- */
  let state = cargarEstado();
  let activeTab = 'seguimiento';
  let selectedRequestId = null;

  function cargarEstado() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.inventario) && Array.isArray(parsed.centrosCosto) && Array.isArray(parsed.solicitudes)) {
          return parsed;
        }
      }
    } catch (err) {
      console.warn('No se pudo leer localStorage, se cargarán datos iniciales:', err);
    }
    const inicial = crearDatosIniciales();
    guardarEstado(inicial);
    return inicial;
  }

  function guardarEstado(data = state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch (err) {
      console.warn('No se pudo guardar en localStorage:', err);
    }
  }

  function reiniciarDatos() {
    state = crearDatosIniciales();
    guardarEstado();
    selectedRequestId = null;
    cerrarDrawer();
    document.getElementById('searchInput').value = '';
    document.getElementById('statusFilter').value = 'TODOS';
    document.getElementById('profileSelect').value = state.perfilActivo;
    actualizarBotonLimpiar();
    renderizarTodo();
    mostrarToast('Datos de prueba restaurados correctamente.', 'success');
  }

  /* --------------------------------------------------------------------------
   * 4. UTILIDADES Y CÁLCULOS DEL DOMINIO
   * -------------------------------------------------------------------------- */
  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  function formatMoney(num) {
    const val = Number(num || 0);
    return '$' + val.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function formatDate(isoStr) {
    if (!isoStr) return '—';
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return isoStr;
    return d.toLocaleString('es-EC', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function getArticulo(id) {
    return state.inventario.find((a) => a.id === id) || null;
  }

  function getCentroCosto(id) {
    return state.centrosCosto.find((c) => c.id === id) || null;
  }

  function getSolicitud(id) {
    return state.solicitudes.find((s) => s.id === id) || null;
  }

  function calcularGastoAutorizado(centroCostoId) {
    return state.solicitudes
      .filter((s) => s.centroCostoId === centroCostoId && s.presupuestoAutorizado && s.montoCotizado != null)
      .reduce((acc, s) => acc + Number(s.montoCotizado || 0), 0);
  }

  function getPresupuestoDisponible(centroCostoId) {
    const cc = getCentroCosto(centroCostoId);
    if (!cc) return 0;
    return Number((cc.presupuestoTotal - calcularGastoAutorizado(centroCostoId)).toFixed(2));
  }

  function getSolicitudesVisibles() {
    if (state.perfilActivo === 'solicitante') {
      return state.solicitudes.filter((s) => s.solicitanteId === CURRENT_SOLICITANTE_ID);
    }
    return state.solicitudes.slice();
  }

  function puedeActuar(solicitud) {
    const meta = ESTADO_META[solicitud.estado];
    return Boolean(meta && meta.responsable === state.perfilActivo);
  }

  function registrarEvento(solicitud, que, detalle, estadoResultante, quienOverride) {
    const perfil = PERFILES[state.perfilActivo];
    const quien =
      quienOverride ||
      (state.perfilActivo === 'solicitante'
        ? `${perfil.nombre} (${CURRENT_SOLICITANTE_LABEL})`
        : perfil.nombre);

    solicitud.historial.push({
      fecha: new Date().toISOString(),
      quien,
      que,
      detalle: detalle || '',
      estadoResultante,
    });
  }

  function generarIdSolicitud() {
    const num = String(state.contadorSolicitud++).padStart(3, '0');
    return `SOL-2026-${num}`;
  }

  function generarNumeroOC() {
    const num = String(state.contadorOC++).padStart(4, '0');
    return `OC-2026-${num}`;
  }

  function mostrarToast(mensaje, tipo = 'info') {
    const container = document.getElementById('toastContainer');
    const el = document.createElement('div');
    el.className = `toast toast-${tipo}`;
    el.textContent = mensaje;
    container.appendChild(el);
    setTimeout(() => {
      el.remove();
    }, 3600);
  }

  /* --------------------------------------------------------------------------
   * 5. INICIALIZACIÓN Y EVENTOS GLOBALES
   * -------------------------------------------------------------------------- */
  function init() {
    // Cargar selector de perfiles con valor persistido
    const profileSelect = document.getElementById('profileSelect');
    profileSelect.value = PERFILES[state.perfilActivo] ? state.perfilActivo : 'solicitante';
    profileSelect.addEventListener('change', (e) => {
      state.perfilActivo = e.target.value;
      guardarEstado();

      // Si el usuario estaba viendo una solicitud ajena y cambia a Solicitante, cerramos el drawer
      if (selectedRequestId) {
        const sol = getSolicitud(selectedRequestId);
        if (sol && state.perfilActivo === 'solicitante' && sol.solicitanteId !== CURRENT_SOLICITANTE_ID) {
          cerrarDrawer();
        }
      }

      renderizarTodo();
      mostrarToast(`Perfil cambiado a: ${PERFILES[state.perfilActivo].nombre}.`, 'info');
    });

    // Navegación de pestañas
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        cambiarPestana(btn.dataset.tab);
      });
    });

    document.getElementById('btnCancelNew').addEventListener('click', () => {
      cambiarPestana('seguimiento');
    });

    // Poblar opciones del filtro de estados
    const statusFilter = document.getElementById('statusFilter');
    ORDEN_ESTADOS.forEach((est) => {
      const opt = document.createElement('option');
      opt.value = est;
      opt.textContent = est;
      statusFilter.appendChild(opt);
    });

    // Búsqueda y filtros
    document.getElementById('searchInput').addEventListener('input', () => {
      actualizarBotonLimpiar();
      renderizarTabla();
    });

    statusFilter.addEventListener('change', () => {
      actualizarBotonLimpiar();
      renderizarTabla();
      renderizarKPIs();
    });

    document.getElementById('btnClearFilters').addEventListener('click', () => {
      document.getElementById('searchInput').value = '';
      document.getElementById('statusFilter').value = 'TODOS';
      actualizarBotonLimpiar();
      renderizarTabla();
      renderizarKPIs();
    });

    // Formulario de nueva solicitud (R1)
    configurarFormularioNuevaSolicitud();

    // Drawer de detalle
    document.getElementById('btnCloseDrawer').addEventListener('click', cerrarDrawer);
    document.getElementById('drawerBackdrop').addEventListener('click', cerrarDrawer);

    // Modal de reinicio de datos
    const confirmModal = document.getElementById('confirmModal');
    document.getElementById('btnResetData').addEventListener('click', () => {
      confirmModal.hidden = false;
    });
    document.getElementById('btnCancelReset').addEventListener('click', () => {
      confirmModal.hidden = true;
    });
    document.getElementById('btnConfirmReset').addEventListener('click', () => {
      confirmModal.hidden = true;
      reiniciarDatos();
    });
    confirmModal.addEventListener('click', (e) => {
      if (e.target === confirmModal) confirmModal.hidden = true;
    });

    // Tecla Escape cierra drawer o modal
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (!confirmModal.hidden) confirmModal.hidden = true;
        else if (selectedRequestId) cerrarDrawer();
      }
    });

    renderizarTodo();
  }

  function cambiarPestana(tabId) {
    activeTab = tabId;
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      const isAct = btn.dataset.tab === tabId;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-selected', String(isAct));
    });
    document.getElementById('viewSeguimiento').hidden = tabId !== 'seguimiento';
    document.getElementById('viewSeguimiento').classList.toggle('active', tabId === 'seguimiento');
    document.getElementById('viewNueva').hidden = tabId !== 'nueva';
    document.getElementById('viewNueva').classList.toggle('active', tabId === 'nueva');
    document.getElementById('viewRecursos').hidden = tabId !== 'recursos';
    document.getElementById('viewRecursos').classList.toggle('active', tabId === 'recursos');

    if (tabId === 'nueva') renderizarFormularioNueva();
    if (tabId === 'recursos') renderizarRecursos();
  }

  function actualizarBotonLimpiar() {
    const hasSearch = document.getElementById('searchInput').value.trim().length > 0;
    const hasStatus = document.getElementById('statusFilter').value !== 'TODOS';
    document.getElementById('btnClearFilters').hidden = !(hasSearch || hasStatus);
  }

  /* --------------------------------------------------------------------------
   * 6. RENDERIZADO GENERAL
   * -------------------------------------------------------------------------- */
  function renderizarTodo() {
    renderizarCabeceraPerfil();
    renderizarKPIs();
    renderizarTabla();
    renderizarFormularioNueva();
    renderizarRecursos();
    if (selectedRequestId) {
      const sol = getSolicitud(selectedRequestId);
      if (sol) renderizarDrawer(sol);
      else cerrarDrawer();
    }
  }

  function renderizarCabeceraPerfil() {
    const perfil = PERFILES[state.perfilActivo];
    const visibles = getSolicitudesVisibles();
    const pendientes = visibles.filter((s) => puedeActuar(s)).length;

    const badge = document.getElementById('badgePendientes');
    badge.textContent = String(pendientes);
    badge.classList.toggle('has-pending', pendientes > 0);

    // Bloqueo visual en pestaña "Nueva solicitud" si no es Solicitante
    const tabNueva = document.getElementById('tabBtnNueva');
    const tabNuevaLock = document.getElementById('tabNuevaLock');
    const esSolicitante = state.perfilActivo === 'solicitante';
    tabNueva.classList.toggle('locked', !esSolicitante);
    tabNuevaLock.hidden = esSolicitante;

    document.getElementById('activeRoleSummary').innerHTML = `
      <span class="role-dot"></span>
      <span><strong>${escapeHtml(perfil.nombre)}</strong> · ${pendientes} pendiente${pendientes === 1 ? '' : 's'}</span>
    `;

    // Cinta de contexto del perfil en Seguimiento
    const visibilidadTxt = esSolicitante
      ? `Mostrando solo sus solicitudes (${visibles.length} de ${state.solicitudes.length} registros totales).`
      : `Visibilidad completa: ${state.solicitudes.length} solicitudes registradas.`;

    document.getElementById('roleStrip').innerHTML = `
      <div class="role-strip-main">
        <span class="role-strip-title">${escapeHtml(perfil.nombre)}</span>
        <span class="role-strip-desc">${escapeHtml(perfil.descripcion)} <strong>${escapeHtml(visibilidadTxt)}</strong></span>
      </div>
      <div class="role-strip-actions">
        ${
          pendientes > 0
            ? `<button type="button" class="btn btn-primary btn-sm" id="btnFilterMyPending">Ver mis pendientes (${pendientes})</button>`
            : `<span class="rule-chip">Sin acciones pendientes</span>`
        }
        ${
          esSolicitante
            ? `<button type="button" class="btn btn-secondary btn-sm" id="btnQuickNew">+ Nueva solicitud</button>`
            : ''
        }
      </div>
    `;

    const btnPending = document.getElementById('btnFilterMyPending');
    if (btnPending) {
      btnPending.addEventListener('click', () => {
        document.getElementById('statusFilter').value = 'MIS_PENDIENTES';
        actualizarBotonLimpiar();
        renderizarTabla();
        renderizarKPIs();
        document.querySelector('.list-card').scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
    const btnQuickNew = document.getElementById('btnQuickNew');
    if (btnQuickNew) {
      btnQuickNew.addEventListener('click', () => cambiarPestana('nueva'));
    }
  }

  /* --------------------------------------------------------------------------
   * 7. TABLERO DE INDICADORES (KPIs 1–4)
   * -------------------------------------------------------------------------- */
  function renderizarKPIs() {
    const todas = state.solicitudes;
    const total = todas.length;
    const currentFilter = document.getElementById('statusFilter').value;

    // Indicador 1: Solicitudes por estado (muestra estados con registros o activos relevantes)
    document.getElementById('kpiTotalSolicitudes').textContent = `${total} total`;
    const conteo = {};
    ORDEN_ESTADOS.forEach((e) => (conteo[e] = 0));
    todas.forEach((s) => {
      conteo[s.estado] = (conteo[s.estado] || 0) + 1;
    });

    const estadosAMostrar = ORDEN_ESTADOS.filter((e) => conteo[e] > 0);
    const maxCount = Math.max(1, ...Object.values(conteo));
    const kpiPorEstadoEl = document.getElementById('kpiPorEstado');

    if (estadosAMostrar.length === 0) {
      kpiPorEstadoEl.innerHTML = `<p class="muted">Aún no hay solicitudes registradas.</p>`;
    } else {
      kpiPorEstadoEl.innerHTML = estadosAMostrar
        .map((estado) => {
          const c = conteo[estado];
          const pct = Math.round((c / maxCount) * 100);
          const color = ESTADO_META[estado]?.color || '#64748b';
          const selected = currentFilter === estado ? 'is-selected' : '';
          return `
            <button type="button" class="status-bar-item ${selected}" data-filter-estado="${escapeHtml(estado)}" title="Filtrar por ${escapeHtml(estado)}">
              <div class="status-bar-top">
                <span class="status-bar-label">${escapeHtml(estado)}</span>
                <span class="status-bar-count">${c}</span>
              </div>
              <div class="bar-track">
                <div class="bar-fill" style="width:${pct}%; background:${color};"></div>
              </div>
            </button>
          `;
        })
        .join('');

      kpiPorEstadoEl.querySelectorAll('[data-filter-estado]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const est = btn.dataset.filterEstado;
          const select = document.getElementById('statusFilter');
          select.value = select.value === est ? 'TODOS' : est;
          actualizarBotonLimpiar();
          renderizarTabla();
          renderizarKPIs();
        });
      });
    }

    // Indicador 2: % atendido con stock sin comprar
    const evaluadasBodega = todas.filter((s) => s.atendidoConStock === true || s.enviadoACompras === true);
    const conStock = todas.filter((s) => s.atendidoConStock === true);
    const pctStock = evaluadasBodega.length > 0 ? Math.round((conStock.length / evaluadasBodega.length) * 100) : 0;
    const pctSobreTotal = total > 0 ? Math.round((conStock.length / total) * 100) : 0;

    document.getElementById('kpiStockPct').textContent = `${pctStock}%`;
    document.getElementById('kpiStockDetail').textContent = `${conStock.length} de ${evaluadasBodega.length} evaluadas`;
    document.getElementById('kpiStockFootnote').textContent =
      `Equivale al ${pctSobreTotal}% del total de solicitudes (${conStock.length}/${total}).`;

    // Longitud circunferencia para r=34 -> 2 * pi * 34 ≈ 213.63
    const circum = 213.63;
    const offset = circum - (pctStock / 100) * circum;
    document.getElementById('kpiStockRing').style.strokeDashoffset = String(offset);

    // Indicador 3: Gasto autorizado por centro de costo vs. presupuesto
    let totalAutorizado = 0;
    let totalPresupuesto = 0;
    const budgetHtml = state.centrosCosto
      .map((cc) => {
        const autorizado = calcularGastoAutorizado(cc.id);
        const disponible = Math.max(0, cc.presupuestoTotal - autorizado);
        const pct = cc.presupuestoTotal > 0 ? Math.min(100, Math.round((autorizado / cc.presupuestoTotal) * 100)) : 0;
        const barCls = pct >= 90 ? 'danger' : pct >= 75 ? 'warn' : '';
        totalAutorizado += autorizado;
        totalPresupuesto += cc.presupuestoTotal;

        return `
          <div class="budget-item">
            <div class="budget-item-head">
              <strong>${escapeHtml(cc.nombre)}</strong>
              <span class="budget-code">${escapeHtml(cc.id)} · ${pct}%</span>
            </div>
            <div class="budget-bar-track">
              <div class="budget-bar-fill ${barCls}" style="width:${pct}%;"></div>
            </div>
            <div class="budget-numbers">
              <span>Autorizado: <strong>${formatMoney(autorizado)}</strong></span>
              <span>Disponible: <strong>${formatMoney(disponible)}</strong></span>
              <span>Total: ${formatMoney(cc.presupuestoTotal)}</span>
            </div>
          </div>
        `;
      })
      .join('');

    document.getElementById('kpiPresupuestos').innerHTML = budgetHtml;
    document.getElementById('kpiBudgetGlobal').textContent =
      `${formatMoney(totalAutorizado)} / ${formatMoney(totalPresupuesto)}`;

    // Indicador 4: Tasa de devolución de pedidos
    const totalDevoluciones = todas.reduce((acc, s) => acc + Number(s.devolucionesCount || 0), 0);
    const totalVerificaciones = todas.reduce((acc, s) => acc + Number(s.verificacionesCount || 0), 0);
    const tasaDevolucion =
      totalVerificaciones > 0 ? ((totalDevoluciones / totalVerificaciones) * 100).toFixed(1) : '0.0';
    const enDevueltoAhora = todas.filter((s) => s.estado === ESTADOS.DEVUELTO).length;

    document.getElementById('kpiReturnPct').textContent = `${tasaDevolucion}%`;
    document.getElementById('kpiReturnDetail').textContent =
      `${totalDevoluciones} devolución${totalDevoluciones === 1 ? '' : 'es'} en ${totalVerificaciones} verificación${totalVerificaciones === 1 ? '' : 'es'}`;
    document.getElementById('kpiReturnActive').textContent = String(enDevueltoAhora);
  }

  /* --------------------------------------------------------------------------
   * 8. TABLA DE SOLICITUDES (con búsqueda y filtro)
   * -------------------------------------------------------------------------- */
  function renderizarTabla() {
    const query = document.getElementById('searchInput').value.trim().toLowerCase();
    const filter = document.getElementById('statusFilter').value;
    const visibles = getSolicitudesVisibles();

    const filtradas = visibles
      .filter((s) => {
        if (filter === 'MIS_PENDIENTES') return puedeActuar(s);
        if (filter !== 'TODOS') return s.estado === filter;
        return true;
      })
      .filter((s) => {
        if (!query) return true;
        const art = getArticulo(s.articuloId);
        const cc = getCentroCosto(s.centroCostoId);
        const texto = [
          s.id,
          s.estado,
          s.solicitanteNombre,
          s.justificacion,
          s.proveedor,
          s.ordenCompra,
          s.factura,
          art ? `${art.id} ${art.nombre}` : '',
          cc ? `${cc.id} ${cc.nombre}` : '',
        ]
          .join(' ')
          .toLowerCase();
        return texto.includes(query);
      })
      .sort((a, b) => new Date(b.fechaCreacion) - new Date(a.fechaCreacion));

    const countLabel = document.getElementById('listCountLabel');
    if (state.perfilActivo === 'solicitante') {
      countLabel.textContent = `Mostrando ${filtradas.length} de ${visibles.length} solicitudes propias (${state.solicitudes.length} en total en el sistema).`;
    } else {
      countLabel.textContent = `Mostrando ${filtradas.length} de ${state.solicitudes.length} solicitudes.`;
    }

    const tbody = document.getElementById('requestsTableBody');
    const empty = document.getElementById('emptyState');

    if (filtradas.length === 0) {
      tbody.innerHTML = '';
      empty.hidden = false;
      return;
    }

    empty.hidden = true;
    tbody.innerHTML = filtradas
      .map((s) => {
        const art = getArticulo(s.articuloId);
        const cc = getCentroCosto(s.centroCostoId);
        const meta = ESTADO_META[s.estado] || { cls: 'st-neutral', responsable: null };
        const actionable = puedeActuar(s);
        const respNombre = meta.responsable
          ? PERFILES[meta.responsable].nombre
          : 'Proceso finalizado';

        const ocInfo = s.ordenCompra
          ? `<span class="cell-primary">${escapeHtml(s.ordenCompra)}</span><span class="cell-sub">${escapeHtml(s.proveedor)} · ${formatMoney(s.montoCotizado)}</span>`
          : s.proveedor
          ? `<span class="cell-primary">${escapeHtml(s.proveedor)}</span><span class="cell-sub">Cotizado: ${formatMoney(s.montoCotizado)}</span>`
          : s.atendidoConStock
          ? `<span class="cell-sub">Atendido con stock</span>`
          : `<span class="cell-sub">—</span>`;

        return `
          <tr class="${actionable ? 'row-actionable' : ''}">
            <td>
              <span class="req-id">${escapeHtml(s.id)}</span>
              ${actionable ? `<span class="pending-dot">● Tu turno</span>` : ''}
            </td>
            <td>
              <span class="cell-primary">${escapeHtml(art ? art.nombre : s.articuloId)}</span>
              <span class="cell-sub">Cant.: ${s.cantidad} ${escapeHtml(art ? art.unidad : '')}</span>
            </td>
            <td>
              <span class="cell-primary">${escapeHtml(cc ? cc.id : s.centroCostoId)}</span>
              <span class="cell-sub">${escapeHtml(cc ? cc.nombre : '')}</span>
            </td>
            <td>
              <span class="cell-primary">${escapeHtml(s.solicitanteNombre)}</span>
              <span class="cell-sub">${escapeHtml(formatDate(s.fechaCreacion))}</span>
            </td>
            <td>
              <span class="status-badge ${meta.cls}">${escapeHtml(s.estado)}</span>
            </td>
            <td>${ocInfo}</td>
            <td>
              <span class="cell-sub" style="color: ${actionable ? 'var(--fav-red)' : 'var(--slate-600)'}; font-weight: ${actionable ? '700' : '500'};">
                ${escapeHtml(respNombre)}
              </span>
            </td>
            <td class="col-actions">
              <button type="button" class="btn ${actionable ? 'btn-primary' : 'btn-secondary'} btn-sm" data-open-id="${escapeHtml(s.id)}">
                ${actionable ? 'Gestionar' : 'Ver detalle'}
              </button>
            </td>
          </tr>
        `;
      })
      .join('');

    tbody.querySelectorAll('[data-open-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        abrirDrawer(btn.dataset.openId);
      });
    });
  }

  /* --------------------------------------------------------------------------
   * 9. FORMULARIO NUEVA SOLICITUD (Regla R1)
   * -------------------------------------------------------------------------- */
  function configurarFormularioNuevaSolicitud() {
    const form = document.getElementById('newRequestForm');
    const selArt = document.getElementById('reqArticulo');
    const inputQty = document.getElementById('reqCantidad');
    const selCc = document.getElementById('reqCentroCosto');
    const inputJust = document.getElementById('reqJustificacion');

    selArt.addEventListener('change', actualizarPistasFormulario);
    inputQty.addEventListener('input', actualizarPistasFormulario);
    selCc.addEventListener('change', actualizarPistasFormulario);

    // Validación limpia al escribir
    [selArt, inputQty, selCc, inputJust].forEach((el) => {
      el.addEventListener('input', () => {
        el.classList.remove('input-invalid');
      });
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();

      // Permiso: solo Departamento solicitante puede crear solicitudes
      if (state.perfilActivo !== 'solicitante') {
        mostrarToast('Solo el Departamento solicitante puede crear nuevas solicitudes.', 'error');
        return;
      }

      const articuloId = selArt.value.trim();
      const cantidadRaw = inputQty.value.trim();
      const cantidad = Number(cantidadRaw);
      const centroCostoId = selCc.value.trim();
      const justificacion = inputJust.value.trim();

      // Regla R1: artículo, cantidad > 0, justificación y centro de costo obligatorios
      const errores = {};
      if (!articuloId) errores.articulo = 'Selecciona un artículo del inventario (R1).';
      if (!cantidadRaw || !Number.isFinite(cantidad) || !Number.isInteger(cantidad) || cantidad <= 0) {
        errores.cantidad = 'Ingresa una cantidad entera mayor a 0 (R1).';
      }
      if (!centroCostoId) errores.cc = 'Selecciona un centro de costo (R1).';
      if (!justificacion) errores.just = 'La justificación es obligatoria (R1).';

      document.getElementById('errReqArticulo').textContent = errores.articulo || '';
      document.getElementById('errReqCantidad').textContent = errores.cantidad || '';
      document.getElementById('errReqCentroCosto').textContent = errores.cc || '';
      document.getElementById('errReqJustificacion').textContent = errores.just || '';

      selArt.classList.toggle('input-invalid', Boolean(errores.articulo));
      inputQty.classList.toggle('input-invalid', Boolean(errores.cantidad));
      selCc.classList.toggle('input-invalid', Boolean(errores.cc));
      inputJust.classList.toggle('input-invalid', Boolean(errores.just));

      if (Object.keys(errores).length > 0) {
        mostrarToast('No se puede enviar: completa todos los campos exigidos por la regla R1.', 'error');
        return;
      }

      const art = getArticulo(articuloId);
      const cc = getCentroCosto(centroCostoId);
      const now = new Date().toISOString();

      const nueva = {
        id: generarIdSolicitud(),
        solicitanteId: CURRENT_SOLICITANTE_ID,
        solicitanteNombre: CURRENT_SOLICITANTE_LABEL,
        articuloId,
        cantidad,
        centroCostoId,
        justificacion,
        fechaCreacion: now,
        estado: ESTADOS.ENVIADA,
        aprobadoPorJefatura: false,
        atendidoConStock: null,
        enviadoACompras: false,
        proveedor: '',
        montoCotizado: null,
        presupuestoAutorizado: false,
        ordenCompra: '',
        recepcionConforme: null,
        factura: '',
        pagada: false,
        verificacionesCount: 0,
        devolucionesCount: 0,
        reposicionesCount: 0,
        historial: [
          {
            fecha: now,
            quien: `${PERFILES.solicitante.nombre} (${CURRENT_SOLICITANTE_LABEL})`,
            que: 'Solicitud creada y enviada',
            detalle: `${cantidad} ${art ? art.unidad : ''} de ${art ? art.nombre : articuloId} · ${cc ? cc.id : centroCostoId}`,
            estadoResultante: ESTADOS.ENVIADA,
          },
        ],
      };

      state.solicitudes.push(nueva);
      guardarEstado();

      form.reset();
      actualizarPistasFormulario();
      cambiarPestana('seguimiento');
      renderizarTodo();
      mostrarToast(`Solicitud ${nueva.id} enviada a Jefatura.`, 'success');
    });
  }

  function renderizarFormularioNueva() {
    const selArt = document.getElementById('reqArticulo');
    const selCc = document.getElementById('reqCentroCosto');
    const prevArt = selArt.value;
    const prevCc = selCc.value;

    selArt.innerHTML =
      '<option value="">Selecciona un artículo...</option>' +
      state.inventario
        .map(
          (a) =>
            `<option value="${escapeHtml(a.id)}">${escapeHtml(a.id)} — ${escapeHtml(a.nombre)} (Stock: ${a.stock} ${escapeHtml(a.unidad)})</option>`
        )
        .join('');
    selArt.value = prevArt;

    selCc.innerHTML =
      '<option value="">Selecciona un centro de costo...</option>' +
      state.centrosCosto
        .map((c) => {
          const disp = getPresupuestoDisponible(c.id);
          return `<option value="${escapeHtml(c.id)}">${escapeHtml(c.id)} — ${escapeHtml(c.nombre)} (Disp.: ${formatMoney(disp)})</option>`;
        })
        .join('');
    selCc.value = prevCc;

    const esSolicitante = state.perfilActivo === 'solicitante';
    const banner = document.getElementById('newRequestLockedBanner');
    banner.hidden = esSolicitante;
    if (!esSolicitante) {
      banner.innerHTML = `
        <span>
          <strong>Acción restringida:</strong> solo el perfil <strong>Departamento solicitante</strong> puede crear y enviar nuevas solicitudes.
          Actualmente estás en <strong>${escapeHtml(PERFILES[state.perfilActivo].nombre)}</strong>; los campos están deshabilitados.
        </span>
      `;
    }

    ['reqArticulo', 'reqCantidad', 'reqCentroCosto', 'reqJustificacion', 'btnSubmitNew'].forEach((id) => {
      document.getElementById(id).disabled = !esSolicitante;
    });

    actualizarPistasFormulario();
  }

  function actualizarPistasFormulario() {
    const art = getArticulo(document.getElementById('reqArticulo').value);
    const qty = Number(document.getElementById('reqCantidad').value || 0);
    const cc = getCentroCosto(document.getElementById('reqCentroCosto').value);

    const artHint = document.getElementById('reqArticuloHint');
    if (art) {
      artHint.textContent = `Stock actual en Bodega: ${art.stock} ${art.unidad} · Costo ref.: ${formatMoney(art.costoRef)} c/u.`;
    } else {
      artHint.textContent = 'El stock disponible se mostrará aquí como referencia.';
    }

    const ccHint = document.getElementById('reqCcHint');
    if (cc) {
      const disp = getPresupuestoDisponible(cc.id);
      ccHint.textContent = `Presupuesto disponible en ${cc.id}: ${formatMoney(disp)} de ${formatMoney(cc.presupuestoTotal)}.`;
    } else {
      ccHint.textContent = 'Finanzas verificará el presupuesto disponible en caso de requerir compra (R4).';
    }

    const summaryBar = document.getElementById('newRequestEstimate');
    if (art && qty > 0) {
      const estimado = qty * art.costoRef;
      const alcanzaStock = art.stock >= qty;
      summaryBar.hidden = false;
      summaryBar.innerHTML = `
        <span>Estimado referencial: <strong>${formatMoney(estimado)}</strong></span>
        <span>${
          alcanzaStock
            ? `<strong style="color:var(--success)">Stock disponible suficiente (${art.stock} ≥ ${qty})</strong>`
            : `<strong style="color:var(--warning)">Stock insuficiente (${art.stock} &lt; ${qty}) · Posible compra</strong>`
        }</span>
      `;
    } else {
      summaryBar.hidden = true;
    }
  }

  /* --------------------------------------------------------------------------
   * 10. VISTA INVENTARIO Y PRESUPUESTOS
   * -------------------------------------------------------------------------- */
  function renderizarRecursos() {
    document.getElementById('invCountBadge').textContent = `${state.inventario.length} artículos`;
    document.getElementById('ccCountBadge').textContent = `${state.centrosCosto.length} centros`;

    document.getElementById('inventoryTableBody').innerHTML = state.inventario
      .map((a) => {
        const badge =
          a.stock === 0
            ? `<span class="status-badge st-danger">Agotado</span>`
            : a.stock <= 5
            ? `<span class="status-badge st-warn">Stock bajo</span>`
            : `<span class="status-badge st-success">Disponible</span>`;
        return `
          <tr>
            <td><span class="req-id">${escapeHtml(a.id)}</span></td>
            <td><span class="cell-primary">${escapeHtml(a.nombre)}</span></td>
            <td>${escapeHtml(a.unidad)}</td>
            <td class="col-num">${formatMoney(a.costoRef)}</td>
            <td class="col-num"><strong>${a.stock}</strong></td>
            <td>${badge}</td>
          </tr>
        `;
      })
      .join('');

    document.getElementById('costCentersDetail').innerHTML = state.centrosCosto
      .map((cc) => {
        const aut = calcularGastoAutorizado(cc.id);
        const disp = Math.max(0, cc.presupuestoTotal - aut);
        const pct = cc.presupuestoTotal > 0 ? Math.min(100, Math.round((aut / cc.presupuestoTotal) * 100)) : 0;
        const barCls = pct >= 90 ? 'danger' : pct >= 75 ? 'warn' : '';
        const relCount = state.solicitudes.filter((s) => s.centroCostoId === cc.id).length;

        return `
          <div class="cc-detail-card">
            <div class="budget-item-head">
              <strong>${escapeHtml(cc.id)} · ${escapeHtml(cc.nombre)}</strong>
              <span class="rule-chip">${relCount} solicitud${relCount === 1 ? '' : 'es'}</span>
            </div>
            <div class="budget-bar-track">
              <div class="budget-bar-fill ${barCls}" style="width:${pct}%;"></div>
            </div>
            <div class="budget-numbers">
              <span>Presupuesto total: <strong>${formatMoney(cc.presupuestoTotal)}</strong></span>
              <span>Autorizado: <strong>${formatMoney(aut)}</strong> (${pct}%)</span>
              <span>Disponible: <strong>${formatMoney(disp)}</strong></span>
            </div>
          </div>
        `;
      })
      .join('');
  }

  /* --------------------------------------------------------------------------
   * 11. DRAWER DE DETALLE, FLUJO DE 10 PASOS Y PERMISOS POR PERFIL
   * -------------------------------------------------------------------------- */
  function abrirDrawer(id) {
    const sol = getSolicitud(id);
    if (!sol) return;
    if (state.perfilActivo === 'solicitante' && sol.solicitanteId !== CURRENT_SOLICITANTE_ID) {
      mostrarToast('No tienes permisos para ver solicitudes de otros departamentos.', 'error');
      return;
    }
    selectedRequestId = id;
    renderizarDrawer(sol);
    document.getElementById('drawerBackdrop').hidden = false;
    document.getElementById('detailDrawer').hidden = false;
    document.body.style.overflow = 'hidden';
  }

  function cerrarDrawer() {
    selectedRequestId = null;
    document.getElementById('drawerBackdrop').hidden = true;
    document.getElementById('detailDrawer').hidden = true;
    document.body.style.overflow = '';
  }

  function renderizarDrawer(sol) {
    const art = getArticulo(sol.articuloId);
    const cc = getCentroCosto(sol.centroCostoId);
    const meta = ESTADO_META[sol.estado] || { cls: 'st-neutral', responsable: null };

    document.getElementById('drawerTitle').textContent = sol.id;
    const badge = document.getElementById('drawerStatusBadge');
    badge.className = `status-badge ${meta.cls}`;
    badge.textContent = sol.estado;
    document.getElementById('drawerSubtitle').textContent =
      `Creada por ${sol.solicitanteNombre} el ${formatDate(sol.fechaCreacion)}`;

    // Stepper de los 10 pasos
    document.getElementById('drawerStepper').innerHTML = construirStepperHtml(sol);

    // Resumen de datos clave
    const ccDisp = getPresupuestoDisponible(sol.centroCostoId);
    const stockActual = art ? art.stock : 0;

    document.getElementById('drawerSummaryGrid').innerHTML = `
      <div class="summary-cell">
        <span class="summary-label">Artículo</span>
        <span class="summary-value">${escapeHtml(art ? `${art.id} · ${art.nombre}` : sol.articuloId)}</span>
      </div>
      <div class="summary-cell">
        <span class="summary-label">Cantidad / Stock actual</span>
        <span class="summary-value">
          ${sol.cantidad} ${escapeHtml(art ? art.unidad : '')}
          <span style="color: ${stockActual >= sol.cantidad ? 'var(--success)' : 'var(--warning)'}; font-weight:700;">
            (Stock: ${stockActual})
          </span>
        </span>
      </div>
      <div class="summary-cell">
        <span class="summary-label">Centro de costo</span>
        <span class="summary-value">${escapeHtml(cc ? `${cc.id} · ${cc.nombre}` : sol.centroCostoId)}</span>
      </div>
      <div class="summary-cell">
        <span class="summary-label">Presupuesto disponible CC</span>
        <span class="summary-value">${formatMoney(ccDisp)}</span>
      </div>
      <div class="summary-cell span-2">
        <span class="summary-label">Justificación</span>
        <span class="summary-value">${escapeHtml(sol.justificacion)}</span>
      </div>
      <div class="summary-cell">
        <span class="summary-label">Proveedor / Cotización</span>
        <span class="summary-value">${
          sol.proveedor ? `${escapeHtml(sol.proveedor)} · ${formatMoney(sol.montoCotizado)}` : 'Sin cotización'
        }</span>
      </div>
      <div class="summary-cell">
        <span class="summary-label">Orden de compra</span>
        <span class="summary-value">${
          sol.ordenCompra
            ? `${escapeHtml(sol.ordenCompra)}${sol.reposicionesCount > 0 ? ` (${sol.reposicionesCount} repos.)` : ''}`
            : sol.atendidoConStock
            ? 'No requerida (stock)'
            : 'Sin emitir'
        }</span>
      </div>
      <div class="summary-cell">
        <span class="summary-label">Factura / Pago</span>
        <span class="summary-value">${
          sol.pagada ? `${escapeHtml(sol.factura)} · Pagada` : 'Pendiente'
        }</span>
      </div>
      <div class="summary-cell">
        <span class="summary-label">Verificaciones / Devoluciones</span>
        <span class="summary-value">${sol.verificacionesCount} verif. · ${sol.devolucionesCount} devol.</span>
      </div>
    `;

    // Panel de acciones según paso actual y perfil activo
    renderizarPanelAcciones(sol);

    // Historial (más reciente arriba para rápida lectura)
    const histOrdenado = sol.historial.slice().reverse();
    document.getElementById('drawerHistory').innerHTML = histOrdenado
      .map(
        (ev) => `
          <li class="timeline-item">
            <span class="timeline-dot" aria-hidden="true"></span>
            <div class="timeline-head">
              <span class="timeline-action">${escapeHtml(ev.que)}</span>
              <span class="timeline-time">${escapeHtml(formatDate(ev.fecha))}</span>
            </div>
            <div class="timeline-meta">
              <strong>${escapeHtml(ev.quien)}</strong> → <span class="status-badge ${ESTADO_META[ev.estadoResultante]?.cls || 'st-neutral'}">${escapeHtml(ev.estadoResultante)}</span>
            </div>
            ${ev.detalle ? `<div class="timeline-note">${escapeHtml(ev.detalle)}</div>` : ''}
          </li>
        `
      )
      .join('');
  }

  function construirStepperHtml(sol) {
    const esStock = sol.atendidoConStock === true;
    const pasos = [
      { n: 1, label: 'Enviada' },
      { n: 2, label: 'Jefatura' },
      { n: 3, label: 'Bodega' },
      { n: 4, label: 'Cotización', compra: true },
      { n: 5, label: 'Presupuesto', compra: true },
      { n: 6, label: 'OC / Llegada', compra: true },
      { n: 7, label: 'Verificación', compra: true },
      { n: 8, label: 'Pago', compra: true },
      { n: 9, label: 'Entrega' },
      { n: 10, label: 'Cerrada' },
    ];

    const mapaPasoActual = {
      [ESTADOS.ENVIADA]: 2,
      [ESTADOS.EN_CORRECCION]: 1,
      [ESTADOS.RECHAZADA]: 2,
      [ESTADOS.EN_REVISION_BODEGA]: 3,
      [ESTADOS.LISTA_ENTREGA]: 9,
      [ESTADOS.EN_COTIZACION]: 4,
      [ESTADOS.EN_VERIFICACION_PRESUPUESTO]: 5,
      [ESTADOS.PRESUPUESTO_AUTORIZADO]: 6,
      [ESTADOS.CANCELADA]: 5,
      [ESTADOS.ORDEN_EMITIDA]: 6,
      [ESTADOS.PEDIDO_RECIBIDO]: 7,
      [ESTADOS.DEVUELTO]: 7,
      [ESTADOS.INGRESADO]: 8,
      [ESTADOS.PAGADA]: 9,
      [ESTADOS.ENTREGADA]: 10,
      [ESTADOS.CERRADA]: 11,
    };

    const current = mapaPasoActual[sol.estado] || 1;

    return pasos
      .map((p) => {
        let cls = 'step-pill';
        if (esStock && p.compra) {
          cls += ' skipped';
        } else if (sol.estado === ESTADOS.RECHAZADA && p.n === 2) {
          cls += ' branch-danger';
        } else if (sol.estado === ESTADOS.CANCELADA && p.n === 5) {
          cls += ' branch-danger';
        } else if (sol.estado === ESTADOS.EN_CORRECCION && p.n === 1) {
          cls += ' branch-warn';
        } else if (sol.estado === ESTADOS.DEVUELTO && p.n === 7) {
          cls += ' branch-warn';
        } else if (p.n < current) {
          cls += ' done';
        } else if (p.n === current) {
          cls += ' current';
        }
        return `<span class="${cls}">${p.n}. ${escapeHtml(p.label)}</span>`;
      })
      .join('');
  }

  /* --------------------------------------------------------------------------
   * 12. PANEL DE ACCIONES POR ESTADO (con reglas R1–R5 y bloqueo por rol)
   * -------------------------------------------------------------------------- */
  function renderizarPanelAcciones(sol) {
    const panel = document.getElementById('drawerActionsPanel');
    const meta = ESTADO_META[sol.estado];
    const responsableId = meta ? meta.responsable : null;

    // Estados finales
    if (!responsableId) {
      panel.className = 'actions-panel is-locked';
      const iconCls = sol.estado === ESTADOS.CERRADA ? 'alert-success' : 'alert-danger';
      const msg =
        sol.estado === ESTADOS.CERRADA
          ? 'Solicitud cerrada con recepción confirmada. No hay acciones pendientes.'
          : sol.estado === ESTADOS.RECHAZADA
          ? 'Solicitud rechazada definitivamente por Jefatura. No puede continuar en el flujo.'
          : 'Solicitud cancelada definitivamente por falta o restricción presupuestaria.';
      panel.innerHTML = `<div class="alert-box ${iconCls}" style="margin:0;"><span>${msg}</span></div>`;
      return;
    }

    const tienePermiso = state.perfilActivo === responsableId;
    const art = getArticulo(sol.articuloId);
    const cc = getCentroCosto(sol.centroCostoId);
    const stockActual = art ? art.stock : 0;
    const ccDisp = getPresupuestoDisponible(sol.centroCostoId);

    // Si otro perfil tiene la responsabilidad, mostramos las acciones deshabilitadas + mensaje claro
    if (!tienePermiso) {
      panel.className = 'actions-panel is-locked';
      const nombresAcciones = obtenerEtiquetasAccionPorEstado(sol.estado);
      panel.innerHTML = `
        <div class="alert-box alert-info" style="margin:0;">
          <span>
            <strong>Acción restringida por perfil:</strong> este paso corresponde a
            <strong>${escapeHtml(PERFILES[responsableId].nombre)}</strong>.
            Tu perfil actual (<strong>${escapeHtml(PERFILES[state.perfilActivo].nombre)}</strong>) solo puede consultar esta solicitud.
          </span>
        </div>
        <div class="action-btn-row">
          ${nombresAcciones
            .map((lbl) => `<button type="button" class="btn btn-secondary" disabled>${escapeHtml(lbl)}</button>`)
            .join('')}
        </div>
        <span class="field-hint">Cambia el selector superior a <strong>${escapeHtml(PERFILES[responsableId].nombre)}</strong> para ejecutar esta acción.</span>
      `;
      return;
    }

    // Perfil con permiso: renderizamos el formulario específico de cada paso
    panel.className = 'actions-panel';

    switch (sol.estado) {
      /* ---------------- PASO 2: JEFATURA REVISA ---------------- */
      case ESTADOS.ENVIADA: {
        panel.innerHTML = `
          <div class="alert-box alert-info" style="margin:0;">
            <span><strong>Regla R2:</strong> ninguna solicitud avanza sin aprobación de Jefatura. Revisa los datos antes de decidir.</span>
          </div>
          <div class="form-group">
            <label for="jefObs">Observación o motivo <span class="muted">(obligatorio para devolver o rechazar)</span></label>
            <textarea id="jefObs" rows="2" placeholder="Indica correcciones necesarias o el motivo de rechazo..."></textarea>
            <span class="field-error" id="errJefObs"></span>
          </div>
          <div class="action-btn-row">
            <button type="button" class="btn btn-success" id="btnAprobar">Aprobar y enviar a Bodega</button>
            <button type="button" class="btn btn-warning" id="btnDevolver">Devolver para corrección</button>
            <button type="button" class="btn btn-danger" id="btnRechazar">Rechazar solicitud</button>
          </div>
        `;

        document.getElementById('btnAprobar').addEventListener('click', () => {
          const obs = document.getElementById('jefObs').value.trim();
          sol.aprobadoPorJefatura = true;
          sol.estado = ESTADOS.EN_REVISION_BODEGA;
          registrarEvento(
            sol,
            'Solicitud aprobada',
            obs || 'Aprobada por Jefatura para revisión de existencias en Bodega (R2).',
            sol.estado
          );
          finalizarAccion(sol, `${sol.id} aprobada y enviada a Bodega.`, 'success');
        });

        document.getElementById('btnDevolver').addEventListener('click', () => {
          const obs = document.getElementById('jefObs').value.trim();
          if (!obs) {
            document.getElementById('errJefObs').textContent = 'Debes escribir una observación obligatoria para devolver la solicitud.';
            return;
          }
          sol.estado = ESTADOS.EN_CORRECCION;
          registrarEvento(sol, 'Devuelta para corrección', obs, sol.estado);
          finalizarAccion(sol, `${sol.id} devuelta al Departamento solicitante.`, 'warn');
        });

        document.getElementById('btnRechazar').addEventListener('click', () => {
          const obs = document.getElementById('jefObs').value.trim();
          if (!obs) {
            document.getElementById('errJefObs').textContent = 'Debes indicar un motivo obligatorio para rechazar la solicitud.';
            return;
          }
          sol.estado = ESTADOS.RECHAZADA;
          registrarEvento(sol, 'Solicitud rechazada', obs, sol.estado);
          finalizarAccion(sol, `${sol.id} rechazada definitivamente.`, 'error');
        });
        break;
      }

      /* ---------------- PASO 2b: SOLICITANTE CORRIGE Y REENVÍA ---------------- */
      case ESTADOS.EN_CORRECCION: {
        panel.innerHTML = `
          <div class="alert-box alert-warn" style="margin:0;">
            <span><strong>Corrección solicitada:</strong> actualiza los datos necesarios y reenvía la solicitud a Jefatura (R1).</span>
          </div>
          <div class="inline-fields">
            <div class="form-group">
              <label for="fixArticulo">Artículo <span class="req">*</span></label>
              <select id="fixArticulo">
                ${state.inventario
                  .map(
                    (a) =>
                      `<option value="${escapeHtml(a.id)}" ${a.id === sol.articuloId ? 'selected' : ''}>${escapeHtml(a.id)} — ${escapeHtml(a.nombre)} (Stock: ${a.stock})</option>`
                  )
                  .join('')}
              </select>
            </div>
            <div class="form-group">
              <label for="fixCantidad">Cantidad <span class="req">*</span></label>
              <input type="number" id="fixCantidad" min="1" step="1" value="${sol.cantidad}" />
            </div>
          </div>
          <div class="form-group">
            <label for="fixCc">Centro de costo <span class="req">*</span></label>
            <select id="fixCc">
              ${state.centrosCosto
                .map(
                  (c) =>
                    `<option value="${escapeHtml(c.id)}" ${c.id === sol.centroCostoId ? 'selected' : ''}>${escapeHtml(c.id)} — ${escapeHtml(c.nombre)} (Disp.: ${formatMoney(getPresupuestoDisponible(c.id))})</option>`
                )
                .join('')}
            </select>
          </div>
          <div class="form-group">
            <label for="fixJust">Justificación <span class="req">*</span></label>
            <textarea id="fixJust" rows="3">${escapeHtml(sol.justificacion)}</textarea>
            <span class="field-error" id="errFix"></span>
          </div>
          <div class="action-btn-row">
            <button type="button" class="btn btn-primary" id="btnReenviar">Corregir y reenviar</button>
          </div>
        `;

        document.getElementById('btnReenviar').addEventListener('click', () => {
          const nuevoArt = document.getElementById('fixArticulo').value;
          const nuevaCant = Number(document.getElementById('fixCantidad').value);
          const nuevoCc = document.getElementById('fixCc').value;
          const nuevaJust = document.getElementById('fixJust').value.trim();

          if (!nuevoArt || !Number.isInteger(nuevaCant) || nuevaCant <= 0 || !nuevoCc || !nuevaJust) {
            document.getElementById('errFix').textContent =
              'R1: artículo, cantidad entera mayor a 0, centro de costo y justificación son obligatorios.';
            return;
          }

          sol.articuloId = nuevoArt;
          sol.cantidad = nuevaCant;
          sol.centroCostoId = nuevoCc;
          sol.justificacion = nuevaJust;
          sol.estado = ESTADOS.ENVIADA;
          const aObj = getArticulo(nuevoArt);
          registrarEvento(
            sol,
            'Solicitud corregida y reenviada',
            `${nuevaCant} ${aObj ? aObj.unidad : ''} de ${aObj ? aObj.nombre : nuevoArt} · ${nuevoCc}`,
            sol.estado
          );
          finalizarAccion(sol, `${sol.id} reenviada a Jefatura.`, 'success');
        });
        break;
      }

      /* ---------------- PASO 3: BODEGA REVISA EXISTENCIAS (R3) ---------------- */
      case ESTADOS.EN_REVISION_BODEGA: {
        // Doble verificación de R2
        if (!sol.aprobadoPorJefatura) {
          panel.innerHTML = `<div class="alert-box alert-danger" style="margin:0;"><span><strong>Bloqueado por R2:</strong> la solicitud no cuenta con aprobación de Jefatura.</span></div>`;
          return;
        }
        const hayStock = stockActual >= sol.cantidad;
        panel.innerHTML = `
          <div class="metric-compare">
            <div class="metric-compare-box">
              <span>Stock actual</span>
              <strong class="${hayStock ? 'text-success' : 'text-danger'}">${stockActual} ${escapeHtml(art ? art.unidad : '')}</strong>
            </div>
            <div class="metric-compare-box">
              <span>Solicitado</span>
              <strong>${sol.cantidad} ${escapeHtml(art ? art.unidad : '')}</strong>
            </div>
            <div class="metric-compare-box">
              <span>Resultado R3</span>
              <strong class="${hayStock ? 'text-success' : 'text-danger'}">${hayStock ? 'Stock alcanza' : 'Faltan ' + (sol.cantidad - stockActual)}</strong>
            </div>
          </div>
          <div class="alert-box ${hayStock ? 'alert-success' : 'alert-warn'}" style="margin:0;">
            <span>
              <strong>Regla R3:</strong> ${
                hayStock
                  ? 'Hay existencias suficientes en Bodega. Debe entregarse desde stock sin comprar.'
                  : 'El stock no alcanza para cubrir la solicitud. "Entregar de stock" está deshabilitado; corresponde enviar a Compras.'
              }
            </span>
          </div>
          <div class="action-btn-row">
            <button type="button" class="btn btn-success" id="btnEntregarStock" ${hayStock ? '' : 'disabled'}>
              Entregar de stock
            </button>
            <button type="button" class="btn btn-info" id="btnEnviarCompras" ${hayStock ? 'disabled' : ''}>
              Enviar a Compras
            </button>
          </div>
          ${
            !hayStock
              ? `<span class="field-hint">Botón "Entregar de stock" deshabilitado: disponible ${stockActual}, requerido ${sol.cantidad}.</span>`
              : `<span class="field-hint">Botón "Enviar a Compras" deshabilitado: existe stock suficiente para atender sin comprar.</span>`
          }
        `;

        const btnStock = document.getElementById('btnEntregarStock');
        if (btnStock && hayStock) {
          btnStock.addEventListener('click', () => {
            // Revalidación defensiva
            const freshArt = getArticulo(sol.articuloId);
            if (!freshArt || freshArt.stock < sol.cantidad) {
              mostrarToast('Stock insuficiente para atender desde Bodega (R3).', 'error');
              return;
            }
            sol.atendidoConStock = true;
            sol.enviadoACompras = false;
            sol.estado = ESTADOS.LISTA_ENTREGA;
            registrarEvento(
              sol,
              'Asignada para entrega de stock',
              `Stock suficiente (${freshArt.stock} ≥ ${sol.cantidad}). No requiere proceso de compra (R3).`,
              sol.estado
            );
            finalizarAccion(sol, `${sol.id} marcada como Lista para entrega.`, 'success');
          });
        }

        const btnCompras = document.getElementById('btnEnviarCompras');
        if (btnCompras && !hayStock) {
          btnCompras.addEventListener('click', () => {
            sol.atendidoConStock = false;
            sol.enviadoACompras = true;
            sol.estado = ESTADOS.EN_COTIZACION;
            registrarEvento(
              sol,
              'Enviada a Compras',
              `Stock insuficiente (disponible: ${stockActual}, requerido: ${sol.cantidad}).`,
              sol.estado
            );
            finalizarAccion(sol, `${sol.id} enviada a Compras para cotización.`, 'info');
          });
        }
        break;
      }

      /* ---------------- PASO 4: COMPRAS COTIZA ---------------- */
      case ESTADOS.EN_COTIZACION: {
        const refMonto = art ? (art.costoRef * sol.cantidad).toFixed(2) : '';
        panel.innerHTML = `
          <div class="alert-box alert-info" style="margin:0;">
            <span>Registra el proveedor seleccionado y el monto total cotizado. Finanzas verificará el presupuesto (R4).</span>
          </div>
          <div class="inline-fields">
            <div class="form-group">
              <label for="cotProveedor">Proveedor <span class="req">*</span></label>
              <input type="text" id="cotProveedor" placeholder="Ej. Suministros Corporativos S.A." value="${escapeHtml(sol.proveedor)}" />
            </div>
            <div class="form-group">
              <label for="cotMonto">Monto total cotizado (USD) <span class="req">*</span></label>
              <input type="number" id="cotMonto" min="0.01" step="0.01" placeholder="${refMonto}" value="${sol.montoCotizado ?? refMonto}" />
            </div>
          </div>
          <span class="field-hint">Costo referencial del catálogo: <strong>${formatMoney(refMonto || 0)}</strong> · Presupuesto disponible ${escapeHtml(cc ? cc.id : '')}: <strong>${formatMoney(ccDisp)}</strong></span>
          <span class="field-error" id="errCot"></span>
          <div class="action-btn-row">
            <button type="button" class="btn btn-primary" id="btnRegistrarCot">Registrar cotización</button>
          </div>
        `;

        document.getElementById('btnRegistrarCot').addEventListener('click', () => {
          const proveedor = document.getElementById('cotProveedor').value.trim();
          const monto = Number(document.getElementById('cotMonto').value);

          if (!proveedor || !Number.isFinite(monto) || monto <= 0) {
            document.getElementById('errCot').textContent = 'Ingresa un proveedor válido y un monto cotizado mayor a $0.00.';
            return;
          }

          sol.proveedor = proveedor;
          sol.montoCotizado = Number(monto.toFixed(2));
          sol.estado = ESTADOS.EN_VERIFICACION_PRESUPUESTO;
          registrarEvento(
            sol,
            'Cotización registrada',
            `Proveedor: ${proveedor} · Monto: ${formatMoney(sol.montoCotizado)}`,
            sol.estado
          );
          finalizarAccion(sol, `Cotización de ${sol.id} enviada a Finanzas.`, 'success');
        });
        break;
      }

      /* ---------------- PASO 5: FINANZAS VERIFICA PRESUPUESTO (R4) ---------------- */
      case ESTADOS.EN_VERIFICACION_PRESUPUESTO: {
        const monto = Number(sol.montoCotizado || 0);
        const alcanza = monto <= ccDisp;
        const saldo = ccDisp - monto;

        panel.innerHTML = `
          <div class="metric-compare">
            <div class="metric-compare-box">
              <span>Monto cotizado</span>
              <strong>${formatMoney(monto)}</strong>
            </div>
            <div class="metric-compare-box">
              <span>Disponible (${escapeHtml(cc ? cc.id : '')})</span>
              <strong>${formatMoney(ccDisp)}</strong>
            </div>
            <div class="metric-compare-box">
              <span>Saldo resultante</span>
              <strong class="${alcanza ? 'text-success' : 'text-danger'}">${formatMoney(saldo)}</strong>
            </div>
          </div>
          <div class="alert-box ${alcanza ? 'alert-success' : 'alert-danger'}" style="margin:0;">
            <span>
              <strong>Regla R4:</strong> ${
                alcanza
                  ? 'El monto cotizado es menor o igual al presupuesto disponible. Puedes autorizar la compra.'
                  : 'Presupuesto insuficiente: la cotización supera el saldo disponible del centro de costo. El botón "Autorizar" está bloqueado.'
              }
            </span>
          </div>
          <div class="form-group">
            <label for="finMotivo">Motivo de cancelación <span class="muted">(obligatorio si cancelas)</span></label>
            <textarea id="finMotivo" rows="2" placeholder="Ej. Presupuesto del trimestre agotado para este centro de costo..."></textarea>
            <span class="field-error" id="errFin"></span>
          </div>
          <div class="action-btn-row">
            <button type="button" class="btn btn-success" id="btnAutorizarPres" ${alcanza ? '' : 'disabled'}>
              Autorizar presupuesto
            </button>
            <button type="button" class="btn btn-danger" id="btnCancelarPres">
              Cancelar solicitud
            </button>
          </div>
        `;

        const btnAut = document.getElementById('btnAutorizarPres');
        if (btnAut && alcanza) {
          btnAut.addEventListener('click', () => {
            const dispActual = getPresupuestoDisponible(sol.centroCostoId);
            if (monto > dispActual) {
              mostrarToast('R4: presupuesto insuficiente al momento de autorizar.', 'error');
              renderizarDrawer(sol);
              return;
            }
            sol.presupuestoAutorizado = true;
            sol.estado = ESTADOS.PRESUPUESTO_AUTORIZADO;
            registrarEvento(
              sol,
              'Presupuesto autorizado',
              `Autorizado ${formatMoney(monto)} con cargo a ${sol.centroCostoId}. Nuevo disponible: ${formatMoney(dispActual - monto)} (R4).`,
              sol.estado
            );
            finalizarAccion(sol, `Presupuesto autorizado para ${sol.id}.`, 'success');
          });
        }

        document.getElementById('btnCancelarPres').addEventListener('click', () => {
          const motivo = document.getElementById('finMotivo').value.trim();
          if (!motivo) {
            document.getElementById('errFin').textContent = 'Debes indicar el motivo obligatorio para cancelar la solicitud.';
            return;
          }
          sol.estado = ESTADOS.CANCELADA;
          registrarEvento(sol, 'Solicitud cancelada por Finanzas', motivo, sol.estado);
          finalizarAccion(sol, `${sol.id} cancelada definitivamente.`, 'error');
        });
        break;
      }

      /* ---------------- PASO 6a: COMPRAS EMITE ORDEN DE COMPRA ---------------- */
      case ESTADOS.PRESUPUESTO_AUTORIZADO: {
        // Doble control de R4
        if (!sol.presupuestoAutorizado) {
          panel.innerHTML = `<div class="alert-box alert-danger" style="margin:0;"><span><strong>Bloqueado por R4:</strong> no se puede emitir orden de compra sin autorización presupuestaria de Finanzas.</span></div>`;
          return;
        }
        panel.innerHTML = `
          <div class="alert-box alert-success" style="margin:0;">
            <span>Presupuesto autorizado por Finanzas (${formatMoney(sol.montoCotizado)}). Se generará un número automático de orden de compra.</span>
          </div>
          <div class="action-btn-row">
            <button type="button" class="btn btn-primary" id="btnEmitirOC">Emitir orden de compra</button>
          </div>
        `;

        document.getElementById('btnEmitirOC').addEventListener('click', () => {
          const oc = generarNumeroOC();
          sol.ordenCompra = oc;
          sol.estado = ESTADOS.ORDEN_EMITIDA;
          registrarEvento(
            sol,
            'Orden de compra emitida',
            `${oc} emitida a ${sol.proveedor} por ${formatMoney(sol.montoCotizado)} (R4 cumplido).`,
            sol.estado
          );
          finalizarAccion(sol, `Orden ${oc} emitida para ${sol.id}.`, 'success');
        });
        break;
      }

      /* ---------------- PASO 6b: COMPRAS REGISTRA LLEGADA ---------------- */
      case ESTADOS.ORDEN_EMITIDA: {
        panel.innerHTML = `
          <div class="alert-box alert-info" style="margin:0;">
            <span>Orden <strong>${escapeHtml(sol.ordenCompra)}</strong> activa con <strong>${escapeHtml(sol.proveedor)}</strong>. Registra la llegada del pedido para inspección en Bodega.</span>
          </div>
          <div class="form-group">
            <label for="llegadaObs">Observación de recepción (opcional)</label>
            <input type="text" id="llegadaObs" placeholder="Ej. Guía de remisión #001-004521" />
          </div>
          <div class="action-btn-row">
            <button type="button" class="btn btn-primary" id="btnRegistrarLlegada">Registrar llegada del pedido</button>
          </div>
        `;

        document.getElementById('btnRegistrarLlegada').addEventListener('click', () => {
          const obs = document.getElementById('llegadaObs').value.trim();
          sol.estado = ESTADOS.PEDIDO_RECIBIDO;
          registrarEvento(
            sol,
            'Llegada del pedido registrada',
            obs || `Pedido correspondiente a ${sol.ordenCompra} recibido en muelle; listo para verificación en Bodega.`,
            sol.estado
          );
          finalizarAccion(sol, `Llegada registrada para ${sol.id}.`, 'info');
        });
        break;
      }

      /* ---------------- PASO 7: BODEGA VERIFICA PEDIDO (R5) ---------------- */
      case ESTADOS.PEDIDO_RECIBIDO: {
        panel.innerHTML = `
          <div class="alert-box alert-info" style="margin:0;">
            <span><strong>Regla R5:</strong> solo se registra el ingreso (sumando al stock) si la cantidad recibida coincide exactamente con la OC (<strong>${sol.cantidad}</strong>) y el estado es <strong>Buen estado</strong>.</span>
          </div>
          <div class="inline-fields">
            <div class="form-group">
              <label for="verCantidad">Cantidad recibida <span class="req">*</span></label>
              <input type="number" id="verCantidad" min="0" step="1" value="${sol.cantidad}" />
            </div>
            <div class="form-group">
              <label for="verEstadoFisico">Estado del pedido <span class="req">*</span></label>
              <select id="verEstadoFisico">
                <option value="Buen estado">Buen estado</option>
                <option value="Con daños o defectos">Con daños o defectos</option>
                <option value="Empaque abierto / incompleto">Empaque abierto / incompleto</option>
              </select>
            </div>
          </div>
          <div id="verStatusBanner" class="alert-box alert-success" style="margin:0;"></div>
          <div class="form-group">
            <label for="verObs">Observación / motivo de devolución <span class="muted">(obligatorio si no es conforme)</span></label>
            <textarea id="verObs" rows="2" placeholder="Describe hallazgos de la inspección física..."></textarea>
            <span class="field-error" id="errVer"></span>
          </div>
          <div class="action-btn-row">
            <button type="button" class="btn btn-success" id="btnIngresarConforme">Registrar ingreso (conforme)</button>
            <button type="button" class="btn btn-danger" id="btnMarcarDevuelto">Reportar no conformidad (Devuelto)</button>
          </div>
        `;

        const inputVerCant = document.getElementById('verCantidad');
        const selVerEstado = document.getElementById('verEstadoFisico');
        const bannerVer = document.getElementById('verStatusBanner');
        const btnIngresar = document.getElementById('btnIngresarConforme');
        const btnDevolverPed = document.getElementById('btnMarcarDevuelto');

        function evaluarConformidad() {
          const cantRec = Number(inputVerCant.value);
          const estFis = selVerEstado.value;
          const esConforme = Number.isInteger(cantRec) && cantRec === sol.cantidad && estFis === 'Buen estado';

          btnIngresar.disabled = !esConforme;
          btnDevolverPed.disabled = esConforme;

          if (esConforme) {
            bannerVer.className = 'alert-box alert-success';
            bannerVer.innerHTML = `<span><strong>Conforme (R5):</strong> coincide con la OC (${sol.cantidad} u.) y está en buen estado. Puedes registrar el ingreso al inventario.</span>`;
          } else {
            const razones = [];
            if (cantRec !== sol.cantidad) razones.push(`cantidad recibida (${Number.isFinite(cantRec) ? cantRec : 0}) no coincide con la OC (${sol.cantidad})`);
            if (estFis !== 'Buen estado') razones.push(`estado físico: ${estFis}`);
            bannerVer.className = 'alert-box alert-danger';
            bannerVer.innerHTML = `<span><strong>No conforme (R5):</strong> ${escapeHtml(razones.join(' y '))}. Ingreso bloqueado; debes devolver el pedido.</span>`;
          }
        }

        inputVerCant.addEventListener('input', evaluarConformidad);
        selVerEstado.addEventListener('change', evaluarConformidad);
        evaluarConformidad();

        btnIngresar.addEventListener('click', () => {
          const cantRec = Number(inputVerCant.value);
          const estFis = selVerEstado.value;
          const obs = document.getElementById('verObs').value.trim();

          if (cantRec !== sol.cantidad || estFis !== 'Buen estado') {
            mostrarToast('R5: solo se puede ingresar un pedido conforme con la OC.', 'error');
            return;
          }

          const targetArt = getArticulo(sol.articuloId);
          if (targetArt) {
            targetArt.stock += cantRec;
          }
          sol.recepcionConforme = true;
          sol.verificacionesCount = Number(sol.verificacionesCount || 0) + 1;
          sol.estado = ESTADOS.INGRESADO;
          registrarEvento(
            sol,
            'Ingreso conforme registrado',
            `${cantRec} ${targetArt ? targetArt.unidad : 'u.'} en buen estado, coinciden con ${sol.ordenCompra}. Sumadas al inventario (R5).${obs ? ' ' + obs : ''}`,
            sol.estado
          );
          finalizarAccion(sol, `${sol.id} ingresado. Inventario actualizado (+${cantRec}).`, 'success');
        });

        btnDevolverPed.addEventListener('click', () => {
          const cantRec = Number(inputVerCant.value);
          const estFis = selVerEstado.value;
          const obs = document.getElementById('verObs').value.trim();
          if (!obs) {
            document.getElementById('errVer').textContent = 'Debes describir la no conformidad para devolver el pedido.';
            return;
          }
          sol.recepcionConforme = false;
          sol.verificacionesCount = Number(sol.verificacionesCount || 0) + 1;
          sol.devolucionesCount = Number(sol.devolucionesCount || 0) + 1;
          sol.estado = ESTADOS.DEVUELTO;
          registrarEvento(
            sol,
            'Pedido devuelto por no conformidad',
            `Recibido: ${Number.isFinite(cantRec) ? cantRec : 0} (esperado: ${sol.cantidad}) · Estado: ${estFis}. ${obs}`,
            sol.estado
          );
          finalizarAccion(sol, `${sol.id} marcado como Devuelto. Compras debe gestionar reposición.`, 'warn');
        });
        break;
      }

      /* ---------------- PASO 7b: COMPRAS GESTIONA DEVOLUCIÓN ---------------- */
      case ESTADOS.DEVUELTO: {
        panel.innerHTML = `
          <div class="alert-box alert-warn" style="margin:0;">
            <span>Bodega reportó una no conformidad. Registra la gestión de devolución con <strong>${escapeHtml(sol.proveedor)}</strong> para volver el pedido a <strong>Orden emitida</strong> (reposición).</span>
          </div>
          <div class="form-group">
            <label for="repObs">Detalle del acuerdo de reposición <span class="req">*</span></label>
            <textarea id="repObs" rows="2" placeholder="Ej. Proveedor retiró lote defectuoso y comprometió reposición en 48h..."></textarea>
            <span class="field-error" id="errRep"></span>
          </div>
          <div class="action-btn-row">
            <button type="button" class="btn btn-primary" id="btnReposicion">Registrar devolución y solicitar reposición</button>
          </div>
        `;

        document.getElementById('btnReposicion').addEventListener('click', () => {
          const obs = document.getElementById('repObs').value.trim();
          if (!obs) {
            document.getElementById('errRep').textContent = 'Registra los detalles de la devolución/reposición.';
            return;
          }
          sol.reposicionesCount = Number(sol.reposicionesCount || 0) + 1;
          sol.estado = ESTADOS.ORDEN_EMITIDA;
          registrarEvento(
            sol,
            'Devolución registrada y reposición solicitada',
            `${sol.ordenCompra}: ${obs}`,
            sol.estado
          );
          finalizarAccion(sol, `${sol.id} regresó a Orden emitida para reposición.`, 'info');
        });
        break;
      }

      /* ---------------- PASO 8: FINANZAS PAGA (R5) ---------------- */
      case ESTADOS.INGRESADO: {
        const conforme = sol.recepcionConforme === true;
        panel.innerHTML = `
          <div class="alert-box ${conforme ? 'alert-success' : 'alert-danger'}" style="margin:0;">
            <span><strong>Regla R5:</strong> ${
              conforme
                ? `Pedido ingresado conforme por Bodega. Registra el número de factura para pagar ${formatMoney(sol.montoCotizado)} a ${escapeHtml(sol.proveedor)}.`
                : 'El pedido no está marcado como conforme; el pago está bloqueado.'
            }</span>
          </div>
          <div class="form-group">
            <label for="finFactura">Número de factura <span class="req">*</span></label>
            <input type="text" id="finFactura" placeholder="Ej. FAC-001-002-0005190" ${conforme ? '' : 'disabled'} />
            <span class="field-error" id="errFac"></span>
          </div>
          <div class="action-btn-row">
            <button type="button" class="btn btn-success" id="btnPagar" ${conforme ? '' : 'disabled'}>Registrar factura y pagar</button>
          </div>
        `;

        const btnPagar = document.getElementById('btnPagar');
        if (btnPagar && conforme) {
          btnPagar.addEventListener('click', () => {
            const factura = document.getElementById('finFactura').value.trim();
            if (!factura) {
              document.getElementById('errFac').textContent = 'Ingresa el número de factura para registrar el pago.';
              return;
            }
            sol.factura = factura;
            sol.pagada = true;
            sol.estado = ESTADOS.PAGADA;
            registrarEvento(
              sol,
              'Pago registrado',
              `Factura ${factura} pagada por ${formatMoney(sol.montoCotizado)} a ${sol.proveedor} (R5 verificado).`,
              sol.estado
            );
            finalizarAccion(sol, `Pago registrado para ${sol.id}. Listo para entrega de Bodega.`, 'success');
          });
        }
        break;
      }

      /* ---------------- PASO 9: BODEGA ENTREGA Y DESCUENTA STOCK ---------------- */
      case ESTADOS.PAGADA:
      case ESTADOS.LISTA_ENTREGA: {
        const alcanzaEntrega = stockActual >= sol.cantidad;
        const origen = sol.estado === ESTADOS.LISTA_ENTREGA ? 'stock existente (sin compra)' : 'compra pagada e ingresada';

        panel.innerHTML = `
          <div class="metric-compare">
            <div class="metric-compare-box">
              <span>Stock actual</span>
              <strong class="${alcanzaEntrega ? 'text-success' : 'text-danger'}">${stockActual} ${escapeHtml(art ? art.unidad : '')}</strong>
            </div>
            <div class="metric-compare-box">
              <span>A descontar</span>
              <strong>${sol.cantidad} ${escapeHtml(art ? art.unidad : '')}</strong>
            </div>
            <div class="metric-compare-box">
              <span>Stock final</span>
              <strong>${Math.max(0, stockActual - sol.cantidad)} ${escapeHtml(art ? art.unidad : '')}</strong>
            </div>
          </div>
          <div class="alert-box ${alcanzaEntrega ? 'alert-info' : 'alert-danger'}" style="margin:0;">
            <span>Origen: <strong>${origen}</strong>. ${
              alcanzaEntrega
                ? 'Al confirmar la entrega se descontará automáticamente del inventario.'
                : 'Stock insuficiente en este momento para descontar la entrega. Verifica el inventario.'
            }</span>
          </div>
          <div class="action-btn-row">
            <button type="button" class="btn btn-success" id="btnEntregarFinal" ${alcanzaEntrega ? '' : 'disabled'}>
              Entregar suministros y descontar stock
            </button>
          </div>
        `;

        const btnEntregar = document.getElementById('btnEntregarFinal');
        if (btnEntregar && alcanzaEntrega) {
          btnEntregar.addEventListener('click', () => {
            const freshArt = getArticulo(sol.articuloId);
            if (!freshArt || freshArt.stock < sol.cantidad) {
              mostrarToast('No hay stock suficiente para completar la entrega.', 'error');
              renderizarDrawer(sol);
              return;
            }
            freshArt.stock -= sol.cantidad;
            sol.estado = ESTADOS.ENTREGADA;
            registrarEvento(
              sol,
              'Suministros entregados',
              `Entregados ${sol.cantidad} ${freshArt.unidad} y descontados del inventario (nuevo stock: ${freshArt.stock}).`,
              sol.estado
            );
            finalizarAccion(sol, `${sol.id} entregada. Stock descontado (-${sol.cantidad}).`, 'success');
          });
        }
        break;
      }

      /* ---------------- PASO 10: SOLICITANTE CONFIRMA RECEPCIÓN ---------------- */
      case ESTADOS.ENTREGADA: {
        panel.innerHTML = `
          <div class="alert-box alert-success" style="margin:0;">
            <span>Bodega ya entregó los suministros. Confirma la recepción para cerrar definitivamente la solicitud.</span>
          </div>
          <div class="form-group">
            <label for="cierreObs">Comentario de cierre (opcional)</label>
            <input type="text" id="cierreObs" placeholder="Ej. Recibido completo y en buen estado." />
          </div>
          <div class="action-btn-row">
            <button type="button" class="btn btn-primary" id="btnConfirmarRecepcion">Confirmar recepción y cerrar</button>
          </div>
        `;

        document.getElementById('btnConfirmarRecepcion').addEventListener('click', () => {
          const obs = document.getElementById('cierreObs').value.trim();
          sol.estado = ESTADOS.CERRADA;
          registrarEvento(
            sol,
            'Recepción confirmada',
            obs || 'El departamento solicitante confirmó la recepción conforme. Solicitud cerrada.',
            sol.estado
          );
          finalizarAccion(sol, `¡${sol.id} cerrada exitosamente!`, 'success');
        });
        break;
      }

      default:
        panel.innerHTML = `<p class="muted">No hay acciones configuradas para este estado.</p>`;
    }
  }

  function obtenerEtiquetasAccionPorEstado(estado) {
    switch (estado) {
      case ESTADOS.ENVIADA:
        return ['Aprobar y enviar a Bodega', 'Devolver para corrección', 'Rechazar solicitud'];
      case ESTADOS.EN_CORRECCION:
        return ['Corregir y reenviar'];
      case ESTADOS.EN_REVISION_BODEGA:
        return ['Entregar de stock', 'Enviar a Compras'];
      case ESTADOS.EN_COTIZACION:
        return ['Registrar cotización'];
      case ESTADOS.EN_VERIFICACION_PRESUPUESTO:
        return ['Autorizar presupuesto', 'Cancelar solicitud'];
      case ESTADOS.PRESUPUESTO_AUTORIZADO:
        return ['Emitir orden de compra'];
      case ESTADOS.ORDEN_EMITIDA:
        return ['Registrar llegada del pedido'];
      case ESTADOS.PEDIDO_RECIBIDO:
        return ['Registrar ingreso (conforme)', 'Reportar no conformidad (Devuelto)'];
      case ESTADOS.DEVUELTO:
        return ['Registrar devolución y solicitar reposición'];
      case ESTADOS.INGRESADO:
        return ['Registrar factura y pagar'];
      case ESTADOS.PAGADA:
      case ESTADOS.LISTA_ENTREGA:
        return ['Entregar suministros y descontar stock'];
      case ESTADOS.ENTREGADA:
        return ['Confirmar recepción y cerrar'];
      default:
        return [];
    }
  }

  function finalizarAccion(sol, toastMsg, toastType) {
    guardarEstado();
    renderizarTodo();
    renderizarDrawer(sol);
    mostrarToast(toastMsg, toastType);
  }

  // Arrancar la aplicación cuando el DOM esté listo
  document.addEventListener('DOMContentLoaded', init);
})();
