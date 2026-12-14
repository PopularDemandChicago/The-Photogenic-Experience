import { readdir, readFile } from "fs/promises";
import path from "path";
import { put } from "@vercel/blob";

const root = path.join(process.cwd(), "client-galleries");
const token = process.env.BLOB_READ_WRITE_TOKEN?.trim();

const CONTENT_TYPES = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".json": "application/json",
};

if (!token) {
  console.error("Set BLOB_READ_WRITE_TOKEN before uploading galleries.");
  process.exit(1);
}

async function upload(pathname, bytes) {
  const contentType = CONTENT_TYPES[path.extname(pathname).toLowerCase()] || "application/octet-stream";
  await put(pathname, bytes, {
    access: "private",
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType,
    token,
    multipart: bytes.length > 4 * 1024 * 1024,
    cacheControlMaxAge: pathname.endsWith("events.json") ? 60 : 60 * 60 * 24 * 30,
  });
}

const events = await readFile(path.join(root, "events.json"));
await upload("galleries/events.json", events);
console.log("uploaded events.json");

const eventsDir = await readdir(root, { withFileTypes: true });
let count = 0;
for (const event of eventsDir) {
  if (!event.isDirectory()) continue;
  const eventDir = path.join(root, event.name);
  const kinds = await readdir(eventDir, { withFileTypes: true });
  for (const kind of kinds) {
    if (!kind.isDirectory()) continue;
    const files = await readdir(path.join(eventDir, kind.name));
    for (const filename of files) {
      if (filename.startsWith(".")) continue;
      const bytes = await readFile(path.join(eventDir, kind.name, filename));
      await upload(`galleries/${event.name}/${kind.name}/${filename}`, bytes);
      count += 1;
      console.log(`${count} ${event.name}/${kind.name}/${filename}`);
    }
  }
}

console.log(`Done. ${count} files uploaded.`);
