"""Reproducible storage of already-authenticated A2 files, independent of zlib versions."""
from pathlib import Path
import sys
from zipfile import ZIP_STORED, ZipFile, ZipInfo


def pack(root, target):
    with ZipFile(target, "x", compression=ZIP_STORED) as archive:
        for path in sorted(root.rglob("*")):
            if path.is_file():
                member = ZipInfo(path.relative_to(root).as_posix(), (1980, 1, 1, 0, 0, 0))
                member.create_system = 3
                member.external_attr = 0o100644 << 16
                archive.writestr(member, path.read_bytes())


if __name__ == "__main__":
    pack(Path(sys.argv[1]), Path(sys.argv[2]))
