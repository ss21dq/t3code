// @ts-nocheck -- throwaway e2e proof: real key, mouse and clipboard events on macOS, Windows and Linux
import * as CP from "node:child_process"; import * as FS from "node:fs"; import * as OS from "node:os"; import * as P from "node:path"; import * as RL from "node:readline";
import { out, sleep } from "./e2eSrv.ts"; import * as D from "./e2eDesk.ts";
export const MAC = process.platform === "darwin", WIN = process.platform === "win32", MOD = MAC ? "cmd" : "ctrl";
const run = (c, a, o = {}) => { const r = CP.spawnSync(c, a, { encoding: "utf8", timeout: 30_000, ...o }); return { code: r.status, text: `${r.stdout ?? ""}${r.stderr ?? ""}`.trim() }; };
export async function real(root) {
  let app, page, ps, wait = [], caps = false, mouseDown;
  const send = (s) => new Promise((r) => { wait.push(r); ps.stdin.write(`${s}\n`); });
  const X = { ...process.env };
  if (WIN) { ps = CP.spawn("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", P.join(import.meta.dirname, "e2eKeys.ps1")], { stdio: ["pipe", "pipe", "inherit"], env: D.cleanEnv({ PSModulePath: "" }) }); const ready = new Promise((r) => wait.push(r)); RL.createInterface({ input: ps.stdout }).on("line", (l) => wait.shift()?.(l)); out(`key helper ${await ready}`); }
  const capsBin = P.join(root, "caps");
  if (MAC) {
    FS.writeFileSync(`${capsBin}.swift`, `import Foundation\nimport CoreGraphics\nimport IOKit\nimport IOKit.hid\nimport IOKit.hidsystem\nvar c: io_connect_t = 0\nlet s = IOServiceGetMatchingService(kIOMainPortDefault, IOServiceMatching("IOHIDSystem"))\nlet o = IOServiceOpen(s, mach_task_self_, UInt32(kIOHIDParamConnectType), &c)\nvar r: kern_return_t = -1\nif CommandLine.arguments.count > 1 { r = IOHIDSetModifierLockState(c, Int32(kIOHIDCapsLockState), CommandLine.arguments[1] == "on") }\nusleep(200000)\nvar b = false\nlet g = IOHIDGetModifierLockState(c, Int32(kIOHIDCapsLockState), &b)\nprint("open", o, "set", r, "get", g, "caps", b, "flags", CGEventSource.flagsState(.combinedSessionState).contains(.maskAlphaShift))\n`);
    const b = run("swiftc", ["-O", `${capsBin}.swift`, "-o", capsBin], { timeout: 180_000 }); out(`caps helper ${b.code} ${b.text.slice(0, 300)}`);
    const sw = P.join(root, "mode.swift"); FS.writeFileSync(sw, `import CoreGraphics\nlet d = CGMainDisplayID()\nlet o = [kCGDisplayShowDuplicateLowResolutionModes as String: true] as CFDictionary\nlet all = (CGDisplayCopyAllDisplayModes(d, o) as! [CGDisplayMode]).sorted { $0.width < $1.width }\nif let m = all.first(where: { $0.width >= 1440 && $0.height >= 860 }) { var c: CGDisplayConfigRef?; CGBeginDisplayConfiguration(&c); CGConfigureDisplayWithDisplayMode(c, d, m, nil); print("set", CGCompleteDisplayConfiguration(c, .forSession).rawValue, m.width, m.height) }\n`); out(`display ${run("swift", [sw], { timeout: 120_000 }).text.slice(0, 200)}`);
  }
  const osa = (s) => { const r = run("osascript", ["-e", s]); if (r.code) out(`osascript ${r.text.slice(0, 200)}`); return r.text; }, jxa = (s) => { const r = run("osascript", ["-l", "JavaScript", "-e", s]); if (r.code) out(`jxa ${r.text.slice(0, 300)}`); return r.text; };
  const CODE = { a: 0, b: 11, f: 3, j: 38, u: 32, v: 9, y: 16, z: 6, Return: 36, BackSpace: 51, End: 119 }, VK = { ctrl: 17, alt: 18, shift: 16 }, BIT = { shift: 0x20000, ctrl: 0x40000, alt: 0x80000, cmd: 0x100000 }, MK = { shift: 56, ctrl: 59, alt: 58, cmd: 55 };
  // one osascript for the whole run: a line is a JSON list of [keycode, down, flags] or {click:[x,y]}
  Object.assign(CODE, { Escape: 53, c: 8, d: 2 }); let osaKeys, osaWait = [];
  if (MAC) { osaKeys = CP.spawn("osascript", ["-l", "JavaScript", "-e", `ObjC.import("CoreGraphics"); ObjC.import("Foundation"); const i=$.NSFileHandle.fileHandleWithStandardInput, o=$.NSFileHandle.fileHandleWithStandardOutput; const say=(s)=>o.writeData($(s+"\\n").dataUsingEncoding(4)); say("ready"); let b=""; for(;;){ const d=i.availableData; if(!Number(d.length)) break; b+=ObjC.unwrap($.NSString.alloc.initWithDataEncoding(d,4)); let n; while((n=b.indexOf("\\n"))>=0){ const l=JSON.parse(b.slice(0,n)); b=b.slice(n+1); if(l.click){ const p=$.CGPointMake(l.click[0],l.click[1]); const m=(t)=>$.CGEventPost($.kCGHIDEventTap,$.CGEventCreateMouseEvent($(),t,p,$.kCGMouseButtonLeft)); m($.kCGEventMouseMoved); delay(0.12); m($.kCGEventLeftMouseDown); delay(0.04); m($.kCGEventLeftMouseUp); } else for(const [c,w,f] of l){ const e=$.CGEventCreateKeyboardEvent($(),c,w); $.CGEventSetFlags(e,f); $.CGEventPost($.kCGHIDEventTap,e); delay(0.012); } say("ok"); } }`], { stdio: ["pipe", "pipe", "inherit"] }); const r = new Promise((x) => osaWait.push(x)); RL.createInterface({ input: osaKeys.stdout }).on("line", (l) => osaWait.shift()?.(l)); out(`mac key helper ${await Promise.race([r, sleep(30_000).then(() => "SILENT")])}`); }
  const mac = (o) => new Promise((r) => { osaWait.push(r); osaKeys.stdin.write(`${JSON.stringify(o)}\n`); });
  /** One key or a few letters at once, no waiting after. */
  const fast = async (k) => { if (MAC) return mac((CODE[k] === undefined ? [...k] : [k]).flatMap((c) => [[CODE[c], true, 0], [CODE[c], false, 0]])); if (WIN) return k === "Escape" ? send("tap 27") : send(`type ${k}`); return run("xdotool", k === "Escape" ? ["key", k] : ["type", "--delay", "12", k]); };
  const quick = async (x, y) => { const o = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getContentBounds()), X1 = Math.round(o.x + x), Y1 = Math.round(o.y + y); if (MAC) await mac({ click: [X1, Y1] }); else if (WIN) await send(`click ${X1} ${Y1}`); };
  const bind = (a) => { app = a.app; page = a.page; };
  const front = async () => {
    if (MAC) { await app.evaluate(({ app, BrowserWindow }) => { app.focus({ steal: true }); BrowserWindow.getAllWindows()[0].focus(); }); osa(`tell application "System Events" to set frontmost of (first process whose unix id is ${app.process().pid}) to true`); await sleep(500); return; }
    if (WIN) { const h = await (await app.browserWindow(page)).evaluate((b) => { b.setPosition(0, 0); b.show(); b.focus(); const x = b.getNativeWindowHandle(); return String(x.length === 8 ? x.readBigUInt64LE() : x.readUInt32LE()); }); const r = await send(`front ${h}`); if (r.split(" ")[2] !== h) out(`NOT IN FRONT: wanted ${h}, got ${r}`); await sleep(200); return; }
    await (await app.browserWindow(page)).evaluate((b) => { b.show(); b.focus(); }); await sleep(300);
  };
  const key = async (k, gap = 450) => { const p = k.split("+"), c = p.pop();
    if (MAC) { let f = caps ? 0x10000 : 0; const steps = []; for (const m of p) { f |= BIT[m]; steps.push([MK[m], true, f]); } steps.push([CODE[c], true, f], [CODE[c], false, f]); for (const m of p.toReversed()) { f &= ~BIT[m]; steps.push([MK[m], false, f]); }
      jxa(`ObjC.import("CoreGraphics"); for (const [c,d,f] of ${JSON.stringify(steps)}) { const e=$.CGEventCreateKeyboardEvent($(), c, d); $.CGEventSetFlags(e, f); $.CGEventPost($.kCGHIDEventTap, e); delay(0.02); }`); }
    else if (WIN) { const code = { Return: 13, BackSpace: 8, End: 35 }[c] ?? c.toUpperCase().charCodeAt(0); await send(p.length ? `combo ${p.map((x) => VK[x]).join(",")} ${code} 0 1 20` : `tap ${code}`); }
    else run("xdotool", ["key", k]);
    await sleep(gap); };
  const type = async (s) => { if (MAC) osa(`tell application "System Events" to keystroke ${JSON.stringify(s)}`); else if (WIN) await send(`type ${s}`); else run("xdotool", ["type", "--delay", "25", s]); await sleep(350); };
  const setCaps = async (on) => { if (caps === on) return caps; let say;
    if (MAC) { say = run(capsBin, [on ? "on" : "off"]).text; caps = on; } else if (WIN) { say = await send("tap 20"); caps = / caps=True$/.test(say); } else { run("xdotool", ["key", "Caps_Lock"]); say = /Caps Lock:\s+(on|off)/.exec(run("xset", ["q"]).text)?.[1]; caps = say === "on"; }
    await sleep(300); out(`caps lock ${on ? "on" : "off"}: ${say}`); return caps; };
  const click = async (x, y) => { const o = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getContentBounds()), X1 = Math.round(o.x + x), Y1 = Math.round(o.y + y);
    if (MAC) D.drag([[X1, Y1], [X1, Y1]]); else if (WIN) await send(`click ${X1} ${Y1}`); else run("xdotool", ["mousemove", String(X1), String(Y1), "click", "1"]); await sleep(450); };
  const center = async (loc) => { const b = await loc.boundingBox(); await click(b.x + b.width / 2, b.y + b.height / 2); };
  let clipper; const clip = async (f) => {
    if (MAC) { for (let i = 0; i < 5; i++) { const got = jxa(`ObjC.import("AppKit"); const pb=$.NSPasteboard.generalPasteboard; pb.clearContents; pb.writeObjects($([$.NSURL.fileURLWithPath(${JSON.stringify(f)})])); delay(1.5); (pb.pasteboardItems.js||[]).map(i=>ObjC.unwrap(i.stringForType("public.file-url"))).join()`); if (got.includes("note.txt")) return; out(`clipboard try ${i + 1}: ${got.slice(0, 200)}`); } throw new Error("clipboard"); }
    if (WIN) { const r = run("powershell", ["-NoProfile", "-STA", "-Command", `Set-Clipboard -Path '${f}'; (Get-Clipboard -Format FileDropList | % { $_.Name })`], { env: D.cleanEnv({ PSModulePath: "" }) }); if (!r.text.includes("note.txt")) throw new Error(`clipboard ${r.text}`); return; }
    clipper?.kill(); clipper = CP.spawn("xclip", ["-selection", "clipboard", "-t", "text/uri-list", "-quiet"], { stdio: ["pipe", "ignore", "ignore"] }); clipper.stdin.end(`file://${f}\r\n`); await sleep(500); };
  const screen = async (n) => { const f = P.join(root, `${n}.png`);
    if (MAC) { run("screencapture", ["-x", f]); run("sips", ["-Z", "1300", f]); } else if (WIN) run("powershell", ["-NoProfile", "-Command", `Add-Type -AssemblyName System.Windows.Forms,System.Drawing; $b=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $i=New-Object System.Drawing.Bitmap $b.Width,$b.Height; $g=[System.Drawing.Graphics]::FromImage($i); $g.CopyFromScreen(0,0,0,0,$i.Size); $i.Save('${f}')`], { env: D.cleanEnv({ PSModulePath: "" }) }); else run("import", ["-window", "root", f]);
    if (FS.existsSync(f)) await D.png(`${D.LABEL}-${n}`, FS.readFileSync(f)); else out(`no screen picture for ${n}`); };
  /** Largest window that fits this screen, at its top left. */
  const place = () => app.evaluate(({ BrowserWindow, screen }) => { const w = BrowserWindow.getAllWindows()[0], b = screen.getPrimaryDisplay().workArea; w.setBounds({ x: b.x, y: b.y, width: Math.min(1440, b.width), height: Math.min(880, b.height) }); return { screen: b, window: w.getBounds(), scale: screen.getPrimaryDisplay().scaleFactor }; });
  return { bind, fast, quick, front, key, type, setCaps, click, center, clip, screen, place, native: () => app.evaluate(({ webContents }) => webContents.getFocusedWebContents()?.getType() ?? "none"), end: async () => { if (caps) await setCaps(false); ps?.kill(); osaKeys?.kill(); clipper?.kill(); } };
}
/** Same edit Settings makes: the command's old rules go, the new one comes last. The running app follows the file. */
export const rebind = async (home, rules) => { const f = P.join(home, "userdata", "keybindings.json"); let now = []; try { now = JSON.parse(FS.readFileSync(f, "utf8")); } catch {} const names = new Set(rules.map((r) => r.command)); FS.writeFileSync(f, JSON.stringify([...now.filter((r) => !names.has(r.command)), ...rules], null, 2)); await sleep(3500); return now.length; };
/** Gets past first run on every platform. */
export const begin = async (a) => { await a.onboarded(); for (const n of ["Start without an agent", "Start"]) { const b = a.page.getByRole("button", { name: n, exact: true }).filter({ visible: true }).first(); if (await b.count()) { await b.click(); await sleep(1500); } } };
export const info = () => out(`os ${OS.version()} ${OS.release()} ${OS.arch()}${MAC ? ` macOS ${run("sw_vers", ["-productVersion"]).text}` : ""} node ${process.version}`);
