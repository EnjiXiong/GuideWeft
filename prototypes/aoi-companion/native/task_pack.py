"""Read a portable SAGE task without extracting files or starting a task."""
from input_limits import GOAL_MAX, utf16_length
import hashlib
import json
from pathlib import Path, PurePosixPath
import re
import stat
from urllib.parse import urlsplit
from zipfile import BadZipFile, ZipFile

MAX_FILES = 120
MAX_BYTES = 64 * 1024 * 1024
LEGACY_TASK = 'pbms-pair-v2-20261104'


def safe_name(value):
    if not isinstance(value, str) or not value or len(value) > 400:
        raise ValueError('任务包中的文件名无效。')
    path = PurePosixPath(value)
    if (path.is_absolute() or path.as_posix() != value or value == '.' or '..' in path.parts
            or any(ord(c) < 32 or c in '\\:' for c in value)):
        raise ValueError('任务包包含不安全的文件路径。')
    return value


def bounded_text(value, limit):
    if not isinstance(value, str) or not value.strip() or utf16_length(value.strip()) > limit:
        raise ValueError('任务目标、提示或指南超出支持的长度，或内容为空。')
    return value.strip()


def parse_manifest(read):
    manifest = json.loads(read('manifest.json').decode('utf-8-sig'))
    if not isinstance(manifest, dict):
        raise ValueError('任务清单格式无效。')
    hashes = manifest.get('sha256')
    if not isinstance(hashes, dict) or not 1 <= len(hashes) <= MAX_FILES:
        raise ValueError('缺少可核对的文件清单。')
    spec = manifest.get('sageTask')
    if spec is None and (manifest.get('taskVersion'), manifest.get('packagePurpose')) == (
            LEGACY_TASK, 'private_collaborator_tryout_not_formal_study'):
        spec = {'version': 1, 'url': 'https://pbms.hkust-gz.edu.cn/',
                'goal': manifest.get('speechPrompt'), 'speechPrompt': manifest.get('speechPrompt'),
                'guide': {'title': 'PBMS Word 指南与任务 X 事实', 'path': '03_已载入SAGE的上下文.txt'},
                'materials': sorted(n for n in hashes if n.startswith('04_今晚任务X材料/'))}
        if len(spec['materials']) != 4:
            raise ValueError('任务 X 材料不完整。')
    if not isinstance(spec, dict) or spec.get('version') != 1 or not isinstance(spec.get('guide'), dict):
        raise ValueError('无法识别任务版本，请选择 SAGE 任务包或其 manifest.json。')
    url = bounded_text(spec.get('url'), 2048)
    parsed = urlsplit(url)
    if parsed.scheme not in ('http', 'https') or not parsed.hostname or parsed.username is not None or parsed.password is not None:
        raise ValueError('任务网址必须是普通的 HTTP 或 HTTPS 地址。')
    goal = bounded_text(spec.get('goal'), GOAL_MAX)
    prompt = bounded_text(spec.get('speechPrompt'), GOAL_MAX)
    title = bounded_text(spec['guide'].get('title'), 120)
    guide_path = safe_name(spec['guide'].get('path'))
    facts_path = safe_name(spec['facts']) if 'facts' in spec else None
    materials = spec.get('materials', [])
    if not isinstance(materials, list) or len(materials) > 24:
        raise ValueError('材料索引格式无效。')
    materials = [safe_name(n) for n in materials]
    needed = {guide_path, *materials}
    if facts_path:
        needed.add(facts_path)
    if needed.difference(hashes):
        raise ValueError('指南、事实或材料缺少校验信息。')
    texts = {}
    for name, digest in hashes.items():
        data = read(safe_name(name))
        if not isinstance(digest, str) or hashlib.sha256(data).hexdigest() != digest:
            raise ValueError('文件校验失败，请重新取得完整的任务包。')
        if name in (guide_path, facts_path):
            texts[name] = data.decode('utf-8-sig').strip()
    sections = [texts[guide_path]]
    if facts_path and facts_path != guide_path:
        sections.append('# 任务事实\n' + texts[facts_path])
    missing = [n for n in materials if PurePosixPath(n).name not in '\n'.join(sections)]
    if missing:
        sections.append('# 材料索引\n' + '\n'.join(missing))
    context = bounded_text('\n\n'.join(sections), 3000)
    # Match the host's guide evidence budget before a user replaces an active task.
    chunks = 0
    for block in re.split(r'\n\s*\n', context):
        body = re.sub(r'^#{1,6}\s+[^\n]*(?:\n|$)', '', block).strip()
        chunks += (len(body.encode('utf-16-le')) // 2 + 599) // 600
    if chunks > 16:
        raise ValueError('指南分段过多，请缩短任务包中的上下文。')
    return {'goal': goal, 'url': url, 'guide': {'title': title, 'text': context},
            'materials': materials, 'speechPrompt': prompt}


def load_task_pack(filename):
    path = Path(filename)
    try:
        if path.name == 'manifest.json':
            root = path.parent.resolve()
            remaining = MAX_BYTES

            def read(name):
                nonlocal remaining
                item = root / name
                if item.resolve() != item or not item.is_file() or item.stat().st_size > remaining:
                    raise ValueError('材料缺失、过大或指向任务包外部。')
                with item.open('rb') as stream:
                    data = stream.read(remaining + 1)
                remaining -= len(data)
                if remaining < 0:
                    raise ValueError('任务包过大。')
                return data
            return parse_manifest(read)
        if path.stat().st_size > MAX_BYTES:
            raise ValueError('任务包过大。')
        with ZipFile(path) as archive:
            files = {}
            entries = archive.infolist()
            if len(entries) > MAX_FILES or sum(e.file_size for e in entries) > MAX_BYTES:
                raise ValueError('任务包过大或文件过多。')
            for entry in entries:
                name = safe_name(entry.filename.rstrip('/'))
                if name in files or stat.S_ISLNK(entry.external_attr >> 16) or entry.flag_bits & 1:
                    raise ValueError('任务包含重复、加密或链接文件。')
                files[name] = entry
            manifests = [n for n in files if PurePosixPath(n).name == 'manifest.json']
            if len(manifests) != 1:
                raise ValueError('请选择只含一个 manifest.json 的 SAGE 任务包。')
            prefix = manifests[0][:-len('manifest.json')]

            def read(name):
                entry = files.get(prefix + name)
                if entry is None or entry.is_dir():
                    raise ValueError('任务包缺少清单中的文件。')
                return archive.read(entry)
            return parse_manifest(read)
    except (BadZipFile, OSError, UnicodeError, json.JSONDecodeError, NotImplementedError, RecursionError) as exc:
        raise ValueError('无法读取任务包，请重新选择完整的 ZIP 或 manifest.json。') from exc
