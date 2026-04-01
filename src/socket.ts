#!/usr/bin/env node

import http from "node:http";
import { WebSocketServer, WebSocket } from "ws";

type RelayMessage = {
  id?: string;
  type?: string;
  channel?: string;
  message?: any;
  sender?: string;
};

const port = Number(process.env.PORT || "3055");
const channels = new Map<string, Set<WebSocket>>();

function removeClientFromChannels(ws: WebSocket) {
  channels.forEach((clients, channelName) => {
    if (!clients.has(ws)) {
      return;
    }
    clients.delete(ws);
    clients.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(
          JSON.stringify({
            type: "system",
            message: "A user has left the channel",
            channel: channelName,
          })
        );
      }
    });
  });
}

const server = http.createServer((req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");

  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  res.writeHead(200, { "Content-Type": "text/plain" });
  res.end("WebSocket server running");
});

const wss = new WebSocketServer({ server });

wss.on("connection", (ws) => {
  console.log("New client connected");
  ws.send(
    JSON.stringify({
      type: "system",
      message: "Please join a channel to start chatting",
    })
  );

  ws.on("message", (raw) => {
    try {
      const data = JSON.parse(String(raw)) as RelayMessage;
      console.log("\n=== Received message from client ===");
      console.log(`Type: ${data.type}, Channel: ${data.channel || "N/A"}`);
      if (data.message?.command) {
        console.log(`Command: ${data.message.command}, ID: ${data.id}`);
      } else if (data.message?.result) {
        console.log(
          `Response: ID: ${data.id}, Has Result: ${Boolean(data.message.result)}`
        );
      }
      console.log("Full message:", JSON.stringify(data, null, 2));

      if (data.type === "join") {
        const channelName = data.channel;
        if (!channelName || typeof channelName !== "string") {
          ws.send(
            JSON.stringify({ type: "error", message: "Channel name is required" })
          );
          return;
        }

        if (!channels.has(channelName)) {
          channels.set(channelName, new Set());
        }
        const channelClients = channels.get(channelName)!;
        channelClients.add(ws);

        console.log(
          `\n✓ Client joined channel "${channelName}" (${channelClients.size} total clients)`
        );

        ws.send(
          JSON.stringify({
            type: "system",
            message: `Joined channel: ${channelName}`,
            channel: channelName,
          })
        );
        ws.send(
          JSON.stringify({
            type: "system",
            message: {
              id: data.id,
              result: `Connected to channel: ${channelName}`,
            },
            channel: channelName,
          })
        );

        channelClients.forEach((client) => {
          if (client !== ws && client.readyState === WebSocket.OPEN) {
            client.send(
              JSON.stringify({
                type: "system",
                message: "A new user has joined the channel",
                channel: channelName,
              })
            );
          }
        });
        return;
      }

      if (data.type === "message") {
        const channelName = data.channel;
        if (!channelName || typeof channelName !== "string") {
          ws.send(
            JSON.stringify({ type: "error", message: "Channel name is required" })
          );
          return;
        }

        const channelClients = channels.get(channelName);
        if (!channelClients || !channelClients.has(ws)) {
          console.warn(
            `Rejected message: sender is not joined to channel "${channelName}".`
          );
          ws.send(
            JSON.stringify({
              type: "error",
              message: `You must join channel "${channelName}" first. Ensure MCP server and Figma plugin use the same fixed channel.`,
            })
          );
          return;
        }

        let broadcastCount = 0;
        channelClients.forEach((client) => {
          if (client !== ws && client.readyState === WebSocket.OPEN) {
            broadcastCount += 1;
            const payload = {
              type: "broadcast",
              message: data.message,
              sender: "peer",
              channel: channelName,
            };
            console.log(`\n=== Broadcasting to peer #${broadcastCount} ===`);
            console.log(JSON.stringify(payload, null, 2));
            client.send(JSON.stringify(payload));
          }
        });

        if (broadcastCount === 0) {
          console.log(
            `⚠️  No other clients in channel "${channelName}" to receive message!`
          );
        } else {
          console.log(
            `✓ Broadcast to ${broadcastCount} peer(s) in channel "${channelName}"`
          );
        }
        return;
      }

      if (data.type === "progress_update") {
        const channelName = data.channel;
        if (!channelName) {
          return;
        }
        const channelClients = channels.get(channelName);
        if (!channelClients || !channelClients.has(ws)) {
          return;
        }
        channelClients.forEach((client) => {
          if (client !== ws && client.readyState === WebSocket.OPEN) {
            client.send(JSON.stringify(data));
          }
        });
      }
    } catch (error) {
      console.error("Error handling message:", error);
    }
  });

  ws.on("close", () => {
    removeClientFromChannels(ws);
  });

  ws.on("error", (error) => {
    console.error("WebSocket client error:", error);
    removeClientFromChannels(ws);
  });
});

server.listen(port, () => {
  console.log(`WebSocket server running on port ${port}`);
});

