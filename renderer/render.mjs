#!/usr/bin/env node
import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve, join, dirname } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { spawn } from "node:child_process";
import { once } from "node:events";

const enums = {
  scene: {
    cabin: "A cabin in the woods",
    rooftop: "Rooftop city",
    lake: "Frozen lake",
    lighthouse: "Lighthouse cove",
  },
  palette: {
    cozy: "Cozy amber and red",
    frosty: "Frosty blue and white",
    neon: "Neon magenta and cyan",
    candy: "Candy pink, mint and gold",
  },
  weather: {
    snow: "Soft snowfall",
    aurora: "Aurora curtains",
    fireworks: "Looping fireworks",
    clear: "Clear starry sky",
  },
};
function parse(args) {
  const o = {
    scene: "cabin",
    palette: "cozy",
    weather: "snow",
    message: "Happy holidays",
    sparkle: 40,
    animate: false,
    draft: false,
    out: "out",
  };
  for (let i = 0; i < args.length; i++) {
    const key = args[i].replace(/^--/, "");
    if (["animate", "draft"].includes(key) && args[i].startsWith("--"))
      o[key] = true;
    else if (
      ["scene", "palette", "weather", "message", "sparkle", "out"].includes(
        key,
      ) &&
      args[i].startsWith("--")
    ) {
      if (args[i + 1] === undefined) throw Error(`Missing value for --${key}`);
      o[key] = args[++i];
    } else throw Error(`Unknown argument: ${args[i]}`);
  }
  for (const key of Object.keys(enums))
    if (!Object.hasOwn(enums[key], o[key]))
      throw Error(`Unknown ${key}: ${o[key]}`);
  if (Array.from(o.message).length > 40)
    throw Error("Message must be at most 40 characters");
  if (
    String(o.sparkle).trim() === "" ||
    !Number.isFinite(Number(o.sparkle)) ||
    Number(o.sparkle) < 0 ||
    Number(o.sparkle) > 100
  )
    throw Error("Sparkle must be a number from 0 to 100");
  o.sparkle = Number(o.sparkle);
  if (o.draft) o.animate = false;
  return o;
}
function encoder(args) {
  const p = spawn(
    "ffmpeg",
    ["-hide_banner", "-loglevel", "error", "-y",
      "-filter_threads", "1", "-filter_complex_threads", "1", ...args],
    { stdio: ["pipe", "ignore", "pipe"] },
  );
  let error = "";
  p.stdin.on("error", () => {});
  p.stderr.on("data", (d) => {
    error += d;
  });
  const done = new Promise((res, rej) => {
    p.on("error", rej);
    p.on("close", (c) =>
      c === 0 ? res() : rej(Error(`ffmpeg: ${error.trim()}`)),
    );
  });
  // Register immediately so encoder failures cannot become unhandled rejections.
  done.catch(() => {});
  return { p, done };
}
async function main(o) {
  const out = resolve(o.out);
  await mkdir(out, { recursive: true });
  const width = o.draft ? 480 : 1600,
    height = o.draft ? 270 : 900;
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROMIUM_PATH
      ? { executablePath: process.env.CHROMIUM_PATH }
      : process.platform === "darwin" ? { channel: "chromium" } : {}),
    args: [
      "--allow-file-access-from-files",
      "--enable-unsafe-swiftshader",
      "--disable-dev-shm-usage",
      ...(process.platform === "darwin" ? ["--use-angle=metal"] : []),
    ],
  });
  try {
    const page = await browser.newPage({
      viewport: { width, height },
      deviceScaleFactor: 1,
    });
    await page.goto(
      pathToFileURL(join(dirname(fileURLToPath(import.meta.url)), "scene.html"))
        .href,
    );
    await page.waitForFunction(() => typeof window.setup === "function");
    await page.evaluate((o) => window.setup(o), o);
    await page.evaluate(([w, h]) => window.resize(w, h), [width, height]);
    await page.evaluate(() => window.frame(0));
    const png = join(out, "still.png");
    const still = await page.evaluate(() =>
      document.querySelector("canvas").toDataURL("image/png").split(",")[1],
    );
    await writeFile(png, Buffer.from(still, "base64"));
    const paths = [png];
    if (o.animate) {
      await page.evaluate(() => window.resize(1280, 720));
      const mp4 = join(out, "loop.mp4");
      const { p, done } = encoder([
        "-f",
        "image2pipe",
        "-vcodec",
        "mjpeg",
        "-framerate",
        "30",
        "-i",
        "-",
        "-an",
        "-c:v",
        "libx264",
        "-preset",
        "veryfast",
        "-crf",
        "20",
        "-vf",
        "scale=in_range=full:out_range=tv:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p",
        "-pix_fmt",
        "yuv420p",
        "-color_range",
        "tv",
        "-colorspace",
        "bt709",
        "-color_trc",
        "bt709",
        "-color_primaries",
        "bt709",
        "-movflags",
        "+faststart",
        "-threads",
        "2",
        mp4,
      ]);
      for (let i = 0; i < 180; i++) {
        const data = await page.evaluate(
          (t) => {
            window.frame(t);
            return document
              .querySelector("canvas")
              .toDataURL("image/jpeg", 0.92)
              .split(",")[1];
          },
          (i * 6) / 179,
        );
        if (!p.stdin.write(Buffer.from(data, "base64")))
          await once(p.stdin, "drain");
      }
      p.stdin.end();
      await done;
      const gif = join(out, "loop.gif");
      const e = encoder([
        "-i",
        mp4,
        "-filter_complex",
        "fps=12,scale=640:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96[p];[b][p]paletteuse=dither=bayer:bayer_scale=3",
        "-loop",
        "0",
        "-threads",
        "2",
        gif,
      ]);
      e.p.stdin.end();
      await e.done;
      paths.push(mp4, gif);
    }
    const json = join(out, "options.json");
    await writeFile(json, JSON.stringify(o, null, 2) + "\n");
    paths.push(json);
    process.stdout.write(paths.join("\n") + "\n");
  } finally {
    await browser.close();
  }
}
if (process.argv.slice(2).length === 1 && process.argv[2] === "--list")
  console.log(JSON.stringify(enums, null, 2));
else {
  let options;
  try {
    options = parse(process.argv.slice(2));
  } catch (e) {
    console.error(e.message.replace(/\s+/g, " "));
    process.exit(2);
  }
  try {
    await main(options);
  } catch (e) {
    console.error(`Render failed: ${e.message.replace(/\s+/g, " ")}`);
    process.exitCode = 1;
  }
}
