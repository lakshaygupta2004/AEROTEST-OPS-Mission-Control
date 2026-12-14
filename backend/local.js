import http from "node:http";
import handler from "./api/control.js";
http
  .createServer(async (req, res) => {
    let s = "";
    for await (const part of req) {
      s += part;
      if (s.length > 45000) {
        res.writeHead(413);
        res.end();
        return;
      }
    }
    try {
      req.body = JSON.parse(s || "{}");
    } catch {
      res.writeHead(400);
      res.end();
      return;
    }
    await handler(req, res);
  })
  .listen(5055, "127.0.0.1");
