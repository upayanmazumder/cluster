#!/usr/bin/env python3
"""Reject names with more than one level under upayan.dev, such as a.b.upayan.dev.

The Cloudflare certificate covers `upayan.dev` and `*.upayan.dev` only. A deeper name fails with a
TLS error at the edge, so no visitor can open it. See docs/certificates.md, "Two-level hostnames".

Reads every value in k8s/**/*.yaml. Comments do not count. This covers Ingress hosts, Helm values
and the inline patches in Applications. Rendered manifests are optional arguments. CI passes them to
cover the hosts that a chart in another repository sets by itself.

Limit: CI does not render the Kustomize apps that deploy from their own repository, such as gitorgasm.
A name that only such a repository contains is not checked here.

Usage: python3 scripts/check-hosts.py [RENDERED.yaml ...]
"""
from __future__ import annotations

import pathlib
import re
import sys

try:
    import yaml
except ImportError:
    print("error: PyYAML is required (pip install pyyaml)", file=sys.stderr)
    sys.exit(2)

REPO_ROOT = pathlib.Path(__file__).resolve().parent.parent
DEEP_NAME = re.compile(r"(?<![\w.*-])(?:[a-z0-9*_-]+\.){2,}upayan\.dev(?![\w-]|\.\w)", re.IGNORECASE)
# Every scalar stays a string, so a CRD with an unusual tag does not stop the check.
LOADER = getattr(yaml, "CBaseLoader", yaml.BaseLoader)


def strings(node):
    if isinstance(node, dict):
        for key, value in node.items():
            yield key
            yield from strings(value)
    elif isinstance(node, list):
        for value in node:
            yield from strings(value)
    elif isinstance(node, str):
        yield node


def main() -> int:
    rendered = [pathlib.Path(arg) for arg in sys.argv[1:]]
    files = sorted((REPO_ROOT / "k8s").rglob("*.yaml")) + rendered
    found = set()
    for path in files:
        label = path if path in rendered else path.relative_to(REPO_ROOT)
        try:
            with path.open() as stream:
                for doc in yaml.load_all(stream, Loader=LOADER):
                    if not isinstance(doc, dict):
                        continue
                    meta = doc.get("metadata")
                    name = f"{doc.get('kind', '')}/{meta.get('name', '')}" if isinstance(meta, dict) else ""
                    for text in strings(doc):
                        for host in DEEP_NAME.findall(text):
                            found.add((str(label), name, host.lower()))
        except (OSError, yaml.YAMLError) as error:
            print(f"error: cannot read {label}: {error}", file=sys.stderr)
            return 2
    if found:
        print(f"check-hosts.py: {len(found)} name(s) with more than one level:\n", file=sys.stderr)
        for label, name, host in sorted(found):
            print(f"  - {' '.join(filter(None, (label, name)))}: {host}", file=sys.stderr)
        print("\nThe certificate covers one level only. Use a hyphen, for example a-b.upayan.dev.", file=sys.stderr)
        return 1
    print(f"check-hosts.py: OK — every upayan.dev name in {len(files)} file(s) has one level")
    return 0


if __name__ == "__main__":
    sys.exit(main())
