const metrics = [
  ["PT1000", "Nhiệt độ nước", "water_temp_c", "°C"],
  ["pH BNC", "Độ pH", "ph", ""],
  ["Mô phỏng", "Oxy hòa tan (DO)", "sim_do_mg_l", "mg/L"],
  ["Cảm biến quang", "Độ đục", "turbidity_ntu", "NTU"],
  ["EC/TDS", "Độ dẫn điện", "ec_ms_cm", "mS/cm"],
  ["SHT31", "Độ ẩm không khí", "air_humidity_pct", "%"],
];
const overviewLabels = {
  water_temp_c: ["thermometer", "Nhiệt độ nước"],
  ph: ["flask", "pH"],
  turbidity_ntu: ["particles", "Độ đục"],
  ec_ms_cm: ["water", "Độ dẫn EC"],
  air_humidity_pct: ["water", "Độ ẩm"],
};
const overviewMetrics = metrics.filter(([, , key]) => key in overviewLabels);
// Illustrative display ranges for the demo.
const overviewRanges = {
  water_temp_c: [25, 30],
  ph: [6.5, 8.5],
  turbidity_ntu: [5, 30],
  ec_ms_cm: [.5, 1.5],
  air_humidity_pct: [60, 85],
};
const lowOxygenThreshold = 4.5;
const metricColors = {
  water_temp_c: "#64eaf6",
  ph: "#d2b2ff",
  sim_do_mg_l: "#92f49d",
  turbidity_ntu: "#ffdb79",
  ec_ms_cm: "#70ddff",
  air_humidity_pct: "#67ecd5",
};
const format = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 });
const date = new Intl.DateTimeFormat("vi-VN", { dateStyle: "short", timeStyle: "medium", timeZone: "Asia/Ho_Chi_Minh" });
const clockDate = new Intl.DateTimeFormat("vi-VN", {
  weekday: "long", day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Ho_Chi_Minh",
});
const clockTime = new Intl.DateTimeFormat("vi-VN", {timeStyle: "medium", timeZone: "Asia/Ho_Chi_Minh"});
const byId = id => document.getElementById(id);
const metric = byId("metric");
const canvas = byId("chart");
let samples = [];

function element(tag, content, className) {
  const node = document.createElement(tag);
  node.textContent = content;
  if (className) node.className = className;
  return node;
}

function metricIcon(name) {
  const svgNamespace = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(svgNamespace, "svg");
  const use = document.createElementNS(svgNamespace, "use");
  svg.setAttribute("class", "icon");
  svg.setAttribute("aria-hidden", "true");
  use.setAttribute("href", "#icon-" + name);
  svg.append(use);
  return svg;
}

function value(sample, key, unit = "") {
  if (!Number.isFinite(sample?.[key])) return "—";
  return [format.format(sample[key]), unit].filter(Boolean).join(" ");
}

function moment(timestamp) {
  const time = Date.parse(timestamp);
  return Number.isFinite(time) ? date.format(time) : "—";
}

function simulatedDo(timestamp) {
  const minutes = timestamp / 60000;
  return 5.2 + .95 * Math.sin(minutes * Math.PI / 48)
    + .25 * Math.sin(minutes * Math.PI / 11);
}

function drawForecastTrend(timestamp) {
  const chart = byId("forecast-chart");
  const {width, height} = chart.getBoundingClientRect();
  if (width < 60 || height < 40 || !Number.isFinite(timestamp)) return;
  const density = window.devicePixelRatio || 1;
  chart.width = width * density;
  chart.height = height * density;
  const ctx = chart.getContext("2d");
  ctx.scale(density, density);
  ctx.font = "600 10px system-ui";
  const left = 24, right = width - 8, top = 8, bottom = height - 17;
  const minutes = [-60, -45, -30, -15, 0];
  const readings = minutes.map(minute => simulatedDo(timestamp + minute * 60000));
  const step = height >= 96 ? .5 : 1;
  const low = Math.floor((Math.min(...readings) - .15) / step) * step;
  const high = Math.ceil((Math.max(...readings) + .15) / step) * step;
  const yFor = reading => bottom - (reading - low) / (high - low) * (bottom - top);
  ctx.fillStyle = "#d7eff2";
  ctx.strokeStyle = "#4b89954d";
  ctx.textAlign = "right";
  for (let level = low; level <= high; level += step) {
    const y = yFor(level);
    ctx.fillText(format.format(level), left - 4, y + 3);
    ctx.beginPath();
    ctx.moveTo(left, y);
    ctx.lineTo(right, y);
    ctx.stroke();
  }
  const points = readings.map((reading, index) => [
    left + (right - left) * index / (minutes.length - 1),
    yFor(reading),
  ]);
  for (const [index, [x]] of points.entries()) {
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x, bottom);
    ctx.stroke();
    if (width < 155 && index % 2 !== 0) continue;
    ctx.textAlign = "center";
    ctx.fillText(minutes[index] + "p", x, height - 2);
  }
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (const point of points.slice(1)) ctx.lineTo(...point);
  ctx.lineTo(right, bottom);
  ctx.lineTo(left, bottom);
  ctx.closePath();
  const fill = ctx.createLinearGradient(0, top, 0, bottom);
  fill.addColorStop(0, "#6ce8f56b");
  fill.addColorStop(1, "#6ce8f500");
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = "#83e8f4";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  for (const point of points.slice(1)) ctx.lineTo(...point);
  ctx.stroke();
  ctx.fillStyle = "#a7f2f7";
  for (const [x, y] of points) {
    ctx.beginPath();
    ctx.arc(x, y, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

const demoStartedAt = performance.now();

function renderForecast(latest) {
  const sampleTime = Date.parse(latest?.timestamp);
  // Start the no-data demo at a phase with medium oxygen risk.
  const demoMinutes = 24 + Math.floor((performance.now() - demoStartedAt) / 2000);
  const demoTimestamp = demoMinutes * 60000;
  const timestamp = Number.isFinite(sampleTime) ? sampleTime : demoTimestamp;
  const current = simulatedDo(timestamp);
  const future = simulatedDo(timestamp + 30 * 60000);
  const change = future - current;
  const level = future < lowOxygenThreshold ? "high" : future < 5 ? "medium" : "low";
  const riskLabel = {high: "Cao", medium: "Trung bình", low: "Thấp"}[level];
  byId("forecast-do").textContent = format.format(future) + " mg/L";
  for (const id of ["forecast-risk", "forecast-risk-summary"]) {
    const risk = byId(id);
    risk.textContent = riskLabel;
    risk.dataset.level = level;
  }
  const quality = byId("forecast-quality");
  quality.textContent = level === "low" ? "Ổn định" : "Cần theo dõi";
  quality.dataset.level = level === "low" ? "low" : "medium";
  const needle = byId("forecast-needle");
  needle.style.setProperty("--needle", {high: "58deg", medium: "-8deg", low: "-58deg"}[level]);
  needle.hidden = false;
  byId("forecast-trend").textContent = Math.abs(change) < .15 ? "DO ổn định" : change < 0 ? "DO giảm" : "DO tăng";
  byId("demo-alert").classList.toggle("warning", level === "high");
  byId("demo-alert-text").textContent = level === "high"
    ? "Chuẩn bị sục khí trong kịch bản."
    : level === "medium" ? "Sẵn sàng sục khí trong kịch bản." : "Tiếp tục theo dõi DO.";
  if (autoDevices.getAttribute("aria-pressed") === "true") {
    const active = level === "high";
    for (const button of deviceButtons) setDevice(button, active);
  }
  drawForecastTrend(timestamp);
}

for (const [, label, key, unit] of metrics) {
  metric.add(new Option(unit ? label + " (" + unit + ")" : label, key));
}
for (const label of ["Thời gian (UTC+7)", ...metrics.map(([, name, , unit]) => unit ? name + " (" + unit + ")" : name)]) {
  byId("head").append(element("th", label));
}

function draw() {
  const key = metric.value;
  const [, label, , unit] = metrics.find(item => item[2] === key);
  const end = Date.now();
  const duration = 5 * 60 * 1000;
  const start = end - duration;
  const points = samples.map(sample => [Date.parse(sample.timestamp), sample[key]])
    .filter(([time, reading]) => time >= start && time <= end && Number.isFinite(reading))
    .sort(([leftTime], [rightTime]) => leftTime - rightTime);
  const { width, height } = canvas.getBoundingClientRect();
  if (!width || !height) return;
  const scale = window.devicePixelRatio || 1;
  canvas.width = width * scale;
  canvas.height = height * scale;
  const context = canvas.getContext("2d");
  context.scale(scale, scale);
  context.font = "12px system-ui";
  context.fillStyle = "#b6d8db";
  const valueTitle = unit ? "Giá trị (" + unit + ")" : "Giá trị";
  canvas.setAttribute("aria-label", label + " · " + valueTitle + " theo thời gian (UTC+7) · " + points.length + " mẫu");
  // Show the upper demo limit, or the lower limit for dissolved oxygen.
  const threshold = key === "sim_do_mg_l" ? lowOxygenThreshold : overviewRanges[key]?.[1];
  const thresholdLabel = threshold === undefined ? ""
    : ["Ngưỡng " + (key === "sim_do_mg_l" ? "dưới" : "trên") + " (demo):", format.format(threshold), unit]
      .filter(Boolean).join(" ");
  if (thresholdLabel) canvas.setAttribute("aria-label", canvas.getAttribute("aria-label") + " · " + thresholdLabel);
  const readings = points.map(point => point[1]);
  if (threshold !== undefined) readings.push(threshold);
  const minimum = readings.length ? Math.min(...readings) : 0;
  const maximum = readings.length ? Math.max(...readings) : 1;
  const padding = (maximum - minimum) * .1 || Math.max(Math.abs(maximum) * .05, .01);
  const low = minimum - padding;
  const high = maximum + padding;
  const left = 76, right = width - 12, top = 15, bottom = height - 54;
  const xFor = time => left + (time - start) * (right - left) / duration;
  const yFor = reading => bottom - (reading - low) / (high - low) * (bottom - top);
  context.textAlign = "right";
  for (let index = 0; index <= 4; index++) {
    const y = top + (bottom - top) * index / 4;
    context.strokeStyle = "#37666e";
    context.beginPath();
    context.moveTo(left, y);
    context.lineTo(right, y);
    context.stroke();
    if (readings.length) context.fillText(format.format(high - (high - low) * index / 4), left - 8, y + 4);
  }

  const crossesMidnight = clockDate.format(start) !== clockDate.format(start + duration);
  const tickLabel = time => crossesMidnight ? moment(time) : clockTime.format(time);
  const tickSpacing = crossesMidnight ? 170 : 83;
  const intervals = [5, 2, 1].find(count => (right - left) / count >= tickSpacing) ?? 1;
  const times = Array.from({length: intervals + 1}, (_, index) => start + duration * index / intervals);
  for (const [index, time] of times.entries()) {
    const x = xFor(time);
    context.strokeStyle = "#37666e";
    context.beginPath();
    context.moveTo(x, top);
    context.lineTo(x, bottom + 4);
    context.stroke();
    context.textAlign = index === 0 ? "left" : index === intervals ? "right" : "center";
    context.fillText(tickLabel(time), x, bottom + 20);
  }

  context.strokeStyle = "#72a4ae";
  context.beginPath();
  context.moveTo(left, top);
  context.lineTo(left, bottom);
  context.lineTo(right, bottom);
  context.stroke();

  if (thresholdLabel) {
    const y = yFor(threshold);
    context.save();
    context.strokeStyle = context.fillStyle = "#ff626b";
    context.setLineDash([6, 4]);
    context.beginPath();
    context.moveTo(left, y);
    context.lineTo(right, y);
    context.stroke();
    context.textAlign = "right";
    context.fillText(thresholdLabel, right - 4, y - 6);
    context.restore();
  }

  if (points.length) {
    const coordinates = points.map(([time, reading]) => [
      xFor(time),
      yFor(reading),
    ]);
    context.strokeStyle = metricColors[key];
    context.lineWidth = 2;
    context.beginPath();
    coordinates.forEach(([x, y], index) => index ? context.lineTo(x, y) : context.moveTo(x, y));
    context.stroke();
    context.fillStyle = metricColors[key];
    const [x, y] = coordinates.at(-1);
    context.beginPath();
    context.arc(x, y, 4, 0, 2 * Math.PI);
    context.fill();
  } else {
    context.fillStyle = "#b6d8db";
    context.textAlign = "center";
    context.fillText("Chưa có mẫu trong 5 phút gần nhất", (left + right) / 2, (top + bottom) / 2);
  }
  context.fillStyle = "#e1f7f6";
  context.font = "600 12px system-ui";
  context.textAlign = "center";
  context.fillText("Thời gian lấy mẫu (UTC+7)", (left + right) / 2, height - 8);
  context.save();
  context.translate(13, (top + bottom) / 2);
  context.rotate(-Math.PI / 2);
  context.fillText(valueTitle, 0, 0);
  context.restore();
}

function metricTrend(key) {
  const values = samples.slice(-24).map(sample => sample[key]).filter(Number.isFinite);
  if (values.length < 2) return null;

  const graph = element("canvas", "", "card-trend");
  graph.width = 160;
  graph.height = 24;
  graph.setAttribute("aria-hidden", "true");
  return {graph, values};
}

function drawMetricTrend({graph, values}) {
  const ctx = graph.getContext("2d");
  const low = Math.min(...values);
  const range = Math.max(...values) - low;
  ctx.strokeStyle = getComputedStyle(graph).color;
  ctx.lineWidth = 2.2;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.beginPath();
  values.forEach((reading, index) => {
    const x = 1 + index * (graph.width - 2) / (values.length - 1);
    const y = range ? 21 - (reading - low) * 18 / range : 12;
    if (index === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.stroke();
}

function render() {
  const latest = samples.at(-1);
  byId("measurement-source").textContent = "Bản demo";
  renderForecast(latest);
  const trends = [];
  const focusedKey = document.activeElement?.dataset.chartKey;
  let focusedChartButton;
  byId("cards").replaceChildren(...overviewMetrics.map(([, label, key, unit]) => {
    const card = element("article", "", "card");
    card.dataset.metric = key;
    card.style.setProperty("--metric-accent", metricColors[key]);
    const [icon, title] = overviewLabels[key];
    const heading = element("h2", "", "metric-heading");
    heading.append(metricIcon(icon), element("span", title));
    const reading = element("p", value(latest, key), "value");
    if (unit && Number.isFinite(latest?.[key])) reading.append(" ", element("span", unit, "metric-unit"));
    card.append(heading, reading);
    const range = overviewRanges[key].map(bound => format.format(bound)).join("–");
    let details = [range, unit].filter(Boolean).join(" ");
    const trend = key === "water_temp_c" ? metricTrend(key) : null;
    if (trend) {
      card.append(trend.graph);
      trends.push(trend);
      details = trend.values.length + " mẫu · " + format.format(Math.min(...trend.values))
        + " – " + format.format(Math.max(...trend.values));
    }
    const chartButton = element("button", "", "card-chart-button");
    chartButton.type = "button";
    chartButton.dataset.chartKey = key;
    chartButton.setAttribute("aria-label", "Xem biểu đồ " + label);
    card.append(element("p", details, "details"), chartButton);
    if (key === focusedKey) focusedChartButton = chartButton;
    return card;
  }));
  focusedChartButton?.focus({preventScroll: true});
  trends.forEach(drawMetricTrend);
  byId("rows").replaceChildren(...samples.slice(-8).reverse().map(sample => {
    const row = element("tr", "");
    row.append(element("td", moment(sample.timestamp)), ...metrics.map(([, , key]) => element("td", value(sample, key))));
    return row;
  }));
  draw();
}

const gpsMap = byId("gps-map");
const mapFrame = gpsMap.parentElement;
const pond = [
  {
    "lat": 10.74992,
    "lon": 106.64946
  },
  {
    "lat": 10.74979,
    "lon": 106.64955
  },
  {
    "lat": 10.74973,
    "lon": 106.64976
  },
  {
    "lat": 10.74983,
    "lon": 106.64994
  },
  {
    "lat": 10.74972,
    "lon": 106.65014
  },
  {
    "lat": 10.74976,
    "lon": 106.65033
  },
  {
    "lat": 10.74989,
    "lon": 106.65053
  },
  {
    "lat": 10.75006,
    "lon": 106.65048
  },
  {
    "lat": 10.75017,
    "lon": 106.65028
  },
  {
    "lat": 10.75031,
    "lon": 106.65019
  },
  {
    "lat": 10.75033,
    "lon": 106.64997
  },
  {
    "lat": 10.75021,
    "lon": 106.64979
  },
  {
    "lat": 10.75024,
    "lon": 106.64961
  },
  {
    "lat": 10.7501,
    "lon": 106.64949
  }
];
const fixes = previewTrack(pond);
const compass = null;
const compassAxes = {x: "#92deff", y: "#a1ef8f", z: "#ffc782"};

function currentHeading() {
  if (!Number.isFinite(compass?.heading_deg) ||
      !(Math.abs(Date.now() - Date.parse(compass.timestamp)) < 5000)) return null;
  return compass.heading_deg;
}

function projectMagneticField(sample, axes) {
  const keys = Object.keys(axes);
  if (!keys.every(axis => Number.isFinite(sample?.[axis]))) return null;
  const magnitude = Math.hypot(...keys.map(axis => sample[axis]));
  if (magnitude === 0) return null;
  return keys.reduce(([x, y], axis) => [
    x + axes[axis][0] * sample[axis] / magnitude,
    y + axes[axis][1] * sample[axis] / magnitude,
  ], [0, 0]);
}

function drawMagneticVector(ctx, [dx, dy]) {
  const distance = Math.hypot(dx, dy);
  ctx.strokeStyle = "#ecd1ff";
  ctx.fillStyle = "#ecd1ff";
  ctx.lineWidth = 3;
  if (distance < 8) {
    ctx.beginPath();
    ctx.arc(dx, dy, 3, 0, Math.PI * 2);
    ctx.stroke();
    return;
  }
  const ux = dx / distance, uy = dy / distance;
  ctx.setLineDash([3, 3]);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(dx, dy);
  ctx.strokeStyle = "#19152e";
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.strokeStyle = "#ecd1ff";
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.moveTo(dx, dy);
  ctx.lineTo(dx - 7 * ux + 4 * uy, dy - 7 * uy - 4 * ux);
  ctx.lineTo(dx - 7 * ux - 4 * uy, dy - 7 * uy + 4 * ux);
  ctx.closePath();
  ctx.fill();
}

function drawSphereGrid(ctx, radius, angle, viewSin) {
  const viewCos = Math.sqrt(1 - viewSin ** 2);
  const step = Math.PI / 6;
  const circles = [];
  const project = (latitude, longitude) => {
    const north = Math.cos(latitude) * Math.cos(longitude + angle);
    const up = Math.sin(latitude);
    return [
      radius * Math.cos(latitude) * Math.sin(longitude + angle),
      -radius * (north * viewSin + up * viewCos),
      up * viewSin - north * viewCos,
    ];
  };
  for (let index = -2; index <= 2; index++) {
    circles.push({point: t => project(index * step, t), accent: index === 0});
  }
  for (let index = 0; index < 12; index++) {
    circles.push({point: t => project(t - Math.PI / 2, index * step), accent: index === 0});
  }
  for (const front of [false, true]) {
    ctx.setLineDash(front ? [] : [2, 3]);
    for (let index = 0; index < circles.length; index++) {
      const {point, accent} = circles[index];
      const span = index < 5 ? 2 * Math.PI : Math.PI;
      ctx.beginPath();
      let visible = false;
      for (let sample = 0; sample <= 48; sample++) {
        const [x, y, depth] = point(sample * span / 48);
        const show = (depth >= 0) === front;
        if (show) {
          if (visible) ctx.lineTo(x, y);
          else ctx.moveTo(x, y);
        }
        visible = show;
      }
      ctx.strokeStyle = front ? (accent ? "#a8e7f2cb" : "#6ab7ce85") : "#75bcd344";
      ctx.lineWidth = accent && front ? 1.4 : 1;
      ctx.stroke();
    }
  }
}

function drawCompassAxes(ctx, x, y, markerRadius, heading, sample) {
  const angle = (heading ?? 0) * Math.PI / 180;
  const viewSin = .62;
  const length = 52;
  // Keep Z vertical while projecting the horizontal XY axes.
  const horizontal = direction => [
    length * Math.sin(direction),
    -length * viewSin * Math.cos(direction),
  ];
  const vectors = {
    x: horizontal(angle),
    y: horizontal(angle - Math.PI / 2),
    z: [0, -43],
  };

  ctx.save();
  ctx.translate(x, y);
  const radius = 70;
  ctx.scale(markerRadius / radius, markerRadius / radius);
  const shell = ctx.createRadialGradient(-24, -30, 3, 0, 0, radius);
  shell.addColorStop(0, "#155d77");
  shell.addColorStop(.47, "#0e3957");
  shell.addColorStop(.82, "#112947");
  shell.addColorStop(1, "#091d34");
  ctx.save();
  ctx.shadowColor = "#041017";
  ctx.shadowBlur = 10;
  ctx.shadowOffsetY = 4;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fillStyle = shell;
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = "#b3eefc";
  ctx.lineWidth = 1.8;
  ctx.stroke();

  drawSphereGrid(ctx, radius, angle, viewSin);

  if (heading === null) {
    ctx.restore();
    return;
  }

  ctx.font = "bold 13px system-ui";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  for (const axis of ["x", "y"]) {
    const [dx, dy] = vectors[axis];
    const distance = Math.hypot(dx, dy);
    const ux = dx / distance, uy = dy / distance;
    ctx.strokeStyle = compassAxes[axis];
    ctx.fillStyle = compassAxes[axis];
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(dx, dy);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(dx, dy);
    ctx.lineTo(dx - 8 * ux + 4 * uy, dy - 8 * uy - 4 * ux);
    ctx.lineTo(dx - 8 * ux - 4 * uy, dy - 8 * uy + 4 * ux);
    ctx.closePath();
    ctx.fill();

    const labelX = dx + 9 * ux, labelY = dy + 9 * uy;
    ctx.strokeStyle = "#102b30";
    ctx.lineWidth = 3;
    ctx.strokeText(axis.toUpperCase(), labelX, labelY);
    ctx.fillText(axis.toUpperCase(), labelX, labelY);
  }
  drawMagneticVector(ctx, projectMagneticField(sample, vectors) ?? vectors.z);
  ctx.beginPath();
  ctx.arc(0, 0, 3, 0, Math.PI * 2);
  ctx.fillStyle = "#e4faff";
  ctx.fill();
  ctx.restore();
}

function drawGps() {
  const {width, height} = gpsMap.getBoundingClientRect();
  const fix = fixes.at(-1);
  const live = fix?.simulated === false;
  const demo = fix?.simulated === true;
  const positionView = live || demo;
  const measuredHeading = currentHeading();
  const demoHeading = demo && Number.isFinite(fix.course_deg) ? fix.course_deg : null;
  const heading = positionView ? measuredHeading ?? demoHeading : null;
  byId("compass-status").textContent = measuredHeading !== null
    ? `Góc la bàn thô · ${Math.round(measuredHeading) % 360}°`
    : demoHeading !== null
      ? `Quả cầu dùng hướng mô phỏng · ${Math.round(demoHeading) % 360}°`
      : "La bàn chưa có dữ liệu trong bản demo";
  byId("magnetic-vector-key").hidden = !positionView || measuredHeading === null ||
    !Object.keys(compassAxes).every(axis => Number.isFinite(compass[axis])) ||
    !Math.hypot(compass.x, compass.y, compass.z);
  const track = fixes.filter(point => point.simulated === fix?.simulated);
  if (width < 100 || height < 100 || (!positionView && !pond.length)) return;
  const density = window.devicePixelRatio || 1;
  gpsMap.width = width * density;
  gpsMap.height = height * density;
  const ctx = gpsMap.getContext("2d");
  ctx.scale(density, density);

  const latitude = positionView ? fix.lat : pond.reduce((sum, point) => sum + point.lat, 0) / pond.length;
  const longitude = positionView ? fix.lon : pond.reduce((sum, point) => sum + point.lon, 0) / pond.length;
  const lonScale = Math.max(1, 111320 * Math.cos(latitude * Math.PI / 180));
  const local = ({lon, lat}) => [(((lon - longitude + 540) % 360) - 180) * lonScale,
                                 (lat - latitude) * 111320];
  const corners = live ? [] : pond.map(local);
  mapFrame.classList.toggle("is-preview", corners.length > 0);
  const bounds = [...corners, ...track.map(local)];
  const xs = bounds.map(([x]) => x), ys = bounds.map(([, y]) => y);
  const extentX = Math.max(...xs.map(Math.abs), live ? 75 : 40);
  const extentY = Math.max(...ys.map(Math.abs), live ? 55 : 30);
  byId("gps-map-title").textContent = live ? "Vị trí GPS Pi 1" : "Bản đồ ao nuôi";
  byId("gps-shore").hidden = !corners.length;
  const markerRadius = Math.min(22, width * .075, height * .13);
  const mapCenterY = height / 2;
  const leftPadding = width < 400 ? 64 : 73;
  const mapCenterX = width / 2;
  const scale = Math.min((mapCenterX - Math.min(leftPadding, width * .4)) / extentX,
                         (mapCenterY - 32) / extentY);
  const project = ([x, y]) => [
    mapCenterX + x * scale,
    mapCenterY - y * scale,
  ];

  const area = Math.abs(corners.reduce((sum, [x, y], index) => {
    const [nextX, nextY] = corners[(index + 1) % corners.length];
    return sum + x * nextY - y * nextX;
  }, 0)) / 2;
  byId("pond-area").textContent = live ? "GPS Pi 1" : "Ao mô phỏng · " + format.format(area / 10000) + " ha";

  function path(vertices) {
    ctx.beginPath();
    vertices.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  }
  function stroke(vertices, color, thickness = 1) {
    path(vertices);
    ctx.strokeStyle = color;
    ctx.lineWidth = thickness;
    ctx.stroke();
  }
  function shoreline(vertices) {
    const middle = ([x1, y1], [x2, y2]) => [(x1 + x2) / 2, (y1 + y2) / 2];
    ctx.beginPath();
    ctx.moveTo(...middle(vertices.at(-1), vertices[0]));
    vertices.forEach(([x, y], index) => {
      ctx.quadraticCurveTo(x, y, ...middle(vertices[index], vertices[(index + 1) % vertices.length]));
    });
    ctx.closePath();
  }

  if (corners.length) {
    const shore = corners.map(project);
    shoreline(shore);
    ctx.lineJoin = "round";
    ctx.lineWidth = 24;
    ctx.strokeStyle = "#17271cc9";
    ctx.stroke();
    ctx.lineWidth = 17;
    ctx.strokeStyle = "#a09469";
    ctx.stroke();
    ctx.lineWidth = 12;
    ctx.strokeStyle = "#6c6a43";
    ctx.stroke();
    const water = ctx.createRadialGradient(width * .42, height * .32, 0,
      width * .42, height * .32, Math.hypot(width, height) * .58);
    water.addColorStop(0, "#105665");
    water.addColorStop(.58, "#073d49");
    water.addColorStop(1, "#041f32");
    ctx.fillStyle = water;
    ctx.fill();
    ctx.save();
    ctx.clip();
    // Keep the illustrated ripples fixed as live data is redrawn.
    let seed = 2718;
    function random() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    }
    for (let i = 0; i < 400; i++) {
      const x = random() * width, y = random() * height;
      stroke([[x, y], [x + 3 + random() * 22, y]], "#91dfde15");
    }
    ctx.restore();
    shoreline(shore);
    ctx.save();
    ctx.shadowColor = "#5edc2b";
    ctx.shadowBlur = 7;
    ctx.strokeStyle = "#b5ec8a";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
  }

  const minGrid = Math.max(width < 540 ? 25 : 20, 60 / scale);
  const gridUnit = 10 ** Math.floor(Math.log10(minGrid));
  const grid = [1, 2, 2.5, 5, 10].map(step => step * gridUnit).find(step => step >= minGrid);
  const formatCoordinate = (value, positive, negative) =>
    Math.abs(value).toFixed(4) + "°" + (value < 0 ? negative : positive);
  const maxX = mapCenterX / scale, minX = -maxX;
  const maxY = mapCenterY / scale, minY = -maxY;
  const axisLeft = leftPadding - 5;
  const axisRight = width - 12;
  const axisTop = 17;
  const axisBottom = height - 22;
  const minorGrid = grid / 2;
  for (let column = Math.ceil(minX / minorGrid); column * minorGrid < maxX; column++) {
    if (column % 2 === 0) continue;
    const [pixel] = project([column * minorGrid, 0]);
    if (pixel >= axisLeft && pixel <= axisRight) {
      stroke([[pixel, axisTop], [pixel, axisBottom]], "#b2e4e426");
    }
  }
  for (let row = Math.ceil(minY / minorGrid); row * minorGrid < maxY; row++) {
    if (row % 2 === 0) continue;
    const [, pixel] = project([0, row * minorGrid]);
    if (pixel >= axisTop && pixel <= axisBottom) {
      stroke([[axisLeft, pixel], [axisRight, pixel]], "#b2e4e426");
    }
  }
  ctx.font = "700 11px system-ui";
  ctx.shadowColor = "#001517";
  ctx.shadowBlur = 3;
  ctx.fillStyle = "#ddf5f2";
  const axisColor = "#c3e7e3";
  stroke([[axisLeft, axisTop], [axisLeft, axisBottom], [axisRight, axisBottom]], axisColor, 1.2);
  for (let x = Math.ceil(minX / grid) * grid; x < maxX; x += grid) {
    const [pixel] = project([x, 0]);
    if (pixel < axisLeft || pixel > axisRight) continue;
    stroke([[pixel, axisTop], [pixel, axisBottom]], "#b2e4e444");
    stroke([[pixel, axisBottom - 3], [pixel, axisBottom + 4]], axisColor);
    if (pixel >= axisLeft + 12 && pixel <= width - 38) {
      const lon = (((longitude + x / lonScale + 540) % 360) - 180);
      ctx.textAlign = "center";
      ctx.fillText(formatCoordinate(lon, "E", "W"), pixel, height - 6);
    }
  }
  for (let y = Math.ceil(minY / grid) * grid; y < maxY; y += grid) {
    const [, pixel] = project([0, y]);
    if (pixel < axisTop || pixel > axisBottom) continue;
    stroke([[axisLeft, pixel], [axisRight, pixel]], "#b2e4e444");
    stroke([[axisLeft - 4, pixel], [axisLeft + 3, pixel]], axisColor);
    if (pixel >= axisTop + 5 && pixel <= axisBottom - 6) {
      ctx.textAlign = "right";
      ctx.fillText(formatCoordinate(latitude + y / 111320, "N", "S"), axisLeft - 7, pixel + 4);
    }
  }
  ctx.textAlign = "left";

  const scaleMeters = [grid * 5, grid * 2, grid, grid / 2]
    .find(value => value * scale <= width * .27) ?? grid / 5;
  const rulerX = axisLeft + 12, rulerY = axisBottom - 12, rulerEnd = rulerX + scaleMeters * scale;
  stroke([[rulerX, rulerY - 4], [rulerX, rulerY], [rulerEnd, rulerY], [rulerEnd, rulerY - 4]], "#ddf5f2", 1.5);
  ctx.fillText("0", rulerX, rulerY - 7);
  ctx.fillText(scaleMeters + " m", rulerEnd - 14, rulerY - 7);
  ctx.shadowBlur = 0;
  ctx.save();
  ctx.translate(width - 22, 25);
  ctx.fillStyle = "#06282ded";
  ctx.beginPath();
  ctx.arc(0, 0, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#93d7d6";
  ctx.stroke();
  ctx.fillStyle = "#e9fcfa";
  ctx.font = "bold 9px system-ui";
  ctx.textAlign = "center";
  ctx.fillText("B", 0, -3);
  path([[0, 0], [-4, 8], [0, 6], [4, 8]]);
  ctx.fill();
  ctx.restore();

  if (!track.length) return;
  const trail = track.map(point => project(local(point)));
  ctx.save();
  ctx.lineCap = "round";
  ctx.setLineDash([4, 5]);
  ctx.shadowColor = "#43dce7";
  ctx.shadowBlur = 5;
  stroke(trail, "#74efff", 2);
  ctx.restore();

  const [x, y] = trail.at(-1);
  if (x < 0 || x > width || y < 0 || y > height) return;
  drawCompassAxes(ctx, x, y, markerRadius, heading, measuredHeading === null ? null : compass);
  if (width < 480) return;

  const labelTitle = "Cầu 1 (Đang chọn)";
  const coordinates = [
    formatCoordinate(fix.lat, " N", " S"),
    formatCoordinate(fix.lon, " E", " W"),
  ];
  ctx.font = "700 12px system-ui";
  const labelWidth = Math.ceil(Math.max(...[labelTitle, ...coordinates].map(text => ctx.measureText(text).width))) + 20;
  const labelHeight = 61;
  const labelOnRight = x + markerRadius + labelWidth + 18 <= width;
  const direction = labelOnRight ? 1 : -1;
  const labelX = labelOnRight ? x + markerRadius + 12 : x - markerRadius - labelWidth - 12;
  if (labelX < 6) return;
  const labelY = Math.max(6, Math.min(y - markerRadius - 18, height - labelHeight - 6));
  const labelColor = getComputedStyle(mapFrame).getPropertyValue("--brand-green").trim();
  stroke([[x + direction * markerRadius * .82, y - markerRadius * .58],
    [labelOnRight ? labelX : labelX + labelWidth, labelY + labelHeight * .7]], labelColor);
  ctx.beginPath();
  ctx.roundRect(labelX, labelY, labelWidth, labelHeight, 8);
  ctx.fillStyle = "#052e27f0";
  ctx.fill();
  ctx.strokeStyle = labelColor;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.fillStyle = labelColor;
  ctx.fillText(labelTitle, labelX + 10, labelY + 17);
  ctx.font = "600 12px system-ui";
  ctx.fillStyle = "#e8f9f1";
  ctx.fillText(coordinates[0], labelX + 10, labelY + 36);
  ctx.fillText(coordinates[1], labelX + 10, labelY + 52);
}

function previewTrack(outline) {
  if (!outline.length) return [];
  const lat = outline.reduce((sum, point) => sum + point.lat, 0) / outline.length;
  const lon = outline.reduce((sum, point) => sum + point.lon, 0) / outline.length;
  const latRadius = (Math.max(...outline.map(point => point.lat)) - Math.min(...outline.map(point => point.lat))) / 4;
  const lonRadius = (Math.max(...outline.map(point => point.lon)) - Math.min(...outline.map(point => point.lon))) / 4;
  return Array.from({length: 25}, (_, index) => {
    const angle = index * Math.PI / 48;
    const north = -latRadius * Math.cos(angle);
    const east = lonRadius * Math.sin(angle) * Math.cos(lat * Math.PI / 180);
    return {
      lat: lat + latRadius * (1 - Math.sin(angle)),
      lon: lon - lonRadius * Math.cos(angle),
      course_deg: (Math.atan2(east, north) * 180 / Math.PI + 360) % 360,
      simulated: true,
    };
  });
}

const deviceButtons = [...document.querySelectorAll("[data-device]")];
const autoDevices = byId("auto-devices");
const manualDevices = byId("manual-devices");

function setDevice(button, active) {
  button.setAttribute("aria-pressed", String(active));
  const inactiveLabel = button.dataset.device === "Sục khí" ? "OFF" : "STANDBY";
  button.querySelector(".action-label").textContent = active ? "ON" : inactiveLabel;
}

for (const button of deviceButtons) {
  button.addEventListener("click", () => setDevice(button, button.getAttribute("aria-pressed") !== "true"));
}
function setAutomaticMode(active) {
  if ((autoDevices.getAttribute("aria-pressed") === "true") === active) return;
  autoDevices.setAttribute("aria-pressed", String(active));
  manualDevices.setAttribute("aria-pressed", String(!active));
  for (const button of deviceButtons) {
    button.disabled = active;
    if (!active) setDevice(button, false);
  }
  renderForecast(samples.at(-1));
}

autoDevices.addEventListener("click", () => setAutomaticMode(true));
manualDevices.addEventListener("click", () => setAutomaticMode(false));
const overview = byId("overview");
const forecastPanel = overview.querySelector(".forecast-panel");
const forecastHome = document.createComment("forecast panel");
forecastPanel.before(forecastHome);
const pageLinks = [...byId("page-nav").querySelectorAll("a")];
const qualityButtons = [...byId("quality-tabs").querySelectorAll("button")];
let qualityTab = "chart";
let focusQuality = false;

function selectQualityTab(tab) {
  qualityTab = tab;
  for (const button of qualityButtons) {
    const selected = button.dataset.quality === tab;
    button.setAttribute("aria-pressed", String(selected));
    byId(button.getAttribute("aria-controls")).hidden = !selected;
  }
  draw();
  renderForecast(samples.at(-1));
}

const overviewViews = {"#ban-do": "map", "#camera-pi": "camera"};

function showPage() {
  const page = pageLinks.some(link => link.hash === location.hash) ? location.hash : "#tong-quan";
  byId("page-nav").hidden = page === "#tong-quan";
  const quality = page === "#chat-luong-nuoc";
  const traffic = page === "#luu-luong";
  overview.hidden = quality || traffic;
  overview.dataset.view = overviewViews[page] ?? "overview";
  byId("chart-panel").hidden = !quality;
  byId("traffic-page").hidden = !traffic;
  for (const link of pageLinks) {
    if (link.hash === page) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  if (quality) {
    if (forecastPanel.parentElement !== byId("quality-forecast")) {
      byId("quality-forecast").append(forecastPanel);
    }
    selectQualityTab(qualityTab);
    if (focusQuality) byId("quality-heading").focus();
  } else {
    if (forecastPanel.parentElement !== overview) forecastHome.after(forecastPanel);
    drawGps();
    renderForecast(samples.at(-1));
  }
  focusQuality = false;
}

for (const button of qualityButtons) {
  button.addEventListener("click", () => selectQualityTab(button.dataset.quality));
}
byId("open-forecast").addEventListener("click", () => {
  qualityTab = "forecast";
  focusQuality = true;
  location.hash = "#chat-luong-nuoc";
});
byId("cards").addEventListener("click", event => {
  const button = event.target.closest("[data-chart-key]");
  if (!button) return;
  metric.value = button.dataset.chartKey;
  qualityTab = "chart";
  focusQuality = true;
  location.hash = "#chat-luong-nuoc";
});
gpsMap.addEventListener("click", () => {
  if (overview.dataset.view === "overview") location.hash = "#ban-do";
});
overview.querySelector(".camera-frame").addEventListener("click", event => {
  if (overview.dataset.view === "overview" && !event.target.closest("a")) {
    location.hash = "#camera-pi";
  }
});
window.addEventListener("hashchange", showPage);
showPage();

metric.addEventListener("change", draw);
window.addEventListener("resize", draw);
window.addEventListener("resize", drawGps);
window.addEventListener("resize", () => renderForecast(samples.at(-1)));
render();
byId("gps-status").textContent = "Vệt GPS mẫu · Bản demo";
drawGps();
function updateClock() {
  const now = new Date();
  byId("clock-date").textContent = clockDate.format(now);
  byId("clock-time").textContent = clockTime.format(now);
}
updateClock();
setInterval(updateClock, 1000);

setInterval(() => renderForecast(samples.at(-1)), 2000);
