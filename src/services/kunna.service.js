// Servicio de adquisición: pide datos a la API de KUNNA y construye
// el vector de 7 features en el orden acordado en el contrato:
// [consumo_t, consumo_t-1, consumo_t-2, hora, dia_semana, mes, dia_mes]

const KUNNA_URL = process.env.KUNNA_URL;
const KUNNA_TOKEN = process.env.KUNNA_TOKEN;
const DEVICE_ID = process.env.KUNNA_DEVICE_ID || '6339566';
const MAGNITUDE = process.env.KUNNA_MAGNITUDE || 'electricityfacility';
const TIMEOUT_MS = Number(process.env.KUNNA_TIMEOUT_MS || 10000);
// Ventana hacia atrás que se consulta (por defecto 3 días)
const LOOKBACK_HOURS = Number(process.env.KUNNA_LOOKBACK_HOURS || 72);
const TIMEZONE = 'Europe/Madrid';

function crearError(mensaje, code) {
    const error = new Error(mensaje);
    error.code = code;
    return error;
}

// TODO 1: Obtener los datos desde KUNNA.
async function fetchKunna() {

    if (!KUNNA_URL || !KUNNA_TOKEN) {
        throw crearError('Faltan KUNNA_URL o KUNNA_TOKEN en el .env', 'CONFIG_ERROR');
    }

    // Si no se fija un rango en el .env, se piden las últimas LOOKBACK_HOURS horas
    const end = process.env.TIME_END ? new Date(process.env.TIME_END) : new Date();
    const start = process.env.TIME_START
        ? new Date(process.env.TIME_START)
        : new Date(end.getTime() - LOOKBACK_HOURS * 3600 * 1000);

    const body = {
        time_range: {
            start: start.toISOString(),
            end: end.toISOString()
        },
        filters: [
            { field: 'magnitude', values: [MAGNITUDE] },
            { field: 'device_id', values: [DEVICE_ID] }
        ],
        options: { limit: 4000 }
    };

    let response;
    try {
        response = await fetch(KUNNA_URL, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'x-token-open-api': KUNNA_TOKEN
            },
            body: JSON.stringify(body),
            signal: AbortSignal.timeout(TIMEOUT_MS)
        });
    } catch (err) {
        if (err.name === 'TimeoutError' || err.name === 'AbortError') {
            throw crearError('KUNNA no responde a tiempo', 'UPSTREAM_TIMEOUT');
        }
        throw crearError(`No se pudo conectar con KUNNA: ${err.message}`, 'UPSTREAM_ERROR');
    }

    if (!response.ok) {
        throw crearError(`KUNNA respondió HTTP ${response.status}`, 'UPSTREAM_ERROR');
    }

    let json;
    try {
        json = await response.json();
    } catch {
        throw crearError('KUNNA devolvió una respuesta que no es JSON', 'UPSTREAM_ERROR');
    }

    const records = json?.data?.records;
    if (!Array.isArray(records)) {
        throw crearError('Respuesta de KUNNA inválida (falta data.records)', 'UPSTREAM_ERROR');
    }

    return records;
}

// Partes de fecha en hora local de España (la hora del edificio)
function partesFecha(fecha) {
    const partes = Object.fromEntries(
        new Intl.DateTimeFormat('en-GB', {
            timeZone: TIMEZONE,
            hour: 'numeric', hourCycle: 'h23',
            weekday: 'short', month: 'numeric', day: 'numeric'
        }).formatToParts(fecha).map(p => [p.type, p.value])
    );

    // dia_semana: lunes = 0 ... domingo = 6 (como pandas dayofweek)
    const dias = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

    return {
        hora: Number(partes.hour),
        dia_semana: dias.indexOf(partes.weekday),
        mes: Number(partes.month),
        dia_mes: Number(partes.day)
    };
}

async function getFeatures() {

    const records = await fetchKunna();

    // TODO 2: Procesar los datos recibidos.
    // Nos quedamos con registros válidos y los ordenamos del más reciente al más antiguo
    const medidas = records
        .map(r => ({
            fecha: new Date(r.timestamp ?? r.time ?? r.ts),
            valor: Number(r.value)
        }))
        .filter(m => !Number.isNaN(m.fecha.getTime()) && Number.isFinite(m.valor))
        .sort((a, b) => b.fecha - a.fecha);

    if (medidas.length < 3) {
        throw crearError(
            `KUNNA devolvió ${medidas.length} medidas válidas; se necesitan al menos 3`,
            'UPSTREAM_ERROR'
        );
    }

    // TODO 3: Construir el vector de siete features.
    const [t, t1, t2] = medidas;
    const { hora, dia_semana, mes, dia_mes } = partesFecha(t.fecha);

    const features = [
        t.valor,     // consumo_t
        t1.valor,    // consumo_t-1
        t2.valor,    // consumo_t-2
        hora,
        dia_semana,
        mes,
        dia_mes
    ];

    // TODO 4: Devolver el vector.
    return {
        features,
        measuredAt: t.fecha
    };
}

module.exports = {
    getFeatures
};
