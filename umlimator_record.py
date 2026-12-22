#!/usr/bin/env python3
"""umlimator record media exporters (APNG, 1080p MP4/WebM, 16:9 PPTX, 1200x630 OG card).
Standard library only (+ optional ffmpeg for MP4/WebM with graceful APNG/frame-bundle fallback).
Python 3.9+ compatible.
"""
import base64
import hashlib
import html
import http.client
import io
import json
import os
import re
import shutil
import socket
import struct
import subprocess
import sys
import tempfile
import threading
import time
import urllib.parse
import zipfile
import zlib
from pathlib import Path

EMU_PER_INCH = 914400
SLIDE_CX = 12192000  # 13.333 in (16:9)
SLIDE_CY = 6858000   # 7.5 in
NOTES_CX = 6858000
NOTES_CY = 9144000


def _pure_png(width, height, bg_rgb=(251, 252, 253), accent_rgb=(9, 105, 218), border_rgb=(208, 215, 222)):
    """Generate a valid RGBA PNG in pure Python stdlib (used as offline fallback when Chrome is absent)."""
    def chunk(tag, data):
        return len(data).to_bytes(4, "big") + tag + data + zlib.crc32(tag + data).to_bytes(4, "big")

    bg = bytes((*bg_rgb, 255))
    ac = bytes((*accent_rgb, 255))
    bd = bytes((*border_rgb, 255))
    panel = bytes((255, 255, 255, 255)) if sum(bg_rgb) > 380 else bytes((22, 27, 34, 255))

    rows = []
    top_bar_h = max(12, height // 40)
    pad_x = max(24, width // 20)
    pad_y = max(24, height // 14)
    for y in range(height):
        if y < top_bar_h:
            row = ac * width
        elif pad_y <= y < height - pad_y:
            if y == pad_y or y == height - pad_y - 1:
                row = bg * pad_x + bd * (width - 2 * pad_x) + bg * pad_x
            else:
                row = bg * pad_x + bd + panel * (width - 2 * pad_x - 2) + bd + bg * pad_x
        else:
            row = bg * width
        rows.append(b"\x00" + row)

    raw = b"".join(rows)
    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    return b"".join([
        b"\x89PNG\r\n\x1a\n",
        chunk(b"IHDR", ihdr),
        chunk(b"IDAT", zlib.compress(raw, 6)),
        chunk(b"IEND", b""),
    ])


def _png_size(png_bytes):
    if len(png_bytes) >= 24 and png_bytes[:8] == b"\x89PNG\r\n\x1a\n" and png_bytes[12:16] == b"IHDR":
        return struct.unpack(">II", png_bytes[16:24])
    return 1280, 720


class _CDPClient:
    """Minimal pure-Python stdlib RFC-6455 WebSocket + Chrome DevTools Protocol client."""

    def __init__(self, host, port, ws_path, timeout=15.0):
        self.sock = socket.create_connection((host, port), timeout=timeout)
        self.sock.settimeout(timeout)
        self._buf = bytearray()
        self._seq = 0
        key = base64.b64encode(os.urandom(16)).decode("ascii")
        req = (
            "GET {} HTTP/1.1\r\n"
            "Host: {}:{}\r\n"
            "Upgrade: websocket\r\n"
            "Connection: Upgrade\r\n"
            "Sec-WebSocket-Key: {}\r\n"
            "Sec-WebSocket-Version: 13\r\n\r\n"
        ).format(ws_path, host, port, key).encode("ascii")
        self.sock.sendall(req)
        while b"\r\n\r\n" not in self._buf:
            chunk = self.sock.recv(4096)
            if not chunk:
                raise OSError("CDP WebSocket handshake closed")
            self._buf.extend(chunk)
        end = bytes(self._buf).index(b"\r\n\r\n") + 4
        hdr = bytes(self._buf[:end]).decode("latin-1")
        del self._buf[:end]
        if " 101 " not in hdr.split("\r\n", 1)[0]:
            raise OSError("CDP WebSocket upgrade failed: " + hdr.split("\r\n", 1)[0])

    def _read_exact(self, n):
        while len(self._buf) < n:
            chunk = self.sock.recv(max(4096, n - len(self._buf)))
            if not chunk:
                raise EOFError("CDP socket closed")
            self._buf.extend(chunk)
        out = bytes(self._buf[:n])
        del self._buf[:n]
        return out

    def _send_frame(self, opcode, payload):
        mask = os.urandom(4)
        n = len(payload)
        hdr = bytearray([0x80 | opcode])
        if n < 126:
            hdr.append(0x80 | n)
        elif n < 65536:
            hdr.append(0x80 | 126)
            hdr.extend(struct.pack(">H", n))
        else:
            hdr.append(0x80 | 127)
            hdr.extend(struct.pack(">Q", n))
        hdr.extend(mask)
        masked = bytes(b ^ mask[i & 3] for i, b in enumerate(payload))
        self.sock.sendall(bytes(hdr) + masked)

    def _recv_message(self):
        chunks = []
        while True:
            b0, b1 = self._read_exact(2)
            fin = bool(b0 & 0x80)
            op = b0 & 0x0F
            ln = b1 & 0x7F
            if ln == 126:
                (ln,) = struct.unpack(">H", self._read_exact(2))
            elif ln == 127:
                (ln,) = struct.unpack(">Q", self._read_exact(8))
            if b1 & 0x80:
                mask = self._read_exact(4)
                raw = self._read_exact(ln)
                data = bytes(b ^ mask[i & 3] for i, b in enumerate(raw))
            else:
                data = self._read_exact(ln)
            if op == 0x8:
                raise EOFError("CDP closed")
            if op == 0x9:
                self._send_frame(0xA, data)
                continue
            if op == 0xA:
                continue
            chunks.append(data)
            if fin:
                return b"".join(chunks).decode("utf-8")

    def call(self, method, params=None):
        self._seq += 1
        cid = self._seq
        msg = json.dumps({"id": cid, "method": method, "params": params or {}}).encode("utf-8")
        self._send_frame(0x1, msg)
        while True:
            raw = self._recv_message()
            obj = json.loads(raw)
            if obj.get("id") == cid:
                if "error" in obj:
                    raise RuntimeError("CDP error on {}: {}".format(method, obj["error"]))
                return obj.get("result", {})

    def close(self):
        try:
            self._send_frame(0x8, b"")
        except Exception:
            pass
        try:
            self.sock.close()
        except Exception:
            pass


def _http_get_local_json(port, path):
    conn = http.client.HTTPConnection("127.0.0.1", port, timeout=10.0)
    try:
        conn.request("GET", path, headers={"Host": "127.0.0.1:{}".format(port), "Connection": "close"})
        resp = conn.getresponse()
        body = resp.read()
        if resp.status < 200 or resp.status >= 300:
            raise OSError("Bad HTTP status {} from CDP".format(resp.status))
        return json.loads(body.decode("utf-8"))
    finally:
        conn.close()


def _capture_smooth_cdp(b, page, story_id, steps, w, h, scale, theme, fps, tmp_dir, cli):
    prof = tempfile.mkdtemp(prefix="um_cdp_")
    proc = None
    cdp = None
    try:
        cmd = [
            b, "--headless", "--disable-gpu", "--hide-scrollbars",
            "--user-data-dir={}".format(prof), "--no-first-run", "--no-default-browser-check",
            "--use-mock-keychain", "--password-store=basic",
            "--remote-debugging-port=0",
            "--window-size={},{}".format(w, h),
            "--force-device-scale-factor={}".format(scale),
            "about:blank",
        ]
        proc = subprocess.Popen(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, env=cli.child_env())
        port_holder = []

        def _read_stderr():
            try:
                for raw in iter(proc.stderr.readline, b""):
                    line = raw.decode("utf-8", errors="replace")
                    m = re.search(r"ws://127\.0\.0\.1:(\d+)", line)
                    if m and not port_holder:
                        port_holder.append(int(m.group(1)))
            except Exception:
                pass

        t = threading.Thread(target=_read_stderr, daemon=True)
        t.start()
        deadline = time.monotonic() + 10.0
        cdp_port = None
        active_file = Path(prof) / "DevToolsActivePort"
        while time.monotonic() < deadline:
            if port_holder:
                cdp_port = port_holder[0]
                break
            if active_file.is_file():
                lines = active_file.read_text(encoding="utf-8", errors="replace").splitlines()
                if lines and lines[0].strip().isdigit():
                    cdp_port = int(lines[0].strip())
                    break
            if proc.poll() is not None:
                raise RuntimeError("Chrome exited prematurely")
            time.sleep(0.04)
        if not cdp_port:
            raise TimeoutError("Timed out waiting for Chrome DevTools port")

        targets = _http_get_local_json(cdp_port, "/json/list")
        page_target = next((x for x in targets if x.get("type") == "page" and x.get("webSocketDebuggerUrl")), None)
        if not page_target:
            page_target = next((x for x in targets if x.get("webSocketDebuggerUrl")), None)
        if not page_target:
            raise RuntimeError("No CDP page target found")
        ws_url = urllib.parse.urlparse(page_target["webSocketDebuggerUrl"])
        cdp = _CDPClient("127.0.0.1", ws_url.port or cdp_port, ws_url.path)
        cdp.call("Page.enable")
        cdp.call("Runtime.enable")

        frames = []
        delays = []
        for n, step in enumerate(steps, 1):
            ms = cli.step_ms(step.get("duration"))
            k = max(2, round(ms * fps / 1000))
            frag = "#shot=1&smooth=1&at=0&theme={}&story={}&step={}".format(
                urllib.parse.quote(str(theme), safe=""),
                urllib.parse.quote(str(story_id), safe=""),
                n,
            )
            want_view = json.dumps(step.get("view") if isinstance(step, dict) and isinstance(step.get("view"), str) else None)
            want_story = json.dumps(str(story_id))
            want_step = n - 1
            if n > 1:
                cdp.call("Page.navigate", {"url": "about:blank"})
            cdp.call("Page.navigate", {"url": page.as_uri() + frag})
            wait_end = time.monotonic() + 10.0
            ready = False
            poll_expr = (
                "(() => {"
                " const h = document.querySelector('.umlimator');"
                " const m = window.umlimatorMap;"
                " const st = m && m.state;"
                " const wantView = " + want_view + ";"
                " return document.readyState === 'complete'"
                " && typeof window.__umSeek === 'function'"
                " && !!(h && h.shadowRoot && h.shadowRoot.querySelector('svg.map-svg'))"
                " && !!(st && st.story && st.story.id === " + want_story + " && st.story.step === " + str(want_step) + " && !st.navigating && (!wantView || st.view === wantView));"
                "})()"
            )
            while time.monotonic() < wait_end:
                ev = cdp.call("Runtime.evaluate", {
                    "expression": poll_expr,
                    "returnByValue": True,
                })
                if ev.get("result", {}).get("value") is True:
                    ready = True
                    break
                time.sleep(0.03)
            if not ready:
                raise TimeoutError("Timed out waiting for smooth page ready")

            for i in range(k):
                at = i / (k - 1)
                cdp.call("Runtime.evaluate", {
                    "expression": "new Promise(r => { if (window.__umSeek) window.__umSeek(" + "{:.6f}".format(at) + "); requestAnimationFrame(() => requestAnimationFrame(r)); })",
                    "awaitPromise": True,
                    "returnByValue": True,
                })
                shot = cdp.call("Page.captureScreenshot", {"format": "png"})
                png_bytes = base64.b64decode(shot["data"])
                png = Path(tmp_dir) / ("frame_{:04d}.png".format(len(frames)))
                png.write_bytes(png_bytes)
                frames.append(png)
                delays.append(ms * (i + 1) // k - ms * i // k)
        return frames, delays
    finally:
        if cdp is not None:
            cdp.close()
        if proc is not None:
            try:
                proc.terminate()
                proc.wait(timeout=3)
            except Exception:
                try:
                    proc.kill()
                except Exception:
                    pass
        shutil.rmtree(prof, ignore_errors=True)


def _capture_story_frames(cli, page, story_id, steps, w, h, scale, theme, tmp_dir, fps=30, smooth=False):
    b = cli.chrome()
    if smooth:
        try:
            return _capture_smooth_cdp(b, page, story_id, steps, w, h, scale, theme, fps, tmp_dir, cli)
        except Exception:
            for stale in Path(tmp_dir).glob("frame_*.png"):
                stale.unlink(missing_ok=True)
    frames = []
    delays = []
    for n, step in enumerate(steps, 1):
        ms = cli.step_ms(step.get("duration"))
        if smooth:
            k = max(2, round(ms * fps / 1000))
        else:
            tour = step.get("tour")
            k = max(1, min(6, 2 * len(tour if isinstance(tour, list) else []) - 1))
        for i in range(k):
            png = Path(tmp_dir) / ("frame_{:04d}.png".format(len(frames)))
            frag = "#shot=1{}&theme={}&story={}&step={}".format(
                "&smooth=1" if smooth else "",
                urllib.parse.quote(str(theme), safe=""),
                urllib.parse.quote(str(story_id), safe=""),
                n,
            )
            if k > 1:
                frag += "&at={:.4f}".format(i / (k - 1))
            extra_flags = [] if smooth else ["--force-prefers-reduced-motion"]
            cli.headless(
                b,
                "--virtual-time-budget=8000",
                *extra_flags,
                "--window-size={},{}".format(w, h),
                "--force-device-scale-factor={}".format(scale),
                "--screenshot={}".format(png),
                page.as_uri() + frag,
            )
            if not png.is_file():
                sys.exit("record: Chrome drew no picture of step {}".format(n))
            frames.append(png)
            delays.append(ms * (i + 1) // k - ms * i // k)
    return frames, delays


def _ffmpeg_encode(ffmpeg_bin, fmt, frames, delays, w, h, fps, out_path, tmp_dir, env=None):
    concat_file = Path(tmp_dir) / "concat.txt"
    lines = []
    for f, ms in zip(frames, delays):
        dur = max(0.01, ms / 1000.0)
        p_escaped = str(f.resolve()).replace("'", "'\\''")
        lines.append("file '{}'".format(p_escaped))
        lines.append("duration {:.4f}".format(dur))
    last_escaped = str(frames[-1].resolve()).replace("'", "'\\''")
    lines.append("file '{}'".format(last_escaped))
    concat_file.write_text("\n".join(lines) + "\n", encoding="utf-8")

    # Even dimensions required for yuv420p
    ew = w if w % 2 == 0 else w + 1
    eh = h if h % 2 == 0 else h + 1
    vf = "scale={}:{}:force_original_aspect_ratio=decrease,pad={}:{}:(ow-iw)/2:(oh-ih)/2,format=yuv420p".format(ew, eh, ew, eh)

    codecs = [("libx264", ["-movflags", "+faststart"]), ("mpeg4", ["-q:v", "4"])] if fmt == "mp4" else [
        ("libvpx-vp9", ["-b:v", "1M", "-crf", "30"]), ("libvpx", ["-b:v", "1M"])
    ]
    tmp_out = Path(tmp_dir) / ("encoded." + fmt)
    for codec, extra in codecs:
        cmd = [
            ffmpeg_bin, "-y", "-loglevel", "error",
            "-f", "concat", "-safe", "0", "-i", str(concat_file),
            "-vf", vf, "-r", str(fps), "-c:v", codec, *extra, str(tmp_out),
        ]
        r = subprocess.run(cmd, capture_output=True, text=True, env=env)
        if r.returncode == 0 and tmp_out.is_file() and tmp_out.stat().st_size > 0:
            return tmp_out, codec
    return None, None


def _write_frame_bundle(cli, frames, delays, apng_bytes, out_path, fmt):
    manifest = {
        "requestedFormat": fmt,
        "fallback": "apng+frames",
        "frameCount": len(frames),
        "frames": [{"file": "frames/{:04d}.png".format(i), "durationMs": d} for i, d in enumerate(delays)],
    }
    with cli.replacing(out_path) as tmp:
        with zipfile.ZipFile(tmp, "w", compression=zipfile.ZIP_DEFLATED) as zf:
            zf.writestr("manifest.json", json.dumps(manifest, indent=2) + "\n")
            zf.writestr("animation.png", apng_bytes)
            for i, f in enumerate(frames):
                zf.write(f, "frames/{:04d}.png".format(i))


def record_video(cli, a, page, story, fmt):
    steps = story["steps"]
    w, h = a.size
    fps = getattr(a, "fps", 30) or 30
    smooth = bool(getattr(a, "smooth", False))
    with tempfile.TemporaryDirectory() as tmp:
        frames, delays = _capture_story_frames(cli, page, a.story, steps, w, h, a.scale, a.theme, tmp, fps=fps, smooth=smooth)
        if fmt == "apng":
            cli.apng(frames, delays, a.out)
            return {"story": a.story, "format": "apng", "frames": len(frames), "out": a.out, "bytes": Path(a.out).stat().st_size}

        ffmpeg_bin = _ffmpeg_bin(cli)
        encoded = codec = None
        if ffmpeg_bin:
            encoded, codec = _ffmpeg_encode(ffmpeg_bin, fmt, frames, delays, w, h, fps, a.out, tmp, env=cli.child_env())
            if encoded is not None:
                with cli.replacing(a.out) as tmp_target:
                    shutil.copyfile(encoded, tmp_target)
                return {
                    "story": a.story,
                    "format": fmt,
                    "encoder": "ffmpeg:" + codec,
                    "size": "{}x{}".format(w, h),
                    "frames": len(frames),
                    "out": a.out,
                    "bytes": Path(a.out).stat().st_size,
                }

        # ffmpeg missing, or every encoder failed: an APNG and a ZIP of the frames, beside --out and named for what they
        # are, only when --fallback-bundle asks for them; --out itself is never written with something else
        why = "ffmpeg could not encode {} with any of its encoders".format(fmt) if ffmpeg_bin else "no ffmpeg on PATH"
        if not getattr(a, "fallback_bundle", False):
            sys.exit(_no_encoder(fmt, why))
        fallback_png, bundle = _fallback_paths(a.out)
        cli.apng(frames, delays, str(fallback_png))
        apng_bytes = fallback_png.read_bytes()
        _write_frame_bundle(cli, frames, delays, apng_bytes, str(bundle), fmt)
        print(
            "record: {}: wrote no {}; wrote an APNG to {} and a frame bundle to {} (--fallback-bundle)".format(
                why, a.out, fallback_png, bundle
            ),
            file=sys.stderr,
        )
        return {
            "story": a.story,
            "format": fmt,
            "fallback": "apng+frames",
            "fallbackOut": str(fallback_png),
            "frames": len(frames),
            "out": str(bundle),
            "bytes": bundle.stat().st_size,
        }


def _ffmpeg_bin(cli):
    return None if os.environ.get("UMLIMATOR_NO_FFMPEG") == "1" else cli.program("ffmpeg")


def _no_encoder(fmt, why):
    return ("record: {} needs ffmpeg ({}); nothing written. Install ffmpeg, or pass --fallback-bundle for an animated PNG "
            "and a ZIP of the frames beside --out instead".format(fmt, why))


def _fallback_paths(out):
    """--fallback-bundle's two files beside --out: the APNG (x.png, or x.apng.png when --out is x.png) and the frame
    bundle (x.zip)."""
    out_p = Path(out)
    png = out_p.with_suffix(".apng.png") if out_p.suffix.lower() == ".png" else out_p.with_suffix(".png")
    return png, out_p.with_suffix(".zip")


def _xml_esc(s):
    return html.escape(str(s or ""), quote=True)


def _describe_view_notes(cli, data, vid):
    """Obtain speaker notes for a view using Node describe() when available, else pure Python."""
    model = data.get("map") if isinstance(data.get("map"), dict) else data
    views = [v for v in (model.get("views") or []) if isinstance(v, dict)]
    v = next((x for x in views if x.get("id") == vid), None) or {}
    title = str(v.get("title") or vid)
    caption = str(v.get("caption") or v.get("description") or "")
    notes_lines = [title]
    if caption:
        notes_lines.append(caption)
    if cli.node_bin() and cli.LIB.is_file():
        try:
            desc = cli.js("describe", model, vid)
            if isinstance(desc, str) and desc.strip():
                notes_lines.append("")
                notes_lines.append(desc.strip())
                return "\n".join(notes_lines)
        except (SystemExit, Exception):
            pass
    # Pure-Python fallback notes
    node_ids = [x for x in (v.get("nodeIds") or []) if isinstance(x, str)]
    by_id = {n.get("id"): n for n in (model.get("nodes") or []) if isinstance(n, dict) and n.get("id")}
    for n in (v.get("nodes") or []):
        if isinstance(n, dict) and n.get("id"):
            by_id.setdefault(n["id"], n)
    labels = [str((by_id.get(nid) or {}).get("label") or nid) for nid in node_ids[:20]]
    notes_lines.append("View: {} ({} cards)".format(vid, len(node_ids)))
    if labels:
        notes_lines.append("Elements: " + ", ".join(labels))
    return "\n".join(notes_lines)


def _build_pptx_bytes(title, slides_spec):
    """Build a valid OOXML 16:9 PPTX archive in memory using pure Python stdlib.
    slides_spec: list of {"title": str, "subtitle": str, "notes": str, "png": bytes|None}
    """
    n_slides = len(slides_spec)
    slide_overrides = []
    media_exts = set()
    for idx, sp in enumerate(slides_spec, 1):
        slide_overrides.append(
            '<Override PartName="/ppt/slides/slide{i}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>'.format(i=idx)
        )
        slide_overrides.append(
            '<Override PartName="/ppt/notesSlides/notesSlide{i}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesSlide+xml"/>'.format(i=idx)
        )
        if sp.get("png"):
            media_exts.add("png")

    content_types = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
        '<Default Extension="xml" ContentType="application/xml"/>'
        + ('<Default Extension="png" ContentType="image/png"/>' if "png" in media_exts else "")
        + '<Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>'
        '<Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>'
        '<Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>'
        '<Override PartName="/ppt/notesMasters/notesMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.notesMaster+xml"/>'
        '<Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>'
        + "".join(slide_overrides)
        + "</Types>"
    )

    root_rels = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="ppt/presentation.xml"/>'
        "</Relationships>"
    )

    pres_rels_items = [
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="slideMasters/slideMaster1.xml"/>',
        '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesMaster" Target="notesMasters/notesMaster1.xml"/>',
        '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="theme/theme1.xml"/>',
    ]
    sld_ids = []
    for idx in range(1, n_slides + 1):
        rid = "rId{}".format(idx + 3)
        pres_rels_items.append(
            '<Relationship Id="{}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide{}.xml"/>'.format(rid, idx)
        )
        sld_ids.append('<p:sldId id="{}" r:id="{}"/>'.format(255 + idx, rid))

    presentation_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" '
        'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" '
        'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" saveSubsetFonts="1">'
        '<p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>'
        '<p:notesMasterIdLst><p:notesMasterId r:id="rId2"/></p:notesMasterIdLst>'
        '<p:sldIdLst>' + "".join(sld_ids) + "</p:sldIdLst>"
        '<p:sldSz cx="{}" cy="{}"/>'.format(SLIDE_CX, SLIDE_CY)
        + '<p:notesSz cx="{}" cy="{}"/>'.format(NOTES_CX, NOTES_CY)
        + "</p:presentation>"
    )
    pres_rels = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        + "".join(pres_rels_items)
        + "</Relationships>"
    )

    theme_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Umlimator">'
        '<a:themeElements><a:clrScheme name="Umlimator">'
        '<a:dk1><a:srgbClr val="1F2328"/></a:dk1><a:lt1><a:srgbClr val="FFFFFF"/></a:lt1>'
        '<a:dk2><a:srgbClr val="59636E"/></a:dk2><a:lt2><a:srgbClr val="F6F8FA"/></a:lt2>'
        '<a:accent1><a:srgbClr val="0969DA"/></a:accent1><a:accent2><a:srgbClr val="1A7F37"/></a:accent2>'
        '<a:accent3><a:srgbClr val="8250DF"/></a:accent3><a:accent4><a:srgbClr val="9A6700"/></a:accent4>'
        '<a:accent5><a:srgbClr val="CF222E"/></a:accent5><a:accent6><a:srgbClr val="0F766E"/></a:accent6>'
        '<a:hlink><a:srgbClr val="0969DA"/></a:hlink><a:folHlink><a:srgbClr val="8250DF"/></a:folHlink>'
        '</a:clrScheme><a:fontScheme name="Umlimator"><a:majorFont><a:latin typeface="Inter"/></a:majorFont>'
        '<a:minorFont><a:latin typeface="Inter"/></a:minorFont></a:fontScheme>'
        '<a:fmtScheme name="Umlimator"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst>'
        '<a:lnStyleLst><a:ln w="9525"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst>'
        '<a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst>'
        '<a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst>'
        '</a:fmtScheme></a:themeElements></a:theme>'
    )

    slide_master = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" '
        'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" '
        'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">'
        '<p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>'
        '<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>'
        '</p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" '
        'accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>'
        '<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>'
    )
    slide_master_rels = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>'
        '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/>'
        '</Relationships>'
    )
    slide_layout = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" '
        'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" '
        'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank" preserve="1">'
        '<p:cSld name="Blank"><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>'
        '<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>'
        '</p:spTree></p:cSld></p:sldLayout>'
    )
    slide_layout_rels = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster" Target="../slideMasters/slideMaster1.xml"/>'
        '</Relationships>'
    )
    notes_master = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<p:notesMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" '
        'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" '
        'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">'
        '<p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>'
        '<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>'
        '</p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" '
        'accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/></p:notesMaster>'
    )
    notes_master_rels = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme" Target="../theme/theme1.xml"/>'
        '</Relationships>'
    )

    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("[Content_Types].xml", content_types)
        zf.writestr("_rels/.rels", root_rels)
        zf.writestr("ppt/presentation.xml", presentation_xml)
        zf.writestr("ppt/_rels/presentation.xml.rels", pres_rels)
        zf.writestr("ppt/theme/theme1.xml", theme_xml)
        zf.writestr("ppt/slideMasters/slideMaster1.xml", slide_master)
        zf.writestr("ppt/slideMasters/_rels/slideMaster1.xml.rels", slide_master_rels)
        zf.writestr("ppt/slideLayouts/slideLayout1.xml", slide_layout)
        zf.writestr("ppt/slideLayouts/_rels/slideLayout1.xml.rels", slide_layout_rels)
        zf.writestr("ppt/notesMasters/notesMaster1.xml", notes_master)
        zf.writestr("ppt/notesMasters/_rels/notesMaster1.xml.rels", notes_master_rels)

        for idx, sp in enumerate(slides_spec, 1):
            png = sp.get("png")
            title_txt = _xml_esc(sp.get("title") or title)
            sub_txt = _xml_esc(sp.get("subtitle") or "")
            notes_txt = _xml_esc(sp.get("notes") or "")

            pic_xml = ""
            s_rels = [
                '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout" Target="../slideLayouts/slideLayout1.xml"/>',
                '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesSlide" Target="../notesSlides/notesSlide{}.xml"/>'.format(idx),
            ]
            if png:
                zf.writestr("ppt/media/image{}.png".format(idx), png)
                s_rels.append(
                    '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="../media/image{}.png"/>'.format(idx)
                )
                pw, ph = _png_size(png)
                box_x, box_y = 457200, 1050000
                box_w, box_h = SLIDE_CX - 914400, SLIDE_CY - 1350000
                scale_fit = min(box_w / max(1, pw), box_h / max(1, ph))
                draw_w = int(pw * scale_fit)
                draw_h = int(ph * scale_fit)
                draw_x = box_x + (box_w - draw_w) // 2
                draw_y = box_y + (box_h - draw_h) // 2
                pic_xml = (
                    '<p:pic><p:nvPicPr><p:cNvPr id="4" name="Diagram {idx}"/><p:cNvPicPr><a:picLocks noChangeAspect="1"/></p:cNvPicPr><p:nvPr/></p:nvPicPr>'
                    '<p:blipFill><a:blip r:embed="rId3"/><a:stretch><a:fillRect/></a:stretch></p:blipFill>'
                    '<p:spPr><a:xfrm><a:off x="{x}" y="{y}"/><a:ext cx="{cx}" cy="{cy}"/></a:xfrm>'
                    '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr></p:pic>'
                ).format(idx=idx, x=draw_x, y=draw_y, cx=draw_w, cy=draw_h)

            sub_shape = ""
            if sub_txt and not png:
                sub_shape = (
                    '<p:sp><p:nvSpPr><p:cNvPr id="3" name="Subtitle"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>'
                    '<p:spPr><a:xfrm><a:off x="685800" y="2800000"/><a:ext cx="10820400" cy="1800000"/></a:xfrm>'
                    '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>'
                    '<p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="en-US" sz="2000">'
                    '<a:solidFill><a:srgbClr val="59636E"/></a:solidFill></a:rPr><a:t>{}</a:t></a:r></a:p></p:txBody></p:sp>'
                ).format(sub_txt)

            title_y = 280000 if png else 1700000
            title_h = 620000 if png else 900000
            title_sz = 2400 if png else 4000
            slide_xml = (
                '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                '<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" '
                'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" '
                'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">'
                '<p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>'
                '<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>'
                '<p:sp><p:nvSpPr><p:cNvPr id="2" name="Title"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>'
                '<p:spPr><a:xfrm><a:off x="457200" y="{ty}"/><a:ext cx="{tw}" cy="{th}"/></a:xfrm>'
                '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></p:spPr>'
                '<p:txBody><a:bodyPr/><a:lstStyle/><a:p><a:r><a:rPr lang="en-US" sz="{tsz}" b="1">'
                '<a:solidFill><a:srgbClr val="1F2328"/></a:solidFill></a:rPr><a:t>{tt}</a:t></a:r></a:p></p:txBody></p:sp>'
                '{sub}{pic}'
                '</p:spTree></p:cSld></p:sld>'
            ).format(ty=title_y, tw=SLIDE_CX - 914400, th=title_h, tsz=title_sz, tt=title_txt, sub=sub_shape, pic=pic_xml)

            notes_paras = "".join(
                '<a:p><a:r><a:rPr lang="en-US" sz="1200"/><a:t>{}</a:t></a:r></a:p>'.format(_xml_esc(line))
                for line in (notes_txt.splitlines() or [""])
            )
            notes_xml = (
                '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                '<p:notes xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" '
                'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" '
                'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">'
                '<p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>'
                '<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>'
                '<p:sp><p:nvSpPr><p:cNvPr id="2" name="Notes"/><p:cNvSpPr/><p:nvPr><p:ph type="body" idx="1"/></p:nvPr></p:nvSpPr>'
                '<p:spPr><a:xfrm><a:off x="457200" y="457200"/><a:ext cx="5943600" cy="8229600"/></a:xfrm></p:spPr>'
                '<p:txBody><a:bodyPr/><a:lstStyle/>{}</p:txBody></p:sp>'
                '</p:spTree></p:cSld></p:notes>'
            ).format(notes_paras)

            notes_rels = (
                '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
                '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
                '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="../slides/slide{}.xml"/>'
                '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/notesMaster" Target="../notesMasters/notesMaster1.xml"/>'
                '</Relationships>'
            ).format(idx)

            zf.writestr("ppt/slides/slide{}.xml".format(idx), slide_xml)
            zf.writestr("ppt/slides/_rels/slide{}.xml.rels".format(idx),
                        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' + "".join(s_rels) + "</Relationships>")
            zf.writestr("ppt/notesSlides/notesSlide{}.xml".format(idx), notes_xml)
            zf.writestr("ppt/notesSlides/_rels/notesSlide{}.xml.rels".format(idx), notes_rels)

    return buf.getvalue()


def export_pptx(cli, a, page, data):
    views = cli.pick(page, getattr(a, "views", None))
    model = data.get("map") if isinstance(data.get("map"), dict) else data
    title = str(model.get("title") or page.stem)
    view_objs = {v.get("id"): v for v in (model.get("views") or []) if isinstance(v, dict) and v.get("id")}

    with tempfile.TemporaryDirectory() as tmp:
        stills_dir = Path(tmp) / "stills"
        png_by_view = {}
        try:
            done, failed, _ = cli.stills(page, stills_dir, views, scale=max(1.0, float(a.scale)), theme=a.theme, reader=True, again=True)
            for item in done:
                png_by_view[item["view"]] = Path(item["png"]).read_bytes()
        except Exception:
            pass

        slides_spec = [{
            "title": title,
            "subtitle": "{} views · {} nodes · {} edges".format(
                len(views), len(model.get("nodes") or []), len(model.get("edges") or [])
            ),
            "notes": "{}\nArchitecture presentation generated by Umlimator ({} views).".format(title, len(views)),
            "png": None,
        }]
        for vid in views:
            vo = view_objs.get(vid, {})
            vtitle = str(vo.get("title") or vid)
            png_bytes = png_by_view.get(vid) or _pure_png(1280, 720)
            slides_spec.append({
                "title": vtitle,
                "subtitle": str(vo.get("caption") or ""),
                "notes": _describe_view_notes(cli, data, vid),
                "png": png_bytes,
            })

        pptx_bytes = _build_pptx_bytes(title, slides_spec)
        with cli.replacing(a.out) as tmp_out:
            tmp_out.write_bytes(pptx_bytes)
        return {
            "format": "pptx",
            "aspect": "16:9",
            "slides": len(slides_spec),
            "views": views,
            "out": a.out,
            "bytes": Path(a.out).stat().st_size,
        }


def export_og(cli, a, page, data):
    model = data.get("map") if isinstance(data.get("map"), dict) else data
    views = [v for v in (model.get("views") or []) if isinstance(v, dict) and isinstance(v.get("id"), str)]
    req_view = getattr(a, "view", None)
    if req_view and not any(v.get("id") == req_view for v in views):
        sys.exit("record: no view {!r} in {}".format(req_view, page.name))
    target_view = next((v for v in views if v.get("id") == (req_view or model.get("root"))), views[0] if views else {})
    vid = target_view.get("id") or "overview"
    title = str(model.get("title") or page.stem)
    vtitle = str(target_view.get("title") or vid)
    caption = str(target_view.get("caption") or model.get("subtitle") or "Interactive Architecture Map")
    dark = a.theme == "dark"
    bg = "#0d1117" if dark else "#f6f8fa"
    panel = "#161b22" if dark else "#ffffff"
    fg = "#f0f6fc" if dark else "#1f2328"
    muted = "#9198a1" if dark else "#59636e"
    border = "#30363d" if dark else "#d0d7de"
    accent = "#4493f8" if dark else "#0969da"

    svg_markup = ""
    chrome_ok = False
    try:
        b = cli.chrome()
        if views and vid:
            dom = cli.headless(
                b, "--virtual-time-budget=15000", "--dump-dom",
                "{}#still={}&scale=1&theme={}&reader=1".format(page.as_uri(), urllib.parse.quote(vid, safe=""), a.theme),
            )
            m = re.search(r'<div id="still">(<svg.*?</svg>)</div>', dom, re.S)
            if m:
                svg_markup = m.group(1)
        card_html = (
            "<!doctype html><meta charset='utf-8'><style>"
            "*{box-sizing:border-box}body{margin:0;width:1200px;height:630px;overflow:hidden;"
            "background:" + bg + ";color:" + fg + ";font-family:Inter,-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;"
            "display:flex;align-items:center;justify-content:center;padding:36px}"
            ".card{width:100%;height:100%;background:" + panel + ";border:2px solid " + border + ";border-radius:20px;"
            "display:grid;grid-template-columns:1.1fr 1fr;gap:28px;padding:36px 40px;position:relative;overflow:hidden}"
            ".bar{position:absolute;top:0;left:0;right:0;height:8px;background:" + accent + "}"
            ".left{display:flex;flex-direction:column;justify-content:space-between}"
            ".eyebrow{font:700 14px ui-monospace,monospace;letter-spacing:.12em;text-transform:uppercase;color:" + accent + "}"
            "h1{margin:12px 0 10px;font-size:44px;line-height:1.12;letter-spacing:-.025em}"
            "p{margin:0;font-size:20px;line-height:1.4;color:" + muted + "}"
            ".stats{display:flex;gap:14px;flex-wrap:wrap}"
            ".pill{padding:8px 14px;border-radius:10px;border:1px solid " + border + ";font:600 15px ui-monospace,monospace;color:" + fg + "}"
            ".preview{border:1px solid " + border + ";border-radius:14px;background:" + bg + ";display:flex;align-items:center;justify-content:center;padding:14px;overflow:hidden}"
            ".preview svg{max-width:100%;max-height:100%;width:auto;height:auto}"
            "</style><div class='card'><div class='bar'></div><div class='left'><div>"
            "<div class='eyebrow'>UMLIMATOR · " + html.escape(vtitle) + "</div>"
            "<h1>" + html.escape(title[:70]) + "</h1>"
            "<p>" + html.escape(caption[:140]) + "</p></div>"
            "<div class='stats'>"
            "<span class='pill'>" + str(len(views)) + " views</span>"
            "<span class='pill'>" + str(len(model.get("nodes") or [])) + " nodes</span>"
            "<span class='pill'>" + str(len(model.get("edges") or [])) + " edges</span>"
            "</div></div><div class='preview'>" + (svg_markup or "<div style='color:" + muted + ";font:600 18px monospace'>Architecture Map</div>") + "</div></div>"
        )
        with tempfile.TemporaryDirectory() as tmp:
            hp = Path(tmp) / "og.html"
            hp.write_text(card_html, encoding="utf-8")
            with cli.replacing(a.out) as tmp_png:
                cli.headless(b, "--window-size=1200,630", "--screenshot={}".format(tmp_png.resolve()), hp.as_uri())
                if tmp_png.is_file() and tmp_png.read_bytes()[:8] == b"\x89PNG\r\n\x1a\n":
                    chrome_ok = True
    except Exception:
        chrome_ok = False

    if not chrome_ok:
        png = _pure_png(
            1200, 630,
            bg_rgb=(13, 17, 23) if dark else (246, 248, 250),
            accent_rgb=(68, 147, 248) if dark else (9, 105, 218),
            border_rgb=(48, 54, 61) if dark else (208, 215, 222),
        )
        with cli.replacing(a.out) as tmp_png:
            tmp_png.write_bytes(png)

    return {
        "format": "og",
        "size": "1200x630",
        "view": vid,
        "renderer": "chrome" if chrome_ok else "fallback",
        "out": a.out,
        "bytes": Path(a.out).stat().st_size,
    }


def run_record(cli, a):
    suffix = Path(a.out).suffix.lower()
    fmt = getattr(a, "format", None)
    if not fmt:
        if suffix in (".mp4", ".webm", ".pptx"):
            fmt = suffix[1:]
        else:
            fmt = "apng"

    if fmt == "apng" and getattr(a, "format", None) is None and suffix != ".png":
        sys.exit("record: --out is a .png file, an animated PNG (GIF and MP4 need encoders umlimator does not ship: convert the PNG)")

    page = Path(a.page).resolve()
    data = cli.page_data(page)[0]
    cli._check_out_file(a.out)

    if fmt == "pptx":
        res = export_pptx(cli, a, page, data)
        print(cli.as_json(res, indent=1))
        return res
    if fmt == "og":
        res = export_og(cli, a, page, data)
        print(cli.as_json(res, indent=1))
        return res

    if not a.story:
        sys.exit("record: --story is required for {}".format(fmt))
    stories = data.get("stories") if isinstance(data.get("stories"), list) else []
    story = next((s for s in stories if isinstance(s, dict) and s.get("id") == a.story), None)
    if not story or not story.get("steps"):
        avail = ", ".join(str(s.get("id")) for s in stories if isinstance(s, dict)) or "none"
        sys.exit("record: the page has no story {!r} with steps (it has: {})".format(a.story, avail))
    steps = story["steps"]
    if not isinstance(steps, list):
        sys.exit("record: story {!r}'s steps are not a list".format(a.story))
    bad = [n for n, s in enumerate(steps, 1) if not isinstance(s, dict)]
    if bad:
        sys.exit("record: story {!r} step {} is not an object".format(a.story, bad[0]))

    if fmt in ("mp4", "webm"):
        if getattr(a, "fallback_bundle", False):  # the fallback's own files, checked as --out is, before any frame is taken
            for f in _fallback_paths(a.out):
                cli._check_out_file(f)
                if f.resolve() == page or (f.exists() and os.path.samefile(f, page)):
                    sys.exit("record: --fallback-bundle would write {} over its input page: name another --out".format(f))
        elif not _ffmpeg_bin(cli):  # no ffmpeg and no fallback asked for: said before the story is played
            sys.exit(_no_encoder(fmt, "no ffmpeg on PATH"))

    res = record_video(cli, a, page, story, fmt)
    print(cli.as_json(res, indent=1))
    return res
