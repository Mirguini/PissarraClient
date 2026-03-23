import { io } from "socket.io-client";

const socket = io("http://localhost:3001");

const canvas = document.getElementById("board");
const ctx = canvas.getContext("2d");
const colorPicker = document.getElementById("colorPicker");
const lineSize = document.getElementById("lineSize");
const clearButton = document.getElementById("clearButton");
const usernameInput = document.getElementById("username");
const boardInfo = document.getElementById("boardInfo");

let isDrawing = false;
let lastPoint = null;

function resizeCanvas() {
  const ratio = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();

  canvas.width = rect.width * ratio;
  canvas.height = rect.height * ratio;
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
  redrawFromStateCache();
}

let stateCache = [];

function getPointerPosition(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: event.clientX - rect.left,
    y: event.clientY - rect.top
  };
}

function getBrushData() {
  return {
    color: colorPicker.value,
    size: Number(lineSize.value),
    username: usernameInput.value.trim() || "Anónimo"
  };
}

function drawLineSegment(from, to, color, size) {
  ctx.strokeStyle = color;
  ctx.lineWidth = size;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
  ctx.stroke();
}

function applyEvent(event) {
  if (event.type === "draw:start") {
    return;
  }

  if (event.type === "draw:move") {
    drawLineSegment(
      { x: event.fromX, y: event.fromY },
      { x: event.x, y: event.y },
      event.color,
      event.size
    );
  }
}

function redrawFromStateCache() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  stateCache.forEach(applyEvent);
}

function startDrawing(event) {
  isDrawing = true;
  lastPoint = getPointerPosition(event);

  const brush = getBrushData();
  const payload = {
    x: lastPoint.x,
    y: lastPoint.y,
    ...brush
  };

  stateCache.push({ type: "draw:start", ...payload });
  socket.emit("draw:start", payload);
  boardInfo.textContent = `${brush.username} está dibujando en tiempo real.`;
}

function moveDrawing(event) {
  if (!isDrawing || !lastPoint) return;

  const currentPoint = getPointerPosition(event);
  const brush = getBrushData();

  drawLineSegment(lastPoint, currentPoint, brush.color, brush.size);

  const payload = {
    x: currentPoint.x,
    y: currentPoint.y,
    fromX: lastPoint.x,
    fromY: lastPoint.y,
    ...brush
  };

  stateCache.push({ type: "draw:move", ...payload });
  socket.emit("draw:move", payload);
  lastPoint = currentPoint;
}

function endDrawing() {
  if (!isDrawing) return;

  isDrawing = false;
  lastPoint = null;
  socket.emit("draw:end", {});
  boardInfo.textContent = "Canvas compartido listo para dibujar.";
}

canvas.addEventListener("pointerdown", startDrawing);
canvas.addEventListener("pointermove", moveDrawing);
canvas.addEventListener("pointerup", endDrawing);
canvas.addEventListener("pointerleave", endDrawing);
canvas.addEventListener("pointercancel", endDrawing);

clearButton.addEventListener("click", () => {
  stateCache = [];
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  socket.emit("clear");
});

socket.on("connect", () => {
  boardInfo.textContent = "Conectado. Todo lo que dibujes se comparte al instante.";
});

socket.on("canvas:state", (state) => {
  stateCache = state;
  redrawFromStateCache();
});

socket.on("draw:start", (event) => {
  stateCache.push(event);
  boardInfo.textContent = `${event.username || "Un usuario"} está dibujando en tiempo real.`;
});

socket.on("draw:move", (event) => {
  stateCache.push(event);
  applyEvent(event);
});

socket.on("draw:end", () => {
  boardInfo.textContent = "Canvas compartido listo para dibujar.";
});

socket.on("clear", () => {
  stateCache = [];
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  boardInfo.textContent = "El canvas se ha limpiado para todos los usuarios.";
});

window.addEventListener("resize", resizeCanvas);
resizeCanvas();
