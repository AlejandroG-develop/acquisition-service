const KUNNA_URL = process.env.KUNNA_URL;
const TOKEN = process.env.TOKEN;

// Identificador del contador
const ALIAS = process.env.KUNNA_ALIAS;

const MAGNITUDE = 'electricityfacility';
const METRIC = 'kWh';

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * targetDate: si son más de las 23 predecimos mañana, si no predecimos hoy.
 *   i.   Buscar target date
 *   ii.  time_end = target date - 1 (final exclusivo: medianoche del día objetivo)
 *   iii. time_start = time_end - 3
 */
function getTimeRange() {

    const now = new Date();

    // i. Buscar target date (día local, a las 00:00 UTC)
    const predictionDate = new Date(Date.UTC(
        now.getFullYear(),
        now.getMonth(),
        now.getDate()
    ));

    if (now.getHours() >= 23) {
        predictionDate.setUTCDate(predictionDate.getUTCDate() + 1);
    }

    // ii. El último día que se pide es el anterior al objetivo
    const end = new Date(predictionDate);

    // iii. Tres días hacia atrás
    const start = new Date(end.getTime() - 3 * DAY_MS);

    return {
        start,
        end,
        predictionDate
    };
}

/**
 * Llama a Kunna con un rango [timeStart, timeEnd]
 * y devuelve la respuesta JSON.
 */
async function fetchKunna(timeStart, timeEnd) {

    const url = KUNNA_URL;

    const headers = {
        'Content-Type': 'application/json',
        'x-token-open-api': TOKEN
    };

    // Mismo body que en la colección de Postman (agregación diaria)
    const body = {
        time_range: {
            start: timeStart.toISOString(),
            end: timeEnd.toISOString()
        },
        aggregation: {
            operations: 'sum',
            interval_minutes: 1440,
            group_by: 'device_id'
        },
        filters: [
            { field: 'device_id', values: [ALIAS] }
        ],
        export_format: 'json'
    };

    let response;

    try {
        response = await fetch(url, {
            method: 'POST',
            headers: headers,
            body: JSON.stringify(body)
        });
    } catch (err) {
        console.error(err);
        const error = new Error('KUNNA_UNREACHABLE');
        error.code = 'UPSTREAM_ERROR';
        throw error;
    }

    if (!response.ok) {
        const error = new Error(`KUNNA_BAD_STATUS:${response.status}`);
        error.code = 'UPSTREAM_ERROR';
        throw error;
    }

    const json = await response.json();

    const records = json?.data?.records;

    if (!Array.isArray(records)) {
        const error = new Error('KUNNA_INVALID_RESULT');
        error.code = 'UPSTREAM_ERROR';
        throw error;
    }

    return json;
}

/**
 * Transforma la respuesta de Kunna en una lista de medidas
 * ordenadas del día más reciente al más antiguo.
 */
function processMeasurements(data) {

    // Extraer los registros de la respuesta.
    const records = data.data.records;

    // Transformar los registros (solo el consumo eléctrico).
    const measurements = records
        .filter(record => record.magnitude === MAGNITUDE)
        .map(record => ({
            timestamp: new Date(record.timestamp),
            consumption: Number(record.value)
        }));

    // Ordenar cronológicamente, del más reciente al más antiguo.
    measurements.sort((a, b) => b.timestamp - a.timestamp);

    // Validar que tenemos los tres días necesarios.
    if (measurements.length < 3) {
        const error = new Error(
            `KUNNA devolvió ${measurements.length} medidas; se necesitan 3`
        );
        error.code = 'UPSTREAM_ERROR';
        throw error;
    }

    // Devolver las medidas procesadas.
    return measurements.slice(0, 3);
}

/**
 * Construye el vector en el orden del contrato:
 * [consumo_t, consumo_t-1, consumo_t-2, hora, dia_semana, mes, dia_mes]
 */
function buildFeatures(measurements, predictionDate) {

    const consumo_t = measurements[0].consumption;
    const consumo_t_1 = measurements[1].consumption;
    const consumo_t_2 = measurements[2].consumption;

    // Ojo: JavaScript y Python/Pandas no numeran igual
    const hora = predictionDate.getUTCHours();                 // 0–23 en ambos
    const dia_semana = (predictionDate.getUTCDay() + 6) % 7;   // JS domingo=0 -> Pandas lunes=0
    const mes = predictionDate.getUTCMonth() + 1;              // JS 0–11 -> Pandas 1–12
    const dia_mes = predictionDate.getUTCDate();               // 1–31 en ambos

    return [
        consumo_t,
        consumo_t_1,
        consumo_t_2,
        hora,
        dia_semana,
        mes,
        dia_mes
    ];
}

async function acquireSample() {

    const timeRange = getTimeRange();

    // TODO 1: Obtener los datos desde KUNNA.
    const data = await fetchKunna(timeRange.start, timeRange.end);

    // TODO 2: Procesar los datos recibidos.
    const measurements = processMeasurements(data);

    // TODO 3: Construir el vector de siete features.
    const features = buildFeatures(
        measurements,
        timeRange.predictionDate
    );

    // TODO 4: Devolver la muestra completa.
    return {
        source: 'KUNNA',
        deviceId: process.env.KUNNA_ALIAS,
        magnitude: MAGNITUDE,
        metric: METRIC,
        timeStart: timeRange.start,
        timeEnd: timeRange.end,
        predictionDate: timeRange.predictionDate,
        measurements: measurements,
        features: features,
        featureCount: features.length
    };
}

module.exports = {
    acquireSample
};
