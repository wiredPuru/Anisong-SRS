import { createReadStream, existsSync, statSync } from "node:fs";
import { extname } from "node:path";
import { finished } from "node:stream";
import { createError, getRequestHeader, sendStream, setResponseHeader, setResponseStatus, type H3Event } from "h3";

const MIME_TYPES: Record<string, string> = {
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mkv": "video/x-matroska",
  ".mov": "video/quicktime",
  ".mp3": "audio/mpeg",
  ".ogg": "audio/ogg",
  ".oga": "audio/ogg",
  ".opus": "audio/ogg",
  ".wav": "audio/wav",
  ".m4a": "audio/mp4",
  ".flac": "audio/flac",
};

export function getMimeType(filePath: string): string {
  return MIME_TYPES[extname(filePath).toLowerCase()] ?? "application/octet-stream";
}

// h3 leaves the file open when the browser drops the request. finished() also fires when the
// request was already gone before the file was opened, which a "close" listener would miss.
function sendFile(event: H3Event, path: string, range?: { start: number; end: number }) {
  const stream = createReadStream(path, range);
  finished(event.node.res, () => stream.destroy());
  return sendStream(event, stream);
}

export function serveRangedFile(event: H3Event, path: string, mimeType: string) {
  if (!existsSync(path) || !statSync(path).isFile()) {
    throw createError({ statusCode: 404, statusMessage: "File not found" });
  }

  const fileSize = statSync(path).size;
  const rangeHeader = getRequestHeader(event, "range");

  setResponseHeader(event, "accept-ranges", "bytes");
  setResponseHeader(event, "content-type", mimeType);

  if (!rangeHeader) {
    setResponseHeader(event, "content-length", fileSize);
    return sendFile(event, path);
  }

  const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader);
  const [, startRaw, endRaw] = match ?? [];

  if (!match || (startRaw === "" && endRaw === "")) {
    throw createError({ statusCode: 416, statusMessage: "Range Not Satisfiable" });
  }

  let start: number;
  let end: number;

  if (startRaw === "") {
    // suffix range, e.g. "bytes=-500" -> the last 500 bytes
    const suffixLength = Number(endRaw);
    start = Math.max(fileSize - suffixLength, 0);
    end = fileSize - 1;
  } else {
    start = Number(startRaw);
    end = endRaw === "" ? fileSize - 1 : Number(endRaw);
  }

  if (start > end || start < 0 || end >= fileSize) {
    throw createError({ statusCode: 416, statusMessage: "Range Not Satisfiable" });
  }

  setResponseStatus(event, 206);
  setResponseHeader(event, "content-range", `bytes ${start}-${end}/${fileSize}`);
  setResponseHeader(event, "content-length", end - start + 1);

  return sendFile(event, path, { start, end });
}
