"""Generate faithful branding derivatives. Requires Pillow (see branding/requirements.txt)."""
import hashlib
import io
import json
from pathlib import Path
import re
import shutil
import struct

from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
MASTERS = ROOT / 'branding/masters'
WEB = ROOT / 'web/public'
ASSETS = ROOT / 'desktop/msix/Assets'
LISTING = ROOT / 'branding/store-listing'
APP_SIZES = [16, 24, 32, 48, 64, 128, 256]


def canvas(source, width, height=None):
    height = height or width
    # Trim transparent margins only. Every nontransparent source pixel is retained.
    content = source.crop(source.getbbox())
    ratio = min(width * .875 / content.width, height * .875 / content.height)
    size = (max(1, round(content.width * ratio)), max(1, round(content.height * ratio)))
    content = content.resize(size, Image.Resampling.LANCZOS)
    result = Image.new('RGBA', (width, height))
    result.alpha_composite(content, ((width - size[0]) // 2, (height - size[1]) // 2))
    return result


def png(image, path):
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path, optimize=True)


def ico(source, path, sizes):
    # Independent render from master at every size, including the 24px Windows icon.
    frames = []
    for size in sizes:
        stream = io.BytesIO()
        canvas(source, size).save(stream, format='PNG', optimize=True)
        frames.append(stream.getvalue())
    offset = 6 + 16 * len(sizes)
    headers = []
    for size, frame in zip(sizes, frames):
        headers.append(struct.pack('<BBBBHHII', size % 256, size % 256, 0, 0, 1, 32, len(frame), offset))
        offset += len(frame)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(struct.pack('<HHH', 0, 1, len(sizes)) + b''.join(headers) + b''.join(frames))


def main():
    header = MASTERS / 'header.png'
    icon = Image.open(MASTERS / 'icon.png').convert('RGBA')
    version = hashlib.sha256(header.read_bytes() + (MASTERS / 'icon.png').read_bytes()).hexdigest()[:12]
    shutil.copyfile(header, WEB / 'assets/mambooj-header.png')
    ico(icon, WEB / 'favicon.ico', [16, 32, 48])
    ico(icon, ROOT / 'desktop/resources/app.ico', APP_SIZES)
    for name, size in [('favicon-16x16', 16), ('favicon-32x32', 32), ('apple-touch-icon', 180),
                       ('icon-192', 192), ('icon-512', 512)]:
        png(canvas(icon, size), WEB / (name + '.png'))
    for name, base in [('Square44x44Logo', 44), ('Square150x150Logo', 150), ('StoreLogo', 50)]:
        png(canvas(icon, base), ASSETS / (name + '.png'))
        for scale in [100, 125, 150, 200, 400]:
            png(canvas(icon, int(base * scale / 100 + .5)), ASSETS / f'{name}.scale-{scale}.png')
    for size in [16, 24, 32, 48, 64, 256]:
        for suffix in ['', '_altform-unplated']:
            png(canvas(icon, size), ASSETS / f'Square44x44Logo.targetsize-{size}{suffix}.png')
    for name, width, height in [('app-tile', 300, 300), ('medium-logo', 150, 150), ('small-logo', 71, 71),
                                ('box-art', 1080, 1080), ('poster-art', 720, 1080)]:
        png(canvas(icon, width, height), LISTING / (name + '.png'))
    manifest = {'id': '/', 'name': 'MamboOJ', 'short_name': 'MamboOJ', 'start_url': '/',
                'display': 'browser', 'icons': [
                    {'src': f'/icon-{size}.png?v={version}', 'sizes': f'{size}x{size}', 'type': 'image/png', 'purpose': 'any'}
                    for size in [192, 512]]}
    (WEB / 'site.webmanifest').write_text(json.dumps(manifest, indent=2) + '\n')
    # Update cache tokens without changing unrelated HTML or routing.
    for page in [ROOT / 'web/index.html', ROOT / 'web/utilities/privacy.html']:
        source = page.read_text()
        source = re.sub(r'((?:favicon[^"?]*|apple-touch-icon.png|site.webmanifest|/assets/mambooj-header.png))\?v=[a-f0-9]+',
                        lambda match: match[1] + '?v=' + version, source)
        page.write_text(source)
    (ROOT / 'branding/generated.json').write_text(json.dumps({'cacheVersion': version, 'iconResourceId': 1}, indent=2) + '\n')
    print('Generated branding assets, cache version ' + version)


if __name__ == '__main__':
    main()
