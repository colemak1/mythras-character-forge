"""Build a single playable Pits HTML. Run with Python 3 and npm, passing an output path."""
import base64
import mimetypes
import re
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

root = Path(__file__).resolve().parents[1] / 'experiments'


def data(file):
    mime = mimetypes.guess_type(file)[0]
    return 'data:' + mime + ';base64,' + base64.b64encode((root / file).read_bytes()).decode()


def bundle(folder):
    source = (root / 'practice-dice.mjs').read_text()
    packages = re.findall(r"https://esm.sh/([\w-]+@[\d.]+)", source)
    subprocess.run(['npm', 'install', '--prefix', str(folder), '--no-audit', '--no-fund',
                    'esbuild@0.25.12', *packages], check=True)
    modules = folder / 'node_modules'
    licenses = []
    for package in packages:
        name = package.split('@')[0]
        source = source.replace('https://esm.sh/' + package, name)
        licenses.append((modules / name / 'LICENSE').read_text().replace('*/', '* /'))
    # Keep the bundler from retaining the entire Three.js namespace.
    source = source.replace('const { Vector3, Quaternion, Matrix4 } = THREE;',
                            "import { Vector3, Quaternion, Matrix4 } from 'three';")
    entry = folder / 'dice.mjs'
    entry.write_text(source)
    js = subprocess.check_output([modules / '.bin/esbuild', entry, '--bundle', '--minify',
                                  '--format=iife', '--global-name=PitsDice'], text=True)
    return '/*\n' + '\n'.join(licenses) + '\n*/\n' + js


def script(js):
    return '<script>' + js.replace('</script>', r'<\/script>') + '</script>'


def build(folder):
    html = (root / 'practice-combat.html').read_text()
    html = re.sub('<link [^>]+https://fonts[^>]+>', '', html)
    def style(match):
        css = (root / match[1]).read_text()
        return '<style>' + css.replace('url(pits-sunset.svg)', 'url("' + data('pits-sunset.svg') + '")') + '</style>'
    html = re.sub(r'<link rel="stylesheet" href="([^?]+)\?v=[^"]+">', style, html)
    html = re.sub(r'src="(../icons/[^"]+)"', lambda m: 'src="' + data(m[1]) + '"', html)
    html = re.sub(r'<script src="([^?]+)\?v=[^"]+"></script>', lambda m: script((root / m[1]).read_text()), html)
    html = html.replace('../index.html#', 'https://colemak1.github.io/mythras-character-forge/#')
    marker = "import('./practice-dice.mjs?v=2')"
    if html.count(marker) != 1:
        raise ValueError('Cannot find the dice loader. Update the offline build before shipping.')
    html = html.replace(marker, 'Promise.resolve(PitsDice)')
    return html.replace('</head>', script(bundle(folder)) + '</head>', 1)


if __name__ == '__main__':
    output = Path(sys.argv[1])
    with TemporaryDirectory() as tmp:
        html = build(Path(tmp))
        if '--legend' in sys.argv[2:]:
            html = html.replace('<html lang="en">', '<html lang="en" data-legend>', 1)
        output.write_text(html)
