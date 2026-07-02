/**
 * Gateway Realtime Mini-Service
 * Port: 3003
 *
 * Holds socket.io connections to dashboard clients and fans out
 * transaction / device updates that the Next.js API routes push
 * via POST /broadcast.
 *
 * Clients connect via: io("/?XTransformPort=3003")
 */
import { createServer } from "http";
import { Server } from "socket.io";

const PORT = 3003;

const httpServer = createServer((req, res) => {
  // CORS headers for the broadcast endpoint + health
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  if (req.method === "GET" && req.url === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true, connections: io.engine.clientsCount }));
    return;
  }

  // POST /broadcast — internal call from Next.js API routes
  if (req.method === "POST" && req.url === "/broadcast") {
    let data = "";
    req.on("data", (chunk) => (data += chunk));
    req.on("end", () => {
      try {
        const event = JSON.parse(data);
        // Fan out to all connected dashboard clients
        io.emit("gateway:event", event);
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: true, dispatched: true }));
      } catch (e) {
        res.writeHead(400, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ ok: false, error: "Invalid JSON" }));
      }
    });
    return;
  }

  res.writeHead(404, { "Content-Type": "application/json" });
  res.end(JSON.stringify({ error: "Not found" }));
});

const io = new Server(httpServer, {
  cors: { origin: "*", methods: ["GET", "POST"] },
  // Use the default socket.io path (/socket.io/) so it doesn't intercept
  // our custom HTTP routes (/health, /broadcast). The frontend connects
  // with io("/?XTransformPort=3003") which uses the default path.
  path: "/socket.io/",
});

io.on("connection", (socket) => {
  console.log(`[realtime] client connected: ${socket.id} (total: ${io.engine.clientsCount})`);
  socket.emit("gateway:hello", { message: "Connected to Gateway Realtime", at: new Date().toISOString() });
  socket.on("disconnect", (reason) => {
    console.log(`[realtime] client disconnected: ${socket.id} (${reason})`);
  });
});

httpServer.listen(PORT, () => {
  console.log(`[realtime] Gateway Realtime Service listening on port ${PORT}`);
});
