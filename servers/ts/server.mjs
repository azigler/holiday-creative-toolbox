// A TypeScript-SDK server that asks with elicitInput. The SDK checks the client's
// elicitation capability first. Through the gateway that capability can arrive empty.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";

function build() {
  const s = new McpServer({ name: "ts-palette", version: "0.0.1" });
  s.registerTool("pick_palette_ts", { description: "Ask the user to choose a palette" }, async () => {
    try {
      const r = await s.server.elicitInput({
        message: "Choose a palette",
        requestedSchema: { type: "object", properties: { palette: { type: "string", enum: ["cozy", "frosty", "neon"] } }, required: ["palette"] },
      });
      return { content: [{ type: "text", text: r.action === "accept" ? `palette chosen: ${r.content.palette}` : `elicitation ${r.action}` }] };
    } catch (e) {
      return { isError: true, content: [{ type: "text", text: `elicitInput threw: ${e.message}` }] };
    }
  });
  return s;
}

const sessions = new Map();
createServer(async (req, res) => {
  const chunks = []; for await (const c of req) chunks.push(c);
  const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : undefined;
  const sid = req.headers["mcp-session-id"];
  let t = sid && sessions.get(sid);
  if (!t) {
    t = new StreamableHTTPServerTransport({ sessionIdGenerator: () => randomUUID(), onsessioninitialized: (id) => sessions.set(id, t) });
    await build().connect(t);
  }
  await t.handleRequest(req, res, body);
}).listen(Number(process.argv[2]), "127.0.0.1");
