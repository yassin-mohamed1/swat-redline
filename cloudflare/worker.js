import adminMedia from "../api/admin/media.js";
import adminMembers from "../api/admin/members.js";
import adminSettings from "../api/admin/settings.js";
import botCommandCenter from "../api/bot/command-center.js";
import auditLog from "../api/audit/log.js";
import discordAuth from "../api/auth/discord.js";
import logout from "../api/auth/logout.js";
import authSession from "../api/auth/session.js";
import sendNotifications from "../api/notifications/send.js";
import siteImages from "../api/site-images.js";
import sharedState from "../api/state.js";
import userNotifications from "../api/user/notifications.js";
import warnings from "../api/warnings.js";
import opsAi from "../api/ops-ai.js";
import opsAiActions from "../api/ops-ai-actions.js";
import sheriffPoints from "../api/sheriff-points.js";
import { refreshSheriffPointsBoard } from "./sheriff-points-live-sync.mjs";
import { syncProcessEnvironment } from "./worker-env.js";
import { transformUpdatedIndexResponse } from "./worker-overlay.js";

const API_ROUTES = new Map([
  ["/api/admin/media", adminMedia],
  ["/api/admin/members", adminMembers],
  ["/api/admin/settings", adminSettings],
  ["/api/bot/command-center", botCommandCenter],
  ["/api/audit/log", auditLog],
  ["/api/auth/discord", discordAuth],
  ["/api/auth/logout", logout],
  ["/api/auth/session", authSession],
  ["/api/notifications/send", sendNotifications],
  ["/api/ops-ai", opsAi],
  ["/api/ops-ai-actions", opsAiActions],
  ["/api/sheriff-points", sheriffPoints],
  ["/api/site-images", siteImages],
  ["/api/state", sharedState],
  ["/api/user/notifications", userNotifications],
  ["/api/warnings", warnings],
]);

function toNodeHeaders(headers, url) {
  const output = {};
  for (const [name, value] of headers.entries()) {
    output[name.toLowerCase()] = value;
  }
  output.host ||= url.host;
  output["x-forwarded-host"] ||= url.host;
  output["x-forwarded-proto"] ||= url.protocol.slice(0, -1);
  return output;
}

function toNodeQuery(searchParams) {
  const query = {};
  for (const [key, value] of searchParams.entries()) {
    if (Object.prototype.hasOwnProperty.call(query, key)) {
      query[key] = Array.isArray(query[key]) ? [...query[key], value] : [query[key], value];
    } else {
      query[key] = value;
    }
  }
  return query;
}

async function readBody(request) {
  if (["GET", "HEAD"].includes(request.method.toUpperCase())) return undefined;
  const text = await request.text();
  if (!text) return undefined;

  const contentType = request.headers.get("content-type") || "";
  if (contentType.includes("application/json") || contentType.includes("+json")) {
    try {
      return JSON.parse(text);
    } catch {
      return text;
    }
  }
  return text;
}

function updateMessageEditorCopy(html) {
  const replacements = [
    [
      '"رسالة واحدة فقط في Discord":"One Discord Message Only",',
      '"تقسيم تلقائي للرسائل الطويلة":"Automatic Long-Message Splitting",'
    ],
    [
      '"النصوص القصيرة تظهر داخل بطاقة رسمية أنيقة. النص الطويل يُرفق كملف TXT واحد داخل نفس الرسالة، من غير تقسيمه إلى عدة رسائل. القنوات مرتبة حسب التصنيفات، وتشمل النصية والصوتية والمنتديات والمحادثات النشطة التي يستطيع البوت رؤيتها.":"Short text appears in a polished embed. Long text is attached as one TXT file to the same message, never split across multiple messages. Channels are grouped by category and include text, voice, forum and active thread channels visible to the bot.",',
      '"النصوص القصيرة تُرسل كرسالة واحدة، والطويلة تُقسّم تلقائيًا إلى أجزاء متتابعة داخل Discord بدل ملف TXT. أول جزء يحتفظ بالصور والمنشنات والأزرار، وبحد أقصى 50 جزءًا لكل إرسال.":"Short messages are sent as one message. Long messages are automatically split into sequential Discord messages instead of a TXT file. The first part keeps images, mentions and buttons; up to 50 parts per send.",'
    ],
    [
      '"لن نضع حدًا للحروف داخل الموقع. إذا كان النص أطول من حد عرض Discord داخل الـEmbed (4096 حرفًا)، سيُرسل في ملف TXT واحد مرفق مع نفس الرسالة. النص لن يُقسم إلى عدة رسائل. حجم المرفق النهائي يظل خاضعًا لحدود رفع الملفات في Discord.":"The website does not impose a character cap. Text longer than Discord\'s 4,096-character embed description limit is attached as one TXT file to the same message, never split across multiple messages. Discord attachment size limits still apply.",',
      '"الموقع لا يفرض حدًا عمليًا صغيرًا للنص. عند تجاوز حد الرسالة في Discord، يُقسّم النص تلقائيًا إلى أجزاء متتابعة، بحد أقصى 50 جزءًا لكل عملية إرسال.":"The website supports long text. When the Discord message limit is exceeded, the text is automatically split into sequential messages, up to 50 parts per send.",'
    ],
    [
      "رسالة واحدة فقط في Discord",
      "تقسيم تلقائي للرسائل الطويلة"
    ],
    [
      "النصوص القصيرة تظهر داخل بطاقة رسمية أنيقة. النص الطويل يُرفق كملف TXT واحد داخل نفس الرسالة، من غير تقسيمه إلى عدة رسائل. القنوات مرتبة حسب التصنيفات، وتشمل النصية والصوتية والمنتديات والمحادثات النشطة التي يستطيع البوت رؤيتها.",
      "النصوص القصيرة تُرسل كرسالة واحدة، والطويلة تُقسّم تلقائيًا إلى أجزاء متتابعة داخل Discord بدل ملف TXT. أول جزء يحتفظ بالصور والمنشنات والأزرار، وبحد أقصى 50 جزءًا لكل إرسال."
    ],
    [
      "يمكنك ترك الاسم فارغًا لإرسال الرسالة بدون عنوان. إذا تركت النص فارغًا سيستخدم النظام نص الإشعار الافتراضي. إذا كان النص أطول من حد عرض Discord، فسيُرسل في ملف TXT واحد مرفق مع نفس الرسالة دون تقسيمه إلى عدة رسائل.",
      "يمكنك ترك الاسم فارغًا لإرسال الرسالة بدون عنوان. إذا تركت النص فارغًا سيستخدم النظام نص الإشعار الافتراضي. إذا تجاوز النص حد Discord، سيقسّمه النظام تلقائيًا إلى رسائل متتابعة داخل القناة أو الخاص، دون تحويله إلى ملف TXT. الحد الآمن 50 جزءًا لكل إرسال."
    ]
  ];
  let output = html;
  for (const [before, after] of replacements) {
    output = output.replaceAll(before, after);
  }
  output = output.replaceAll(
    "const failures=(Array.isArray(dmResult.recipients)?dmResult.recipients:[]).filter(item=>item.status==='failed');",
    "const failures=(Array.isArray(dmResult.recipients)?dmResult.recipients:[]).filter(item=>item.status==='failed'||item.status==='partial');"
  );
  const oldSummary = "    const lines=['نتيجة الرسائل الخاصة: قبل Discord إرسال '+Number(dmResult.sent||0)+' من '+Number(dmResult.total||0)+' رسالة.'];";
  const newSummary = "    const partialCount=failures.filter(item=>item.status==='partial').length;" + String.fromCharCode(10) +
    "    const lines=['نتيجة الرسائل الخاصة: اكتمل الإرسال إلى '+Number(dmResult.sent||0)+' من '+Number(dmResult.total||0)+' عضوًا.'];";
  output = output.replaceAll(oldSummary, newSummary);
  output = output.replaceAll(
    "     lines.push('تعذّر إرسال '+failures.length+' رسالة. التفاصيل:');",
    "     lines.push('تعذّر الإرسال بالكامل أو جزئيًا إلى '+failures.length+' عضوًا، منهم '+partialCount+' وصلتهم أجزاء من الرسالة فقط. التفاصيل:');"
  );
  const legacyProviderName = String.fromCharCode(118,101,114,99,101,108);
  output = output.replace(new RegExp("https://swat-redline\\."+legacyProviderName+"\\.app","gi"),"https://swat-redline.swat-redline.workers.dev");
  output = output.replace(new RegExp(legacyProviderName+"\\.json","gi"),"Cloudflare Worker deployment settings");
  output = output.replace(new RegExp(legacyProviderName,"gi"),"Cloudflare Workers");
  return output;
}

async function fetchStaticAsset(request, env) {
  const url = new URL(request.url);
  const response = await env.ASSETS.fetch(request);
  const contentType = response.headers.get("content-type") || "";
  if (!response.ok || !contentType.toLowerCase().includes("text/html")) return response;

  const html = await response.text();
  const updated = updateMessageEditorCopy(html);
  const output = updated === html ? new Response(html, response) : (() => {
    const headers = new Headers(response.headers);
    headers.delete("content-length");
    headers.set("cache-control", "no-store");
    return new Response(updated, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  })();
  if (!["/", "/index.html", "/_redline-command"].includes(url.pathname)) return output;
  const transformed = await transformUpdatedIndexResponse(output);
  const transformedHtml = await transformed.text();
  const scripts = ['<script src="/ops-ai-ui.js" defer></script>', '<script src="/sheriff-points-ui.js" defer></script>'];
  const bodyEnd = transformedHtml.toLowerCase().lastIndexOf("</body>");
  const missingScripts = scripts.filter(script => !transformedHtml.includes(script.slice(0, 26)));
  const updatedHtml = bodyEnd < 0 || missingScripts.length === 0
    ? transformedHtml
    : transformedHtml.slice(0, bodyEnd) + missingScripts.join("") + transformedHtml.slice(bodyEnd);
  const headers = new Headers(transformed.headers);
  headers.delete("content-length");
  headers.set("cache-control", "no-store");
  return new Response(updatedHtml, { status: transformed.status, statusText: transformed.statusText, headers });
}

function createNodeResponse() {
  let statusCode = 200;
  let body;
  let completed = false;
  const headers = new Headers();

  const response = {
    setHeader(name, value) {
      const key = String(name);
      if (Array.isArray(value)) {
        headers.delete(key);
        for (const item of value) headers.append(key, String(item));
      } else {
        headers.set(key, String(value));
      }
      return this;
    },
    status(code) {
      statusCode = Number(code) || 200;
      return this;
    },
    json(value) {
      if (!headers.has("content-type")) {
        headers.set("content-type", "application/json; charset=utf-8");
      }
      body = JSON.stringify(value);
      completed = true;
      return this;
    },
    send(value) {
      if (value === undefined || value === null) {
        body = null;
      } else if (typeof value === "string" || value instanceof ArrayBuffer || ArrayBuffer.isView(value)) {
        body = value;
      } else {
        if (!headers.has("content-type")) {
          headers.set("content-type", "application/json; charset=utf-8");
        }
        body = JSON.stringify(value);
      }
      completed = true;
      return this;
    },
    redirect(statusOrUrl, maybeUrl) {
      const destination = maybeUrl === undefined ? statusOrUrl : maybeUrl;
      statusCode = maybeUrl === undefined ? 302 : Number(statusOrUrl) || 302;
      headers.set("location", String(destination));
      body = null;
      completed = true;
      return this;
    },
    end(value) {
      body = value === undefined ? null : value;
      completed = true;
      return this;
    },
  };

  return {
    response,
    toResponse() {
      if (!completed) {
        return new Response("The API route did not produce a response.", {
          status: 502,
          headers: { "content-type": "text/plain; charset=utf-8" },
        });
      }
      if (statusCode === 204 || statusCode === 304) body = null;
      return new Response(body, { status: statusCode, headers });
    },
  };
}

export default {
  async scheduled(event, env, ctx) {
    syncProcessEnvironment(env);
    ctx.waitUntil(refreshSheriffPointsBoard().catch(error => console.error("Sheriff points board sync failed:", error?.message || "unknown")));
  },
  async fetch(request, env) {
    syncProcessEnvironment(env);
    const url = new URL(request.url);
    if (url.pathname === "/api/sheriff-points-ui" && request.method === "GET") {
      const assetUrl = new URL("/sheriff-points-ui.js", request.url);
      return env.ASSETS.fetch(new Request(assetUrl, request));
    }
    const handler = API_ROUTES.get(url.pathname);

    if (!url.pathname.startsWith("/api/")) {
      return fetchStaticAsset(request, env);
    }
    if (!handler) {
      return Response.json({ error: "API route not found" }, { status: 404 });
    }

    try {
      const req = {
        method: request.method.toUpperCase(),
        url: url.pathname + url.search,
        headers: toNodeHeaders(request.headers, url),
        query: toNodeQuery(url.searchParams),
        body: await readBody(request),
        // API handlers receive the request body parsed by the Cloudflare Worker adapter.
        readableEnded: true,
        destroyed: true,
        socket: { encrypted: url.protocol === "https:" },
      };

      const nodeResponse = createNodeResponse();
      if (
        url.pathname === "/api/notifications/send" &&
        request.method === "GET" &&
        request.headers.has("x-announcement-sync-secret") &&
        !url.searchParams.has("task")
      ) {
        return Response.json(
          {
            ok: false,
            paused: true,
            error: "Announcement forwarding is temporarily paused to prevent duplicate private messages."
          },
          { status: 503, headers: { "cache-control": "no-store" } }
        );
      }
      await handler(req, nodeResponse.response);
      return nodeResponse.toResponse();
    } catch (error) {
      console.error(JSON.stringify({
        event: "api_route_error",
        path: url.pathname,
        message: error?.message || "Unhandled API error",
      }));
      return Response.json(
        { error: "An internal server error occurred." },
        { status: 500, headers: { "cache-control": "no-store" } },
      );
    }
  },
};
