#!/usr/bin/env python3
"""umlimator brand init: extract design tokens or brand CSS from a URL or local tokens file
into .umlimator/brand-profile.json with WCAG 2.1 AA contrast verification. Standard library only.
Python 3.9+ compatible.
"""
import colorsys
import json
import os
import re
import urllib.parse
import urllib.request
from pathlib import Path

NAMED_COLORS = {
    "black": "#000000", "white": "#ffffff", "red": "#ff0000", "green": "#008000",
    "blue": "#0000ff", "navy": "#000080", "teal": "#008080", "indigo": "#4b0082",
    "purple": "#800080", "orange": "#ffa500", "gold": "#ffd700", "crimson": "#dc143c",
    "slate": "#708090", "slategray": "#708090", "gray": "#808080", "grey": "#808080",
    "silver": "#c0c0c0", "cyan": "#00ffff", "magenta": "#ff00ff", "yellow": "#ffff00",
}

MAX_FETCH_BYTES = 2 << 20
SAFE_CSS_VAR = re.compile(r"^--um-[a-z0-9-]+$")
SAFE_CSS_VAL = re.compile(r"^[#(),.%\"'a-zA-Z0-9_\s/-]{1,240}$")


def parse_color(raw):
    """Parse #hex, rgb/rgba, hsl/hsla, or basic named CSS color into (r, g, b) in 0..255, or None."""
    if not isinstance(raw, str):
        return None
    s = raw.strip().lower()
    if not s or s.startswith("var("):
        return None
    if s in NAMED_COLORS:
        s = NAMED_COLORS[s]
    if s.startswith("#"):
        h = s[1:]
        if len(h) in (3, 4) and re.fullmatch(r"[0-9a-f]+", h):
            return (int(h[0] * 2, 16), int(h[1] * 2, 16), int(h[2] * 2, 16))
        if len(h) in (6, 8) and re.fullmatch(r"[0-9a-f]+", h):
            return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))
        return None
    m = re.fullmatch(r"rgba?\(\s*([^)]+)\s*\)", s)
    if m:
        parts = [p.strip() for p in re.split(r"[\s,/]+", m.group(1)) if p.strip()]
        if len(parts) >= 3:
            rgb = []
            for p in parts[:3]:
                if p.endswith("%"):
                    val = float(p[:-1]) * 2.55
                else:
                    val = float(p)
                rgb.append(max(0, min(255, int(round(val)))))
            return tuple(rgb)
        return None
    m = re.fullmatch(r"hsla?\(\s*([^)]+)\s*\)", s)
    if m:
        parts = [p.strip() for p in re.split(r"[\s,/]+", m.group(1)) if p.strip()]
        if len(parts) >= 3:
            try:
                hue = float(re.sub(r"deg$", "", parts[0])) % 360.0 / 360.0
                sat = max(0.0, min(1.0, float(parts[1].rstrip("%")) / 100.0))
                lit = max(0.0, min(1.0, float(parts[2].rstrip("%")) / 100.0))
                r, g, b = colorsys.hls_to_rgb(hue, lit, sat)
                return (int(round(r * 255)), int(round(g * 255)), int(round(b * 255)))
            except ValueError:
                return None
    return None


def to_hex(rgb):
    r, g, b = [max(0, min(255, int(round(c)))) for c in rgb]
    return "#{:02x}{:02x}{:02x}".format(r, g, b)


def rel_luminance(rgb):
    def chan(c):
        v = c / 255.0
        return v / 12.92 if v <= 0.03928 else ((v + 0.055) / 1.055) ** 2.4
    r, g, b = rgb
    return 0.2126 * chan(r) + 0.7152 * chan(g) + 0.0722 * chan(b)


def contrast_ratio(c1, c2):
    rgb1 = parse_color(c1) if isinstance(c1, str) else c1
    rgb2 = parse_color(c2) if isinstance(c2, str) else c2
    if rgb1 is None or rgb2 is None:
        return 1.0
    l1 = rel_luminance(rgb1)
    l2 = rel_luminance(rgb2)
    hi, lo = (l1, l2) if l1 >= l2 else (l2, l1)
    return (hi + 0.05) / (lo + 0.05)


def mix_hex(c1, c2, weight_c1):
    rgb1 = parse_color(c1) or (0, 0, 0)
    rgb2 = parse_color(c2) or (255, 255, 255)
    w = max(0.0, min(1.0, float(weight_c1)))
    return to_hex(tuple(rgb1[i] * w + rgb2[i] * (1.0 - w) for i in range(3)))


def ensure_contrast(fg_hex, bg_hex, target_ratio, role, adjustments):
    """Adjust lightness of fg_hex (preserving hue/saturation) until contrast_ratio >= target_ratio."""
    fg_rgb = parse_color(fg_hex)
    bg_rgb = parse_color(bg_hex)
    if fg_rgb is None or bg_rgb is None:
        return fg_hex
    cur_ratio = contrast_ratio(fg_rgb, bg_rgb)
    if cur_ratio >= target_ratio:
        return to_hex(fg_rgb)

    bg_lum = rel_luminance(bg_rgb)
    r, g, b = [c / 255.0 for c in fg_rgb]
    h, l, s = colorsys.rgb_to_hls(r, g, b)
    darken = bg_lum > 0.179

    lo, hi = (0.0, l) if darken else (l, 1.0)
    best = (0, 0, 0) if darken else (255, 255, 255)
    for _ in range(28):
        mid = (lo + hi) / 2.0
        cr, cg, cb = colorsys.hls_to_rgb(h, mid, s)
        cand = (int(round(cr * 255)), int(round(cg * 255)), int(round(cb * 255)))
        if contrast_ratio(cand, bg_rgb) >= target_ratio:
            best = cand
            if darken:
                lo = mid
            else:
                hi = mid
        else:
            if darken:
                hi = mid
            else:
                lo = mid
    fixed = to_hex(best)
    adjustments.append({
        "token": role,
        "from": to_hex(fg_rgb),
        "to": fixed,
        "targetRatio": target_ratio,
        "beforeRatio": round(cur_ratio, 2),
        "afterRatio": round(contrast_ratio(best, bg_rgb), 2),
    })
    return fixed


def _flatten_design_tokens(obj, prefix=(), out_colors=None, out_fonts=None, raw_map=None):
    if out_colors is None:
        out_colors = {}
    if out_fonts is None:
        out_fonts = {}
    if raw_map is None:
        raw_map = {}
    if not isinstance(obj, dict):
        return out_colors, out_fonts, raw_map

    # W3C DTCG ($value / $type) or Style Dictionary (value / type)
    if "$value" in obj or "value" in obj:
        val = obj.get("$value", obj.get("value"))
        tok_type = str(obj.get("$type") or obj.get("type") or "").lower()
        key = ".".join(prefix).lower()
        raw_map[key] = val
        if isinstance(val, str):
            if tok_type in ("fontfamily", "font-family") or "font" in key:
                out_fonts[key] = val
            elif tok_type == "color" or parse_color(val) is not None:
                out_colors[key] = val
        elif isinstance(val, list) and ("font" in key or tok_type in ("fontfamily", "font-family")):
            out_fonts[key] = ", ".join(str(x) for x in val)
        return out_colors, out_fonts, raw_map

    for k, v in obj.items():
        if str(k).startswith("$"):
            continue
        if isinstance(v, dict):
            _flatten_design_tokens(v, prefix + (str(k),), out_colors, out_fonts, raw_map)
        elif isinstance(v, str):
            key = ".".join(prefix + (str(k),)).lower()
            raw_map[key] = v
            if parse_color(v) is not None:
                out_colors[key] = v
            elif "font" in key:
                out_fonts[key] = v
        elif isinstance(v, list) and "font" in ".".join(prefix + (str(k),)).lower():
            key = ".".join(prefix + (str(k),)).lower()
            out_fonts[key] = ", ".join(str(x) for x in v)
    return out_colors, out_fonts, raw_map


def _resolve_aliases(colors, raw_map):
    resolved = {}
    for k, val in colors.items():
        cur = val
        seen = set()
        while isinstance(cur, str) and cur.startswith("{") and cur.endswith("}"):
            ref = cur[1:-1].strip().lower()
            if ref in seen or ref not in raw_map:
                break
            seen.add(ref)
            cur = raw_map[ref]
        if isinstance(cur, str) and parse_color(cur) is not None:
            resolved[k] = to_hex(parse_color(cur))
    return resolved


def parse_tokens_json(data):
    """Parse W3C Design Tokens, Style Dictionary, or Tailwind theme JSON."""
    if not isinstance(data, dict):
        return {}, {}, {}
    name = None
    for k in ("name", "brand", "title"):
        if isinstance(data.get(k), str) and data[k].strip():
            name = data[k].strip()
            break
    # Tailwind config JSON shape
    root = data
    if isinstance(data.get("theme"), dict):
        t = data["theme"]
        merged = {}
        if isinstance(t.get("colors"), dict):
            merged["colors"] = t["colors"]
        if isinstance(t.get("extend"), dict):
            if isinstance(t["extend"].get("colors"), dict):
                merged.setdefault("colors", {}).update(t["extend"]["colors"])
            if isinstance(t["extend"].get("fontFamily"), dict):
                merged["fontFamily"] = t["extend"]["fontFamily"]
        if isinstance(t.get("fontFamily"), dict):
            merged.setdefault("fontFamily", {}).update(t["fontFamily"])
        if merged:
            root = merged
    colors, fonts, raw_map = _flatten_design_tokens(root)
    # Also resolve alias references inside raw_map
    for k, v in raw_map.items():
        if isinstance(v, str) and v.startswith("{") and v.endswith("}") and k not in colors:
            colors[k] = v
    resolved_colors = _resolve_aliases(colors, raw_map)
    return resolved_colors, fonts, ({"name": name} if name else {})


def parse_css_tokens(text):
    """Extract CSS custom properties (--var: value) and theme-color from CSS or HTML text."""
    colors = {}
    fonts = {}
    meta = {}
    # Strip CSS comments
    clean = re.sub(r"/\*[\s\S]*?\*/", " ", text)
    for m in re.finditer(r"(--[A-Za-z0-9_-]+)\s*:\s*([^;{}\n]+)", clean):
        var_name = m.group(1).strip().lower()
        val = m.group(2).strip()
        rgb = parse_color(val)
        if rgb is not None:
            colors[var_name] = to_hex(rgb)
        elif "font" in var_name or "sans" in var_name or "mono" in var_name:
            fonts[var_name] = val
    tm = re.search(r'<meta[^>]+name=["\']theme-color["\'][^>]+content=["\']([^"\']+)["\']', text, re.I)
    if not tm:
        tm = re.search(r'<meta[^>]+content=["\']([^"\']+)["\'][^>]+name=["\']theme-color["\']', text, re.I)
    if tm:
        rgb = parse_color(tm.group(1))
        if rgb is not None:
            colors.setdefault("--theme-color", to_hex(rgb))
    ttl = re.search(r"<title[^>]*>(.*?)</title>", text, re.I | re.S)
    if ttl:
        t = re.sub(r"\s+", " ", ttl.group(1)).strip()
        if t:
            meta["name"] = t[:80]
    return colors, fonts, meta


def parse_tailwind_js(text):
    """Best-effort offline extraction of colors and fontFamily from tailwind.config.js/ts."""
    colors = {}
    fonts = {}
    for m in re.finditer(r"""['"]?([A-Za-z0-9_.-]+)['"]?\s*:\s*['"](#[0-9a-fA-F]{3,8}|rgba?\([^)]+\)|hsla?\([^)]+\))['"]""", text):
        k = m.group(1).lower()
        rgb = parse_color(m.group(2))
        if rgb is not None:
            colors[k] = to_hex(rgb)
    for m in re.finditer(r"""(?:sans|mono|display|body)\s*:\s*\[([^\]]+)\]""", text):
        fk = m.group(0).split(":", 1)[0].strip().lower()
        vals = [x.strip().strip("'\"") for x in m.group(1).split(",") if x.strip()]
        if vals:
            fonts[fk] = ", ".join(vals)
    return colors, fonts, {}


def _pick_token(colors, *candidates):
    for cand in candidates:
        if cand in colors:
            return colors[cand]
    for cand in candidates:
        for k, v in colors.items():
            if cand in k:
                return v
    return None


def synthesize_brand_profile(colors, fonts, source, name=None):
    """Map extracted tokens to Umlimator --um-* CSS variables and enforce WCAG 2.1 AA contrast."""
    raw_bg = _pick_token(
        colors, "--um-bg", "bg", "background", "surface.base", "color.bg", "color.background",
        "surface", "canvas", "neutral.50", "gray.50",
    ) or "#ffffff"
    bg_rgb = parse_color(raw_bg) or (255, 255, 255)
    bg_hex = to_hex(bg_rgb)
    is_dark = rel_luminance(bg_rgb) < 0.179

    raw_panel = _pick_token(colors, "--um-panel", "panel", "surface.card", "card", "surface") or bg_hex
    raw_text = _pick_token(
        colors, "--um-text", "text.primary", "text", "foreground", "ink", "fg", "color.text",
    ) or ("#f0f6fc" if is_dark else "#1f2328")
    raw_muted = _pick_token(
        colors, "--um-muted", "text.muted", "text.secondary", "muted", "secondary-text", "slate",
    ) or ("#9198a1" if is_dark else "#59636e")
    raw_accent = _pick_token(
        colors, "--um-accent", "brand.primary", "color.brand.primary", "color.primary",
        "primary.default", "primary", "accent", "brand", "--theme-color", "link",
    ) or ("#4493f8" if is_dark else "#0969da")
    raw_secondary = _pick_token(
        colors, "--um-violet", "brand.secondary", "color.brand.secondary", "secondary", "accent.secondary",
    ) or ("#ab7df8" if is_dark else "#8250df")
    raw_success = _pick_token(colors, "--um-green", "success", "positive", "green") or ("#3fb950" if is_dark else "#1a7f37")
    raw_warning = _pick_token(colors, "--um-amber", "warning", "amber", "yellow") or ("#d29922" if is_dark else "#9a6700")
    raw_danger = _pick_token(colors, "--um-rose", "danger", "error", "destructive", "rose", "red") or ("#f85149" if is_dark else "#cf222e")
    raw_border = _pick_token(colors, "--um-border", "border", "outline", "divider") or mix_hex(raw_text, bg_hex, 0.16)
    raw_border2 = _pick_token(colors, "--um-border-2", "border.strong", "border-2") or mix_hex(raw_text, bg_hex, 0.30)

    adjustments = []
    panel_hex = to_hex(parse_color(raw_panel) or bg_rgb)
    text_hex = ensure_contrast(raw_text, bg_hex, 4.5, "--um-text", adjustments)
    # Also ensure text passes on panel_hex
    text_hex = ensure_contrast(text_hex, panel_hex, 4.5, "--um-text", adjustments)
    muted_hex = ensure_contrast(raw_muted, bg_hex, 4.5, "--um-muted", adjustments)
    accent_hex = ensure_contrast(raw_accent, bg_hex, 3.0, "--um-accent", adjustments)
    cyan_hex = ensure_contrast(raw_accent, bg_hex, 4.5, "--um-cyan", adjustments)
    violet_hex = ensure_contrast(raw_secondary, bg_hex, 4.5, "--um-violet", adjustments)
    green_hex = ensure_contrast(raw_success, bg_hex, 4.5, "--um-green", adjustments)
    amber_hex = ensure_contrast(raw_warning, bg_hex, 4.5, "--um-amber", adjustments)
    rose_hex = ensure_contrast(raw_danger, bg_hex, 4.5, "--um-rose", adjustments)

    # Pick accent foreground (#ffffff or #111827) with >= 4.5:1 on accent_hex
    white_cr = contrast_ratio("#ffffff", accent_hex)
    dark_cr = contrast_ratio("#111827", accent_hex)
    accent_fg = "#ffffff" if white_cr >= dark_cr else "#111827"
    if max(white_cr, dark_cr) < 4.5:
        accent_fg = ensure_contrast(accent_fg, accent_hex, 4.5, "--um-accent-fg", adjustments)

    border_hex = to_hex(parse_color(raw_border) or parse_color(mix_hex(text_hex, bg_hex, 0.16)))
    border2_hex = ensure_contrast(raw_border2, bg_hex, 3.0, "--um-border-2", adjustments)

    sans_font = _pick_token(fonts, "--um-sans", "sans", "font.sans", "body", "fontfamily.sans")
    mono_font = _pick_token(fonts, "--um-mono", "mono", "font.mono", "code", "fontfamily.mono")

    css_vars = {
        "--um-bg": bg_hex,
        "--um-bg-2": mix_hex(text_hex, bg_hex, 0.04),
        "--um-stage-bg": bg_hex,
        "--um-panel": panel_hex,
        "--um-panel-2": mix_hex(text_hex, panel_hex, 0.05),
        "--um-mask": panel_hex,
        "--um-text": text_hex,
        "--um-muted": muted_hex,
        "--um-border": border_hex,
        "--um-border-2": border2_hex,
        "--um-accent": accent_hex,
        "--um-accent-fg": accent_fg,
        "--um-cyan": cyan_hex,
        "--um-k-public": accent_hex,
        "--um-w-feeds": accent_hex,
        "--um-violet": violet_hex,
        "--um-green": green_hex,
        "--um-amber": amber_hex,
        "--um-rose": rose_hex,
    }
    if sans_font and SAFE_CSS_VAL.fullmatch(str(sans_font)):
        css_vars["--um-sans"] = str(sans_font)
    if mono_font and SAFE_CSS_VAL.fullmatch(str(mono_font)):
        css_vars["--um-mono"] = str(mono_font)

    text_ratio = round(contrast_ratio(text_hex, bg_hex), 2)
    muted_ratio = round(contrast_ratio(muted_hex, bg_hex), 2)
    accent_fg_ratio = round(contrast_ratio(accent_fg, accent_hex), 2)
    ui_ratio = round(contrast_ratio(accent_hex, bg_hex), 2)
    border_ui_ratio = round(contrast_ratio(border2_hex, bg_hex), 2)

    return {
        "schemaVersion": 1,
        "name": name or (Path(source).stem if not str(source).startswith(("http://", "https://")) else urllib.parse.urlsplit(source).netloc),
        "source": str(source),
        "skin": "editorial-dark" if is_dark else "editorial-light",
        "tokens": {"colors": colors, "fonts": fonts},
        "cssVariables": css_vars,
        "wcag": {
            "level": "AA",
            "textRatio": text_ratio,
            "mutedRatio": muted_ratio,
            "accentFgRatio": accent_fg_ratio,
            "uiRatio": ui_ratio,
            "borderUiRatio": border_ui_ratio,
            "aaTextPass": text_ratio >= 4.5 and muted_ratio >= 4.5 and accent_fg_ratio >= 4.5,
            "aaUiPass": ui_ratio >= 3.0 and border_ui_ratio >= 3.0,
            "adjustments": adjustments,
        },
    }


def _fetch_url(url):
    req = urllib.request.Request(url, headers={"User-Agent": "umlimator/brand-init"})
    with urllib.request.urlopen(req, timeout=15) as resp:
        ct = (resp.headers.get("Content-Type") or "").lower()
        data = resp.read(MAX_FETCH_BYTES + 1)
        if len(data) > MAX_FETCH_BYTES:
            raise ValueError("response exceeded 2 MiB limit")
        return ct, data.decode("utf-8", "replace")


def init_brand(source, offline=False):
    """Extract brand tokens from a local file or URL and return a WCAG-verified brand profile dict."""
    src = str(source).strip()
    is_url = src.startswith("http://") or src.startswith("https://")
    if is_url:
        if offline or os.environ.get("UMLIMATOR_OFFLINE"):
            raise ValueError("brand init: cannot fetch URL when --offline or UMLIMATOR_OFFLINE is set")
        ct, text = _fetch_url(src)
        colors, fonts, meta = {}, {}, {}
        if "json" in ct or text.lstrip().startswith("{"):
            try:
                colors, fonts, meta = parse_tokens_json(json.loads(text))
            except ValueError:
                pass
        if not colors:
            c2, f2, m2 = parse_css_tokens(text)
            colors.update(c2)
            fonts.update(f2)
            meta.update(m2)
            # Fetch up to 3 same-origin linked stylesheets
            base_host = urllib.parse.urlsplit(src).netloc
            links = re.findall(r'<link[^>]+rel=["\']stylesheet["\'][^>]+href=["\']([^"\']+)["\']', text, re.I)
            for href in links[:3]:
                full = urllib.parse.urljoin(src, href)
                if urllib.parse.urlsplit(full).netloc != base_host:
                    continue
                try:
                    _, css_text = _fetch_url(full)
                    c3, f3, _ = parse_css_tokens(css_text)
                    colors.update(c3)
                    fonts.update(f3)
                except Exception:
                    pass
        return synthesize_brand_profile(colors, fonts, src, meta.get("name"))

    p = Path(src)
    if not p.is_file():
        raise ValueError(f"brand init: no file at {src}")
    text = p.read_text(encoding="utf-8-sig")
    if p.suffix.lower() == ".json" or text.lstrip().startswith("{"):
        data = json.loads(text)
        colors, fonts, meta = parse_tokens_json(data)
    elif p.suffix.lower() == ".css":
        colors, fonts, meta = parse_css_tokens(text)
    elif p.suffix.lower() in (".js", ".cjs", ".mjs", ".ts"):
        colors, fonts, meta = parse_tailwind_js(text)
        c2, f2, _ = parse_css_tokens(text)
        colors.update(c2)
        fonts.update(f2)
    else:
        colors, fonts, meta = parse_css_tokens(text)
    return synthesize_brand_profile(colors, fonts, src, meta.get("name"))


def build_brand_css(profile):
    """Build sanitized CSS override rules from a brand profile dict."""
    if not isinstance(profile, dict):
        return ""
    vars_dict = profile.get("cssVariables")
    if not isinstance(vars_dict, dict):
        return ""
    decls = []
    for k, v in vars_dict.items():
        if isinstance(k, str) and SAFE_CSS_VAR.fullmatch(k) and isinstance(v, str):
            val = v.strip()
            if SAFE_CSS_VAL.fullmatch(val) and "/*" not in val and "</" not in val:
                decls.append(f"{k}: {val};")
    if not decls:
        return ""
    body = " ".join(decls)
    return (
        f"\n/* umlimator brand overrides */\n"
        f":root, :root[data-theme=\"light\"], :root[data-theme=\"dark\"], "
        f"[data-skin], umlimator-map, :host {{ {body} }}\n"
    )
