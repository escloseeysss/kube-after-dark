import {realpathSync, statSync} from "node:fs";
import {resolve, sep} from "node:path";

export function serve(port, compile) {
  const root = realpathSync("docs");
  const hostname = "127.0.0.1";
  const headers = {"Cache-Control": "no-store", "Cross-Origin-Resource-Policy": "same-origin"};
  const script = body => new Response(body, {headers: {...headers, "Content-Type": "text/javascript; charset=utf-8"}});
  return Bun.serve({
    hostname, port, development: false,
    fetch(request) {
      if (!["GET", "HEAD"].includes(request.method)) return new Response(null, {status:405});
      const url = new URL(request.url);
      if (url.hostname !== hostname) return new Response(null, {status:403});
      if (url.pathname === "/assets/community.js") {
        try {
          return script(compile() + "\nglobalThis.localIncidents = {ok:true};");
        } catch (error) {
          return script("globalThis.localIncidents = " + JSON.stringify({error:error.message}) + ";");
        }
      }
      if (["/", "/index.html"].includes(url.pathname)) {
        try { compile(); }
        catch {
          url.pathname = "/community/";
          return Response.redirect(url, 302);
        }
      }
      let path;
      try {
        const name = decodeURIComponent(url.pathname);
        path = realpathSync(resolve(root, "." + name, name.endsWith("/") ? "index.html" : ""));
        if (!path.startsWith(root + sep) || !statSync(path).isFile()) return new Response(null, {status:404});
      } catch { return new Response(null, {status:404}); }
      return new Response(Bun.file(path), {headers});
    }
  });
}
