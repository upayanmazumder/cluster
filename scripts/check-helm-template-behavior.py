#!/usr/bin/env python3
"""Exercise Git-chart value layering with real Helm and an isolated clone transport."""

import os
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

import yaml


class HelmValuesTest(unittest.TestCase):
    def test_source_and_cross_source_values_keep_order(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            scripts = root / "scripts"
            scripts.mkdir()
            shutil.copyfile(Path(__file__).with_name("helm-template-all.sh"), scripts / "helm-template-all.sh")
            chart = root / "fixture" / "chart"
            (chart / "templates").mkdir(parents=True)
            (chart / "Chart.yaml").write_text("apiVersion: v2\nname: fixture\nversion: 0.1.0\n")
            (chart / "values.yaml").write_text("replicas: 1\nimage: default\n")
            (chart / "prod.yaml").write_text("replicas: 3\nimage: production\n")
            (chart / "images.yaml").write_text("image: pinned\n")
            (chart / "templates" / "config.yaml").write_text(
                'apiVersion: v1\nkind: ConfigMap\nmetadata:\n  name: {{ .Release.Name }}\n'
                'data:\n  replicas: {{ .Values.replicas | quote }}\n  image: {{ .Values.image | quote }}\n'
            )
            (root / "override.yaml").write_text("image: external\n")
            manifests = root / "k8s" / "argocd" / "applications"
            manifests.mkdir(parents=True)
            (root / "git").write_text('#!/bin/bash\ncp -R "$FIXTURE" "${@: -1}"\n')
            (root / "git").chmod(0o755)
            env = dict(os.environ, PATH=f"{root}:{os.environ['PATH']}", FIXTURE=str(chart.parent))
            for values, image in [
                (["prod.yaml", "images.yaml"], "pinned"),
                (["prod.yaml", "$values/override.yaml"], "external"),
                (["$values/override.yaml", "prod.yaml"], "production"),
            ]:
                with self.subTest(values=values):
                    application = {
                        "apiVersion": "argoproj.io/v1alpha1", "kind": "Application",
                        "metadata": {"name": "fixture"},
                        "spec": {"sources": [
                            {"repoURL": "https://github.com/upayanmazumder/fixture", "targetRevision": "main",
                             "path": "chart", "helm": {"valueFiles": values}},
                            {"repoURL": "https://github.com/upayanmazumder/cluster", "ref": "values"},
                        ]},
                    }
                    (manifests / "app.yaml").write_text(yaml.safe_dump(application))
                    result = subprocess.run(
                        ["bash", str(scripts / "helm-template-all.sh")], env=env,
                        capture_output=True, text=True, check=True,
                    )
                    config = next(doc for doc in yaml.safe_load_all(result.stdout) if doc)
                    self.assertEqual(config["data"], {"replicas": "3", "image": image})


if __name__ == "__main__":
    unittest.main()
