# Bundled fonts

Noto Sans Malayalam and Noto Sans Devanagari, SIL Open Font License 1.1 (`OFL.txt`, both copyright lines). Declared in `app/globals.css` as `Sva Noto Sans Malayalam` / `Sva Noto Sans Devanagari`, after the installed system and Noto names, with `unicode-range` limited to each script and `font-display: swap`. A device that already has Noto for the script never downloads these. The service worker keeps both in the offline shell (`public/sw.js`, `FONTS`).

| File | Source release asset | Release zip SHA-256 | File in the zip | Source TTF SHA-256 | woff2 SHA-256 | Size |
| --- | --- | --- | --- | --- | --- | --- |
| `NotoSansMalayalam-v2.104.woff2` | <https://github.com/notofonts/malayalam/releases/download/NotoSansMalayalam-v2.104/NotoSansMalayalam-v2.104.zip> | `2ebd31e79f2893025d659def7784e0ec3557e7ff9ac105adcc82d35782913bf2` | `NotoSansMalayalam/unhinted/slim-variable-ttf/NotoSansMalayalam[wght].ttf` | `94cddc94a03fa9a5e8d1784090ba97b267def6933d60762081eaa003751142c5` | `395a36d21a15121c5e48a884a448d558cd207ea3fabd56dd943fec3bb3a75a42` | 48,876 B |
| `NotoSansDevanagari-v2.007.woff2` | <https://github.com/notofonts/devanagari/releases/download/NotoSansDevanagari-v2.007/NotoSansDevanagari-v2.007.zip> | `820c7da45b1e63562cb41c0a8cac5d9a4202312043a3a040ed1325857ef469b1` | `NotoSansDevanagari/unhinted/slim-variable-ttf/NotoSansDevanagari[wght].ttf` | `bf99bf762743ff3259e73196852520ab0ffe8d384238bff3e4806a84b981e972` | `a787ce2eb07c4d827e981982b36196d7d848a1932bca8240475ce2fac4703e3f` | 88,716 B |

Both are variable fonts with one `wght` axis, 400 to 700. The releases ship TTF/OTF only, so each slim variable TTF was converted to WOFF2 unchanged (no subsetting; WOFF2 is a lossless container) with fontTools 4.46.0:

```sh
python3 -I -c 'import sys; from fontTools.ttLib import TTFont; f = TTFont(sys.argv[1]); f.flavor = "woff2"; f.save(sys.argv[2])' "NotoSansMalayalam[wght].ttf" NotoSansMalayalam-v2.104.woff2
```

To update: download the new release, convert the same file, rename with the new version (the CSS URL changes, so the service worker stores a new shell), and update `FONTS` in `public/sw.js`, the `@font-face` URLs and this table.
