#!/usr/bin/env python3
"""Stage the installed production dependency graph of the tested official Harness build."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys

PIN = '22ddee3792402c3e70ec5f86a63c3e3e895a2f60'
source = Path(sys.argv[1]).resolve()
output = Path(sys.argv[2]).resolve()
subprocess.run(['git', '-C', source, 'rev-parse', '--show-toplevel'], check=True, stdout=subprocess.DEVNULL)
if subprocess.check_output(['git', '-C', source, 'rev-parse', 'HEAD'], text=True).strip() != PIN:
    sys.exit('Use the tested official Harness revision ' + PIN)
subprocess.run(['git', '-C', source, 'diff', '--quiet', 'HEAD'], check=True)
output.mkdir(parents=True, exist_ok=False)
modules = output / 'node_modules'
seen = {}


def link(entry, target):
    entry.parent.mkdir(parents=True, exist_ok=True)
    entry.symlink_to(os.path.relpath(target, entry.parent))


def resolve_dependency(pkg, name):
    for ancestor in (pkg, *pkg.parents):
        possible = ancestor / 'node_modules' / name
        if (possible / 'package.json').is_file():
            result = possible.resolve()
            if not result.is_relative_to(source):
                raise ValueError('Dependency outside the pinned source tree: ' + name)
            return result
        if ancestor == source:
            break
    return None


def stage(pkg):
    if pkg in seen:
        return seen[pkg]
    manifest = json.loads((pkg / 'package.json').read_text())
    dest = output / 'packages' / str(len(seen)) / manifest['name'].split('/')[-1]
    seen[pkg] = dest
    if pkg.is_relative_to(source / 'node_modules'):
        shutil.copytree(pkg, dest, symlinks=True, ignore=shutil.ignore_patterns('node_modules'))
    else:
        # Only files declared for distribution in the official workspace package.
        dest.mkdir(parents=True)
        for pattern in ['package.json', 'LICENSE*', 'README.md', *manifest['files']]:
            for file in pkg.glob(pattern):
                relative = file.relative_to(pkg)
                if 'node_modules' in relative.parts:
                    continue
                target = dest / relative
                if file.is_dir():
                    shutil.copytree(file, target, dirs_exist_ok=True, ignore=shutil.ignore_patterns('node_modules'))
                else:
                    target.parent.mkdir(parents=True, exist_ok=True)
                    shutil.copy2(file, target)
    dependencies = set(manifest.get('dependencies', {}))
    optional = set(manifest.get('optionalDependencies', {}))
    peers = set(manifest.get('peerDependencies', {}))
    for name in sorted(dependencies | optional | peers):
        child = resolve_dependency(pkg, name)
        if child:
            link(dest / 'node_modules' / name, stage(child))
        elif name in dependencies - optional:
            raise ValueError('Unresolved dependency: ' + manifest['name'] + ' -> ' + name)
    return dest


entries = {'@deepseek-ai/dsh': 'apps/cli', '@deepseek-ai/dsh-browser-use': 'packages/browser-use/browser-use',
           '@deepseek-ai/dsh-scope': 'packages/core/scope', '@deepseek-ai/dsh-mcp-client': 'packages/mcp/mcp-client',
           '@deepseek-ai/dsh-tool-executor-native': 'packages/core/tool-executor-native',
           '@deepseek-ai/dsh-experimental-voice-input-bundle': 'packages/experimental/voice-input-bundle'}
for name, directory in entries.items():
    link(modules / name, stage(source / directory))
chrome = resolve_dependency(source / 'packages/experimental/browser-use-chrome-devtools-mcp', 'chrome-devtools-mcp')
link(modules / 'chrome-devtools-mcp', stage(chrome))
# Match pnpm's hoisted fallback for packages whose native loader resolves an
# optional platform binary from its own module, rather than from the caller.
for package, dest in seen.items():
    name = json.loads((package / 'package.json').read_text())['name']
    entry = modules / name
    if entry.exists():
        continue
    hoisted = resolve_dependency(source / 'node_modules/.pnpm', name)
    if hoisted in seen:
        link(entry, seen[hoisted])

link(modules / '.bin/dsh', modules / '@deepseek-ai/dsh/lib/bin.js')
shutil.copy2(source / 'LICENSE', output / 'LICENSE')
(output / 'REVISION').write_text(PIN + '\n')
print('Staged', len(seen), 'packages from', PIN)
