#!/usr/bin/env python3
"""Create and safely inspect a tar package for a non-publishing rehearsal."""
import io
import json
import os
import pathlib
import shutil
import sys
import tarfile


def main():
    if len(sys.argv) != 5:
        raise ValueError('usage: release-pages-package.py PAYLOAD MANIFEST TAR DEST')
    payload, manifest_path, archive, destination = map(pathlib.Path, sys.argv[1:])
    manifest = json.loads(manifest_path.read_bytes())
    files = manifest['files']
    if os.path.lexists(archive) or os.path.lexists(destination):
        raise ValueError('output already exists')
    archive_created = False
    destination_created = False
    try:
        archive_file = archive.open('xb')
        archive_created = True
        with archive_file, tarfile.open(fileobj=archive_file, mode='w', format=tarfile.PAX_FORMAT) as tar:
            for record in files:
                relative = pathlib.PurePosixPath(record['path'])
                if relative.is_absolute() or any(p in ('', '.', '..') for p in relative.parts):
                    raise ValueError('unsafe path')
                path = payload.joinpath(*relative.parts)
                st = path.lstat()
                if not path.is_file() or path.is_symlink() or st.st_nlink != 1:
                    raise ValueError('unsupported entry')
                data = path.read_bytes()
                entry = tarfile.TarInfo('./' + str(relative))
                entry.size = len(data)
                entry.mode = 0o644
                entry.mtime = 0
                tar.addfile(entry, io.BytesIO(data))
        expected = {record['path']: record['size'] for record in files}
        if len(expected) != len(files):
            raise ValueError('duplicate manifest path')
        destination.mkdir(mode=0o700)
        destination_created = True
        seen = set()
        with tarfile.open(archive, 'r:') as tar:
            for member in tar:
                raw = member.name
                if not raw.startswith('./'):
                    raise ValueError('unsafe archive path')
                relative = pathlib.PurePosixPath(raw[2:])
                if relative.is_absolute() or any(p in ('', '.', '..') for p in relative.parts):
                    raise ValueError('unsafe archive path')
                name = str(relative)
                if name in seen or name not in expected or not member.isfile() or member.size != expected[name]:
                    raise ValueError('unexpected archive entry')
                seen.add(name)
                target = destination.joinpath(*relative.parts)
                target.parent.mkdir(parents=True, exist_ok=True)
                source = tar.extractfile(member)
                if source is None:
                    raise ValueError('unreadable archive entry')
                with source, target.open('xb') as output:
                    shutil.copyfileobj(source, output)
        if seen != set(expected):
            raise ValueError('missing archive entry')
    except BaseException:
        if archive_created:
            archive.unlink(missing_ok=True)
        if destination_created:
            shutil.rmtree(destination, ignore_errors=True)
        raise


if __name__ == '__main__':
    try:
        main()
    except Exception as error:
        print(str(error), file=sys.stderr)
        sys.exit(1)
